import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {GatewayError} from './providers.js';
import {LIVE_MODEL,LIVE_SECONDS,LIVE_CONSENT,authorizeLive,liveRelayConfig,liveSessionId,liveTokenRequest,updateLiveSession} from './live-voice.js';

const digest=value=>createHash('sha256').update(value).digest('hex');
const fail=(code,status=503)=>{throw new GatewayError(code,status)};
async function rpc(db,name,args){
 const result=await db.rpc(name,args);
 if(result.error)fail('live_unavailable');
 return result.data;
}

export async function liveCreditQuote(db){
 const cap=Number(await rpc(db,'live_voice_credit_quote'));
 if(!Number.isSafeInteger(cap)||cap<1)fail('live_unavailable');
 return cap;
}

export async function issueLiveCreditGrant(db,user,body,{env=process.env,authorize=authorizeLive}={}){
 await authorize(db,user,{env});
 if(!liveSessionId(body.session_id)||!['uz','ru','en'].includes(body.lang)||body.consent!==LIVE_CONSENT)fail('live_consent_required',403);
 if(!Number.isSafeInteger(body.credit_cap)||body.credit_cap<1||body.credit_cap>100000000)fail('credit_confirmation_required',409);
 const url=liveRelayConfig(env);
 if(!url)fail('live_unavailable');
 const id=body.session_id.toLowerCase();
 const ticket=createHmac('sha256',env.LIVE_VOICE_RELAY_SECRET).update('yuristim-live:'+user+':'+id).digest('base64url');
 const admission=await rpc(db,'live_voice_admit_v1',{p_user:user,p_session:id,p_lang:body.lang});
 if(!['admitted','pending','busy'].includes(admission?.state)){
  const errors={full:['live_capacity',429],limited:['live_attempt_limit',429],expired:['live_expired',409],ready:['live_in_progress',409]};
  fail(...(errors[admission?.state]||['live_unavailable',503]));
 }
 const result=await rpc(db,'live_voice_credit_begin',{p_user:user,p_session:id,p_hash:digest(ticket),p_cap:body.credit_cap});
 if(result?.state!=='reserved'){
  if(admission.state==='admitted')await updateLiveSession(db,user,id,'closed').catch(()=>{});
  const errors={quote:['credit_confirmation_required',409],insufficient:['insufficient_credits',402],expired:[admission.state==='busy'?'live_in_progress':'live_expired',409]};
  fail(...(errors[result?.state]||['live_unavailable',503]));
 }
 return {transport:'relay',session_id:id,relay_url:new URL(id,url).href,ticket,model:LIVE_MODEL,seconds:LIVE_SECONDS,expires_at:result.expires_at,reserved:Number(result.reserved)};
}

export function liveRelayAuthorized(req,env=process.env){
 const secret=Buffer.from(env.LIVE_VOICE_RELAY_SECRET||'');
 const given=Buffer.from(String(req.headers['x-live-relay-secret']||''));
 return secret.length>=32&&given.length===secret.length&&timingSafeEqual(given,secret);
}

export async function handleLiveRelay(db,body){
 const id=body.session_id;
 if(!liveSessionId(id))fail('invalid_request',400);
 if(body.action==='live_relay_claim'){
  if(typeof body.ticket!=='string'||!/^[\w-]{43}$/.test(body.ticket))fail('invalid_request',400);
  const claim=await rpc(db,'live_voice_credit_claim',{p_session:id,p_hash:digest(body.ticket)});
  if(claim?.state==='budget')await closeLiveCredit(db,id);
  if(claim?.state!=='active')return {state:claim?.state||'invalid'};
  return {state:'active',setup:liveTokenRequest(claim.lang).bidiGenerateContentSetup,expires_at:claim.expires_at};
 }
 if(body.action==='live_relay_turn'){
  if(!Number.isInteger(body.seq)||body.seq<1||!Array.isArray(body.tokens)||body.tokens.length!==6||body.tokens.some(n=>!Number.isInteger(n)||n<0||n>1000000))fail('invalid_request',400);
  return rpc(db,'live_voice_credit_turn',{p_session:id,p_seq:body.seq,p_tokens:body.tokens});
 }
 return closeLiveCredit(db,id);
}

export async function closeLiveCredit(db,id,user=null){
 if(!liveSessionId(id))fail('invalid_request',400);
 return rpc(db,'live_voice_credit_close',{p_session:id,p_owner:user});
}

export async function updateMeteredLive(db,user,id,state){
 if(!liveSessionId(id))fail('invalid_request',400);
 if(state==='closed'){
  const closed=await closeLiveCredit(db,id,user);
  if(closed)return true;
  return updateLiveSession(db,user,id,state);
 }
 const row=await db.from('live_voice_credit_sessions').select('state').eq('id',id).eq('user_id',user).maybeSingle();
 if(row.error)fail('live_unavailable');
 if(!row.data)return updateLiveSession(db,user,id,state);
 return row.data.state==='active';
}
