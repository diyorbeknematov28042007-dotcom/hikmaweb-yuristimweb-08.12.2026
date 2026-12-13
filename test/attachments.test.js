import test from 'node:test';
import assert from 'node:assert/strict';
import {attachmentLimits,validateAttachmentMetadata,attachmentPath,makeAttachmentDraft,checkAttachmentRecord,validateAttachmentBatch,sniffAttachment,issueAttachmentUpload,readPrivateAttachment,removeExpiredAttachment,MAX_ANALYSIS_BYTES,ATTACHMENT_TTL_MS} from '../server/attachments.js';
import {buildImageMessage} from '../server/multimodal-input.js';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const start=Date.UTC(2026,11,13,8),clock=()=>start;
const draft=(extra={})=>makeAttachmentDraft(owner,{name:'court.png',type:'image/png',size:png.length,...extra},{clock,id});
test('metadata checks name, size, mime, extensions, and creates private UUID path',()=>{
 assert.equal(attachmentLimits(false).count,3);assert.equal(attachmentLimits(true).count,10);
 const r=draft();assert.equal(r.object_path,owner+'/'+id+'.png');assert.equal(Date.parse(r.expires_at)-start,ATTACHMENT_TTL_MS);
 for(const x of [{name:'../court.png'},{name:'court.svg'},{name:'png'},{size:0},{size:MAX_ANALYSIS_BYTES+1},{type:'text/html'},{name:'court\u202egnp.png'}])assert.throws(()=>draft(x));
 assert.throws(()=>attachmentPath(owner,id,'../png'));
 assert.equal(validateAttachmentMetadata({name:'a.jpeg',type:'image/jpeg',size:12}).ext,'jpg');
});
test('owner scope and batch checks reject other accounts, altered paths, duplicates and expiry',()=>{
 const r=draft();assert.equal(checkAttachmentRecord(r,owner,{clock}).mime,'image/png');
 assert.throws(()=>checkAttachmentRecord(r,other,{clock}));
 assert.throws(()=>checkAttachmentRecord({...r,object_path:other+'/'+id+'.png'},owner,{clock}));
 assert.throws(()=>validateAttachmentBatch([r,r],owner,true,{clock}));
 assert.throws(()=>checkAttachmentRecord(r,owner,{clock:()=>start+ATTACHMENT_TTL_MS}));
});
test('signed upload uses exact path, non-upsert and sufficient expiry margin',async()=>{
 const r=draft();let calls=0;
 const storage={from(bucket){assert.equal(bucket,'attachments');return {async createSignedUploadUrl(path,opts){calls++;assert.equal(path,r.object_path);assert.deepEqual(opts,{upsert:false});return {data:{path,token:'test-token'}}}}}};
 const grant=await issueAttachmentUpload(storage,r,owner,{clock});assert.equal(grant.token,'test-token');assert.equal(calls,1);
 await assert.rejects(issueAttachmentUpload(storage,r,other,{clock}));
 await assert.rejects(issueAttachmentUpload(storage,r,owner,{clock:()=>start+60*60*1000}));
 assert.equal(calls,1);
});
test('download validates actual bytes and declared size, not just metadata',async()=>{
 const r={...draft(),state:'ready'};
 const storage=bytes=>({from:()=>({download:async()=>({data:new Blob([bytes])})})});
 assert.deepEqual((await readPrivateAttachment(storage(png),r,owner,{clock})).bytes,png);
 assert.equal(sniffAttachment(png,'image/jpeg'),false);
 await assert.rejects(readPrivateAttachment(storage(new Uint8Array(png.length)),r,owner,{clock}));
 await assert.rejects(readPrivateAttachment(storage(png.slice(0,8)),r,owner,{clock}));
 await assert.rejects(readPrivateAttachment(storage(png),draft(),owner,{clock}));
});
test('cleanup cannot remove active object or cross-user path',async()=>{
 const r={...draft(),state:'deleting'};let calls=0;const storage={from:()=>({remove:async(paths)=>{calls++;assert.deepEqual(paths,[r.object_path]);return {error:null}}})};
 await assert.rejects(removeExpiredAttachment(storage,r,owner,{clock}));
 await assert.rejects(removeExpiredAttachment(storage,r,other,{clock:()=>start+ATTACHMENT_TTL_MS}));
 assert.equal(await removeExpiredAttachment(storage,r,owner,{clock:()=>start+ATTACHMENT_TTL_MS}),true);assert.equal(calls,1);
});
test('image builder produces provider-native content and refuses free preview/private consent bypass',()=>{
 const files=[{mime:'image/png',bytes:png}],work={provider:'openai',mode:'work',free_preview:false},gemini={provider:'gemini',mode:'chat',free_preview:false};
 const openai=buildImageMessage(work,'Analyze',files,{approvedPaidModel:true});
 assert.equal(openai.content[1].type,'input_image');assert.match(openai.content[1].image_url,/^data:image\/png;base64,/);
 assert.throws(()=>buildImageMessage(work,'Analyze',files,{}));
 assert.throws(()=>buildImageMessage({...work,mode:'chat'},'Analyze',files,{approvedPaidModel:true}));
 assert.throws(()=>buildImageMessage({...gemini,free_preview:true},'Analyze',files,{approvedPaidModel:true,confirmedNonPrivate:true}));
 assert.throws(()=>buildImageMessage(gemini,'Analyze',files,{approvedPaidModel:true}));
 assert.equal(buildImageMessage(gemini,'Analyze',files,{approvedPaidModel:true,confirmedNonPrivate:true}).parts[1].inlineData.mimeType,'image/png');
});
