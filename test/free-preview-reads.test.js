import test from 'node:test';
import assert from 'node:assert/strict';
import {runGeneration} from '../server/gateway.js';
const thread='11111111-1111-4111-8111-111111111111';
const config={mode:'chat',provider:'gemini',model:'test-model',enabled:true,free_preview:true,max_input_tokens:12000,max_output_tokens:1024};
function fixture(last='General question'){
 const tables=[],calls=[];
 const a={rpc:async(name,args)=>{calls.push({name,args});if(name==='stage2_begin')return {error:{message:'invalid_request'}};return {data:true}},from(name){tables.push(name);const q={select:()=>q,eq:()=>q,is:()=>q,order:()=>q,limit:()=>q,single:async()=>({data:name==='ai_modes'?config:{enabled:true}}),maybeSingle:async()=>({data:name==='ai_conversations'?{id:thread}:last===null?null:{content:last}})};return q}};
 return {a,tables,calls};
}
async function run(f,b){const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='synthetic-no-network';try{return await runGeneration(f.a,'owner',{mode:'chat',conversation_id:thread,lang:'uz',text:'General question',general_question:true,...b},'web',()=>{})}finally{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old}}
test('free preview skips prior messages and legal source reads',async()=>{const f=fixture();await assert.rejects(()=>run(f,{}),e=>e.code==='invalid_request');assert.deepEqual(f.tables,['ai_modes','ai_capacity','ai_conversations']);assert.equal(f.calls.at(-1).args.p_reserve,0)});
test('free preview rejects private input before reading thread content',async()=>{const f=fixture();await assert.rejects(()=>run(f,{text:'name@example.com'}),e=>e.code==='free_preview_private');assert.deepEqual(f.tables,['ai_modes','ai_capacity']);assert.ok(!f.calls.some(x=>x.name==='stage2_begin'))});
test('free preview regeneration loads only last user message',async()=>{const f=fixture('Last general question');await assert.rejects(()=>run(f,{regenerate:true}),e=>e.code==='invalid_request');assert.deepEqual(f.tables,['ai_modes','ai_capacity','ai_conversations','ai_messages']);assert.equal(f.calls.at(-1).args.p_text,'Last general question')});
test('free preview regeneration checks last question for privacy',async()=>{const f=fixture('name@example.com');await assert.rejects(()=>run(f,{regenerate:true}),e=>e.code==='free_preview_private');assert.ok(!f.calls.some(x=>x.name==='stage2_begin'))});
