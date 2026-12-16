import {weakNewPassword} from '../server/password-policy.js';
import {deletionReview} from '../server/deletion-review.js';
import {observeRequest} from '../server/telemetry.js';
import {createClient} from '@supabase/supabase-js';
import {createHmac,timingSafeEqual,createHash} from 'node:crypto';
import {verifiedSession,sessionDeadline,sessionId,miniCookie,miniSignedOut,setMiniCookie,clearMiniCookie,recordLogin} from '../server/session-security.js';
import {accountEmail as email,isGeneratedUsername,needsFirstPassword,profileForTelegram,registerTelegramProfile,telegramLoginLink} from '../server/telegram-registration.js';
const admin=()=>createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const client=()=>createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const norm=u=>String(u??'').trim().replace(/^@/,'').toLowerCase();
export function registrationStatus(profile){return !profile?'available':profile.onboarding_completed===true?'taken':'pending'}
function proofError(code){return Object.assign(new Error(code),{code})}
export function verifyTelegram(raw,maxAge=300){
 if(typeof raw!=='string'||raw.length>16384||!process.env.TELEGRAM_BOT_TOKEN)throw Error('Telegram tasdiqlanmadi');
 const p=new URLSearchParams(raw); if(new Set(p.keys()).size!==[...p.keys()].length)throw Error('Telegram tasdiqlanmadi'); const hash=p.get('hash'); p.delete('hash');
 if(!hash||! /^[a-f0-9]{64}$/.test(hash)||new Set(p.keys()).size!==[...p.keys()].length) throw Error('Telegram tasdiqlanmadi');
 if(!/^\d+$/.test(p.get('auth_date')||''))throw Error('Telegram tasdiqlanmadi');
 const age=Date.now()/1000-Number(p.get('auth_date'));
 if(!Number.isFinite(age)||age< -30||age>maxAge) throw proofError('telegram_proof_expired');
 const data=[...p.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const key=createHmac('sha256','WebAppData').update(process.env.TELEGRAM_BOT_TOKEN).digest();
 const expected=createHmac('sha256',key).update(data).digest();
 if(!timingSafeEqual(expected,Buffer.from(hash,'hex'))) throw Error('Telegram tasdiqlanmadi');
 const user=JSON.parse(p.get('user')); if(!Number.isSafeInteger(user.id)||user.id<=0) throw Error('Telegram ID xato'); return {...user,proof:hash};
}
async function consumeProof(a,tg){
 await a.from('telegram_auth_proofs').delete().lt('expires_at',new Date().toISOString());
 const r=await a.from('telegram_auth_proofs').insert({proof:tg.proof,expires_at:new Date(Date.now()+600000).toISOString()});
 if(r.error){if(r.error.code==='23505')throw proofError('telegram_proof_used');throw Error('Telegram proof storage failed')}
}
export default async function handler(req,res){
 observeRequest(res,'auth',req.body?.action);
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST') return res.status(405).end();
 try{
 const b=req.body??{}, a=admin(), c=client(), u=norm(b.username);
 const allowed=['register','username_available','login','telegram_login','telegram_signup','refresh','profile','name','link_mini','logout','change_password','mini_resume','active_sessions','revoke_sessions','recovery_status','recover_password','deletion_review','deletion_request','deletion_withdraw'];
 if(!allowed.includes(b.action))return res.status(400).json({error:'Noma’lum amal'});
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
 const bucket=createHash('sha256').update(ip+'|'+b.action).digest('hex');
 const limit=await a.rpc('take_auth_rate_limit',{p_bucket:bucket,p_limit:['register','telegram_signup'].includes(b.action)?5:b.action==='username_available'?20:b.action==='login'?15:60,p_seconds:60});
 if(limit.error)return res.status(503).json({error:'Xizmat vaqtincha mavjud emas'});
 if(!limit.data)return res.status(429).json({error:'Juda ko‘p urinish. Bir daqiqadan keyin urinib ko‘ring.'});
 if(b.action==='username_available'){
 if(!/^[a-z0-9_]{8,64}$/.test(u))return res.status(400).json({code:'invalid_username'});
 const p=await a.from('profiles').select('id,onboarding_completed').eq('username',u).maybeSingle();
 if(p.error)return res.status(503).json({code:'unavailable'});
 const state=!p.data&&isGeneratedUsername(u)?'taken':registrationStatus(p.data);return res.json({available:state==='available',state});
 }
 if(b.action==='register'||b.action==='login'){
 if(!/^[a-z0-9_]{8,64}$/.test(u)||typeof b.password!=='string'||b.password.length<8||Buffer.byteLength(b.password,'utf8')>72) return res.status(400).json({error:'Username yoki parol talablarga mos emas'});
 let resumeRegistration=false,resumeUser=null;
 if(b.action==='register'){
 const existing=await a.from('profiles').select('id,onboarding_completed').eq('username',u).maybeSingle();
 if(existing.error)return res.status(503).json({code:'unavailable'});
 const state=registrationStatus(existing.data);
 if(state==='taken'||(state==='available'&&isGeneratedUsername(u)))return res.status(409).json({code:'username_taken'});
 if(state==='pending'){resumeRegistration=true;resumeUser=existing.data.id}
 }
 if(b.action==='register'&&!resumeRegistration){
 if(weakNewPassword(b.password,u))return res.status(400).json({code:'weak_password'});
 const {data,error}=await a.auth.admin.createUser({email:email(u),password:b.password,email_confirm:true});
 if(error) return res.status(400).json({code:error.code==='email_exists'||error.code==='user_already_exists'?'username_taken':'register_failed',error:'Hisob yaratilmadi'});
 const r=await a.from('profiles').insert({id:data.user.id,username:u});
 if(r.error){await a.auth.admin.deleteUser(data.user.id);throw Error('Hisob yaratilmadi');}
 const signed=await c.auth.signInWithPassword({email:email(u),password:b.password});
 return res.json({ok:true,session:signed.data?.session??null});
 }
 const accountLimit=await a.rpc('take_auth_rate_limit',{p_bucket:'login-account:'+createHash('sha256').update(u).digest('hex'),p_limit:20,p_seconds:300});
 if(accountLimit.error)return res.status(503).json({code:'unavailable'});if(!accountLimit.data)return res.status(429).json({code:'rate_limited'});
 const {data,error}=await c.auth.signInWithPassword({email:email(u),password:b.password});
 if(error)return res.status(401).json({code:resumeRegistration?'pending_registration_password':'invalid_login',error:'Username yoki parol xato'});
 const s=await verifiedSession(a,data.session);
 if(resumeRegistration&&s.user.id!==resumeUser){await c.auth.signOut({scope:'local'});return res.status(409).json({code:'username_taken'})}const platform=b.platform==='mini'?'mini':'web';
 if(platform==='mini'){const tg=verifyTelegram(b.initData);const p=await a.from('profiles').select('telegram_id').eq('id',s.user.id).single();if(p.error)throw Error('profile');if(p.data.telegram_id!==null&&String(p.data.telegram_id)!==String(tg.id)){await c.auth.signOut({scope:'local'});return res.status(403).json({code:'telegram_account_mismatch'})}if(p.data.telegram_id!==null)setMiniCookie(res,s,tg.id)}
 await recordLogin(a,s,'password',platform);return res.json({session:s,...(resumeRegistration?{resumed:true}:{})});
 }
 if(['telegram_login','telegram_signup','mini_resume'].includes(b.action)){
 const signup=b.action==='telegram_signup',resume=b.action==='mini_resume',stored=resume?miniCookie(req):null;
 if(signup&&b.platform!=='mini')return res.status(400).json({code:'invalid_request'});
 if(resume&&miniSignedOut(req))return res.status(401).json({code:'mini_signed_out'});
 // A signed, older Telegram proof is accepted only to resume an existing encrypted cookie.
 const existingToken=resume?String(req.headers.authorization||'').replace(/^Bearer /,''):'';
 let tg=verifyTelegram(b.initData,stored||existingToken?86400:300);
 if(resume&&!stored&&existingToken){const u=await a.auth.getUser(existingToken);if(u.error?.status>=500||u.error?.name==='AuthRetryableFetchError')throw Object.assign(Error('auth'),{status:503,code:'unavailable'});if(u.data?.user){const p=await a.from('profiles').select('id').eq('id',u.data.user.id).eq('telegram_id',tg.id).maybeSingle();if(p.error)throw Object.assign(Error('profile'),{status:503,code:'unavailable'});const until=p.data?await sessionDeadline(a,u.data.user.id,existingToken):null;if(until)return res.json({existing:true,session_expires_at:Math.floor(until/1000)})}}
 if(stored&&stored.telegram===tg.id){
  const p=await a.from('profiles').select('id').eq('id',stored.user).eq('telegram_id',tg.id).maybeSingle();
  if(p.error)throw Object.assign(Error('profile'),{status:503,code:'unavailable'});
  if(p.data){try{
   let session={access_token:stored.access,refresh_token:stored.refresh,expires_at:stored.expires};
   if(stored.expires<=Date.now()/1000+60){
    const fresh=await c.auth.refreshSession({refresh_token:stored.refresh});
    if(fresh.error){if(fresh.error.status>=500||fresh.error.name==='AuthRetryableFetchError')throw Object.assign(Error('refresh'),{status:503,code:'unavailable'});throw Object.assign(Error('expired'),{status:401,code:'session_expired'})}session=fresh.data.session;
   }
   const s=await verifiedSession(a,session);
   if(s.user.id!==stored.user)throw Object.assign(Error('mismatch'),{status:401,code:'session_expired'});
   setMiniCookie(res,s,tg.id);return res.json({session:s,resumed:true});
  }catch(e){if(e.status!==401)throw e}}
  clearMiniCookie(res);
 }
 // A new session always needs a fresh, unused Telegram proof, not a stale cookie.
 tg=verifyTelegram(b.initData);
 let profile=await profileForTelegram(a,tg.id);
 if(!profile&&!signup)return res.status(404).json({code:'telegram_unlinked'});
 await consumeProof(a,tg);
 if(!profile)profile=await registerTelegramProfile(a,tg);
 const hash=await telegramLoginLink(a,profile);
 const result=await c.auth.verifyOtp({token_hash:hash,type:'email'});
 if(result.error||!result.data.session||result.data.user?.id!==profile.id)throw Error('Sessiya yaratilmadi');
 const s=await verifiedSession(a,result.data.session);await recordLogin(a,s,'telegram_mini','mini');setMiniCookie(res,s,tg.id);return res.json({session:s});
 }
 if(b.action==='refresh'){
 const result=await c.auth.refreshSession({refresh_token:b.refresh_token});
 if(result.error)return res.status(result.error.status>=500||result.error.name==='AuthRetryableFetchError'?503:401).json({code:result.error.status>=500||result.error.name==='AuthRetryableFetchError'?'unavailable':'session_expired'});
 const s=await verifiedSession(a,result.data.session);
 if(b.platform==='mini'){
  const stored=miniCookie(req);
  if(stored&&stored.user===s.user.id&&sessionId(stored.access)===sessionId(s.access_token)){
   const p=await a.from('profiles').select('telegram_id').eq('id',s.user.id).single();
   if(p.error)throw Object.assign(Error('profile'),{status:503,code:'unavailable'});
   if(String(p.data.telegram_id)!==String(stored.telegram))return res.status(403).json({code:'telegram_account_mismatch'});
   setMiniCookie(res,s,stored.telegram);
  }
 }
 return res.json({session:s});
 }
 const token=(req.headers.authorization||'').replace(/^Bearer /,'');
 if(!token)return res.status(401).json({error:'Kirish talab qilinadi'});
 const {data:{user},error}=await a.auth.getUser(token);
 if(error?.status>=500||error?.name==='AuthRetryableFetchError')return res.status(503).json({code:'unavailable'});
 if(error||!user)return res.status(401).json({code:'session_expired'});
 const until=await sessionDeadline(a,user.id,token);if(!until)return res.status(401).json({code:'session_expired'});
 if(b.action==='logout'){const r=await a.auth.admin.signOut(token,'local');if(r.error)throw Error('Sessiya yopilmadi');if(b.platform==='mini')clearMiniCookie(res,true);return res.json({ok:true});}
 if(b.action==='recovery_status'||b.action==='recover_password'){
  const sid=sessionId(token);if(!sid)return res.status(401).json({code:'session_expired'});
  if(b.action==='recovery_status'){
   const q=await a.rpc('stage53_recovery_allowed',{p_user:user.id,p_session:sid});
   if(q.error)return res.status(503).json({code:'unavailable'});return res.json({allowed:q.data===true,setup:needsFirstPassword(user)});
  }
  if(b.confirm!==true||typeof b.new_password!=='string'||b.new_password.length<8||Buffer.byteLength(b.new_password,'utf8')>72)return res.status(400).json({code:'invalid_password'});
  const quota=await a.rpc('take_auth_rate_limit',{p_bucket:'stage53-recovery:'+user.id,p_limit:3,p_seconds:3600});
  if(quota.error)return res.status(503).json({code:'unavailable'});if(!quota.data)return res.status(429).json({code:'rate_limited'});
  const identity=await a.from('profiles').select('username').eq('id',user.id).single();
  if(identity.error||!identity.data)return res.status(503).json({code:'unavailable'});
  if(weakNewPassword(b.new_password,identity.data.username))return res.status(400).json({code:'weak_password'});
  const claim=await a.rpc('stage53_claim_recovery',{p_user:user.id,p_session:sid});
  if(claim.error)return res.status(503).json({code:'unavailable'});if(!claim.data)return res.status(403).json({code:'fresh_telegram_required'});
  // First block all other app sessions. If revocation fails, do not change password.
  const revoked=await a.rpc('stage53_revoke',{p_user:user.id,p_current:sid,p_target:null});
  if(revoked.error)return res.status(503).json({code:'unavailable'});
  const changed=await a.auth.admin.updateUserById(user.id,{password:b.new_password,...(needsFirstPassword(user)?{app_metadata:{yuristim_password_pending:false}}:{})});
  if(changed.error)return res.status(400).json({code:'password_change_failed'});
  return res.json({ok:true});
 }
 if(b.action==='active_sessions'||b.action==='revoke_sessions'){
  const sid=sessionId(token);if(!sid)return res.status(401).json({code:'session_expired'});
  if(b.action==='active_sessions'){
   const q=await a.rpc('stage53_sessions',{p_user:user.id,p_current:sid});
   if(q.error)return res.status(q.error.message==='session_expired'?401:503).json({code:q.error.message==='session_expired'?'session_expired':'unavailable'});
   return res.json({sessions:q.data});
  }
  if(b.confirm!==true||!(b.all_others===true&&b.target===undefined||b.all_others!==true&&typeof b.target==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.target)&&b.target!==sid))return res.status(400).json({code:'invalid_request'});
  const q=await a.rpc('stage53_revoke',{p_user:user.id,p_current:sid,p_target:b.all_others===true?null:b.target});
  if(q.error)return res.status(q.error.message==='session_expired'?401:503).json({code:q.error.message==='session_expired'?'session_expired':'unavailable'});
  return res.json({revoked:q.data});
 }
 if(['deletion_review','deletion_request','deletion_withdraw'].includes(b.action)){
  const sid=sessionId(token);if(!sid)return res.status(401).json({code:'session_expired'});
  const result=await deletionReview(a,c,user,sid,b);return res.status(result.status).json(result.body);
 }
 if(b.action==='change_password'){
  const quota=await a.rpc('take_auth_rate_limit',{p_bucket:'stage4-password:'+user.id,p_limit:5,p_seconds:300});
  if(quota.error)return res.status(503).json({code:'unavailable'});
  if(!quota.data)return res.status(429).json({code:'rate_limited'});
  const valid=v=>typeof v==='string'&&v.length>=8&&Buffer.byteLength(v,'utf8')<=72;
  if(!valid(b.current_password)||!valid(b.new_password)||b.current_password===b.new_password)return res.status(400).json({code:'invalid_password'});
  const p=await a.from('profiles').select('username,onboarding_completed').eq('id',user.id).single();
  if(p.error||!p.data?.onboarding_completed)return res.status(403).json({code:'profile_incomplete'});
  if(weakNewPassword(b.new_password,p.data.username))return res.status(400).json({code:'weak_password'});
  const verified=await c.auth.signInWithPassword({email:email(p.data.username),password:b.current_password});
  if(verified.error||verified.data?.user?.id!==user.id||!verified.data?.session)return res.status(401).json({code:'invalid_current_password'});
  try{
   const updated=await c.auth.updateUser({password:b.new_password});
   if(updated.error)return res.status(400).json({code:'password_change_failed'});
   return res.json({ok:true});
  }finally{await c.auth.signOut({scope:'local'}).catch(()=>{})}
 }
 if(b.action==='profile'){
 const r=await a.from('profiles').select('*').eq('id',user.id).single();if(r.error)throw Error('Profil topilmadi');return res.json({...r.data,session_expires_at:Math.floor(until/1000)});
 }
 if(b.action==='name'){
 const name=String(b.name??'').trim();if(!name||name.length>100)throw Error('Ism noto‘g‘ri');
 const r=await a.from('profiles').update({display_name:name}).eq('id',user.id);if(r.error)throw Error('Ism saqlanmadi');return res.json({ok:true});
 }
 if(b.action==='link_mini'){
 const tg=verifyTelegram(b.initData);
 await consumeProof(a,tg);
 const r=await a.from('profiles').update({telegram_id:tg.id,telegram_linked_at:new Date().toISOString()}).eq('id',user.id).is('telegram_id',null).select('id');
 if(r.error||!r.data?.length)return res.status(409).json({code:'telegram_link_failed'});return res.json({ok:true});
 }
 return res.status(400).json({error:'Noma’lum amal'});
 }catch(e){if(e.status)return res.status(e.status).json({code:e.code||'unavailable'});if(e.code==='telegram_proof_expired'||e.code==='telegram_proof_used')return res.status(409).json({code:e.code});return res.status(400).json({error:'Amal bajarilmadi. Qayta urinib ko‘ring.'});}
}
