import {GatewayError} from './providers.js';
const labels={stale_requests:'Yakunlanmagan AI so‘rovlari',provider_failures:'AI provayder xatolari',settlement_failures:'Kredit hisob-kitobi muammolari',budget_exhausted:'API budjeti chegarasi',reconciliation_unhealthy:'Tiklash tizimi tekshiruvi',bot_consumer_unhealthy:'Bot navbati ulanishi'};
export function isOpsAdmin(id,env=process.env){const target=String(env.OPS_ADMIN_CHAT_ID||'');return /^[1-9][0-9]{0,15}$/.test(target)&&Number.isSafeInteger(id)&&id>0&&String(id)===target}
export function alertText(i){return '⚠️ Yuristim — texnik ogohlantirish\n'+(labels[i.code]||'Tizim hodisasi')+'\nSoni: '+Number(i.count||0)+'\nAniqlangan vaqt: '+new Intl.DateTimeFormat('uz-UZ',{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(i.opened_at))+' (Toshkent)\nBoshqaruv muhitida tekshiring.'}
export async function drainOpsAlert(a,{env=process.env,fetcher=fetch}={}){
 const target=String(env.OPS_ADMIN_CHAT_ID||'');
 if(!/^[1-9]\d{0,15}$/.test(target)||!Number.isSafeInteger(Number(target))||!env.TELEGRAM_BOT_TOKEN)return {state:'unconfigured'};
 const claim=await a.rpc('stage57_claim_alert');
 if(claim.error)throw new GatewayError('database_error',503);
 const i=claim.data;if(!i)return {state:'idle'};
 let state='unknown';
 try{
  const response=await fetcher('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:Number(target),text:alertText(i)}),signal:AbortSignal.timeout(5000)});
  if(!response.ok)state=response.status>=500?'unknown':'failed';
  else state=(await response.json()).ok===true?'sent':'failed';
 }catch{state='unknown'}
 const done=await a.rpc('stage57_finish_alert',{p_code:i.code,p_opened_at:i.opened_at,p_state:state});
 if(done.error||!done.data)throw new GatewayError('database_error',503);
 return {state};
}
