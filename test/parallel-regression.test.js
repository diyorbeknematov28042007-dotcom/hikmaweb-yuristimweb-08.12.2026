import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadCache} from '../workspace-cache.js';
import {admit} from '../server/capacity.js';
test('1000 simultaneous reads of one key coalesce into one fetch',async()=>{
 const cache=createReadCache();let calls=0;
 const values=await Promise.all(Array.from({length:1000},()=>cache.read('profile',async()=>{calls++;await new Promise(r=>setImmediate(r));return {balance:2000}})));
 assert.equal(calls,1);assert.equal(values.length,1000);values[0].balance=0;assert.equal(values[1].balance,2000);assert.equal(cache.peek('profile').balance,2000);
});
test('parallel independent account caches do not share private data',async()=>{
 const caches=Array.from({length:100},()=>createReadCache());let calls=0;
 const results=await Promise.all(caches.flatMap((c,i)=>Array.from({length:10},()=>c.read('profile',async()=>{calls++;return {account:i}}))));
 assert.equal(calls,100);for(let i=0;i<results.length;i++)assert.equal(results[i].account,Math.floor(i/10));
});
test('1000 concurrent admission callers fail closed when mocked capacity is full',async()=>{
 let calls=0;const db={rpc:async()=>{calls++;return {data:{state:'full'}}}};
 const outcomes=await Promise.allSettled(Array.from({length:1000},(_,i)=>admit(db,{user:'synthetic'+i,requestId:'test'+i,tokens:100,deadline:10000,now:()=>0})));
 assert.equal(calls,1000);assert.ok(outcomes.every(x=>x.status==='rejected'&&x.reason.code==='gateway_busy'));
});
