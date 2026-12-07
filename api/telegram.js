import {createClient} from '@supabase/supabase-js';
import {randomBytes,createHash,createHmac,timingSafeEqual,createPublicKey,verify} from 'node:crypto';
const random=()=>randomBytes(32).toString('base64url');
const sign=s=>createHmac('sha256',process.env.TELEGRAM_OIDC_CLIENT_SECRET).update(s).digest('base64url');
const seal=o=>{const s=Buffer.from(JSON.stringify(o)).toString('base64url');return s+'.'+sign(s)};
function unseal(s){const [v,h]=String(s||'').split('.');if(!v||!h)throw Error();const a=Buffer.from(h),b=Buffer.from(sign(v));if(a.length!==b.length||!timingSafeEqual(a,b))throw Error();const o=JSON.parse(Buffer.from(v,'base64url'));if(o.exp<Date.now())throw Error();return o}
const cookie=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
const read=(req,name)=>String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
try{
const id=process.env.TELEGRAM_OIDC_CLIENT_ID,secret=process.env.TELEGRAM_OIDC_CLIENT_SECRET,base=new URL(process.env.APP_URL).origin,redirect=base+'/api/telegram?action=callback';
if(!id||!secret)throw Error();
const a=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}}),c=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,{auth:{persistSession:false}});
const action=req.query.action;
const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
const lim=await a.rpc('take_auth_rate_limit',{p_bucket:createHash('sha256').update(ip+'|oidc|'+action).digest('hex'),p_limit:30,p_seconds:60});
if(lim.error)return res.status(503).json({error:'Xizmat vaqtincha mavjud emas'});
if(!lim.data)return res.status(429).json({error:'Juda ko‘p urinish'});
if(action==='start'&&req.method!=='GET')return res.status(405).end();
if(action==='callback'&&req.method!=='GET')return res.status(405).end();
if(action==='start'||action==='link'){
let uid=null;
if(action==='link'){if(req.method!=='POST')return res.status(405).end();const u=await a.auth.getUser(String(req.headers.authorization||'').replace(/^Bearer /,''));if(u.error||!u.data.user)return res.status(401).end();uid=u.data.user.id}
const state=random(),verifier=random();res.setHeader('Set-Cookie',cookie('tg_flow',seal({state,verifier,uid,exp:Date.now()+600000}),600));
const url='https://oauth.telegram.org/auth?'+new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:'code',scope:'openid profile',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
return action==='link'?res.json({url}):res.redirect(302,url);
}
if(action==='callback'){
const flow=unseal(read(req,'tg_flow'));if(flow.state!==req.query.state||typeof req.query.code!=='string')throw Error();
res.setHeader('Set-Cookie',cookie('tg_flow','',0));
const token=await fetch('https://oauth.telegram.org/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code:req.query.code,redirect_uri:redirect,client_id:id,code_verifier:flow.verifier})});
if(!token.ok)throw Error();const {id_token}=await token.json();const [h,p,s]=id_token.split('.');const header=JSON.parse(Buffer.from(h,'base64url')),claims=JSON.parse(Buffer.from(p,'base64url'));
const keys=await fetch('https://oauth.telegram.org/.well-known/jwks.json').then(x=>x.json());const key=keys.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');
if(header.alg!=='RS256'||!key||!verify('RSA-SHA256',Buffer.from(h+'.'+p),createPublicKey({key,format:'jwk'}),Buffer.from(s,'base64url')))throw Error();
if(claims.iss!=='https://oauth.telegram.org'||String(claims.aud)!==id||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||!Number.isSafeInteger(claims.id)||claims.id<=0)throw Error();
if(flow.uid){const q=await a.from('profiles').update({telegram_id:claims.id,telegram_linked_at:new Date().toISOString()}).eq('id',flow.uid).is('telegram_id',null).select('id');if(q.error||!q.data.length)throw Error();return res.redirect(302,base+'/?telegram=linked')}
const q=await a.from('profiles').select('username').eq('telegram_id',claims.id).maybeSingle();if(q.error||!q.data)return res.redirect(302,base+'/?telegram=unlinked');
const l=await a.auth.admin.generateLink({type:'magiclink',email:q.data.username+'@accounts.yuristim.invalid'});if(l.error)throw Error();
res.setHeader('Set-Cookie',[cookie('tg_flow','',0),cookie('tg_exchange',seal({hash:l.data.properties.hashed_token,exp:Date.now()+60000}),60)]);
return res.redirect(302,base+'/?telegram=success');
}
if(action==='exchange'&&req.method==='POST'){const x=unseal(read(req,'tg_exchange'));res.setHeader('Set-Cookie',cookie('tg_exchange','',0));const q=await c.auth.verifyOtp({token_hash:x.hash,type:'email'});if(q.error||!q.data.session)throw Error();return res.json({session:q.data.session})}
return res.status(400).json({error:'Noma’lum amal'});
}catch{if(req.query.action==='callback'){res.setHeader('Set-Cookie',cookie('tg_flow','',0));return res.redirect(302,'/?telegram=error')}return res.status(400).json({error:'Telegram tasdiqlanmadi. Qayta urinib ko‘ring.'})}
}
