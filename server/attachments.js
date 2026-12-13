// Private user attachments, never a legislation corpus. Pure validation + service-only storage helpers.
// No public HTTP endpoint or feature flag is enabled by this module.
import {randomUUID} from 'node:crypto';
export const ATTACHMENT_BUCKET='attachments';
export const MAX_ANALYSIS_BYTES=5*1024*1024; // Initial standard-upload pilot; larger/resumable files later.
export const SIGNED_UPLOAD_TTL_MS=2*60*60*1000;
export const ATTACHMENT_TTL_MS=3*60*60*1000; // Must outlive upload token (including abandoned uploads).
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const formats=Object.freeze({
 pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',
 docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'
});
const bad=code=>Object.assign(Error(code),{code});
function identifier(x){if(typeof x!=='string'||!UUID.test(x))throw bad('attachment_invalid');return x.toLowerCase()}
export function attachmentLimits(pro){return {count:pro===true?10:3,bytes:MAX_ANALYSIS_BYTES,totalBytes:MAX_ANALYSIS_BYTES}}
export function validateAttachmentMetadata(raw){
 if(!raw||typeof raw.name!=='string'||!Number.isSafeInteger(raw.size)||raw.size<1||raw.size>MAX_ANALYSIS_BYTES)throw bad('attachment_invalid');
 const name=raw.name.normalize('NFC').trim();
 if(!name||name.lastIndexOf('.')<=0||name.length>150||/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/u.test(name))throw bad('attachment_invalid');
 const ext=name.split('.').pop().toLowerCase(),mime=Object.hasOwn(formats,ext)?formats[ext]:null;
 if(!mime||typeof raw.type!=='string'||(raw.type!==''&&raw.type!==mime&&raw.type!=='application/octet-stream'))throw bad('attachment_type');
 return {name,ext:ext==='jpeg'?'jpg':ext,mime,size:raw.size};
}
export function attachmentPath(user,id,ext){
 if(!Object.hasOwn(formats,ext)||ext==='jpeg')throw bad('attachment_type');
 return identifier(user)+'/'+identifier(id)+'.'+ext;
}
export function makeAttachmentDraft(user,raw,{clock=Date.now,id=randomUUID()}={}){
 const file=validateAttachmentMetadata(raw),owner=identifier(user),aid=identifier(id),now=clock();
 if(!Number.isSafeInteger(now)||now<0)throw bad('attachment_invalid');
 return {id:aid,user_id:owner,object_path:attachmentPath(owner,aid,file.ext),original_name:file.name,mime_type:file.mime,declared_size:file.size,created_at:new Date(now).toISOString(),expires_at:new Date(now+ATTACHMENT_TTL_MS).toISOString(),state:'pending'};
}
// Ownership and paths must always be checked against a trusted service-side record, never a client-supplied URL/path.
export function checkAttachmentRecord(row,user,{clock=Date.now,allowExpired=false}={}){
 if(!row||identifier(row.user_id)!==identifier(user))throw bad('attachment_not_found');
 const meta=validateAttachmentMetadata({name:row.original_name,type:row.mime_type,size:row.declared_size});
 if(row.object_path!==attachmentPath(user,row.id,meta.ext))throw bad('attachment_not_found');
 const expires=Date.parse(row.expires_at),created=Date.parse(row.created_at);
 if(!Number.isFinite(created)||!Number.isFinite(expires)||expires-created!==ATTACHMENT_TTL_MS||(!allowExpired&&(created>clock()||expires<=clock())))throw bad('attachment_expired');
 if(!['pending','ready','consumed','deleting'].includes(row.state))throw bad('attachment_invalid');
 return {...meta,id:row.id,path:row.object_path};
}
export function validateAttachmentBatch(rows,user,pro,options){
 if(!Array.isArray(rows)||!rows.length||rows.length>attachmentLimits(pro).count)throw bad('attachment_limit');
 const files=rows.map(row=>checkAttachmentRecord(row,user,options));
 if(new Set(files.map(f=>f.id)).size!==files.length||files.reduce((sum,f)=>sum+f.size,0)>attachmentLimits(pro).totalBytes)throw bad('attachment_limit');
 return files;
}
export function sniffAttachment(bytes,mime){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_ANALYSIS_BYTES)return false;
 const match=(at,values)=>values.every((v,i)=>bytes[at+i]===v);
 if(mime==='application/pdf')return match(0,[37,80,68,70,45]);
 if(mime==='image/png')return match(0,[137,80,78,71,13,10,26,10]);
 if(mime==='image/jpeg')return match(0,[255,216,255]);
 if(mime==='image/webp')return match(0,[82,73,70,70])&&match(8,[87,69,66,80]);
 if(mime==='application/vnd.openxmlformats-officedocument.wordprocessingml.document')return match(0,[80,75,3,4]); // ZIP signature alone is not enough for DOCX validation; local parser remains required.
 if(mime==='text/plain'){try{const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return !text.includes('\0')&&Boolean(text.trim())}catch{return false}}
 return false;
}
// Only call after a transactional manifest reservation and authorization. Signed token lasts 2h, so cleanup is deferred until expiry.
export async function issueAttachmentUpload(storage,row,user,options){
 const meta=checkAttachmentRecord(row,user,options);
 if(row.state!=='pending'||Date.parse(row.expires_at)-(options?.clock?.()??Date.now())<SIGNED_UPLOAD_TTL_MS+5*60*1000)throw bad('attachment_expired');
 const result=await storage.from(ATTACHMENT_BUCKET).createSignedUploadUrl(meta.path,{upsert:false});
 if(result.error||typeof result.data?.token!=='string'||result.data.path!==meta.path)throw bad('attachment_upload_failed');
 return {id:meta.id,path:meta.path,token:result.data.token,mime:meta.mime,bytes:meta.size};
}
// Service-side only, immediately before processing. Recheck actual bytes; do not trust metadata alone.
// Signature checks are preliminary, not malware detection or full decoding.
export async function readPrivateAttachment(storage,row,user,options){
 const meta=checkAttachmentRecord(row,user,options);
 if(row.state!=='ready')throw bad('attachment_not_ready');
 const {data,error}=await storage.from(ATTACHMENT_BUCKET).download(meta.path);
 if(error||!data||data.size!==meta.size||data.size>MAX_ANALYSIS_BYTES)throw bad('attachment_invalid');
 const bytes=new Uint8Array(await data.arrayBuffer());
 if(bytes.length!==meta.size||!sniffAttachment(bytes,meta.mime))throw bad('attachment_type');
 return {id:meta.id,name:meta.name,mime:meta.mime,bytes};
}
// Use Storage API for object deletion, not SQL DELETE against storage.objects.
export async function removeExpiredAttachment(storage,row,user,{clock=Date.now}={}){
 const meta=checkAttachmentRecord(row,user,{clock,allowExpired:true});
 if(row.state!=='deleting'||Date.parse(row.expires_at)>clock())throw bad('attachment_not_expired');
 const {error}=await storage.from(ATTACHMENT_BUCKET).remove([meta.path]);
 if(error)throw bad('attachment_delete_failed');
 return true;
}
