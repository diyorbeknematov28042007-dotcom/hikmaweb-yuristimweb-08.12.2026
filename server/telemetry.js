// Minimal request telemetry: no payloads, identifiers, IPs, headers, tokens or raw errors.
export function observeRequest(res,area,action,{clock=Date.now,logger=console,sample=Math.random}={}){
 const start=clock();let emitted=false;
 const safeArea=['auth','chat','telegram','bot'].includes(area)?area:'other';
 const allowed=new Set(['register','username_available','login','telegram_login','mini_resume','refresh','profile','name','link_mini','logout','change_password','active_sessions','revoke_sessions','recovery_status','recover_password','bootstrap','status','list','history','history_before','conversation_mutate','profile_summary','profile_preferences','credit_history','usage_history','login_history','campus_progress','campus_mark','generate','cancel','bot_message','bot_new','bot_status','bot_logins','bot_enqueue','bot_drain','bot_jobs','bot_cancel','ops_alert_drain','ops_check','deletion_status','deletion_review','deletion_request','deletion_withdraw','telegram_account','workspace_enqueue','workspace_jobs','workspace_cancel','workspace_drain','live_capability','live_token','live_session','live_notice_ack','live_notice_revoke','attachment_capability','attachment_reserve','attachment_confirm','attachment_cleanup','attachment_diagnostic']);
 const safeAction=allowed.has(action)?action:'unknown';
 function finish(aborted){
  if(emitted)return;emitted=true;
  const duration_ms=Math.max(0,clock()-start),status=Number(res.statusCode)||0;
  if(aborted||status>=500||duration_ms>=1500)logger.warn(JSON.stringify({event:'api_request',area:safeArea,action:safeAction,status,duration_ms,aborted}));
  else if(sample()<0.05)logger.info(JSON.stringify({event:'api_request',area:safeArea,action:safeAction,status,duration_ms,aborted:false}));
 }
 res.once('finish',()=>finish(false));res.once('close',()=>finish(!res.writableFinished));
}

const streamCodes=new Set(['budget_limit','budget_unavailable','failed','database_error','provider_rate','provider_unavailable','provider_billing','provider_credentials','provider_unconfigured','gateway_busy','gateway_daily_limit','capacity_unavailable','capacity_token_limit','capacity_unconfigured','cancelled','insufficient_credits','request_in_progress','context_too_long','invalid_request','session_expired','unauthorized','attachment_invalid','attachment_type','attachment_provider_disabled','attachment_token_check_failed','free_preview_private','free_preview_notice','live_unavailable','live_provider_limit','live_capacity','live_in_progress','live_attempt_limit']);
export function observeStreamError(code,logger=console){logger.warn(JSON.stringify({event:'ai_stream_error',area:'chat',code:streamCodes.has(code)?code:'other'}))}

export function observeGatewayError(code,logger=console){logger.warn(JSON.stringify({event:'gateway_error',area:'chat',code:streamCodes.has(code)?code:'other'}))}

// Allowlisted client diagnostics only. Never log names, bytes, text or raw exceptions.
export function observeAttachmentClientError(report,logger=console){
 if(!['fileError','attachment_type','attachment_source_limit','attachment_pixel_limit','attachment_decode','attachment_encode'].includes(report?.code)||!['source','prepare'].includes(report.stage)||!['image/jpeg','image/png','image/webp','image/heic','image/heif','unknown'].includes(report.format)||!['le5mb','le20mb','gt20mb','unknown'].includes(report.size_class)||!['web','mini'].includes(report.platform))return false;
 const {code,stage,format,size_class,platform}=report;logger.warn(JSON.stringify({event:'attachment_client_error',code,stage,format,size_class,platform}));return true;
}
