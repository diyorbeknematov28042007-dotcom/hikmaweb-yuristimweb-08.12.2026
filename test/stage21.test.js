import test from 'node:test';
import assert from 'node:assert/strict';
import {admit,admissionTokens,retryAfterMs,retryDecision,capacityError} from '../server/capacity.js';
import {watchCancellation,notifyCancellation} from '../server/cancellation.js';
import {providerStream} from '../server/providers.js';
test('admission respects shared capacity and retries on queue signal',async()=>{
 let clock=0,attempts=0;const events=[];
 const a={rpc:async(name,args)=>{assert.equal(name,'stage21_admit');assert.equal(args.p_tokens,100);return {data:++attempts===1?{state:'waiting',retry_ms:1500}:{state:'admitted',attempt:1}}}};
 const result=await admit(a,{user:'u',requestId:'r',tokens:100,deadline:25000,now:()=>clock,sleep:async ms=>{clock+=ms},random:()=>0,emit:e=>events.push(e)});
 assert.equal(result,1);assert.equal(clock,1500);assert.deepEqual(events,[{type:'queued'}]);
});
test('queue fails closed on unavailable database, full queue and expired deadline',async()=>{
 const base={user:'u',requestId:'r',tokens:100,deadline:25000,now:()=>0,sleep:async()=>{},random:()=>0};
 await assert.rejects(()=>admit({rpc:async()=>({error:{message:'test'}})},base),/capacity_unavailable/);
 await assert.rejects(()=>admit({rpc:async()=>({data:{state:'full'}})},base),/gateway_busy/);
 await assert.rejects(()=>admit({rpc:async()=>({data:{state:'waiting',retry_ms:3000}})},{...base,deadline:1000}),/gateway_busy/);
 assert.equal(capacityError('daily_limit').status,429);
});
test('retry only explicit throttling before any provider events, respecting Retry-After',()=>{
 const e={code:'provider_rate',retryable:true,retryAfterMs:5000};
 assert.deepEqual(retryDecision(e,1,false,10000,()=>0),{retry:true,delay:5000});
 assert.equal(retryDecision(e,1,true,10000).retry,false);
 assert.equal(retryDecision(e,3,false,10000).retry,false);
 assert.equal(retryDecision(e,1,false,3000).retry,false);
 assert.equal(retryDecision({...e,code:'provider_unavailable'},1,false,10000).retry,false);
 assert.equal(retryAfterMs('2.5'),2500);
 assert.equal(retryAfterMs('Thu, 01 Jan 1970 00:00:10 GMT',0),10000);
});
test('token admission estimate includes output allowance and rejects oversized context',()=>{
 const c={max_input_tokens:1000,max_output_tokens:100};
 assert.ok(admissionTokens(c,[{role:'user',content:'salom'}],'system')>100);
 assert.throws(()=>admissionTokens({...c,max_input_tokens:10},[],'system'),/context_too_long/);
});
test('local cancellation is owner scoped and removed after completion',()=>{
 let called=0;const end=watchCancellation({},'owner','id',()=>called++);
 try{notifyCancellation('other','id');assert.equal(called,0);notifyCancellation('owner','id');assert.equal(called,1)}finally{end()}
 notifyCancellation('owner','id');assert.equal(called,1);
});
test('HTTP 429 can retry but billing, 503, and credential failures cannot',async()=>{
 const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='test-key';
 try{
  for(const [status,payload,code,retryable] of [[429,{},'provider_rate',true],[429,{error:{code:'insufficient_quota'}},'provider_billing',false],[503,{},'provider_unavailable',false],[401,{},'provider_credentials',false]]){
   const run=async()=>{for await(const e of providerStream({provider:'openai',model:'test-model',max_output_tokens:128},[{role:'user',content:'test'}],'test',undefined,async()=>new Response(JSON.stringify(payload),{status,headers:{'Retry-After':'2'}}))){}};
   await assert.rejects(run,e=>e.code===code&&e.retryable===retryable&&e.retryAfterMs===2000);
  }
 }finally{if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old}
});
