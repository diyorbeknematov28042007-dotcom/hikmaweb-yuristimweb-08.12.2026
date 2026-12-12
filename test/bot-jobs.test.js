import test from 'node:test';
import assert from 'node:assert/strict';
import {drainBotJob,chunks} from '../server/bot-jobs.js';
const j={id:'job',user_id:'u',telegram_id:123,lang:'uz',question:'synthetic'};
function fixture(job=j){
 const calls=[];
 const db={rpc:async(name,args)=>{calls.push({name,args});return {data:name==='stage56_claim'?job:true}},from:table=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:table==='profiles'?{telegram_id:123,onboarding_completed:true}:null})})})})};
 return {db,calls};
}
test('idle drain does not call provider or Telegram',async()=>{const {db}=fixture(null);assert.deepEqual(await drainBotJob(db,{generate:()=>{throw Error('unexpected')},deliver:()=>{throw Error('unexpected')}}),{state:'idle'})});
test('durable job uses fixed identity and settles once after delivery',async()=>{const {db,calls}=fixture();let n=0;const result=await drainBotJob(db,{generate:async(a,u,b,p)=>{assert.equal(b.request_id,j.id);assert.equal(b.general_question,true);assert.equal(p,'bot');n++;return {status:'completed',text:'answer'}},deliver:async(a,x,t)=>{assert.equal(t,'answer');return 'sent'}});assert.equal(n,1);assert.deepEqual(result,{state:'completed',delivery:'sent'});assert.equal(calls.at(-1).args.p_state,'completed')});
test('unknown delivery is not retried',async()=>{const {db,calls}=fixture();let n=0;await drainBotJob(db,{generate:async()=>({status:'completed',text:'answer'}),deliver:async()=>{n++;throw Error('ambiguous')}});assert.equal(n,1);assert.equal(calls.at(-1).args.p_delivery,'unknown')});
test('chunks preserve surrogate pairs and cap output',()=>{assert.deepEqual(chunks('ab😀cd',3,4),['ab','😀c','d']);assert.deepEqual(chunks('abcdef',2,2,'more'),['ab','cd','more'])});

import {containsPreviewPrivateData} from '../server/gateway.js';
test('preview queue rejects obvious private identifiers before persistence',()=>{assert.equal(containsPreviewPrivateData('Mehnat ta’tili qanday beriladi?'),false);assert.equal(containsPreviewPrivateData('passport AA1234567'),true);assert.equal(containsPreviewPrivateData('name@example.com'),true)});
