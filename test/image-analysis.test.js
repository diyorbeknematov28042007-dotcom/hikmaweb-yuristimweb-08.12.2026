import test from 'node:test';
import assert from 'node:assert/strict';
import {imageIds,visionConfigured,imageBudget,imageDimensions,claimImageMessage} from '../server/image-analysis.js';
import {makeAttachmentDraft} from '../server/attachments.js';
import {openAIInput,verifyOpenAIImageTokens,providerStream} from '../server/providers.js';
import {readFileSync} from 'node:fs';
const owner='11111111-1111-4111-8111-111111111111',id='33333333-3333-4333-8333-333333333333';
const config={mode:'work',provider:'openai',model:'test-vision',enabled:true,free_preview:false,max_input_tokens:12000,max_output_tokens:2048,input_usd_per_million:1,output_usd_per_million:2,usd_uzs:12000};
const env={ATTACHMENTS_ANALYSIS_ENABLED:'true',ATTACHMENTS_TOKEN_COUNT_APPROVED:'true',ATTACHMENTS_VISION_MODEL:config.model,OPENAI_API_KEY:'test-only'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXWQAAAAASUVORK5CYII=','base64');
const body={mode:'work',attachment_ids:[id],attachment_consent:true};
test('only consented synchronous Work images can reach provider',()=>{
 assert.deepEqual(imageIds({},'web'),[]);
 assert.deepEqual(imageIds(body,'mini'),[id]);
 for(const bad of [{...body,mode:'chat'},{...body,regenerate:true},{...body,attachment_consent:false},{...body,attachment_ids:[id,id]},{...body,attachment_ids:['https://evil.test/file']}])assert.throws(()=>imageIds(bad,'web'));
 assert.throws(()=>imageIds(body,'bot'));assert.throws(()=>imageIds(body,'web',true));
 assert.equal(visionConfigured(config,env),true);assert.equal(visionConfigured(config,{}),false);assert.equal(visionConfigured({...config,model:'other'},env),false);assert.equal(visionConfigured({...config,free_preview:true},env),false);
});
test('image budget reserves full approved input ceiling and output before submission',()=>{
 const b=imageBudget(config,[{role:'user',content:'Analyze'}],'prompt');assert.equal(b.tokens,14048);assert.ok(b.reserve>0);
 assert.throws(()=>imageBudget({...config,max_input_tokens:1},[{role:'user',content:'Analyze'}],'prompt'));
});
test('image headers enforce finite dimensions and reject invalid or huge PNG',()=>{
 assert.deepEqual(imageDimensions(png,'image/png'),{width:1,height:1});
 const huge=Buffer.from(png);huge.writeUInt32BE(100000,16);assert.throws(()=>imageDimensions(huge,'image/png'));
 assert.throws(()=>imageDimensions(png.subarray(0,24),'image/png'));assert.throws(()=>imageDimensions(png,'image/jpeg'));
});
test('claim uses owner and one-time state, returns native image message without external URLs',async()=>{
 const clock=()=>Date.UTC(2026,11,13,8);
 const row={...makeAttachmentDraft(owner,{name:'photo.png',type:'image/png',size:png.length},{clock,id}),state:'consumed'};
 const db={rpc:async(name,args)=>{assert.equal(name,'attachment_consume_images_v1');assert.deepEqual(args,{p_user:owner,p_ids:[id]});return {data:[row]}},storage:{from:()=>({download:async path=>{assert.equal(path,row.object_path);return {data:new Blob([png])}}})}};
 const message=await claimImageMessage(db,owner,[id],config,'Analyze',{env,clock,authorize:async()=>({count:3})});
 assert.equal(message.content[0].text,'Analyze');assert.equal(message.content[1].image_url,'data:image/png;base64,'+png.toString('base64'));
 assert.throws(()=>openAIInput([{role:'user',content:'wrong'}],message));
 assert.deepEqual(openAIInput([{role:'user',content:'Analyze'}],message),[message]);
 await assert.rejects(claimImageMessage(db,owner,[id],config,'Analyze',{env:{},clock,authorize:async()=>({count:3})}),{code:'attachment_provider_disabled'});
});
test('provider token preflight and stream share native image input and enforce input ceiling',async()=>{
 const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='test-only';
 try{
  const messages=[{role:'user',content:'Analyze'}],imageMessage={role:'user',content:[{type:'input_text',text:'Analyze'},{type:'input_image',detail:'high',image_url:'data:image/png;base64,'+png.toString('base64')}]};
  const inspect=(url,opts)=>{assert.deepEqual(JSON.parse(opts.body).input,[imageMessage]);assert.equal(opts.headers.Authorization,'Bearer test-only')};
  assert.equal(await verifyOpenAIImageTokens(config,messages,'p',imageMessage,undefined,async(url,opts)=>{inspect(url,opts);assert.match(url,/\/input_tokens$/);return Response.json({input_tokens:100})}),100);
  await assert.rejects(verifyOpenAIImageTokens(config,messages,'p',imageMessage,undefined,async()=>Response.json({input_tokens:12001})),{code:'context_too_long'});
  const result=[];for await(const e of providerStream(config,messages,'p',undefined,async(url,opts)=>{inspect(url,opts);assert.equal(JSON.parse(opts.body).store,false);return new Response('data: {"type":"response.output_text.delta","delta":"ok"}\n\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":100,"output_tokens":1}}}\n\n')},{imageMessage}))result.push(e);
  assert.deepEqual(result,[{type:'delta',text:'ok'},{type:'usage',input:100,output:1},{type:'terminal'}]);
 }finally{if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old}
});
test('gateway orders reserve, capacity, budget, image claim, preflight and generation',()=>{
 const s=readFileSync(new URL('../server/gateway.js',import.meta.url),'utf8');
 const a=s.indexOf("thread=check(await a.rpc(durable?"),b=s.indexOf('const attempt=await admit',a),c=s.indexOf('await authorizeBudget(a,user,requestId,attempt)',b),d=s.indexOf('imageMessage=await claimImageMessage',c),e=s.indexOf('await verifyOpenAIImageTokens',d),f=s.indexOf('for await(const event of providerStream',e);
 assert.ok(a>=0&&b>a&&c>b&&d>c&&e>d&&f>e);
 assert.match(s,/\(mediaIds.length\|\|publicFiles.count\)\?\{retry:false,delay:0\}/);
 assert.match(s,/attachment_reattach_required/);
});
