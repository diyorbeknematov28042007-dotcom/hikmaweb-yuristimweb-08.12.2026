import test from 'node:test';
import assert from 'node:assert/strict';
import {drainWorkStep,workStepInput,workSources} from '../server/work-pipeline-runner.js';
const config={mode:'work',provider:'openai',model:'synthetic',enabled:true,free_preview:false,input_usd_per_million:1,output_usd_per_million:1,cached_input_usd_per_million:0,usd_uzs:10000,max_input_tokens:12000,max_output_tokens:1024};
const job={run_id:'run',step_id:'step',user_id:'owner',session_id:'session',lease_token:'lease',ordinal:1,kind:'outline',question:'Synthetic question',previous:[],lang:'uz'};
function fixture({permit='allowed',beginError=null,cancel=false,settleError=false,claimedJob=job}={}){
 const calls=[];const a={rpc:async(name,args)=>{calls.push({name,args});if(name==='stage517_work_claim')return {data:claimedJob};if(name==='stage520_work_begin')return beginError?{error:{message:beginError}}:{data:'thread'};if(name==='stage55_budget_permit')return {data:permit};if(name==='stage520_work_settle')return settleError?{error:{message:'unknown'}}:{data:{status:args.p_status}};if(name==='stage5_session_deadline')return {data:'valid'};if(name==='stage517_work_finish')return {data:true};throw Error(name)},from:table=>{const q={select:()=>q,update:()=>q,eq:()=>q,single:async()=>({data:table==='ai_modes'?config:table==='ai_capacity'?{enabled:true}:{cancel_requested:cancel}}),then:resolve=>resolve({data:null})};return q}};
 const opts={env:{WORK_PIPELINE_EXECUTOR_ENABLED:'true',OPENAI_API_KEY:'synthetic'},admission:async()=>{calls.push({name:'admit'});return 1},report:async()=>{},releaseSlot:async()=>{},watch:()=>()=>{},stream:async function*(){calls.push({name:'stream'});yield {type:'delta',text:'Synthetic output'};yield {type:'usage',input:10,output:10};yield {type:'terminal'}}};
 return {a,opts,calls};
}
test('executor is disabled before any database or provider operation by default',async()=>{const f=fixture();assert.deepEqual(await drainWorkStep(f.a,{...f.opts,env:{}}),{state:'disabled'});assert.equal(f.calls.length,0)});
test('leased step requires reservation, shared capacity and budget before one provider call',async()=>{const f=fixture();assert.deepEqual(await drainWorkStep(f.a,f.opts),{state:'completed'});const n=f.calls.map(x=>x.name);assert.ok(n.indexOf('stage520_work_begin')<n.indexOf('admit'));assert.ok(n.indexOf('admit')<n.indexOf('stage55_budget_permit'));assert.ok(n.indexOf('stage55_budget_permit')<n.indexOf('stream'));assert.equal(n.filter(x=>x==='stream').length,1);const s=f.calls.find(x=>x.name==='stage520_work_settle').args;assert.equal(s.p_lease,'lease');assert.equal(s.p_text,'Synthetic output');assert.equal(s.p_actual,1)});
test('budget denial, stop and uncertain reservation never contact provider',async()=>{for(const f of [fixture({permit:'limit'}),fixture({cancel:true}),fixture({beginError:'network'}),fixture({beginError:'budget_limit'})]){await drainWorkStep(f.a,f.opts);assert.ok(!f.calls.some(x=>x.name==='stream'))}});
test('ambiguous settlement never retries provider or settlement',async()=>{const f=fixture({settleError:true});assert.deepEqual(await drainWorkStep(f.a,f.opts),{state:'pending_reconciliation'});assert.equal(f.calls.filter(x=>x.name==='stream').length,1);assert.equal(f.calls.filter(x=>x.name==='stage520_work_settle').length,1)});
test('input cap rejects oversized checkpoints, and prior sequence is validated',()=>{assert.throws(()=>workStepInput({...job,ordinal:2,previous:[]},config));assert.throws(()=>workStepInput({...job,question:'x'.repeat(20000)},config),e=>e.code==='context_too_long')});

test('invalid claimed input closes the lease without reserving credits or calling provider',async()=>{
 const f=fixture({claimedJob:{...job,question:'x'.repeat(20000)}});
 assert.deepEqual(await drainWorkStep(f.a,f.opts),{state:'failed'});
 const close=f.calls.find(x=>x.name==='stage517_work_finish');
 assert.equal(close.args.p_error,'context_too_long');
 assert.equal(close.args.p_lease,'lease');
 assert.ok(!f.calls.some(x=>['stage520_work_begin','stage520_work_settle','admit','stream'].includes(x.name)));
});
test('cancellation racing provider usage preserves known cost without committing output',async()=>{
 const f=fixture();let stop;
 const opts={...f.opts,watch:(_a,_u,_id,fn)=>{stop=fn;return ()=>{}},stream:async function*(){
  yield {type:'delta',text:'Synthetic output'};stop();yield {type:'usage',input:10,output:10};
 }};
 assert.deepEqual(await drainWorkStep(f.a,opts),{state:'cancelled'});
 const s=f.calls.find(x=>x.name==='stage520_work_settle').args;
 assert.equal(s.p_status,'cancelled');assert.equal(s.p_actual,1);assert.equal(s.p_input,10);assert.equal(s.p_output,10);assert.equal(s.p_text,null);
});
test('cancellation after final stream event prevents successful settlement',async()=>{
 const f=fixture();let stop;
 const opts={...f.opts,watch:(_a,_u,_id,fn)=>{stop=fn;return ()=>{}},stream:async function*(){
  yield {type:'delta',text:'Synthetic output'};yield {type:'usage',input:10,output:10};yield {type:'terminal'};stop();
 }};
 assert.deepEqual(await drainWorkStep(f.a,opts),{state:'cancelled'});
 const s=f.calls.find(x=>x.name==='stage520_work_settle').args;
 assert.equal(s.p_actual,1);assert.equal(s.p_text,null);
});

test('Work retrieves fresh approved document evidence only, without SQL registry',async()=>{
 const now=Date.parse('2026-12-12T00:00:00Z');
 const good={title:'Synthetic legal source',article:'1',official_url:'https://lex.uz/docs/1',excerpt:'Synthetic question',retrieved_at:'2026-12-11T23:59:00Z'};
 const rows=[good,{...good,official_url:'https://advice.uz/oz/document/2'},{...good,official_url:'https://yurxizmat.uz/oz/page/3'},{...good,official_url:'https://gov.uz/oz/adliya/news/view/4'},{...good,official_url:'https://example.com/docs/1'},{...good,official_url:'https://lex.uz.evil.test/docs/1'},{...good,official_url:'https://lex.uz/uz'},{...good,official_url:'https://lex.uz/docs/5',retrieved_at:'2026-01-01'},{...good,official_url:'https://lex.uz/docs/6',retrieved_at:'2027-01-01'}];
 const sources=await workSources(async({question})=>{assert.equal(question,'Synthetic question');return rows},'Synthetic question',()=>now);
 assert.equal(sources.length,4);assert.equal(sources[0].official_url,good.official_url);
 const {prompt,reserve}=workStepInput(job,config,sources);
 assert.ok(prompt.includes(good.official_url));assert.ok(!prompt.includes('example.com'));
 assert.ok(reserve>=workStepInput(job,config).reserve);
});
test('missing or failed live retrieval is not presented as verified evidence',async()=>{
 assert.deepEqual(await workSources(null,'Synthetic question'),[]);
 assert.deepEqual(await workSources(async()=>{throw Error('offline')},'Synthetic question'),[]);
 const f=fixture({claimedJob:{...job,kind:'finalize'}});
 assert.deepEqual(await drainWorkStep(f.a,f.opts),{state:'completed'});
 assert.equal(f.calls.find(x=>x.name==='stage520_work_settle').args.p_text,'Synthetic output');
 assert.match(workStepInput(job,config).prompt,/Explain the limitation once/);
});
