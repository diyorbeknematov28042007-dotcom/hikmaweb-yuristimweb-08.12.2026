import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
export const SESSION_SECONDS=86400;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function sessionId(token){try{const x=JSON.parse(Buffer.from(String(token).split('.')[1],'base64url'));return UUID.test(x.session_id||'')?x.session_id:null}catch{return null}}
export async function sessionDeadline(a,user,token){
 const id=sessionId(token);if(!id)return null;
 const q=await a.rpc('stage5_session_deadline',{p_user:user,p_session:id});
 if(q.error)throw Object.assign(Error('session_check_failed'),{status:503,code:'unavailable'});
 return q.data?Date.parse(q.data):null;
}
export async function verifiedSession(a,session){
 const token=session?.access_token;if(!token)throw Object.assign(Error('expired'),{status:401,code:'session_expired'});
 const q=await a.auth.getUser(token);
 if(q.error?.status>=500||q.error?.name==='AuthRetryableFetchError')throw Object.assign(Error('auth_unavailable'),{status:503,code:'unavailable'});
 if(q.error||!q.data?.user)throw Object.assign(Error('expired'),{status:401,code:'session_expired'});
 const user=q.data.user,until=await sessionDeadline(a,user.id,token);
 if(!until||until<=Date.now())throw Object.assign(Error('expired'),{status:401,code:'session_expired'});
 return {...session,user,yuristim_expires_at:Math.floor(until/1000)};
}
const cookieName='__Host-yuristim-mini',logoutName='__Host-yuristim-mini-out';
const cookie=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+Math.max(0,Math.floor(age));
const read=(req,name)=>String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const key=()=>{const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!secret)throw Error('session configuration');return createHash('sha256').update('yuristim-mini-session:v1\0'+secret).digest()};
export function encryptMini(data){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);c.setAAD(Buffer.from(cookieName));const out=Buffer.concat([c.update(JSON.stringify(data),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),out]).toString('base64url')}
export function decryptMini(value){try{if(!value||value.length>3800)return null;const b=Buffer.from(value,'base64url');if(b.length<29)return null;const c=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));c.setAAD(Buffer.from(cookieName));c.setAuthTag(b.subarray(12,28));const d=JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]));return d.until>Date.now()/1000&&UUID.test(d.user)&&typeof d.refresh==='string'&&typeof d.access==='string'&&Number.isSafeInteger(d.telegram)?d:null}catch{return null}}
export function miniCookie(req){return decryptMini(read(req,cookieName))}
export function miniSignedOut(req){return read(req,logoutName)==='1'}
export function setMiniCookie(res,s,telegram){
 const d={user:s.user.id,telegram,access:s.access_token,refresh:s.refresh_token,expires:s.expires_at,until:s.yuristim_expires_at};
 const value=encryptMini(d);if(value.length>3700)throw Error('session cookie too large');
 res.setHeader('Set-Cookie',[cookie(cookieName,value,d.until-Date.now()/1000),cookie(logoutName,'',0)]);
}
export function clearMiniCookie(res,explicit=false){res.setHeader('Set-Cookie',[cookie(cookieName,'',0),cookie(logoutName,explicit?'1':'',explicit?SESSION_SECONDS:0)])}
export async function recordLogin(a,s,method,platform){
 const sid=sessionId(s.access_token);if(!sid)throw Error('missing session');
 const q=await a.from('login_events').upsert({session_id:sid,user_id:s.user.id,method,platform},{onConflict:'session_id',ignoreDuplicates:true}).select('session_id');
 if(q.error)throw Object.assign(Error('login_audit_failed'),{status:503,code:'unavailable'});
 if(!q.data?.length)return;
 let state='skipped';
 try{
  const p=await a.from('profiles').select('telegram_id,preferred_language').eq('id',s.user.id).single();
  if(p.error)state='failed';
  else if(p.data?.telegram_id&&process.env.TELEGRAM_BOT_TOKEN){
   const l=p.data.preferred_language||'uz',where=platform==='mini'?'Telegram Mini App':'Web';
   const stamp=new Intl.DateTimeFormat('uz-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium',timeStyle:'short'}).format(new Date());
   const text=l==='ru'?'🔐 Новый вход в Yuristim\n'+where+'\n'+stamp+' (Ташкент)\nЕсли это не вы, защитите аккаунт и свяжитесь с поддержкой.':l==='en'?'🔐 New sign-in to Yuristim\n'+where+'\n'+stamp+' (Tashkent)\nIf this was not you, secure your account and contact support.':'🔐 Yuristim hisobingizga yangi kirish\n'+where+'\n'+stamp+' (Toshkent)\nAgar bu siz bo‘lmasangiz, hisobingizni himoyalang va yordam xizmatiga murojaat qiling.';
   const sent=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:p.data.telegram_id,text}),signal:AbortSignal.timeout(3000)});
   state=sent.ok?'sent':'failed';
  }
 }catch{state='failed'}
 await a.from('login_events').update({notification:state}).eq('session_id',sid).then(()=>{},()=>{});
}
