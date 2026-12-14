// All authenticated, onboarded accounts may use the free-tier Gemini Live pilot. Separate from text generation and the credit ledger.
import {GatewayError,MINIMUM_SERVICE_CREDITS} from './providers.js';
import {randomUUID} from 'node:crypto';
export const LIVE_MODEL='gemini-3.8-live';
export const LIVE_SECONDS=120;
export const LIVE_CONSENT='public_voice_v1';
const endpoint='https://generativelanguage.googleapis.com/v1beta/auth_tokens';
const fail=(code,status=400)=>{throw new GatewayError(code,status)};
export function liveKey(env=process.env){return env.GEMINI_LIVE_API_KEY?.trim()||env.GEMINI_API_KEY?.trim()||''}
export function liveRelayConfig(env=process.env){
 if(env.LIVE_VOICE_METERED_ENABLED!=='true'||!env.LIVE_VOICE_RELAY_SECRET||env.LIVE_VOICE_RELAY_SECRET.length<32)return null;
 try{
  const url=new URL(env.LIVE_VOICE_RELAY_URL);
  return url.protocol==='wss:'&&url.pathname==='/live/'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash?url:null;
 }catch{return null}
}
export function liveEnabled(env=process.env){
 if(env.LIVE_VOICE_METERED_ENABLED==='true'){
  return env.LIVE_VOICE_ENABLED==='true'&&env.GEMINI_LIVE_MODEL===LIVE_MODEL&&Boolean(liveRelayConfig(env));
 }
 return env.LIVE_VOICE_ENABLED==='true'&&env.LIVE_VOICE_FREE_TIER_VERIFIED==='true'&&env.GEMINI_LIVE_MODEL===LIVE_MODEL&&Boolean(liveKey(env));
}
export function liveInstruction(lang){
 const language={uz:'Uzbek',ru:'Russian',en:'English'}[lang];
 if(!language)fail('invalid_request');
 return 'You are Yuristim Voice, a legal information assistant. Speak '+language+' concisely. Only discuss public general legal information; do not solicit personal information or confidential case material. If such material is mentioned, ask the user to stop and use a private service. Do not claim current law or exact statutes are verified. Do not invent citations. No external tools, no case documents.';
}
export function liveTokenRequest(lang,now=Date.now()){
 return {uses:1,expireTime:new Date(now+LIVE_SECONDS*1000).toISOString(),newSessionExpireTime:new Date(now+45000).toISOString(),bidiGenerateContentSetup:{model:'models/'+LIVE_MODEL,generationConfig:{responseModalities:['AUDIO']},systemInstruction:{parts:[{text:liveInstruction(lang)}]},inputAudioTranscription:{},outputAudioTranscription:{}}};
}
export async function authorizeLive(a,user,{env=process.env}={}){
 if(!liveEnabled(env))fail('live_unavailable',503);
 if(typeof user!=='string'||!/^[-0-9a-f]{36}$/i.test(user))fail('unauthorized',403);
 const r=await a.from('profiles').select('id,onboarding_completed').eq('id',user).maybeSingle();
 if(r.error)fail('database_error',503);
 if(r.data?.id!==user||r.data.onboarding_completed!==true)fail('unauthorized',403);
 return true;
}
export const liveSessionId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function liveRequestBody(body){
 // Already-open pages from the previous release lack a client request ID.
 // Keep their first connection working while they reload into the new client.
 const id=body?.session_id===undefined?randomUUID():body.session_id;
 if(!liveSessionId(id))fail('invalid_request');
 return {...body,session_id:id};
}
export async function updateLiveSession(a,user,id,state){
 if(!liveSessionId(id)||!['active','closed','failed'].includes(state))fail('invalid_request');
 const r=await a.rpc('live_voice_update_v1',{p_user:user,p_session:id,p_state:state});
 if(r.error)fail('live_unavailable',503);
 return r.data===true;
}
export async function issueLiveToken(a,user,body,{env=process.env,clock=Date.now,fetcher=fetch,authorize=authorizeLive,signal}={}){
 await authorize(a,user,{env});
 if(body?.consent!==LIVE_CONSENT||!['uz','ru','en'].includes(body.lang))fail('live_consent_required');
 if(!liveSessionId(body.session_id))fail('invalid_request');
 const lease=await a.rpc('live_voice_admit_v1',{p_user:user,p_session:body.session_id,p_lang:body.lang});
 if(lease.error)fail('live_unavailable',503);
 if(lease.data?.state==='ready')return lease.data.grant;
 if(lease.data?.state!=='admitted'){
  const codes={pending:['live_pending',409],busy:['live_in_progress',409],full:['live_capacity',429],limited:['live_attempt_limit',429],expired:['live_expired',409],invalid:['invalid_request',400]};
  const [code,status]=codes[lease.data?.state]||['live_unavailable',503];fail(code,status);
 }
 const now=clock(),payload=liveTokenRequest(body.lang,now);
 try{
 if(signal?.aborted)fail('cancelled',499);
 const balance=await a.rpc('stage2_balance',{p_user:user});
 if(balance.error||balance.data===null||!Number.isSafeInteger(Number(balance.data)))fail('live_unavailable',503);
 if(Number(balance.data)<MINIMUM_SERVICE_CREDITS)fail('insufficient_credits',402);
 if(signal?.aborted)fail('cancelled',499);
 let r;
 try{r=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':liveKey(env)},body:JSON.stringify(payload),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)})}catch{fail(signal?.aborted?'cancelled':'live_unavailable',signal?.aborted?499:502)}
 if(signal?.aborted)fail('cancelled',499);
 if(!r.ok)fail(r.status===429?'live_provider_limit':'live_unavailable',r.status===429?429:502);
 const data=await r.json().catch(()=>null);
 if(typeof data?.name!=='string'||!/^auth_tokens\/[-\w.]{8,8192}$/.test(data.name))fail('live_unavailable',502);
 // Return only the single-use token. Never log response, permanent key, audio or transcript.
 const grant={token:data.name,model:LIVE_MODEL,setup:payload.bidiGenerateContentSetup,expires_at:payload.expireTime,connect_before:payload.newSessionExpireTime,seconds:LIVE_SECONDS,session_id:body.session_id};
 if(signal?.aborted)fail('cancelled',499);
 const saved=await a.rpc('live_voice_ready_fixed_credit_v1',{p_user:user,p_session:body.session_id,p_grant:grant});
 if(saved.data==='insufficient')fail('insufficient_credits',402);
 if(saved.error||saved.data!=='ready')fail('live_unavailable',503);
 return grant;
 }catch(e){await updateLiveSession(a,user,body.session_id,'failed').catch(()=>{});throw e}
}

export async function liveNoticeStatus(a,user){
 const r=await a.from('live_voice_notice_ack').select('notice_version').eq('user_id',user).maybeSingle();
 if(r.error)fail('database_error',503);
 return r.data?.notice_version===LIVE_CONSENT;
}
export async function writeLiveNotice(a,user,acknowledge){
 const q=acknowledge
  ?await a.from('live_voice_notice_ack').upsert({user_id:user,notice_version:LIVE_CONSENT,acknowledged_at:new Date().toISOString()},{onConflict:'user_id'})
  :await a.from('live_voice_notice_ack').delete().eq('user_id',user);
 if(q.error)fail('database_error',503);
 return liveNoticeStatus(a,user);
}
