import test from 'node:test';
import assert from 'node:assert/strict';
import {drainOpsAlert,alertText} from '../server/ops-alerts.js';
const incident={code:'provider_failures',opened_at:'2026-12-12T09:00:00Z',count:3,private:'should-not-send'};
const env={OPS_ADMIN_CHAT_ID:'123456',TELEGRAM_BOT_TOKEN:'synthetic-test-token'};
function fixture(value=incident){const calls=[];return {calls,a:{rpc:async(name,args)=>{calls.push({name,args});return {data:name==='stage57_claim_alert'?value:true}}}}}
test('unconfigured alerts do not claim or send',async()=>{const {a,calls}=fixture();assert.deepEqual(await drainOpsAlert(a,{env:{},fetcher:()=>{throw Error('unexpected')}}),{state:'unconfigured'});assert.equal(calls.length,0)});
test('alert uses fixed configured destination and aggregate fields only',async()=>{const {a,calls}=fixture();let n=0;const result=await drainOpsAlert(a,{env,fetcher:async(url,req)=>{n++;const body=JSON.parse(req.body);assert.equal(body.chat_id,123456);assert.ok(body.text.includes('3'));assert.ok(!body.text.includes(incident.private));return {ok:true,json:async()=>({ok:true})}}});assert.equal(n,1);assert.equal(result.state,'sent');assert.equal(calls.at(-1).args.p_state,'sent')});
test('ambiguous send is recorded and not retried',async()=>{const {a,calls}=fixture();let n=0;const result=await drainOpsAlert(a,{env,fetcher:async()=>{n++;throw Error('timeout')}});assert.equal(n,1);assert.equal(result.state,'unknown');assert.equal(calls.at(-1).args.p_state,'unknown')});
test('no incident means no Telegram request',async()=>{const {a}=fixture(null);assert.equal((await drainOpsAlert(a,{env,fetcher:()=>{throw Error('unexpected')}})).state,'idle')});
