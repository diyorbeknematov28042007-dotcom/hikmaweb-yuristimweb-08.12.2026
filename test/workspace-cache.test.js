import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadCache} from '../workspace-cache.js';
test('workspace reads coalesce and expire',async()=>{let clock=0,n=0;const c=createReadCache({ttl:15,now:()=>clock});const get=async()=>++n;assert.deepEqual(await Promise.all([c.read('profile',get),c.read('profile',get)]),[1,1]);assert.equal(await c.read('profile',get),1);clock=16;assert.equal(await c.read('profile',get),2)});
test('invalidation does not let an old response repopulate private cache',async()=>{const c=createReadCache();let finish;const p=c.read('list',()=>new Promise(r=>finish=r));await Promise.resolve();c.invalidate();c.seed('list','new');finish('old');await assert.rejects(p,/stale_read/);assert.equal(c.peek('list'),'new');c.invalidate();assert.equal(c.peek('list'),undefined)});
test('cache is bounded and isolated per workspace',()=>{const a=createReadCache({max:2}),b=createReadCache();a.seed('one',1);a.seed('two',2);a.seed('three',3);assert.equal(a.peek('one'),undefined);assert.equal(a.peek('three'),3);assert.equal(b.peek('three'),undefined)});

test('UI mutations never modify shared cached snapshots',async()=>{const c=createReadCache();c.seed('history',{messages:[{id:1}]});const x=c.peek('history');x.messages.push({id:2});assert.equal(c.peek('history').messages.length,1);const a=await c.read('history',async()=>null);a.messages[0].id=99;assert.equal(c.peek('history').messages[0].id,1)});
