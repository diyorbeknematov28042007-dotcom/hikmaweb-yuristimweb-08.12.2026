import {GatewayError} from './providers.js';
export function retryAfterMs(value,now=Date.now()){
 if(value===null||value===undefined||String(value).trim()==='')return 0;
 const s=String(value).trim();const n=/^\d+(\.\d+)?$/.test(s)?Number(s)*1000:Date.parse(s)-now;
 return Number.isFinite(n)?Math.min(3600000,Math.max(0,Math.ceil(n))):0;
}
export function admissionTokens(config,messages,prompt){
 const input=new TextEncoder().encode(prompt+JSON.stringify(messages)).length+messages.length*64+256;
 if(input>Number(config.max_input_tokens))throw new GatewayError('context_too_long',413);
 const n=input+Number(config.max_output_tokens);
 if(!Number.isSafeInteger(n)||n<=0)throw new GatewayError('pricing_unconfigured',503);
 return n;
}
export function delay(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new GatewayError('cancelled',499));return}
  const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new GatewayError('cancelled',499))};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve()},ms);
  signal?.addEventListener('abort',abort,{once:true});
 });
}
export function capacityError(state){
 const codes={unconfigured:['capacity_unconfigured',503],full:['gateway_busy',429],expired:['gateway_busy',429],too_large:['capacity_token_limit',413],daily_limit:['gateway_daily_limit',429],cancelled:['cancelled',499],already_active:['request_in_progress',409]};
 const [code,status]=codes[state]||['capacity_unavailable',503];return new GatewayError(code,status);
}
async function rpc(a,name,args){const q=await a.rpc(name,args);if(q.error)throw new GatewayError('capacity_unavailable',503);return q.data}
export async function admit(a,{user,requestId,tokens,signal,deadline,emit=()=>{},sleep=delay,now=Date.now,random=Math.random}){
 let announced=false;
 for(;;){
  if(signal?.aborted)throw new GatewayError('cancelled',499);
  if(now()>=deadline)throw capacityError('expired');
  const q=await rpc(a,'stage21_admit',{p_user:user,p_request:requestId,p_tokens:tokens});
  if(q?.state==='admitted')return q.attempt;
  if(q?.state!=='waiting')throw capacityError(q?.state);
  if(!announced){emit({type:'queued'});announced=true}
  const ms=Math.min(10000,Math.max(300,Number(q.retry_ms)||1500))+Math.floor(random()*450);
  if(now()+ms>=deadline)throw capacityError('expired');
  await sleep(ms,signal);
 }
}
export async function feedback(a,user,requestId,result,retry=false,ms=0){
 await rpc(a,'stage21_feedback',{p_user:user,p_request:requestId,p_result:result,p_retry:retry,p_delay_ms:Math.ceil(Math.min(3600000,Math.max(0,ms)))});
}
export async function release(a,user,requestId){await rpc(a,'stage21_release',{p_user:user,p_request:requestId})}
// Retry only explicit HTTP 429 throttling before acceptance, not ambiguous network/5xx errors.
// Every retry must obtain a new admission permit and counts against the rolling quota.
export function retryDecision(error,attempt,observed,remaining,random=Math.random){
 if(error?.code!=='provider_rate'||error?.retryable!==true||observed||attempt>=3)return {retry:false,delay:Math.max(0,error?.retryAfterMs||0)};
 const ms=Math.max(error.retryAfterMs||0,1500*2**(attempt-1)+Math.floor(random()*750));
 return {retry:ms+1000<remaining,delay:ms};
}
