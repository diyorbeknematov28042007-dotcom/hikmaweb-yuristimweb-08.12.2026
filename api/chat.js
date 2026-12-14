import {observeRequest,observeStreamError,observeGatewayError,observeAttachmentClientError} from '../server/telemetry.js';
import {randomUUID} from 'node:crypto';
import {db,containsPreviewPrivateData,botAuthorized,getProfile,status,bootstrap,history,limit,runGeneration,botThread,clearBotThread,claimBotUpdate} from '../server/gateway.js';
import {linkedTelegramAccount} from '../server/telegram-account.js';
import {drainBotJob} from '../server/bot-jobs.js';
import {drainWorkspaceJob} from '../server/workspace-jobs.js';
import {sessionId} from '../server/session-security.js';
import {drainOpsAlert,isOpsAdmin} from '../server/ops-alerts.js';
import {GatewayError} from '../server/providers.js';
import {notifyCancellation} from '../server/cancellation.js';
import {PREVIEW_NOTICE_VERSION,previewNoticeAcknowledged,requirePreviewNotice} from '../server/preview-notice.js';
import {authorizeAttachmentPilot,reserveUpload,confirmUpload,cleanupAttachments} from '../server/attachment-service.js';
import {visionConfigured} from '../server/image-analysis.js';
import {authorizeLive,issueLiveToken,liveRequestBody,updateLiveSession,liveNoticeStatus,writeLiveNotice,liveRelayConfig,LIVE_CONSENT} from '../server/live-voice.js';
import {liveCreditQuote,issueLiveCreditGrant,liveRelayAuthorized,handleLiveRelay,updateMeteredLive} from '../server/live-credits.js';
export const config={maxDuration:180};
const send=(res,e)=>{if(!res.destroyed&&!res.writableEnded)res.write('data: '+JSON.stringify(e)+'\n\n')};
export default async function handler(req,res){
 observeRequest(res,'chat',req.body?.action);
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const b=req.body||{},action=b.action;
 const bot=['bot_message','bot_new','bot_status','bot_logins','bot_enqueue','bot_jobs','bot_cancel','bot_notice_status','bot_notice_ack','bot_notice_revoke'].includes(action);
 const a=db();
 try{
  if(['live_relay_claim','live_relay_turn','live_relay_finish'].includes(action)){
   if(!liveRelayAuthorized(req))throw new GatewayError('unauthorized',403);
   if(action==='live_relay_claim'&&!liveRelayConfig())throw new GatewayError('live_unavailable',503);
   return res.json(await handleLiveRelay(a,b));
  }
  if(action==='ops_check'){
   if(!botAuthorized(req))throw new GatewayError('unauthorized',403);
   if(!isOpsAdmin(b.telegram_id))throw new GatewayError('unauthorized',403);
   const q=await a.from('ops_incidents').select('code,active,affected_count,checked_at').order('code');
   const bot=await a.from('bot_queue_config').select('enabled,canary_enabled,last_poll_at').single();
   if(q.error||bot.error)throw new GatewayError('database_error',503);
   const checked=q.data.map(x=>Date.parse(x.checked_at)).filter(Number.isFinite);
   return res.json({active:q.data.filter(x=>x.active).length,checked_at:checked.length?new Date(Math.min(...checked)).toISOString():null,queue_enabled:bot.data.enabled,canary_enabled:bot.data.canary_enabled,consumer_recent:Date.now()-Date.parse(bot.data.last_poll_at)<180000});
  }
  if(action==='ops_alert_drain'){
   if(!botAuthorized(req))throw new GatewayError('unauthorized',403);
   return res.json(await drainOpsAlert(a));
  }
  if(action==='workspace_drain'){
   if(!botAuthorized(req))throw new GatewayError('unauthorized',403);
   return res.json(await drainWorkspaceJob(a));
  }
  if(action==='bot_drain'){
   if(!botAuthorized(req))throw new GatewayError('unauthorized',403);
   return res.json(await drainBotJob(a));
  }
  if(action==='attachment_cleanup'){
   if(!botAuthorized(req))throw new GatewayError('unauthorized',403);
   return res.json(await cleanupAttachments(a));
  }
  const p=await getProfile(a,req,b,bot),user=p.id;
  if(['notice_status','notice_ack','notice_revoke','bot_notice_status','bot_notice_ack','bot_notice_revoke'].includes(action)){
   const op=action.replace(/^bot_/,'');
   await limit(a,user,op,op==='notice_status'?60:10);
   const version=PREVIEW_NOTICE_VERSION;
   if(op==='notice_ack'){
    if(b.version!==version||b.confirm!==true)throw new GatewayError('invalid_request',400);
    const q=await a.from('preview_notice_ack').upsert({user_id:user,notice_version:version},{onConflict:'user_id',ignoreDuplicates:true});
    if(q.error)throw new GatewayError('database_error',503);
   }else if(op==='notice_revoke'){
    if(b.confirm!==true)throw new GatewayError('invalid_request',400);
    const q=await a.from('preview_notice_ack').delete().eq('user_id',user);
    if(q.error)throw new GatewayError('database_error',503);
   }
   return res.json({version,acknowledged:await previewNoticeAcknowledged(a,user)});
  }
  if(action==='live_capability'){
   await limit(a,user,'live_capability',12);
   try{
    await authorizeLive(a,user);
    const [acknowledged,creditCap]=await Promise.all([liveNoticeStatus(a,user),liveRelayConfig()?liveCreditQuote(a):0]);
    return res.json({enabled:true,acknowledged,version:LIVE_CONSENT,credit_cap:creditCap});
   }catch{return res.json({enabled:false})}
  }
  if(action==='live_notice_ack'||action==='live_notice_revoke'){
   await limit(a,user,action,10);
   if(b.confirm!==true||b.version!==LIVE_CONSENT)throw new GatewayError('invalid_request',400);
   if(action==='live_notice_ack')await authorizeLive(a,user);
   const acknowledged=await writeLiveNotice(a,user,action==='live_notice_ack');
   return res.json({acknowledged,version:LIVE_CONSENT});
  }
  if(action==='live_token'){
   await limit(a,user,'live_token',30);
   if(!await liveNoticeStatus(a,user))throw new GatewayError('live_consent_required',403);
   const tokenBody=liveRequestBody(b);
   const metered=process.env.LIVE_VOICE_METERED_ENABLED==='true';
   const controller=new AbortController();
   const release=()=> (metered?updateMeteredLive:updateLiveSession)(a,user,tokenBody.session_id,'closed').catch(()=>{});
   res.once('close',()=>{if(!res.writableEnded){controller.abort();release()}});
   if(res.destroyed)controller.abort();
   try{
    if(controller.signal.aborted)throw new GatewayError('cancelled',499);
    return res.json(metered?await issueLiveCreditGrant(a,user,tokenBody):await issueLiveToken(a,user,tokenBody,{signal:controller.signal}));
   }
   finally{if(controller.signal.aborted)await release()}
  }
  if(action==='live_session'){
   await limit(a,user,'live_session',30);
   if(!['active','closed'].includes(b.state))throw new GatewayError('invalid_request');
   const update=process.env.LIVE_VOICE_METERED_ENABLED==='true'||b.metered===true?updateMeteredLive:updateLiveSession;
   return res.json({updated:await update(a,user,b.session_id,b.state)});
  }
  if(action==='attachment_diagnostic'){
   await limit(a,user,action,10);
   if(!observeAttachmentClientError({code:b.code,stage:b.stage,format:b.format,size_class:b.size_class,platform:b.platform}))throw new GatewayError('invalid_request');
   return res.json({ok:true});
  }
  if(action==='attachment_capability'){
   await limit(a,user,'attachment_capability',12);
   try{const limits=await authorizeAttachmentPilot(a,user);const q=await a.from('ai_modes').select('*').eq('mode','work').single();return res.json({upload_test:true,image_analysis:!q.error&&visionConfigured(q.data),limits})}
   catch{return res.json({upload_test:false})}
  }
  if(action==='attachment_reserve'||action==='attachment_confirm'){
   await limit(a,user,'attachment_upload',6);
   return res.json(action==='attachment_reserve'?await reserveUpload(a,user,b):await confirmUpload(a,user,b.attachment_id));
  }
  if(action==='bot_enqueue'){
   if(b.attachment_ids!==undefined||b.public_attachments!==undefined)throw new GatewayError('attachment_provider_disabled',403);
   await limit(a,user,'bot_enqueue',12);
   if(b.general_question!==true||!Number.isSafeInteger(b.update_id)||b.update_id<0||typeof b.text!=='string'||!b.text.trim()||b.text.length>12000||!['uz','ru','en'].includes(b.lang))throw new GatewayError('invalid_request');
   if(containsPreviewPrivateData(b.text))return res.json({state:'private'});
   await requirePreviewNotice(a,user,b.general_question);
   if(process.env.CHAT_CREDIT_BILLING_ENABLED==='true'){
    const cfg=await a.from('ai_modes').select('free_preview').eq('mode','chat').single();
    if(cfg.error)throw new GatewayError('database_error',503);
    if(!cfg.data.free_preview)return res.json({state:'credit_confirmation'});
   }
   const canary=b.canary===true;
   if(canary&&!isOpsAdmin(b.telegram_id))throw new GatewayError('unauthorized',403);
   const q=await a.rpc('stage59_enqueue',{p_user:user,p_telegram:b.telegram_id,p_update:b.update_id,p_question:b.text,p_lang:b.lang,p_canary:canary});
   if(q.error)throw new GatewayError('database_error',503);
   return res.json({state:q.data});
  }
  if(action==='bot_cancel'){
   await limit(a,user,'bot_cancel',15);
   const q=await a.rpc('stage515_bot_cancel',{p_user:user});
   if(q.error)throw new GatewayError('database_error',503);
   if(q.data?.cancelled&&q.data.request_id)notifyCancellation(user,q.data.request_id);
   return res.json({cancelled:q.data?.cancelled===true});
  }
  if(action==='bot_jobs'){
   await limit(a,user,'bot_jobs',15);
   const q=await a.from('bot_jobs').select('state,delivery,created_at,finished_at,cancel_requested,error_code').eq('user_id',user).order('created_at',{ascending:false}).limit(5);
   if(q.error)throw new GatewayError('database_error',503);
   return res.json({jobs:q.data});
  }
  if(action==='workspace_enqueue'){
   if(b.attachment_ids!==undefined||b.public_attachments!==undefined)throw new GatewayError('attachment_provider_disabled',403);
   const canary=b.canary===true;
   if(canary){
    const owner=await a.from('profiles').select('telegram_id').eq('id',user).single();
    if(owner.error)throw new GatewayError('database_error',503);
    if(!isOpsAdmin(Number(owner.data.telegram_id)))throw new GatewayError('unauthorized',403);
   }
   await limit(a,user,'workspace_enqueue',10);
   const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
   if(!uuid(b.request_id)||b.conversation_id!=null&&!uuid(b.conversation_id)||!['chat','work'].includes(b.mode)||!['web','mini'].includes(b.platform)||!['uz','ru','en'].includes(b.lang)||typeof b.text!=='string'||!b.text.trim()||b.text.length>(b.mode==='chat'?12000:100000)||b.regenerate===true)throw new GatewayError('invalid_request');
   const cfg=await a.from('ai_modes').select('enabled,free_preview,provider').eq('mode',b.mode).single();
   if(cfg.error)throw new GatewayError('database_error',503);
   if(!cfg.data.enabled)return res.json({state:'mode_unavailable'});
   if(b.mode==='chat'&&!cfg.data.free_preview)throw new GatewayError('credit_confirmation_required',409);
   if(cfg.data.free_preview)await requirePreviewNotice(a,user,b.general_question);
   if(cfg.data.free_preview&&containsPreviewPrivateData(b.text))throw new GatewayError('free_preview_private',400);
   const sid=sessionId(String(req.headers.authorization||'').slice(7));if(!sid)throw new GatewayError('session_expired',401);
   const q=await a.rpc('stage512_enqueue',{p_user:user,p_session:sid,p_id:b.request_id,p_thread:b.conversation_id??null,p_mode:b.mode,p_platform:b.platform,p_lang:b.lang,p_question:b.text,p_general:b.general_question===true,p_canary:canary});
   if(q.error)throw new GatewayError('database_error',503);
   return res.json({state:q.data});
  }
  if(action==='workspace_jobs'){
   await limit(a,user,'workspace_jobs',30);
   const q=await a.from('workspace_jobs').select('id,conversation_id,mode,platform,state,cancel_requested,created_at,started_at,finished_at,error_code,ai_conversations(archived_at,deleted_at)').eq('user_id',user).order('created_at',{ascending:false}).limit(20);
   const config=await a.from('workspace_queue_config').select('enabled,canary_enabled').single();
   if(q.error||config.error)throw new GatewayError('database_error',503);
   let canary=false;
   if(config.data.canary_enabled){const owner=await a.from('profiles').select('telegram_id').eq('id',user).single();if(owner.error)throw new GatewayError('database_error',503);canary=isOpsAdmin(Number(owner.data.telegram_id))}
   return res.json({jobs:q.data,enabled:config.data.enabled,canary});
  }
  if(action==='workspace_cancel'){
   await limit(a,user,'workspace_cancel',15);
   if(typeof b.request_id!=='string'||!/^[-0-9a-f]{36}$/i.test(b.request_id))throw new GatewayError('invalid_request');
   const q=await a.rpc('stage511_cancel',{p_user:user,p_id:b.request_id});
   if(q.error)throw new GatewayError('database_error',503);if(q.data)notifyCancellation(user,b.request_id);return res.json({cancelled:q.data});
  }
  if(action==='bootstrap')return res.json(await bootstrap(a,user));
  if(action==='status'||action==='bot_status')return res.json(await status(a,user));
  if(action==='login_history'||action==='bot_logins'){
   await limit(a,user,'login_history',15);
   const out=await a.from('login_events').select('method,platform,created_at,notification').eq('user_id',user).order('created_at',{ascending:false}).limit(20);
   if(out.error)throw new GatewayError('database_error',503);return res.json({events:out.data});
  }
  if(action==='deletion_status'){
   await limit(a,user,'deletion_status',10);
   const q=await a.rpc('stage58_deletion_preflight',{p_user:user});
   if(q.error)throw new GatewayError('database_error',503);
   return res.json(q.data);
  }
  if(action==='telegram_account'){
   await limit(a,user,'telegram_account',6);
   return res.json(await linkedTelegramAccount(a,user));
  }
  if(action==='profile_summary'){
   await limit(a,user,'profile_summary',30);
   const q=await a.rpc('stage4_profile',{p_user:user});
   if(q.error)throw new GatewayError('database_error',503);return res.json(q.data);
  }
  if(action==='profile_preferences'){
   await limit(a,user,'profile_preferences',20);
   const patch={};
   if(b.language!==undefined){if(!['uz','ru','en'].includes(b.language))throw new GatewayError('invalid_request',400);patch.preferred_language=b.language}
   if(b.theme!==undefined){if(!['light','dark','system'].includes(b.theme))throw new GatewayError('invalid_request',400);patch.preferred_theme=b.theme}
   if(b.display_name!==undefined){if(typeof b.display_name!=='string'||!b.display_name.trim()||b.display_name.trim().length>100)throw new GatewayError('invalid_request',400);patch.display_name=b.display_name.trim()}
   if(!Object.keys(patch).length)throw new GatewayError('invalid_request',400);
   const q=await a.from('profiles').update(patch).eq('id',user);if(q.error)throw new GatewayError('database_error',503);return res.json({ok:true});
  }
  if(action==='credit_history'){
   await limit(a,user,'credit_history',30);
   const offset=Number.isInteger(b.offset)?Math.max(0,Math.min(b.offset,10000)):0;
   if(b.kind!==undefined&&!['grant','reserve','charge','refund','expire'].includes(b.kind))throw new GatewayError('invalid_request',400);
   const read=live=>{
    let q=a.from('credit_events').select('id,kind,amount,balance_delta,created_at,request_id'+(live?',live_session_id':'')).eq('user_id',user);
    if(b.kind!==undefined)q=q.eq('kind',b.kind);
    return q.order('id',{ascending:false}).range(offset,offset+49);
   };
   let out=await read(true);
   if(out.error?.code==='42703')out=await read(false);
   if(out.error)throw new GatewayError('database_error',503);
   return res.json({events:out.data});
  }
  if(action==='usage_history'){
   await limit(a,user,'usage_history',30);
   const offset=Number.isInteger(b.offset)?Math.max(0,Math.min(b.offset,10000)):0;
   let q=a.from('ai_requests').select('id,mode,platform,status,charged,created_at,finished_at').eq('user_id',user);
   if(b.mode!==undefined){if(!['chat','work'].includes(b.mode))throw new GatewayError('invalid_request',400);q=q.eq('mode',b.mode)}
   const out=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+49);if(out.error)throw new GatewayError('database_error',503);return res.json({requests:out.data});
  }
  if(action==='list'){
   await limit(a,user,'list',60);
   const query=typeof b.query==='string'?b.query.trim().slice(0,120):'';const offset=Number.isInteger(b.offset)?Math.max(0,Math.min(b.offset,10000)):0;
   const q=await a.rpc('stage3_list',{p_user:user,p_query:query,p_archived:b.archived===true,p_offset:offset});
   if(q.error)throw new GatewayError('database_error',503);return res.json({conversations:q.data});
  }
  if(action==='conversation_mutate'){
   await limit(a,user,'conversation_mutate',30);
   if(typeof b.conversation_id!=='string'||!/^[-0-9a-f]{36}$/i.test(b.conversation_id)||!['rename','pin','unpin','archive','restore','delete'].includes(b.operation))throw new GatewayError('invalid_request');
   const q=await a.rpc('stage3_mutate',{p_user:user,p_thread:b.conversation_id,p_action:b.operation,p_title:typeof b.title==='string'?b.title:null});
   if(q.error){const code=['thread_not_found','request_in_progress','invalid_request'].includes(q.error.message)?q.error.message:'database_error';throw new GatewayError(code,code==='thread_not_found'?404:code==='request_in_progress'?409:code==='invalid_request'?400:503)}return res.json(q.data);
  }
  if(action==='campus_progress'||action==='campus_mark'){
   await limit(a,user,'campus',90);
   if(action==='campus_mark'){
    if(!Number.isInteger(b.question_id)||b.question_id<1||b.question_id>100||!['known','review'].includes(b.mark))throw new GatewayError('invalid_request');
    const q=await a.from('campus_progress').upsert({user_id:user,bank:'jpk-midterm-v1',question_id:b.question_id,mark:b.mark,updated_at:new Date().toISOString()},{onConflict:'user_id,bank,question_id'});
    if(q.error)throw new GatewayError('database_error',503);return res.json({ok:true});
   }
   const q=await a.from('campus_progress').select('question_id,mark').eq('user_id',user).eq('bank','jpk-midterm-v1');
   if(q.error)throw new GatewayError('database_error',503);return res.json({marks:q.data});
  }
  if(action==='history_before'){
   await limit(a,user,'history',60);
   if(typeof b.conversation_id!=='string'||!/^[-0-9a-f]{36}$/i.test(b.conversation_id)||typeof b.before_id!=='string'||!/^\d{1,18}$/.test(b.before_id)||b.before_id==='0')throw new GatewayError('invalid_request');
   const q=await a.rpc('stage54_history_before',{p_user:user,p_thread:b.conversation_id,p_before:b.before_id});
   if(q.error)throw new GatewayError(q.error.message==='thread_not_found'?'thread_not_found':'database_error',q.error.message==='thread_not_found'?404:503);
   return res.json(q.data);
  }
  if(action==='history'){await limit(a,user,'history',60);return res.json({messages:await history(a,user,b.conversation_id,b.after_id??null)})}
  if(action==='cancel'){
   await limit(a,user,'cancel',30);
   const q=await a.rpc('stage2_cancel',{p_user:user,p_request:b.request_id});
   if(q.error)throw new GatewayError('invalid_request');if(q.data)notifyCancellation(user,b.request_id);return res.json({cancelled:q.data});
  }
  if(action==='bot_new'){await limit(a,user,'new',20);const q=await a.from('bot_jobs').select('id').eq('user_id',user).in('state',['queued','running']).limit(1);if(q.error)throw new GatewayError('database_error',503);if(q.data?.length)throw new GatewayError('request_in_progress',409);await clearBotThread(a,user);return res.json({ok:true})}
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
  catch(e){if(started){observeStreamError(e.code);emit({type:'error',code:e.code||'failed'});if(!res.writableEnded)res.end()}else throw e}
 }catch(e){observeGatewayError(e.code);if(!res.headersSent)return res.status(e.status||503).json({code:e.code||'failed'});if(!res.writableEnded)res.end()}
}
