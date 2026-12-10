import {randomUUID} from 'node:crypto';
import {db,getProfile,status,history,limit,runGeneration,botThread,clearBotThread,claimBotUpdate} from '../server/gateway.js';
import {GatewayError} from '../server/providers.js';
import {notifyCancellation} from '../server/cancellation.js';
export const config={maxDuration:180};
const send=(res,e)=>{if(!res.destroyed&&!res.writableEnded)res.write('data: '+JSON.stringify(e)+'\n\n')};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const b=req.body||{},action=b.action;
 const bot=['bot_message','bot_new','bot_status'].includes(action);
 const a=db();
 try{
  const p=await getProfile(a,req,b,bot),user=p.id;
  if(action==='status'||action==='bot_status')return res.json(await status(a,user));
  if(action==='list'){
   await limit(a,user,'list',60);
   const q=await a.from('ai_conversations').select('id,title,updated_at').eq('user_id',user).order('updated_at',{ascending:false}).limit(100);
   if(q.error)throw new GatewayError('database_error',503);return res.json({conversations:q.data});
  }
  if(action==='history'){await limit(a,user,'history',60);return res.json({messages:await history(a,user,b.conversation_id,b.after_id??null)})}
  if(action==='cancel'){
   await limit(a,user,'cancel',30);
   const q=await a.rpc('stage2_cancel',{p_user:user,p_request:b.request_id});
   if(q.error)throw new GatewayError('invalid_request');if(q.data)notifyCancellation(user,b.request_id);return res.json({cancelled:q.data});
  }
  if(action==='bot_new'){await limit(a,user,'new',20);await clearBotThread(a,user);return res.json({ok:true})}
  if(action==='bot_message'){
   if(!await claimBotUpdate(a,user,b.update_id))return res.json({duplicate:true});
   const thread=await botThread(a,user);
   const output=await runGeneration(a,user,{...b,request_id:randomUUID(),conversation_id:thread,mode:'chat'},'bot',()=>{},undefined);
   return res.json(output);
  }
  if(action!=='generate')throw new GatewayError('invalid_request');
  const controller=new AbortController();
  res.on('close',()=>{if(!res.writableEnded)controller.abort()});
  let started=false;
  const emit=e=>{if(!started){started=true;res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('X-Accel-Buffering','no');res.flushHeaders?.()}send(res,e)};
  try{await runGeneration(a,user,b,b.platform==='mini'?'mini':'web',emit,controller.signal);if(!res.writableEnded)res.end()}
  catch(e){if(started){emit({type:'error',code:e.code||'failed'});if(!res.writableEnded)res.end()}else throw e}
 }catch(e){if(!res.headersSent)return res.status(e.status||503).json({code:e.code||'failed'});if(!res.writableEnded)res.end()}
}
