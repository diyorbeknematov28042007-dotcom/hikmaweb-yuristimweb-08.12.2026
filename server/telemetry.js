// Minimal request telemetry: no payloads, identifiers, IPs, headers, tokens or raw errors.
export function observeRequest(res,area,action,{clock=Date.now,logger=console,sample=Math.random}={}){
 const start=clock();let emitted=false;
 const safeArea=['auth','chat','telegram','bot'].includes(area)?area:'other';
 const allowed=new Set(['register','username_available','login','telegram_login','mini_resume','refresh','profile','name','link_mini','logout','change_password','active_sessions','revoke_sessions','recovery_status','recover_password','bootstrap','status','list','history','conversation_mutate','profile_summary','profile_preferences','credit_history','usage_history','login_history','campus_progress','campus_mark','generate','cancel','bot_message','bot_new','bot_status','bot_logins']);
 const safeAction=allowed.has(action)?action:'unknown';
 function finish(aborted){
  if(emitted)return;emitted=true;
  const duration_ms=Math.max(0,clock()-start),status=Number(res.statusCode)||0;
  if(aborted||status>=500||duration_ms>=1500)logger.warn(JSON.stringify({event:'api_request',area:safeArea,action:safeAction,status,duration_ms,aborted}));
  else if(sample()<0.05)logger.info(JSON.stringify({event:'api_request',area:safeArea,action:safeAction,status,duration_ms,aborted:false}));
 }
 res.once('finish',()=>finish(false));res.once('close',()=>finish(!res.writableFinished));
}
