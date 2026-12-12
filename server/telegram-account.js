import {GatewayError} from './providers.js';

// The caller identity is obtained from authenticated getProfile, never from a client chat ID.
export async function linkedTelegramAccount(a,user,{env=process.env,fetcher=fetch}={}){
 const q=await a.from('profiles').select('telegram_id,telegram_linked_at').eq('id',user).single();
 if(q.error||!q.data)throw new GatewayError('database_error',503);
 const id=q.data.telegram_id==null?null:String(q.data.telegram_id);
 const base={telegram_id:id,telegram_linked_at:q.data.telegram_linked_at,telegram_username:null,checked_at:null};
 if(!id)return {...base,username_status:'unlinked'};
 if(!/^[1-9][0-9]{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||!env.TELEGRAM_BOT_TOKEN)return {...base,username_status:'unavailable'};
 try{
  const res=await fetcher('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/getChat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:Number(id)}),signal:AbortSignal.timeout(4000),cache:'no-store'});
  if(!res.ok)return {...base,username_status:'unavailable'};
  const d=await res.json(),chat=d.result;
  if(d.ok!==true||chat?.type!=='private'||String(chat.id)!==id)return {...base,username_status:'unavailable'};
  const name=chat.username;
  if(name!=null&&(typeof name!=='string'||! /^[A-Za-z0-9_]{1,32}$/.test(name)))return {...base,username_status:'unavailable'};
  return {...base,telegram_username:name||null,username_status:name?'verified':'not_set',checked_at:new Date().toISOString()};
 }catch{return {...base,username_status:'unavailable'}}
}
