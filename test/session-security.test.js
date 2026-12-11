import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionId,sessionDeadline,verifiedSession,encryptMini,decryptMini,setMiniCookie,clearMiniCookie,recordLogin} from '../server/session-security.js';
const sid='00000000-0000-4000-8000-000000000001',uid='00000000-0000-4000-8000-000000000002';
const jwt='e30.'+Buffer.from(JSON.stringify({session_id:sid})).toString('base64url')+'.mock';
test('session lookup requires valid UUID and respects database deadline',async()=>{
 assert.equal(sessionId(jwt),sid);assert.equal(sessionId('bad'),null);
 const expires=new Date(Date.now()+60000).toISOString();
 const a={rpc:async(name,args)=>{assert.equal(name,'stage5_session_deadline');assert.deepEqual(args,{p_user:uid,p_session:sid});return {data:expires}}};
 assert.equal(await sessionDeadline(a,uid,jwt),Date.parse(expires));
 assert.equal(await sessionDeadline({rpc:async()=>({data:null})},uid,jwt),null);
 await assert.rejects(()=>sessionDeadline({rpc:async()=>({error:{}})},uid,jwt),e=>e.status===503);
});
test('verified session checks identity and expiry before issuing browser data',async()=>{
 const now=Date.now(),expires=new Date(now+60000).toISOString();
 const a={auth:{getUser:async()=>({data:{user:{id:uid}}})},rpc:async()=>({data:expires})};
 const s=await verifiedSession(a,{access_token:jwt,refresh_token:'mock',expires_at:Math.floor(now/1000)+20});
 assert.equal(s.user.id,uid);assert.equal(s.yuristim_expires_at,Math.floor(Date.parse(expires)/1000));
 await assert.rejects(()=>verifiedSession({...a,rpc:async()=>({data:null})},{access_token:jwt}),e=>e.status===401);
 await assert.rejects(()=>verifiedSession({...a,auth:{getUser:async()=>({error:{status:503}})}},{access_token:jwt}),e=>e.status===503);
});
test('Mini App cookie is encrypted, authenticated, time bounded and HttpOnly',()=>{
 const old=process.env.SUPABASE_SERVICE_ROLE_KEY;process.env.SUPABASE_SERVICE_ROLE_KEY='test-only-secret';
 try{
 const d={user:uid,telegram:123,access:jwt,refresh:'mock-refresh',expires:Math.floor(Date.now()/1000)+60,until:Math.floor(Date.now()/1000)+120};
 const c=encryptMini(d);assert.deepEqual(decryptMini(c),d);assert.ok(!c.includes(d.refresh));const b=Buffer.from(c,'base64url');b[15]^=1;assert.equal(decryptMini(b.toString('base64url')),null);assert.equal(decryptMini(encryptMini({...d,until:1})),null);
 let header;const res={setHeader:(name,value)=>{assert.equal(name,'Set-Cookie');header=value}};
 setMiniCookie(res,{user:{id:uid},access_token:jwt,refresh_token:'mock-refresh',expires_at:d.expires,yuristim_expires_at:d.until},123);
 assert.ok(header[0].includes('HttpOnly; Secure; SameSite=Lax'));assert.ok(header[0].startsWith('__Host-'));
 clearMiniCookie(res,true);assert.ok(header[0].endsWith('Max-Age=0'));assert.ok(header[1].includes('mini-out=1'));
 }finally{if(old===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=old}
});
test('resumed sessions do not produce duplicate login notices',async()=>{
 const a={from:table=>{assert.equal(table,'login_events');return {upsert:(row,options)=>{assert.equal(row.session_id,sid);assert.equal(options.ignoreDuplicates,true);return {select:async()=>({data:[]})}}}}};
 await recordLogin(a,{access_token:jwt,user:{id:uid}},'telegram_mini','mini');
});
