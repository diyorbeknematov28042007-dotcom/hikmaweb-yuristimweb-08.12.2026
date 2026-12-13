// Browser-only signed upload transport. No permanent credential or storage service key.
const origin='https://okyacdxtzhlxhldgfbez.supabase.co';
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const mimeByExt={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'};
export const PILOT_BYTES=5*1024*1024;
const err=code=>Object.assign(Error(code),{code});
export function validateUploadFile(file){
 if(!file||typeof file.name!=='string'||file.name.length>150||file.name.lastIndexOf('.')<=0||/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/u.test(file.name)||!Number.isSafeInteger(file.size)||file.size<1||file.size>PILOT_BYTES)throw err('attachment_invalid');
 const ext=file.name.split('.').pop().toLowerCase(),mime=Object.hasOwn(mimeByExt,ext)?mimeByExt[ext]:null;
 if(!mime||(file.type&&file.type!==mime&&file.type!=='application/octet-stream'))throw err('attachment_type');
 return {name:file.name,size:file.size,type:mime,ext:ext==='jpeg'?'jpg':ext};
}
export function signedUploadTarget(grant,accountId,file){
 const meta=validateUploadFile(file);
 if(typeof accountId!=='string'||!new RegExp('^'+uuid+'$','i').test(accountId)||typeof grant?.id!=='string'||!new RegExp('^'+uuid+'$').test(grant.id)||grant.path!==accountId.toLowerCase()+'/'+grant.id+'.'+meta.ext||grant.mime!==meta.type||grant.bytes!==meta.size||typeof grant.token!=='string'||grant.token.length<20||grant.token.length>8192||!/^[\w.-]+$/.test(grant.token))throw err('attachment_invalid');
 const url=new URL('/storage/v1/object/upload/sign/attachments/'+grant.path,origin);url.searchParams.set('token',grant.token);return url.href;
}
export function uploadSignedFile(grant,accountId,file,{signal,onProgress=()=>{},xhrFactory=()=>new XMLHttpRequest()}={}){
 const url=signedUploadTarget(grant,accountId,file),meta=validateUploadFile(file);
 if(signal?.aborted)return Promise.reject(err('attachment_cancelled'));
 return new Promise((resolve,reject)=>{
  const xhr=xhrFactory();let done=false;
  const finish=(error)=>{if(done)return;done=true;signal?.removeEventListener('abort',abort);xhr.onload=xhr.onerror=xhr.onabort=xhr.ontimeout=null;xhr.upload.onprogress=null;if(error)reject(error);else{onProgress(100);resolve()}};
  const abort=()=>{try{xhr.abort()}finally{finish(err('attachment_cancelled'))}};
  try{
   xhr.open('PUT',url,true);xhr.timeout=120000; xhr.withCredentials=false;
   xhr.setRequestHeader('x-upsert','false');xhr.setRequestHeader('content-type',meta.type);xhr.setRequestHeader('cache-control','max-age=0');
   xhr.upload.onprogress=e=>{if(!done&&e.lengthComputable&&e.total>0)onProgress(Math.max(0,Math.min(99,Math.floor(e.loaded/e.total*100))))};
   xhr.onload=()=>finish(xhr.status>=200&&xhr.status<300?null:err('attachment_upload_failed'));
   xhr.onerror=xhr.ontimeout=()=>finish(err('attachment_upload_failed'));xhr.onabort=()=>finish(err('attachment_cancelled'));
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}
   xhr.send(file);
  }catch{finish(err('attachment_upload_failed'))}
 });
}
export async function runAttachmentUpload({api,accountId,file,signal,onProgress,transport=uploadSignedFile}){
 const meta=validateUploadFile(file);
 if(signal?.aborted)throw err('attachment_cancelled');
 const grant=await api('attachment_reserve',{name:meta.name,size:meta.size,type:meta.type,consent:true},signal);
 if(signal?.aborted)throw err('attachment_cancelled');
 // Do not persist grant token. The manifest remains until expiry on abort or ambiguous errors.
 signedUploadTarget(grant,accountId,file);
 await transport(grant,accountId,file,{signal,onProgress});
 if(signal?.aborted)throw err('attachment_cancelled');
 const result=await api('attachment_confirm',{attachment_id:grant.id},signal);
 if(result?.id!==grant.id||result.state!=='ready'||result.mime!==meta.type||result.bytes!==meta.size)throw err('attachment_not_ready');
 return {id:result.id,name:meta.name,mime:meta.type,bytes:meta.size};
}
