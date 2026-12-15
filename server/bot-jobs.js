import {setTimeout as wait} from 'node:timers/promises';
import {botThread,runGeneration} from './gateway.js';
import {GatewayError} from './providers.js';

const messages={
 uz:{credits:'Kredit balansingiz yetarli emas.',failed:'So‘rov bajarilmadi. Qayta urinib ko‘ring.',busy:'Oldingi so‘rov hali yakunlanmagan.',private:'Faqat umumiy, maxfiy bo‘lmagan huquqiy savol yuboring.',limit:'AI so‘rovlari chegarasiga yetildi. Keyinroq urinib ko‘ring.',truncated:'Javobning qolgan qismini Yuristim suhbatlar tarixida ko‘ring.'},
 ru:{credits:'Недостаточно кредитов.',failed:'Не удалось выполнить запрос. Повторите попытку.',busy:'Предыдущий запрос ещё выполняется.',private:'Отправляйте только общие вопросы без конфиденциальных данных.',limit:'Достигнут лимит AI. Попробуйте позже.',truncated:'Продолжение ответа доступно в истории Yuristim.'},
 en:{credits:'Insufficient credits.',failed:'Could not complete the request. Try again.',busy:'Your previous request is still running.',private:'Send only general, non-confidential legal questions.',limit:'AI limit reached. Try again later.',truncated:'Read the rest in your Yuristim conversation history.'}
};
const cancelledText={uz:'Vazifa bekor qilindi.',ru:'Задание отменено.',en:'Job cancelled.'};
const safeCode=e=>typeof e?.code==='string'&&/^[a-z_]{1,64}$/.test(e.code)?e.code:'failed';
function failureText(t,code){if(code==='insufficient_credits')return t.credits;if(['free_preview_notice','free_preview_private'].includes(code))return t.private;if(code==='request_in_progress')return t.busy;if(['gateway_daily_limit','budget_limit','gateway_busy','rate_limited'].includes(code))return t.limit;return t.failed}
export function chunks(text,max=3500,cap=6,tail=''){
 const parts=[];let rest=String(text||'');while(rest&&parts.length<cap){let n=Math.min(max,rest.length);if(/[\uD800-\uDBFF]/.test(rest[n-1]))n--;if(n<=0)break;parts.push(rest.slice(0,n));rest=rest.slice(n)}
 if(rest&&tail)parts.push(tail);return parts;
}
async function linked(a,j){const q=await a.from('profiles').select('telegram_id,onboarding_completed').eq('id',j.user_id).maybeSingle();if(q.error)throw new GatewayError('database_error',503);return q.data?.onboarding_completed===true&&String(q.data.telegram_id)===String(j.telegram_id)}
export async function deliverBotAnswer(a,j,text,fetcher=fetch,pause=wait){
 if(!process.env.TELEGRAM_BOT_TOKEN||!await linked(a,j))return 'skipped';
 const t=messages[j.lang]||messages.uz;
 const url='https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage';
 let canRetry=true;
 for(const part of chunks(text,3500,6,t.truncated)){
  const body=JSON.stringify({chat_id:j.telegram_id,text:part});
  const send=()=>fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(4000)});
  try{
   let res=await send();
   if(res.status===429&&canRetry){
    const rejection=await res.json().catch(()=>null);
    const seconds=rejection?.parameters?.retry_after;
    if(rejection?.ok===false&&rejection.error_code===429&&Number.isInteger(seconds)&&seconds>=1&&seconds<=2){
     canRetry=false;
     await pause(seconds*1000);
     res=await send();
    }
   }
   if(res.status>=500)return 'unknown';
   if(!res.ok)return 'failed';
   if((await res.json()).ok!==true)return 'failed';
  }catch{return 'unknown'}
 }
 return 'sent';
}
export async function drainBotJob(a,{generate=runGeneration,deliver=deliverBotAnswer}={}){
 const claimed=await a.rpc('stage56_claim');
 if(claimed.error)throw new GatewayError('database_error',503);
 const j=claimed.data;if(!j)return {state:'idle'};
 let state='failed',code=null,text='',delivery='skipped';
 const t=messages[j.lang]||messages.uz;
 try{
  if(!await linked(a,j))code='telegram_account_mismatch';
  else{
   const thread=await botThread(a,j.user_id);
   try{const result=await generate(a,j.user_id,{request_id:j.id,conversation_id:thread,mode:'chat',lang:j.lang,text:j.question,general_question:true},'bot',()=>{},undefined,{durable:true});
    if(result.status==='completed'){state='completed';text=result.text||t.failed}else{code='cancelled';text=cancelledText[j.lang]||cancelledText.uz}
   }catch(e){code=safeCode(e);text=code==='cancelled'?(cancelledText[j.lang]||cancelledText.uz):failureText(t,code)}
   if(text)try{delivery=await deliver(a,j,text)}catch{delivery='unknown'}
  }
 }catch(e){code=safeCode(e)}
 const finished=await a.rpc('stage56_finish',{p_id:j.id,p_state:state,p_delivery:delivery,p_code:code});
 if(finished.error||!finished.data)throw new GatewayError('settlement_pending',503);
 return {state,delivery};
}
