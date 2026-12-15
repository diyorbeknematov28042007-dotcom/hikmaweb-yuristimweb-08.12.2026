import {createClient} from '@supabase/supabase-js';
import {adminConfigured,verifyAdminPassword,sameAdminOrigin,newAdminToken,adminTokenHash,readAdminCookie,adminCookie,adminQuery,SESSION_SECONDS} from '../server/admin-security.js';

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, private, max-age=0');
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'method'});
 if(!sameAdminOrigin(req))return res.status(403).json({error:'origin'});
 if(!adminConfigured()||!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return res.status(503).json({error:'not_configured'});
 if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({error:'invalid'});
 const body=req.body,action=body.action;
 try{
  const a=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  if(action==='login'){
   // Global throttle deliberately prevents distributed password guessing; fail closed on DB errors.
   const rate=await a.rpc('take_auth_rate_limit',{p_bucket:'admin:password:v1',p_limit:8,p_seconds:300});
   if(rate.error)return res.status(503).json({error:'unavailable'});
   if(rate.data!==true)return res.status(429).json({error:'rate_limited'});
   if(!verifyAdminPassword(body.password))return res.status(401).json({error:'invalid_password'});
   const token=newAdminToken(),hash=adminTokenHash(token),expires_at=new Date(Date.now()+SESSION_SECONDS*1000).toISOString();
   const old=adminTokenHash(readAdminCookie(req));
   if(old){const deleted=await a.from('admin_panel_sessions').delete().eq('token_hash',old);if(deleted.error)throw Error('session_cleanup')}
   const cleanup=await a.from('admin_panel_sessions').delete().lte('expires_at',new Date().toISOString());
   if(cleanup.error)throw Error('session_cleanup');
   const saved=await a.from('admin_panel_sessions').insert({token_hash:hash,expires_at});
   if(saved.error)throw Error('session_create');
   res.setHeader('Set-Cookie',adminCookie(token,SESSION_SECONDS));
   return res.status(200).json({ok:true});
  }
  const hash=adminTokenHash(readAdminCookie(req));
  if(!hash)return res.status(401).json({error:'unauthorized'});
  if(action==='logout'){
   const q=await a.from('admin_panel_sessions').delete().eq('token_hash',hash);
   res.setHeader('Set-Cookie',adminCookie());
   if(q.error)return res.status(503).json({error:'unavailable'});
   return res.status(200).json({ok:true});
  }
  if(action!=='snapshot')return res.status(400).json({error:'invalid'});
  const params=adminQuery(body);
  if(!params)return res.status(400).json({error:'invalid'});
  const session=await a.from('admin_panel_sessions').select('expires_at').eq('token_hash',hash).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(session.error)throw Error('session_check');
  if(!session.data){res.setHeader('Set-Cookie',adminCookie());return res.status(401).json({error:'unauthorized'})}
  const rate=await a.rpc('take_auth_rate_limit',{p_bucket:'admin:snapshot:'+hash,p_limit:30,p_seconds:60});
  if(rate.error)throw Error('rate_check');
  if(rate.data!==true)return res.status(429).json({error:'rate_limited'});
  const result=await a.rpc('admin_panel_snapshot',params);
  if(result.error||!result.data)throw Error('snapshot');
  // Never query auth.users, credential hashes, messages, tokens or Telegram authentication proofs.
  return res.status(200).json(result.data);
 }catch{return res.status(503).json({error:'unavailable'})}
}
