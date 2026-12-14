import test from 'node:test';
import assert from 'node:assert/strict';
import {runGeneration,formatStatus} from '../server/gateway.js';
import {calculateCost,chatCreditCap,geminiKey} from '../server/providers.js';
import {liveAudioFrame,liveTurnTokens,relayLive} from '../bot/live-relay.js';
import {issueLiveCreditGrant,liveRelayAuthorized} from '../server/live-credits.js';
import {liveSocketUrl} from '../live-voice.js';

const owner='11111111-1111-4111-8111-111111111111';
const id='22222222-2222-4222-8222-222222222222';
const pricing={mode:'chat',provider:'gemini',model:'gemini-3.5-flash-lite',enabled:true,free_preview:false,
 input_usd_per_million:1,cached_input_usd_per_million:.25,output_usd_per_million:2,usd_uzs:10000,max_input_tokens:12000,max_output_tokens:1024};

test('metered Muloqot reserves provider-counted input and settles from the final provider usage',async t=>{
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(options.headers['x-goog-api-key'],'synthetic-metered');
  if(url.includes('countTokens'))return Response.json({totalTokens:400});
  assert.ok(calls.some(x=>x.name==='stage55_budget_permit'));
  return new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text:'Synthetic answer'}]},finishReason:'STOP'}],
   usageMetadata:{promptTokenCount:390,cachedContentTokenCount:100,candidatesTokenCount:20,thoughtsTokenCount:5}})+'\n\n');
 });
 const env={CHAT_CREDIT_BILLING_ENABLED:'true',GEMINI_PAID_PROJECT_VERIFIED:'true',GEMINI_PAID_API_KEY:'synthetic-metered'};
 const original=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(original)){if(v===undefined)delete process.env[k];else process.env[k]=v}});
 const calls=[],events=[];
 const db={from(name){
  const q={select:()=>q,eq:()=>q,update:()=>q,async single(){return {data:name==='ai_modes'?pricing:{enabled:true}}},async maybeSingle(){assert.equal(name,'preview_notice_ack');return {data:{notice_version:'free_ai_notice_v2'}}}};
  return q;
 },async rpc(name,args){
  calls.push({name,args});
  const values={stage2_begin:id,stage21_admit:{state:'admitted',attempt:1},stage55_budget_permit:'allowed',stage2_finish:15,stage2_balance:1985};
  return {data:values[name]??true};
 }};
 const cap=chatCreditCap(pricing);
 const body={request_id:id,mode:'chat',lang:'uz',text:'General question',general_question:true,credit_cap:cap};
 assert.equal(formatStatus({balance:2000,pro:false,modes:[pricing]}).modes[0].credit_cap,cap);
 await assert.rejects(()=>runGeneration(db,owner,{...body,credit_cap:cap-1},'web',()=>{}),{code:'credit_confirmation_required'});
 await assert.rejects(()=>runGeneration(db,owner,body,'bot',()=>{}),{code:'credit_confirmation_required'});
 assert.equal(globalThis.fetch.mock.calls.length,0);
 const result=await runGeneration(db,owner,body,'mini',event=>events.push(event));
 assert.equal(calls.find(x=>x.name==='stage2_begin').args.p_reserve,calculateCost(pricing,656,1024).credits);
 const settled=calls.find(x=>x.name==='stage2_finish').args;
 assert.equal(settled.p_actual,calculateCost(pricing,390,25,100).credits);
 assert.equal(result.balance,1985);
 assert.equal(events.at(-1).type,'done');
 assert.equal(geminiKey(pricing,{GEMINI_API_KEY:'free'}),'');
});

test('Live acknowledges the approved cap and issues one relay ticket instead of a provider key',async()=>{
 const requests=[];
 const env={LIVE_VOICE_METERED_ENABLED:'true',LIVE_VOICE_RELAY_SECRET:'secret-for-test-only-'.repeat(2),LIVE_VOICE_RELAY_URL:'wss://relay.example/live/'};
 const db={rpc:async(name,body)=>{
  requests.push({name,body});
  return {data:name==='live_voice_admit_v1'?{state:'admitted'}:{state:'reserved',reserved:100,expires_at:new Date(Date.now()+120000).toISOString()}};
 }};
 const body={session_id:id,lang:'uz',consent:'public_voice_v1'};
 await assert.rejects(()=>issueLiveCreditGrant(db,owner,body,{env,authorize:async()=>true}),{code:'credit_confirmation_required'});
 assert.equal(requests.length,0);
 const grant=await issueLiveCreditGrant(db,owner,{...body,credit_cap:100},{env,authorize:async()=>true});
 assert.equal(grant.reserved,100);
 assert.match(grant.ticket,/^[\w-]{43}$/);
 assert.equal(grant.token,undefined);
 assert.equal(liveSocketUrl(grant),'wss://relay.example/live/'+id);
 assert.match(requests[1].body.p_hash,/^[a-f0-9]{64}$/);
 assert.equal(liveRelayAuthorized({headers:{}},env),false);
 assert.equal(liveRelayAuthorized({headers:{'x-live-relay-secret':env.LIVE_VOICE_RELAY_SECRET}},env),true);
});

test('Live only meters matching provider modality totals and only relays PCM frames from the browser',()=>{
 const details=(text,audio)=>[{modality:'TEXT',tokenCount:text},{modality:'AUDIO',tokenCount:audio}];
 const usage={promptTokenCount:30,promptTokensDetails:details(10,20),cachedContentTokenCount:6,cacheTokensDetails:details(2,4),responseTokenCount:9,responseTokensDetails:details(4,5),thoughtsTokenCount:2};
 assert.deepEqual(liveTurnTokens(usage),[8,16,2,4,6,5]);
 assert.equal(liveTurnTokens({...usage,cacheTokensDetails:undefined}),null);
 assert.equal(liveTurnTokens({...usage,responseTokenCount:10}),null);
 assert.equal(liveTurnTokens({...usage,toolUsePromptTokenCount:1}),null);
 assert.equal(liveAudioFrame(JSON.stringify({usageMetadata:usage})),null);
 assert.equal(liveAudioFrame(JSON.stringify({setup:{model:'different'}})),null);
 const frame={realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:Buffer.alloc(3200).toString('base64')}}};
 assert.deepEqual(liveAudioFrame(JSON.stringify(frame)),frame);
 assert.deepEqual(liveAudioFrame('{"realtimeInput":{"audioStreamEnd":true}}'),{realtimeInput:{audioStreamEnd:true}});
});

test('voice relay sends a verified turn to the ledger before closing the connection',async t=>{
 class Socket extends EventTarget{
  sent=[];
  accept(){}
  close(){}
  send(message){this.sent.push(JSON.parse(message))}
  incoming(message){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(message)}))}
 }
 const upstream=new Socket(),browser=new Socket(),relay=new Socket();
 globalThis.WebSocketPair=class {constructor(){return [browser,relay]}};
 t.after(()=>delete globalThis.WebSocketPair);
 const NativeResponse=Response,ledger=[],work=[];
 t.mock.method(globalThis,'Response',function(body,options){
  return options?.status===101?options:new NativeResponse(body,options);
 });
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.hostname==='generativelanguage.googleapis.com')return {webSocket:upstream};
  const body=JSON.parse(options.body);
  ledger.push(body);
  if(body.action==='live_relay_claim')return NativeResponse.json({state:'active',setup:{model:'models/gemini-3.8-live'},expires_at:new Date(Date.now()+10000).toISOString()});
  if(body.action==='live_relay_turn')return NativeResponse.json({state:'recorded',limit_reached:true});
  return NativeResponse.json({state:'settled'});
 });
 const res=await relayLive(new Request('https://relay.example/live/'+id,{headers:{
  Origin:'https://yuristimweb.hikmaweb.uz',Upgrade:'websocket','Sec-WebSocket-Protocol':'yuristim-live-v1,'+'a'.repeat(43)
 }}),{
  APP_URL:'https://yuristimweb.hikmaweb.uz',LIVE_VOICE_RELAY_SECRET:'x'.repeat(32),
  GEMINI_PAID_LIVE_PROJECT_VERIFIED:'true',GEMINI_PAID_LIVE_API_KEY:'synthetic'
 },{waitUntil:p=>work.push(p)});
 try{
  assert.equal(res.status,101);
  assert.equal(upstream.sent[0].setup.model,'models/gemini-3.8-live');
  upstream.incoming({setupComplete:{}});
  upstream.incoming({serverContent:{turnComplete:true},usageMetadata:{
   promptTokenCount:20,promptTokensDetails:[{modality:'AUDIO',tokenCount:20}],
   responseTokenCount:10,responseTokensDetails:[{modality:'AUDIO',tokenCount:10}]
  }});
  for(let i=0;i<20&&!work.length;i++)await new Promise(resolve=>setImmediate(resolve));
  await Promise.all(work);
  assert.deepEqual(ledger.map(x=>x.action),['live_relay_claim','live_relay_turn','live_relay_finish']);
  assert.deepEqual(ledger[1].tokens,[0,20,0,0,0,10]);
  assert.equal(relay.sent[1].usageMetadata,undefined);
 }finally{relay.dispatchEvent(new Event('close'));await Promise.all(work)}
});
