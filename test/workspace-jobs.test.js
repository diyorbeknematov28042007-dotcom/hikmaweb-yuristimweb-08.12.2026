import test from 'node:test';
import assert from 'node:assert/strict';
import {drainWorkspaceJob} from '../server/workspace-jobs.js';
const job={id:'job',user_id:'owner',session_id:'session',conversation_id:null,mode:'chat',platform:'mini',lang:'uz',question:'Synthetic general question',general_question:true};
function fixture(j=job,session='2026-12-12T12:00:00Z',request=null){
 const calls=[];const db={rpc:async(name,args)=>{calls.push({name,args});return {data:name==='stage511_claim'?j:name==='stage5_session_deadline'?session:true}},from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:request})};return q}};
 return {db,calls};
}
test('idle workspace consumer never calls provider',async()=>{const f=fixture(null);assert.deepEqual(await drainWorkspaceJob(f.db,{generate:()=>{throw Error('unexpected')}}),{state:'idle'});assert.equal(f.calls.length,1)});
test('workspace job preserves request identity, platform and owner',async()=>{const f=fixture();let count=0;const result=await drainWorkspaceJob(f.db,{generate:async(a,u,b,p,emit,signal,options)=>{assert.equal(options.durable,true);count++;assert.equal(u,'owner');assert.equal(p,'mini');assert.equal(b.request_id,'job');assert.equal(b.general_question,true);return {status:'completed',conversation_id:'thread'}}});assert.equal(count,1);assert.equal(result.state,'completed');assert.deepEqual(f.calls.at(-1).args,{p_id:'job',p_state:'completed',p_thread:'thread',p_code:null})});
test('revoked workspace session cancels before generation',async()=>{const f=fixture(job,null);const result=await drainWorkspaceJob(f.db,{generate:()=>{throw Error('unexpected')}});assert.equal(result.state,'cancelled');assert.equal(f.calls.at(-1).args.p_code,'session_expired')});
test('ambiguous execution with settled request reconciles without replay',async()=>{const f=fixture(job,'valid',{status:'completed',conversation_id:'thread'});let count=0;const result=await drainWorkspaceJob(f.db,{generate:async()=>{count++;throw Error('response lost')}});assert.equal(count,1);assert.equal(result.state,'completed');assert.equal(f.calls.at(-1).args.p_thread,'thread')});

test('cancelled claim never retries or reports success',async()=>{const f=fixture();const result=await drainWorkspaceJob(f.db,{generate:async()=>{throw Object.assign(Error('cancelled'),{code:'cancelled'})}});assert.equal(result.state,'cancelled');assert.equal(f.calls.at(-1).args.p_code,'cancelled')});

test('ambiguous workspace request still running is left for reconciliation without replay',async()=>{const f=fixture(job,'valid',{status:'running',conversation_id:'thread'});let calls=0;const result=await drainWorkspaceJob(f.db,{generate:async()=>{calls++;throw Error('lost response')}});assert.equal(calls,1);assert.equal(result.state,'pending_reconciliation');assert.ok(!f.calls.some(x=>x.name==='stage511_finish'))});
