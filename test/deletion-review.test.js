import test from 'node:test';
import assert from 'node:assert/strict';
import {deletionReview} from '../server/deletion-review.js';
function fixture({quota=true,passwordOK=true,owner='owner',signOutOK=true}={}){
 const calls=[];const q={select:()=>q,eq:(k,v)=>{assert.equal(v,'owner');return q},single:async()=>({data:{username:'testuser1',onboarding_completed:true}})};
 const a={from:()=>q,rpc:async(name,args)=>{calls.push({name,args});return {data:name==='take_auth_rate_limit'?quota:{state:'requested',permanent_deletion_enabled:false}}}};
 const c={auth:{signInWithPassword:async()=>{calls.push({name:'verify'});return passwordOK?{data:{user:{id:owner},session:{}}}:{error:{status:400}}},signOut:async()=>{calls.push({name:'signout'});return {error:!signOutOK}}}};
 return {a,c,calls};
}
const user={id:'owner'},request={action:'deletion_request',confirm:true,current_password:'synthetic-test'};
test('request requires confirmation and verified current password',async()=>{for(const opts of [{passwordOK:false},{owner:'other'},{signOutOK:false},{quota:false}]){const f=fixture(opts);const result=await deletionReview(f.a,f.c,user,'sid',request);assert.notEqual(result.status,200);assert.ok(!f.calls.some(x=>x.name==='stage514_deletion_request'))}const f=fixture();assert.equal((await deletionReview(f.a,f.c,user,'sid',{...request,confirm:false})).status,400)});
test('verified request records authenticated owner only after temporary session logout',async()=>{const f=fixture();const result=await deletionReview(f.a,f.c,user,'sid',{...request,user_id:'other'});assert.equal(result.status,200);assert.deepEqual(f.calls.map(x=>x.name),['take_auth_rate_limit','verify','signout','stage514_deletion_request']);assert.deepEqual(f.calls.at(-1).args,{p_user:'owner',p_session:'sid',p_action:'request'});assert.equal(result.body.permanent_deletion_enabled,false)});
test('withdraw requires explicit confirmation; status does not reauthenticate',async()=>{const f=fixture();assert.equal((await deletionReview(f.a,f.c,user,'sid',{action:'deletion_withdraw'})).status,400);await deletionReview(f.a,f.c,user,'sid',{action:'deletion_review'});assert.deepEqual(f.calls.at(-1).args,{p_user:'owner',p_session:'sid',p_action:'status'});assert.ok(!f.calls.some(x=>x.name==='verify'))});
