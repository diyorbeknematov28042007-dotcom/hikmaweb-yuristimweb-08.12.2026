import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAttachmentDraft,ATTACHMENT_TTL_MS} from '../server/attachments.js';
import {reserveUpload,confirmUpload,cleanupAttachments,authorizeAttachmentPilot} from '../server/attachment-service.js';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0]),start=Date.UTC(2026,11,13,8),clock=()=>start;
const draft=makeAttachmentDraft(owner,{name:'court.png',type:'image/png',size:png.length},{clock,id});
const authorize=async()=>({count:3});
test('canary fails closed before touching database when rollout flags are off',async()=>{
 const db={from(){throw Error('unexpected query')}};
 await assert.rejects(authorizeAttachmentPilot(db,owner,{env:{}}),{code:'attachment_provider_disabled'});
 await assert.rejects(authorizeAttachmentPilot(db,owner,{env:{ATTACHMENTS_CANARY_ENABLED:'true'}}),{code:'attachment_provider_disabled'});
 assert.deepEqual(await cleanupAttachments(db,{env:{}}),{state:'disabled',removed:0,failed:0});
});
test('upload reservation requires consent, reserves first, and returns only signed scope',async()=>{
 const events=[];
 const db={rpc:async(name,args)=>{events.push(name);assert.equal(name,'attachment_reserve_v1');assert.equal(args.p_user,owner);assert.equal(args.p_count,3);assert.equal(args.p_size,png.length);return {data:{...draft,id:args.p_id,object_path:args.p_path}}},storage:{from:()=>({createSignedUploadUrl:async(path,opts)=>{events.push('sign');assert.equal(opts.upsert,false);return {data:{path,token:'test-token'}}}})}};
 const body={name:'court.png',type:'image/png',size:png.length};
 await assert.rejects(reserveUpload(db,owner,body,{clock,authorize}),{code:'attachment_consent_required'});
 assert.deepEqual(events,[]);
 const result=await reserveUpload(db,owner,{...body,consent:true},{clock,authorize});
 assert.equal(result.token,'test-token');assert.equal(result.mime,'image/png');assert.deepEqual(events,['attachment_reserve_v1','sign']);
 assert.equal(result.path,owner+'/'+result.id+'.png');
});
test('confirmation scopes user/id, verifies actual bytes, then performs atomic ready transition',async()=>{
 const events=[];const db={from:()=>({select:()=>({eq:(key,value)=>{assert.equal(key,'user_id');assert.equal(value,owner);return {eq:(key,value)=>{assert.equal(key,'id');assert.equal(value,id);return {maybeSingle:async()=>({data:draft})}}}}})}),storage:{from:()=>({download:async path=>{events.push('download');assert.equal(path,draft.object_path);return {data:new Blob([png])}}})},rpc:async(name,args)=>{events.push(name);assert.deepEqual(args,{p_user:owner,p_id:id});return {data:true}}};
 const result=await confirmUpload(db,owner,id,{clock,authorize});assert.equal(result.state,'ready');assert.deepEqual(events,['download','attachment_confirm_v1']);
 db.storage.from=()=>({download:async()=>({data:new Blob([new Uint8Array(png.length)])})});
 await assert.rejects(confirmUpload(db,owner,id,{clock,authorize}),{code:'attachment_type'});
 assert.deepEqual(events,['download','attachment_confirm_v1']);
});
test('cleanup deletes Storage first and retains failed claims for retry',async()=>{
 const expired={...draft,state:'deleting',cleanup_retry_at:new Date(start+ATTACHMENT_TTL_MS+300000).toISOString()};let deleted=0;const events=[];
 const db={rpc:async name=>{assert.equal(name,'attachment_cleanup_claim_v1');return {data:[expired]}},storage:{from:()=>({remove:async paths=>{events.push('storage');assert.deepEqual(paths,[draft.object_path]);return {error:null}}})},from:()=>({delete:()=>{events.push('manifest');const q={eq:()=>q,select:async()=>{deleted++;return {data:[{id}]}}};return q}})};
 const options={env:{ATTACHMENTS_CLEANUP_ENABLED:'true'},clock:()=>start+ATTACHMENT_TTL_MS};
 assert.deepEqual(await cleanupAttachments(db,options),{state:'processed',removed:1,failed:0});assert.deepEqual(events,['storage','manifest']);assert.equal(deleted,1);
 db.storage.from=()=>({remove:async()=>({error:{message:'unavailable'}})});
 assert.deepEqual(await cleanupAttachments(db,options),{state:'processed',removed:0,failed:1});assert.equal(deleted,1);
});
