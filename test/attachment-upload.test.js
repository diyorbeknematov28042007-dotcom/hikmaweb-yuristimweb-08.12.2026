import test from 'node:test';
import assert from 'node:assert/strict';
import {validateUploadFile,signedUploadTarget,uploadSignedFile,runAttachmentUpload} from '../attachment-upload.js';
const user='11111111-1111-4111-8111-111111111111',id='33333333-3333-4333-8333-333333333333';
const file={name:'sample.png',size:12,type:'image/png'},grant={id,path:user+'/'+id+'.png',token:'header.payload.signature',mime:'image/png',bytes:12};
test('signed destination is restricted to exact account path and trusted Storage origin',()=>{
 const url=new URL(signedUploadTarget(grant,user,file));assert.equal(url.origin,'https://okyacdxtzhlxhldgfbez.supabase.co');assert.equal(url.pathname,'/storage/v1/object/upload/sign/attachments/'+grant.path);assert.equal(url.searchParams.get('token'),grant.token);
 for(const g of [{...grant,path:'https://evil.test/a'},{...grant,path:'22222222-2222-4222-8222-222222222222/'+id+'.png'},{...grant,bytes:13},{...grant,mime:'text/html'},{...grant,token:'a&b=malicious'}])assert.throws(()=>signedUploadTarget(g,user,file));
 assert.throws(()=>validateUploadFile({...file,name:'a.svg'}));assert.throws(()=>validateUploadFile({...file,size:6*1024*1024}));
});
test('browser upload uses PUT, no credentials, reports progress and handles cancellation',async()=>{
 const events=[],headers={};const xhr={upload:{},status:200,open:(...args)=>events.push(args),setRequestHeader:(k,v)=>headers[k]=v,send(body){assert.equal(body,file);this.upload.onprogress({lengthComputable:true,loaded:6,total:12});this.onload()},abort(){this.onabort?.()}};
 const progress=[];await uploadSignedFile(grant,user,file,{xhrFactory:()=>xhr,onProgress:p=>progress.push(p)});
 assert.equal(events[0][0],'PUT');assert.equal(xhr.withCredentials,false);assert.equal(headers['x-upsert'],'false');assert.deepEqual(progress,[50,100]);
 const controller=new AbortController();const pending={...xhr,upload:{},send(){}};const promise=uploadSignedFile(grant,user,file,{xhrFactory:()=>pending,signal:controller.signal});controller.abort();await assert.rejects(promise,{code:'attachment_cancelled'});
});
test('reserve, upload and confirm occur in order; no provider call or persistent token',async()=>{
 const events=[];const result=await runAttachmentUpload({accountId:user,file,api:async(action,body)=>{events.push(action);if(action==='attachment_reserve'){assert.equal(body.consent,true);return grant}assert.deepEqual(body,{attachment_id:id});return {id,state:'ready',mime:'image/png',bytes:12}},transport:async()=>events.push('put')});
 assert.deepEqual(events,['attachment_reserve','put','attachment_confirm']);assert.deepEqual(result,{id,name:file.name,mime:'image/png',bytes:12});assert.equal(result.token,undefined);
 const controller=new AbortController(),calls=[];await assert.rejects(runAttachmentUpload({accountId:user,file,signal:controller.signal,api:async action=>{calls.push(action);controller.abort();return grant},transport:async()=>{throw Error('unexpected upload')}}),{code:'attachment_cancelled'});assert.deepEqual(calls,['attachment_reserve']);
});
