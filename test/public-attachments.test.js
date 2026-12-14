import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePublicAttachments,publicAttachmentEnabled,publicDocumentContext,publicAttachmentMarker} from '../server/public-attachments.js';
import {geminiContents,verifyGeminiPublicImageTokens} from '../server/providers.js';
import {containsPreviewPrivateData} from '../server/gateway.js';
import {readFileSync} from 'node:fs';
const config={mode:'chat',provider:'gemini',model:'gemini-3.5-flash-lite',enabled:true,free_preview:true,max_input_tokens:12000,max_output_tokens:1024};
const env={GEMINI_API_KEY:'test-only',PUBLIC_IMAGE_PREVIEW_ENABLED:'true'};
const body={mode:'chat',general_question:true,public_attachment_consent:true,public_attachments:[{kind:'text',text:'Public law material.'}]};
const check=(b=body,platform='web',durable=false,c=config,e=env)=>validatePublicAttachments(b,platform,durable,c,containsPreviewPrivateData,e);
test('public documents require explicit consent, strict limits, free Gemini configuration and synchronous client',()=>{
 assert.equal(publicAttachmentEnabled(config,env),true);
 assert.deepEqual(check(),{documents:['Public law material.'],images:[],count:1});
 for(const b of [{...body,public_attachment_consent:false},{...body,general_question:false},{...body,regenerate:true},{...body,attachment_ids:[]},{...body,public_attachments:[{kind:'text',text:'JSHSHIR'}]},{...body,public_attachments:[{kind:'text',text:'x'.repeat(90001)}]},{...body,public_attachments:Array(4).fill(body.public_attachments[0])}])assert.throws(()=>check(b));
 assert.throws(()=>check(body,'bot'));assert.throws(()=>check(body,'mini',true));assert.throws(()=>check(body,'web',false,{...config,mode:'work'}));
 assert.equal(publicDocumentContext('question',['public text']),'question\n\n[PUBLIC DOCUMENT 1]\npublic text\n[/PUBLIC DOCUMENT]');
 assert.ok(!publicAttachmentMarker(1).includes('public text'));
});
test('Gemini image preflight matches request parts and rejects oversized token usage',async()=>{
 const image={inlineData:{mimeType:'image/jpeg',data:'AA=='}},messages=[{role:'user',content:'Analyze'}];
 assert.deepEqual(geminiContents(messages,[image]),[{role:'user',parts:[{text:'Analyze'},image]}]);
 assert.equal(await verifyGeminiPublicImageTokens(config,messages,'p',[image],undefined,async(url,opts)=>{
  assert.match(url,/countTokens$/);assert.deepEqual(JSON.parse(opts.body).generateContentRequest.contents,geminiContents(messages,[image]));return Response.json({totalTokens:100});
 }),100);
 await assert.rejects(verifyGeminiPublicImageTokens(config,messages,'p',[image],undefined,async()=>Response.json({totalTokens:12000})),{code:'context_too_long'});
 assert.throws(()=>check({...body,public_attachments:[{kind:'image',data:'AA=='}]}));
 assert.throws(()=>check({...body,public_attachments:[{kind:'image',data:'AA=='}]},'web',false,config,{GEMINI_API_KEY:'test'}));
});
test('gateway keeps original public attachment content out of history and source retrieval; no retries or regenerate',()=>{
 const s=readFileSync(new URL('../server/gateway.js',import.meta.url),'utf8');
 assert.ok(s.includes('p_text:text,p_regenerate:regenerate'));
 assert.ok(s.includes('content:publicDocumentContext(text,publicFiles.documents)'));
 assert.ok(s.indexOf('retrieve({question:text')<s.indexOf('publicDocumentContext(text,publicFiles.documents)'));
 assert.ok(s.includes('(mediaIds.length||publicFiles.count)?{retry:false,delay:0}'));
 assert.ok(s.includes("text.includes('[YURISTIM_PUBLIC_ATTACHMENT:')"));
});
test('Gemini attachment token preflight distinguishes a network failure, cancellation and provider quota',async()=>{
 const args=[config,[{role:'user',content:'Public test'}],'test',[]];
 await assert.rejects(verifyGeminiPublicImageTokens(...args,undefined,async()=>{throw new TypeError('network')}),{code:'attachment_token_check_failed'});
 await assert.rejects(verifyGeminiPublicImageTokens(...args,AbortSignal.abort(),async()=>{throw new DOMException('cancelled','AbortError')}),{code:'cancelled'});
 await assert.rejects(verifyGeminiPublicImageTokens(...args,undefined,async()=>new Response('{}',{status:429})),{code:'provider_rate'});
});
