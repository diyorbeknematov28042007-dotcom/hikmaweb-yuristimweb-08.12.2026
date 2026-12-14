import test from 'node:test';
import assert from 'node:assert/strict';
import {PUBLIC_TEXT_BYTES,selectedImageMime} from '../attachment-policy.js';
import {validatePublicAttachments} from '../server/public-attachments.js';
import {verifyGeminiPublicImageTokens} from '../server/providers.js';
import {issueLiveToken,updateLiveSession,liveRequestBody,LIVE_CONSENT,LIVE_MODEL} from '../server/live-voice.js';
import {requestLiveGrant} from '../live-voice.js';
const id='33333333-3333-4333-8333-333333333333',user='11111111-1111-4111-8111-111111111111';
const config={mode:'chat',provider:'gemini',model:'gemini-3.5-flash-lite',enabled:true,free_preview:true,max_input_tokens:12000};
const env={GEMINI_API_KEY:'synthetic',LIVE_VOICE_ENABLED:'true',LIVE_VOICE_FREE_TIER_VERIFIED:'true',GEMINI_LIVE_MODEL:LIVE_MODEL};
const body={session_id:id,lang:'uz',consent:LIVE_CONSENT};
test('iOS missing MIME accepts supported image extensions but conflicting and active image formats fail',()=>{
 for(const type of ['', 'application/octet-stream'])assert.equal(selectedImageMime({name:'photo.JPG',type}),'image/jpeg');
 assert.equal(selectedImageMime({name:'photo',type:'image/png'}),'image/png');
 for(const file of [{name:'photo.svg',type:'image/svg+xml'},{name:'photo.jpg',type:'image/png'},{name:'photo',type:''}])assert.throws(()=>selectedImageMime(file));
});
test('public UTF-8 limit accepts realistic text over 6 KB and rejects oversized multibyte material',()=>{
 const check=text=>validatePublicAttachments({mode:'chat',general_question:true,public_attachment_consent:true,public_attachments:[{kind:'text',text}]},'web',false,config,()=>false,env);
 assert.equal(check('Ochiq o‘quv materiali. '.repeat(500)).count,1);
 assert.throws(()=>check('я'.repeat(PUBLIC_TEXT_BYTES/2+1)),{code:'context_too_long'});
});
test('Gemini countTokens handles text-only material by actual tokens and fails closed on malformed or quota replies',async()=>{
 const messages=[{role:'user',content:'Ochiq o‘quv materiali. '.repeat(500)}];
 assert.equal(await verifyGeminiPublicImageTokens(config,messages,'system',[],undefined,async(_,o)=>{
  assert.deepEqual(JSON.parse(o.body).generateContentRequest.contents[0].parts,[{text:messages[0].content}]);return Response.json({totalTokens:3000});
 }),3000);
 for(const result of [null,{}, {totalTokens:-1}])await assert.rejects(verifyGeminiPublicImageTokens(config,messages,'s',[],undefined,async()=>Response.json(result)),{code:'attachment_token_check_failed'});
 await assert.rejects(verifyGeminiPublicImageTokens(config,messages,'s',[],undefined,async()=>new Response('{}',{status:429})),{code:'provider_rate'});
 await assert.rejects(verifyGeminiPublicImageTokens(config,messages,'s',[],undefined,async()=>Response.json({totalTokens:12000})),{code:'context_too_long'});
});
test('ambiguous Live HTTP retry requests one provider token and replays its cached grant',async()=>{
 let grant=null,providerCalls=0;
 const db={rpc:async(name,args)=>{
  if(name==='live_voice_admit_v1')return {data:grant?{state:'ready',grant}:{state:'admitted'}};
  if(name==='stage2_balance')return {data:2};
  if(name==='live_voice_ready_fixed_credit_v1'){grant=args.p_grant;return {data:'ready'}}
  throw Error('unexpected mutation');
 }};
 const opts={env,authorize:async()=>true,fetcher:async()=>{providerCalls++;return Response.json({name:'auth_tokens/synthetic-token-only'})}};
 const first=await issueLiveToken(db,user,body,opts),replay=await issueLiveToken(db,user,body,opts);
 assert.deepEqual(first,replay);assert.equal(providerCalls,1);assert.equal(first.session_id,id);assert.ok(!JSON.stringify(first).includes('synthetic"'));
});
test('failed provider token issuance releases its lease and preserves the distinct provider error',async()=>{
 const calls=[];const db={rpc:async(name,args)=>{calls.push({name,args});return {data:name==='live_voice_admit_v1'?{state:'admitted'}:name==='stage2_balance'?2:true}}};
 await assert.rejects(issueLiveToken(db,user,body,{env,authorize:async()=>true,fetcher:async()=>new Response('{}',{status:429})}),{code:'live_provider_limit'});
 assert.equal(calls.at(-1).name,'live_voice_update_v1');assert.equal(calls.at(-1).args.p_state,'failed');assert.equal(calls.at(-1).args.p_user,user);
});
test('Live with fewer than two credits releases its lease before contacting Google',async()=>{
 const calls=[];const db={rpc:async(name)=>{
  calls.push(name);
  return {data:name==='live_voice_admit_v1'?{state:'admitted'}:name==='stage2_balance'?1:true};
 }};
 await assert.rejects(issueLiveToken(db,user,body,{env,authorize:async()=>true,fetcher:()=>{throw Error('unexpected provider request')}}),{code:'insufficient_credits'});
 assert.deepEqual(calls,['live_voice_admit_v1','stage2_balance','live_voice_update_v1']);
});
test('Live pending, active, full and anti-abuse rejection never call Google',async()=>{
 for(const [state,code] of [['pending','live_pending'],['busy','live_in_progress'],['full','live_capacity'],['limited','live_attempt_limit']]){
  await assert.rejects(issueLiveToken({rpc:async()=>({data:{state}})},user,body,{env,authorize:async()=>true,fetcher:()=>{throw Error('unexpected provider request')}}),{code});
 }
 const db={rpc:async(_,args)=>{assert.equal(args.p_user,user);assert.equal(args.p_session,id);return {data:true}}};
 assert.equal(await updateLiveSession(db,user,id,'closed'),true);
 await assert.rejects(updateLiveSession(db,user,'not-a-uuid','closed'),{code:'invalid_request'});
});
test('browser retries only ambiguous transport/pending using the same Live request ID',async()=>{
 let n=0;const seen=[];const grant=await requestLiveGrant(async(action,b)=>{seen.push(b.session_id);if(n++===0)throw new TypeError('network lost');return {session_id:b.session_id}},body);
 assert.equal(grant.session_id,id);assert.deepEqual(seen,[id,id]);
 n=0;await assert.rejects(requestLiveGrant(async()=>{n++;throw Error('live_provider_limit')},body),{message:'live_provider_limit'});assert.equal(n,1);
});
test('closing during token admission releases the pending lease without contacting Google',async()=>{
 const controller=new AbortController(),calls=[];
 const db={rpc:async(name,args)=>{calls.push({name,args});if(name==='live_voice_admit_v1'){controller.abort();return {data:{state:'admitted'}}}return {data:true}}};
 await assert.rejects(issueLiveToken(db,user,body,{env,authorize:async()=>true,signal:controller.signal,fetcher:()=>{throw Error('unexpected provider call')}}),{code:'cancelled'});
 assert.equal(calls.at(-1).name,'live_voice_update_v1');assert.equal(calls.at(-1).args.p_state,'failed');
});

test('an already-open legacy client receives a server request ID without relaxing validation',()=>{
 const legacy={lang:'uz',consent:LIVE_CONSENT},normalized=liveRequestBody(legacy);
 assert.match(normalized.session_id,/^[0-9a-f-]{36}$/);assert.equal(legacy.session_id,undefined);
 assert.equal(liveRequestBody(body).session_id,id);
 for(const session_id of [null,'bad',0])assert.throws(()=>liveRequestBody({...legacy,session_id}),{code:'invalid_request'});
});
