import test from 'node:test';
import assert from 'node:assert/strict';
import {adminConfigured,verifyAdminPassword,sameAdminOrigin,newAdminToken,adminTokenHash,adminCookie,adminQuery,readAdminCookie,ADMIN_COOKIE,ADMIN_HOST,ADMIN_ORIGIN,SESSION_SECONDS} from '../server/admin-security.js';
import {readFileSync} from 'node:fs';
const env={YURISTIM_ADMIN_PASSWORD:'test-only-high-entropy-example-not-a-real-password'};
test('admin is disabled by default and rejects short or incorrect passwords',()=>{
 assert.equal(adminConfigured({}),false);assert.equal(adminConfigured({YURISTIM_ADMIN_PASSWORD:'short'}),false);
 assert.equal(adminConfigured({YURISTIM_ADMIN_PASSWORD:'Ab1cDef'}),false);
 const eight={YURISTIM_ADMIN_PASSWORD:'T3stOnly'};
 assert.equal(adminConfigured(eight),true);
 assert.equal(verifyAdminPassword('T3stOnly',eight),true);
 assert.equal(verifyAdminPassword('t3stOnly',eight),false);
 assert.equal(verifyAdminPassword('bad',env),false);assert.equal(verifyAdminPassword(env.YURISTIM_ADMIN_PASSWORD,env),true);
});
test('admin session is random, protected, and invalidated by password rotation',()=>{
 const token=newAdminToken(),hash=adminTokenHash(token,env);
 assert.match(hash,/^[a-f0-9]{64}$/);assert.notEqual(token,newAdminToken());assert.notEqual(hash,adminTokenHash(token,{YURISTIM_ADMIN_PASSWORD:'a-different-long-test-only-password'}));
 assert.equal(adminTokenHash('bad',env),null);assert.equal(SESSION_SECONDS,86400);assert.match(adminCookie(token,SESSION_SECONDS),/HttpOnly; Secure; SameSite=Strict; Max-Age=86400/);
 assert.equal(readAdminCookie({headers:{cookie:'x=1; '+ADMIN_COOKIE+'='+token}}),token);
 assert.equal(readAdminCookie({headers:{cookie:ADMIN_COOKIE+'=a; '+ADMIN_COOKIE+'=b'}}),null);
});
test('strict canonical origin and bounded admin pagination',()=>{
 assert.equal(sameAdminOrigin({headers:{host:ADMIN_HOST,origin:ADMIN_ORIGIN}}),true);
 assert.equal(sameAdminOrigin({headers:{host:ADMIN_HOST,origin:'https://evil.example'}}),false);
 assert.equal(sameAdminOrigin({headers:{host:'other.example',origin:ADMIN_ORIGIN}}),false);
 assert.equal(adminQuery({offset:-1}),null);assert.equal(adminQuery({search:'x'.repeat(101)}),null);assert.deepEqual(adminQuery({offset:25,search:'abc'}),{p_offset:25,p_limit:25,p_search:'abc'});
});
test('admin queries only permitted snapshot after session verification',()=>{
 const s=readFileSync(new URL('../api/admin.js',import.meta.url),'utf8');
 assert.ok(s.indexOf("if(!session.data)")<s.indexOf("a.rpc('admin_panel_snapshot',params)"));
 assert.ok(s.includes("if(!sameAdminOrigin(req))"));
 const sql=readFileSync(new URL('../docs/admin-panel.sql',import.meta.url),'utf8');
 assert.ok(sql.includes('security invoker'));assert.ok(sql.includes('from public,anon,authenticated'));assert.ok(!sql.includes('auth.users'));assert.ok(!sql.includes('encrypted_password'));
});
