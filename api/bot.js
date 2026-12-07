import {createClient} from '@supabase/supabase-js';
import {timingSafeEqual} from 'node:crypto';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
 const given=String(req.headers['x-bot-secret']||'');
 if(!secret||Buffer.byteLength(given)!==Buffer.byteLength(secret)||!timingSafeEqual(Buffer.from(given),Buffer.from(secret)))return res.status(403).end();
 const id=req.body?.telegram_id;
 if(!Number.isSafeInteger(id)||id<=0)return res.status(400).end();
 try{
 const a=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const r=await a.from('profiles').select('onboarding_completed').eq('telegram_id',id).maybeSingle();
 if(r.error)return res.status(503).end();
 return res.json({registered:r.data?.onboarding_completed===true});
 }catch{return res.status(503).end()}
}
