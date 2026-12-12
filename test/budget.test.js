import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizeBudget} from '../server/gateway.js';
test('budget guard accepts only an explicit database permit',async()=>{
 const a={rpc:async(name,args)=>{assert.equal(name,'stage55_budget_permit');assert.deepEqual(args,{p_user:'u',p_request:'r',p_attempt:1});return {data:'allowed'}}};
 await authorizeBudget(a,'u','r',1);
 for(const value of ['invalid','duplicate',null])await assert.rejects(()=>authorizeBudget({rpc:async()=>({data:value})},'u','r',1),e=>e.code==='budget_unavailable');
 await assert.rejects(()=>authorizeBudget({rpc:async()=>({data:'limit'})},'u','r',1),e=>e.code==='budget_limit');
 await assert.rejects(()=>authorizeBudget({rpc:async()=>({error:{}})},'u','r',1),e=>e.code==='budget_unavailable');
});
