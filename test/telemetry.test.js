import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {observeRequest,observeStreamError} from '../server/telemetry.js';
test('telemetry emits exactly one redacted slow/failure event',()=>{const res=new EventEmitter();res.statusCode=503;res.writableFinished=true;let time=0;const logs=[];observeRequest(res,'chat','private-secret-payload',{clock:()=>time,logger:{warn:x=>logs.push(JSON.parse(x)),info:x=>logs.push(JSON.parse(x))},sample:()=>1});time=2000;res.emit('finish');res.emit('close');assert.deepEqual(logs,[{event:'api_request',area:'chat',action:'unknown',status:503,duration_ms:2000,aborted:false}])});
test('successful fast requests are sampled, disconnected requests are retained',()=>{const res=new EventEmitter();res.statusCode=200;const logs=[];const logger={warn:x=>logs.push(JSON.parse(x)),info:x=>logs.push(JSON.parse(x))};observeRequest(res,'auth','login',{clock:()=>0,logger,sample:()=>1});res.emit('finish');assert.equal(logs.length,0);const disconnected=new EventEmitter();disconnected.statusCode=200;observeRequest(disconnected,'chat','generate',{clock:()=>0,logger,sample:()=>1});disconnected.emit('close');assert.equal(logs[0].aborted,true)});

test('stream errors use only approved codes',()=>{const logs=[];const logger={warn:x=>logs.push(JSON.parse(x))};observeStreamError('provider_rate',logger);observeStreamError('private message or token',logger);assert.deepEqual(logs.map(x=>x.code),['provider_rate','other'])});
