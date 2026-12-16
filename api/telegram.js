import {createClient} from '@supabase/supabase-js';
import {randomBytes,createHash,createHmac,timingSafeEqual,createPublicKey,verify} from 'node:crypto';
import {sessionId,sessionDeadline,verifiedSession,recordLogin} from '../server/session-security.js';
import {profileForTelegram,registerTelegramProfile,telegramLoginLink} from '../server/telegram-registration.js';
const random=()=>randomBytes(32).toString('base64url');
// Never derive an OAuth redirect from an arbitrary Host or forwarded header.
const LOGIN_ORIGINS=new Map([['yuristimweb.hikmaweb.uz','https://yuristimweb.hikmaweb.uz'],['yuristimweb.vercel.app','https://yuristimweb.vercel.app']]);
export function loginOrigin(host){return typeof host==='string'?LOGIN_ORIGINS.get(host.toLowerCase())||null:null}
export const TELEGRAM_LOGIN_SCOPE='openid profile telegram:bot_access';
const sign=s=>createHmac('sha256',process.env.TELEGRAM_OIDC_CLIENT_SECRET).update(s).digest('base64url');
const seal=o=>{const s=Buffer.from(JSON.stringify(o)).toString('base64url');return s+'.'+sign(s)};
function unseal(s){const [v,h]=String(s||'').split('.');if(!v||!h)throw Error();const a=Buffer.from(h),b=Buffer.from(sign(v));if(a.length!==b.length||!timingSafeEqual(a,b))throw Error();const o=JSON.parse(Buffer.from(v,'base64url'));if(o.exp<Date.now())throw Error();return o}
const cookie=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
const read=(req,name)=>String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
let stage='configuration';
try{
const id=process.env.TELEGRAM_OIDC_CLIENT_ID?.trim(),secret=process.env.TELEGRAM_OIDC_CLIENT_SECRET?.trim(),base=loginOrigin(req.headers.host),redirect=base+'/api/telegram?action=callback';
if(!base)return res.status(400).end();
if(!id||!secret)throw Error();
const a=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}}),c=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,{auth:{persistSession:false}});
const action=req.query.action;
if(action==='signup'&&req.method!=='POST')return res.status(405).end();
if(action==='signup'&&req.headers.origin!==base)return res.status(403).end();
const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
const lim=await a.rpc('take_auth_rate_limit',{p_bucket:createHash('sha256').update(ip+'|oidc|'+action).digest('hex'),p_limit:30,p_seconds:60});
if(lim.error)return res.status(503).json({error:'Xizmat vaqtincha mavjud emas'});
if(!lim.data)return res.status(429).json({error:'Juda ko‘p urinish'});
if(action==='start'&&req.method!=='GET')return res.status(405).end();
if(action==='callback'&&req.method!=='GET')return res.status(405).end();
if(action==='start'||action==='signup'||action==='link'){
let uid=null,sid=null;
if(action==='link'){if(req.method!=='POST')return res.status(405).end();const bearer=String(req.headers.authorization||'').replace(/^Bearer /,'');const u=await a.auth.getUser(bearer);if(u.error||!u.data.user||!await sessionDeadline(a,u.data.user.id,bearer))return res.status(401).end();uid=u.data.user.id;sid=sessionId(bearer)}
const state=random(),verifier=random();res.setHeader('Set-Cookie',cookie('tg_flow',seal({state,verifier,uid,sid,enroll:action==='signup',origin:base,exp:Date.now()+600000}),600));
const url='https://oauth.telegram.org/auth?'+new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:'code',scope:TELEGRAM_LOGIN_SCOPE,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
return action==='start'?res.redirect(302,url):res.json({url});
}
if(action==='callback'){
stage='callback_cookie';
const flow=unseal(read(req,'tg_flow'));
stage='callback_state';if(flow.origin!==base||flow.state!==req.query.state||typeof req.query.code!=='string')throw Error();
res.setHeader('Set-Cookie',cookie('tg_flow','',0));
const telegramDeadline=AbortSignal.timeout(12000);
stage='token_exchange';
const token=await fetch('https://oauth.telegram.org/token',{method:'POST',redirect:'error',signal:telegramDeadline,headers:{Authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code:req.query.code,redirect_uri:redirect,client_id:id,code_verifier:flow.verifier})});
if(!token.ok){console.warn('Telegram OIDC token exchange rejected',{status:token.status});throw Error()}
stage='token_format';const {id_token}=await token.json();const [h,p,s]=id_token.split('.');const header=JSON.parse(Buffer.from(h,'base64url')),claims=JSON.parse(Buffer.from(p,'base64url'));
stage='jwks';
const jwks=await fetch('https://oauth.telegram.org/.well-known/jwks.json',{redirect:'error',signal:telegramDeadline});
if(!jwks.ok)throw Error();
const keys=await jwks.json();const key=keys.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');
stage='signature';
if(header.alg!=='RS256'||!key||!verify('RSA-SHA256',Buffer.from(h+'.'+p),createPublicKey({key,format:'jwk'}),Buffer.from(s,'base64url')))throw Error();
stage='issuer';if(claims.iss!=='https://oauth.telegram.org')throw Error();
stage='audience';const audiences=Array.isArray(claims.aud)?claims.aud:[claims.aud];if(!audiences.some(v=>String(v)===id)||(audiences.length>1&&String(claims.azp)!==id))throw Error();
stage='expiry';if(!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000)throw Error();
stage='telegram_id';const telegramId=typeof claims.id==='string'&&/^\d+$/.test(claims.id)?Number(claims.id):claims.id;
if(!Number.isSafeInteger(telegramId)||telegramId<=0)throw Error();
if(flow.uid){stage='link_profile';if(!flow.sid)throw Error();const active=await a.rpc('stage5_session_deadline',{p_user:flow.uid,p_session:flow.sid});if(active.error||!active.data)throw Error();const q=await a.from('profiles').update({telegram_id:telegramId,telegram_linked_at:new Date().toISOString()}).eq('id',flow.uid).is('telegram_id',null).select('id');if(q.error)throw Error();if(!q.data.length){const existing=await a.from('profiles').select('telegram_id').eq('id',flow.uid).single();if(existing.error||String(existing.data.telegram_id)!==String(telegramId))throw Error()}return res.redirect(302,base+'/?telegram=linked')}
stage='lookup_profile';let profile=await profileForTelegram(a,telegramId);
if(!profile&&flow.enroll===true){stage='account_create';profile=await registerTelegramProfile(a,{id:telegramId,name:claims.name,first_name:claims.given_name,last_name:claims.family_name})}
if(!profile)return res.redirect(302,base+'/?telegram=unlinked');
stage='session_issue';const hash=await telegramLoginLink(a,profile);
res.setHeader('Set-Cookie',[cookie('tg_flow','',0),cookie('tg_exchange',seal({hash,uid:profile.id,origin:base,exp:Date.now()+60000}),60)]);
return res.redirect(302,base+'/?telegram=success');
}
if(action==='exchange'&&req.method==='POST'){stage='session_exchange';const x=unseal(read(req,'tg_exchange'));if(x.origin!==base)throw Error();res.setHeader('Set-Cookie',cookie('tg_exchange','',0));const q=await c.auth.verifyOtp({token_hash:x.hash,type:'email'});if(q.error||!q.data.session||q.data.user?.id!==x.uid)throw Error();const s=await verifiedSession(a,q.data.session);await recordLogin(a,s,'telegram_oidc','web');return res.json({session:s})}
return res.status(400).json({error:'Noma’lum amal'});
}catch{console.warn('Telegram OIDC failed',{stage});if(req.query.action==='callback'){res.setHeader('Set-Cookie',cookie('tg_flow','',0));return res.redirect(302,'/?telegram=error&reason='+encodeURIComponent(stage))}return res.status(400).json({error:'Telegram tasdiqlanmadi. Qayta urinib ko‘ring.'})}
}
