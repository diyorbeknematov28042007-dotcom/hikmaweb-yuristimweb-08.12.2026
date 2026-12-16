import test from 'node:test';
import assert from 'node:assert/strict';
import {liveEnabled,liveKey,liveTokenRequest,issueLiveToken,authorizeLive,LIVE_MODEL,LIVE_CONSENT,liveNoticeStatus,writeLiveNotice} from '../server/live-voice.js';
import {liveSocketUrl,pcmBase64,decodePCM,liveSetup,voiceLevel} from '../live-voice.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const session_id='33333333-3333-4333-8333-333333333333';
const voiceResults=state=>({live_voice_admit_v1:{state},stage2_balance:2,live_voice_ready_fixed_credit_v1:'ready'});
const leaseDb=(state='admitted')=>({rpc:async name=>({data:voiceResults(state)[name]??true})});
const now=Date.UTC(2026,11,13,9),clock=()=>now,env={LIVE_VOICE_ENABLED:'true',LIVE_VOICE_FREE_TIER_VERIFIED:'true',GEMINI_LIVE_MODEL:LIVE_MODEL,GEMINI_LIVE_API_KEY:'test-key'};
test('live pilot disabled by default, requires verified free project and fixed model',()=>{
 assert.equal(liveEnabled({}),false);assert.equal(liveEnabled(env),true);assert.equal(liveEnabled({...env,GEMINI_LIVE_MODEL:'other'}),false);assert.equal(liveEnabled({...env,LIVE_VOICE_FREE_TIER_VERIFIED:'false'}),false);
 const req=liveTokenRequest('uz',now);assert.equal(req.uses,1);assert.equal(Date.parse(req.expireTime)-now,120000);assert.equal(Date.parse(req.newSessionExpireTime)-now,45000);assert.equal(req.bidiGenerateContentSetup.model,'models/'+LIVE_MODEL);assert.deepEqual(req.bidiGenerateContentSetup.generationConfig.responseModalities,['AUDIO']);assert.throws(()=>liveTokenRequest('xx',now));
});
test('token issuance requires consent, global and account limits, never returns permanent key',async()=>{
 const calls=[];const a={rpc:async(name,args)=>{calls.push(args);return {data:voiceResults('admitted')[name]??true}}};const authorize=async()=>true;
 const fetcher=async(url,opts)=>{assert.match(url,/\/v1beta\/auth_tokens$/);assert.equal(opts.headers['x-goog-api-key'],'test-key');assert.equal(JSON.parse(opts.body).uses,1);return Response.json({name:'auth_tokens/testtoken123456'})};
 await assert.rejects(issueLiveToken(a,'u',{lang:'uz'},{env,clock,authorize,fetcher}),{code:'live_consent_required'});assert.equal(calls.length,0);
 const g=await issueLiveToken(a,'u',{lang:'uz',consent:LIVE_CONSENT,session_id},{env,clock,authorize,fetcher});
 assert.equal(calls.length,3);assert.equal(calls[0].p_user,'u');assert.equal(calls[0].p_session,session_id);assert.equal(calls[2].p_grant.session_id,session_id);assert.equal(g.token,'auth_tokens/testtoken123456');assert.ok(!JSON.stringify(g).includes('test-key'));
 assert.equal(new URL(liveSocketUrl(g,now)).searchParams.get('access_token'),g.token);assert.equal(liveSetup(g).setup.model,'models/'+LIVE_MODEL);assert.deepEqual(liveSetup(g).setup.generationConfig,{responseModalities:['AUDIO']});assert.deepEqual(liveSetup(g).setup,liveTokenRequest('uz',now).bidiGenerateContentSetup);assert.equal(Object.hasOwn(liveSetup(g).setup,'responseModalities'),false);
 await assert.rejects(issueLiveToken(leaseDb('limited'),'u',{lang:'uz',consent:LIVE_CONSENT,session_id},{env,clock,authorize,fetcher:()=>{throw Error('unexpected fetch')}}),{code:'live_attempt_limit'});
});
test('reject permanent or expired browser token; PCM roundtrip uses signed little endian',()=>{
 const grant={model:LIVE_MODEL,seconds:120,expires_at:new Date(now+120000).toISOString(),token:'auth_tokens/testtoken123456'};assert.throws(()=>liveSocketUrl({...grant,token:'AIzaPermanent'},now));assert.throws(()=>liveSocketUrl(grant,now+120000));
 const bytes=new ArrayBuffer(3200),d=new DataView(bytes);d.setInt16(0,-32768,true);d.setInt16(2,16384,true);const samples=decodePCM(pcmBase64(bytes));assert.equal(samples.length,1600);assert.equal(samples[0],-1);assert.equal(samples[1],.5);assert.throws(()=>decodePCM('a'));assert.throws(()=>pcmBase64(new ArrayBuffer(2)));
});
test('audio worklet downsampling emits 100 ms at 48 and 44.1 kHz',()=>{
 const code=readFileSync(new URL('../live-pcm-worklet.js',import.meta.url),'utf8');
 for(const rate of [48000,44100]){
  const sent=[];let Worklet;
  const context={sampleRate:rate,AudioWorkletProcessor:class{constructor(){this.port={postMessage:b=>sent.push(b)}}},registerProcessor:(name,klass)=>{assert.equal(name,'yuristim-pcm');Worklet=klass}};
  vm.runInNewContext(code,context);const w=new Worklet();const samples=new Float32Array(rate/10).fill(.5);
  w.process([[samples]],[[new Float32Array(128)]]);assert.equal(sent.length,0);
  w.port.onmessage({data:1});
  for(let i=0;i<samples.length;i+=128)w.process([[samples.slice(i,i+128)]],[[new Float32Array(128)]]);
  assert.equal(sent.length,1);assert.equal(sent[0].generation,1);assert.equal(sent[0].buffer.byteLength,3200);assert.equal(new DataView(sent[0].buffer).getInt16(0,true),16384);
  const half=rate/20;
  w.process([[samples.slice(0,half)]],[[new Float32Array(128)]]);
  w.port.onmessage({data:0});w.process([[samples]],[[new Float32Array(128)]]);assert.equal(sent.length,1);
  w.port.onmessage({data:2});
  w.process([[samples.slice(0,half)]],[[new Float32Array(128)]]);assert.equal(sent.length,1);
  w.process([[new Float32Array(half)]],[[new Float32Array(128)]]);assert.equal(sent.length,2);assert.equal(sent[1].generation,2);
  assert.equal(new DataView(sent[1].buffer).getInt16(3198,true),0);
 }
});

test('ordinary onboarded accounts qualify without an administrator role; incomplete or missing profiles do not',async()=>{
 const user='11111111-1111-4111-8111-111111111111';
 const db=data=>({from:table=>{assert.equal(table,'profiles');return {select:fields=>{assert.equal(fields,'id,onboarding_completed');return {eq:(key,value)=>{assert.equal(key,'id');assert.equal(value,user);return {maybeSingle:async()=>({data})}}}}}}});
 assert.equal(await authorizeLive(db({id:user,onboarding_completed:true}),user,{env}),true);
 await assert.rejects(authorizeLive(db({id:user,onboarding_completed:false}),user,{env}),{code:'unauthorized'});
 await assert.rejects(authorizeLive(db(null),user,{env}),{code:'unauthorized'});
 await assert.rejects(authorizeLive(db({id:user,onboarding_completed:true}),user,{env:{}}),{code:'live_unavailable'});
});

test('existing chat Gemini key works for Live token issuance without a second key',async()=>{
 const shared={...env,GEMINI_LIVE_API_KEY:undefined,GEMINI_API_KEY:'mock-shared-key'};
 assert.equal(liveKey(shared),'mock-shared-key');assert.equal(liveEnabled(shared),true);
 assert.equal(liveKey({...shared,GEMINI_LIVE_API_KEY:'mock-dedicated-key'}),'mock-dedicated-key');
 assert.equal(liveEnabled({...shared,LIVE_VOICE_FREE_TIER_VERIFIED:'false'}),false);
 assert.equal(liveEnabled({...shared,GEMINI_API_KEY:undefined}),false);
 const g=await issueLiveToken(leaseDb(),'u',{lang:'uz',consent:LIVE_CONSENT,session_id},{env:shared,clock,authorize:async()=>true,fetcher:async(url,opts)=>{assert.equal(opts.headers['x-goog-api-key'],'mock-shared-key');return Response.json({name:'auth_tokens/testtoken123456'})}});
 assert.ok(!JSON.stringify(g).includes('mock-shared-key'));
});

test('local voice animation level stays bounded and silent audio is zero',()=>{
 assert.equal(voiceLevel(new Float32Array(32)),0);
 assert.equal(voiceLevel(new Float32Array(32).fill(1)),1);
 assert.ok(Math.abs(voiceLevel(new Float32Array(32).fill(.1))-.3)<.000001);
 assert.equal(voiceLevel([NaN]),0);
});
test('live voice uses composer shortcut, shared logo, dedicated dialog and caption toggle',()=>{
 const ui=readFileSync(new URL('../chat-ui.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../chat.css',import.meta.url),'utf8');
 assert.ok(ui.includes("()=>mode==='chat'&&!recognition?openLiveVoice():voice()"));
 assert.ok(ui.includes("image.src='/logo.svg'"));
 assert.ok(ui.includes("transcript.hidden=!captionOn"));
 assert.ok(ui.includes("if(liveDialog.open)liveDialog.close()"));
 assert.ok(!ui.includes("attachmentAction('mic',liveLabels[lang].title"));
 assert.ok(css.includes('.chat-panel.live-owl-dialog'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
});

test('voice notice is versioned, per-account, revocable and fails closed on database errors',async()=>{
 const rows=new Map(),user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
 const a={from:table=>{assert.equal(table,'live_voice_notice_ack');return {
 select:fields=>{assert.equal(fields,'notice_version');return {eq:(col,id)=>{assert.equal(col,'user_id');return {maybeSingle:async()=>({data:rows.get(id)||null})}}}},
 upsert:async(row,options)=>{assert.equal(options.onConflict,'user_id');rows.set(row.user_id,row);return {error:null}},
 delete:()=>({eq:async(col,id)=>{assert.equal(col,'user_id');rows.delete(id);return {error:null}}})
 }}};
 assert.equal(await liveNoticeStatus(a,user),false);
 assert.equal(await writeLiveNotice(a,user,true),true);
 assert.equal(await liveNoticeStatus(a,other),false);
 assert.equal(await liveNoticeStatus(a,user),true);
 assert.equal(await writeLiveNotice(a,user,false),false);
 rows.set(user,{notice_version:'old'});assert.equal(await liveNoticeStatus(a,user),false);
 const bad={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({error:{message:'database error'}})})})})};
 await assert.rejects(liveNoticeStatus(bad,user),{code:'database_error'});
});
test('minimal voice UI preserves disclosure, direct gesture, caption controls and server-side consent gate',()=>{
 const ui=readFileSync(new URL('../chat-ui.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../chat.css',import.meta.url),'utf8');
 const api=readFileSync(new URL('../api/chat.js',import.meta.url),'utf8');
 assert.ok(ui.includes("else if(instant||navigator.userActivation?.isActive)begin(false)"));
 assert.ok(ui.includes("rawApi('live_notice_ack',{version:liveNoticeVersion,confirm:true})"));
 assert.ok(ui.includes("rawApi('live_notice_revoke'"));
 assert.ok(ui.includes("seconds.hidden=true"));
 assert.ok(ui.includes("bar.append(mute,cc,stop)"));
 assert.ok(ui.includes("details.href='/ommaviyofferta'"));
 assert.ok(!ui.includes("head.append(back,title,el('span','live-owl-header-space'))"));
 assert.ok(css.includes('172px'));
 assert.ok(css.includes('overflow:hidden;overscroll-behavior:none'));
 assert.ok(api.includes("if(!await liveNoticeStatus(a,user))throw new GatewayError('live_consent_required',403)"));
});

test('Google 429 is distinct from the local connection limit',async()=>{
 await assert.rejects(issueLiveToken(leaseDb(),'u',{lang:'uz',consent:LIVE_CONSENT,session_id},{env,clock,authorize:async()=>true,fetcher:async()=>new Response('{}',{status:429})}),{code:'live_provider_limit'});
});
