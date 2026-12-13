import {GatewayError} from './providers.js';
import {isOpsAdmin} from './ops-alerts.js';
import {attachmentLimits,makeAttachmentDraft,checkAttachmentRecord,issueAttachmentUpload,readPrivateAttachment,removeExpiredAttachment} from './attachments.js';

const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const codes=new Set(['attachment_invalid','attachment_type','attachment_not_found','attachment_expired','attachment_limit','attachment_provider_disabled','attachment_upload_failed','attachment_not_ready','attachment_delete_failed']);
function fail(code,status=400){throw new GatewayError(code,status)}
function read(r){if(r.error){const c=r.error.message;fail(codes.has(c)?c:'database_error',codes.has(c)?400:503)}return r.data}
function single(r){return Array.isArray(r)?(r.length===1?r[0]:null):r}
function safeError(e){if(e instanceof GatewayError)throw e;fail(codes.has(e?.code)?e.code:'attachment_failed',codes.has(e?.code)?400:503)}
export async function authorizeAttachmentPilot(a,user,{env=process.env}={}){
 // Independent rollout gates; no change to ai_modes, credits or paid provider settings.
 if(env.ATTACHMENTS_CANARY_ENABLED!=='true'||env.ATTACHMENTS_CLEANUP_ENABLED!=='true')fail('attachment_provider_disabled',503);
 const p=read(await a.from('profiles').select('telegram_id').eq('id',user).single());
 if(!isOpsAdmin(Number(p?.telegram_id),env))fail('unauthorized',403);
 const s=read(await a.rpc('stage21_status',{p_user:user}));
 const work=s?.modes?.find(x=>x.mode==='work');
 if(!work?.enabled||work.free_preview!==false||work.provider!=='openai'||!work.model||!env.OPENAI_API_KEY)fail('attachment_provider_disabled',503);
 return attachmentLimits(s.pro===true);
}
export async function reserveUpload(a,user,body,{env=process.env,clock=Date.now,authorize=authorizeAttachmentPilot}={}){
 try{
  const limits=await authorize(a,user,{env});
  if(body?.consent!==true)fail('attachment_consent_required',400);
  const draft=makeAttachmentDraft(user,body,{clock});
  const row=single(read(await a.rpc('attachment_reserve_v1',{p_user:user,p_id:draft.id,p_path:draft.object_path,p_name:draft.original_name,p_mime:draft.mime_type,p_size:draft.declared_size,p_count:limits.count})));
  checkAttachmentRecord(row,user,{clock});
  // Never release the reserved record after an ambiguous signing failure: token may have been issued.
  return await issueAttachmentUpload(a.storage,row,user,{clock});
 }catch(e){safeError(e)}
}
export async function confirmUpload(a,user,id,{env=process.env,clock=Date.now,authorize=authorizeAttachmentPilot}={}){
 try{
  await authorize(a,user,{env});
  if(!uuid(id))fail('attachment_invalid');
  const row=read(await a.from('user_attachments').select('*').eq('user_id',user).eq('id',id).maybeSingle());
  const meta=checkAttachmentRecord(row,user,{clock});
  if(row.state==='ready')return {id:meta.id,state:'ready',name:meta.name,mime:meta.mime,bytes:meta.size};
  if(row.state!=='pending')fail('attachment_not_ready');
  // Download and preliminary signature/size check before transitioning to ready.
  // No provider calls, full decoding and malware safety gates are still required.
  await readPrivateAttachment(a.storage,{...row,state:'ready'},user,{clock});
  if(read(await a.rpc('attachment_confirm_v1',{p_user:user,p_id:id}))!==true)fail('attachment_not_ready',409);
  return {id:meta.id,state:'ready',name:meta.name,mime:meta.mime,bytes:meta.size};
 }catch(e){safeError(e)}
}
export async function cleanupAttachments(a,{env=process.env,clock=Date.now}={}){
 if(env.ATTACHMENTS_CLEANUP_ENABLED!=='true')return {state:'disabled',removed:0,failed:0};
 const rows=read(await a.rpc('attachment_cleanup_claim_v1'))||[];
 if(!Array.isArray(rows)||rows.length>5)fail('database_error',503);
 let removed=0,failed=0;
 for(const row of rows){
  try{
   await removeExpiredAttachment(a.storage,row,row.user_id,{clock});
   // Delete manifest only after Storage deletion; use claim timestamp as a compare-and-set.
   const result=await a.from('user_attachments').delete().eq('id',row.id).eq('user_id',row.user_id).eq('state','deleting').eq('cleanup_retry_at',row.cleanup_retry_at).select('id');
   const deleted=read(result);if(!Array.isArray(deleted)||deleted.length!==1)throw Error('cleanup_claim_lost');
   removed++;
  }catch{failed++} // No sensitive filename/path or token in logs. Claim becomes retryable in five minutes.
 }
 return {state:'processed',removed,failed};
}
