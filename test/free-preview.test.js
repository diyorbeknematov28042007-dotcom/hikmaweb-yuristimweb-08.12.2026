import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCost,reservation} from '../server/providers.js';
const c={provider:'gemini',mode:'chat',free_preview:true,max_input_tokens:12000,max_output_tokens:1024};
test('free Gemini preview tracks usage without deducting credits',()=>{
 assert.deepEqual(calculateCost(c,1000,100,20),{usd:0,credits:0});
 assert.equal(reservation(c,[{role:'user',content:'General legal question'}],'Legal information'),0);
});
test('free pricing cannot be used for OpenAI or Work',()=>{
 assert.throws(()=>calculateCost({...c,provider:'openai',mode:'work'},100,100),/pricing_unconfigured/);
 assert.throws(()=>calculateCost({...c,mode:'work'},100,100),/pricing_unconfigured/);
 assert.throws(()=>calculateCost({...c,free_preview:false},100,100),/pricing_unconfigured/);
});
