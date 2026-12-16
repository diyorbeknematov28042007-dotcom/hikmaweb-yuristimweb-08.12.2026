import test from 'node:test';
import assert from 'node:assert/strict';
import {registrationStatus} from '../api/auth.js';
import {readFileSync} from 'node:fs';
test('registration status separates completed accounts from incomplete reservations',()=>{
 assert.equal(registrationStatus(null),'available');
 assert.equal(registrationStatus({onboarding_completed:false}),'pending');
 assert.equal(registrationStatus({onboarding_completed:null}),'pending');
 assert.equal(registrationStatus({onboarding_completed:true}),'taken');
});
test('resume uses existing password, account rate limit, session verification and Mini App identity checks',()=>{
 const s=readFileSync(new URL('../api/auth.js',import.meta.url),'utf8');
 assert.ok(s.includes("if(b.action==='register'&&!resumeRegistration)"));
 assert.ok(s.includes("if(resumeRegistration&&s.user.id!==resumeUser)"));
 assert.ok(s.includes("signInWithPassword({email:email(u),password:b.password})"));
 assert.ok(s.includes("login-account:"));
 assert.ok(s.includes("verifiedSession(a,data.session)"));
 assert.ok(s.includes("telegram_account_mismatch"));
 const ui=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.ok(ui.includes("d.state==='pending'?'pendingUsername':'taken'"));
 assert.ok(ui.includes("if(d.resumed){await loadProfile"));
 assert.ok(ui.includes("mini&&['register','login','telegram_login','telegram_signup','mini_resume'].includes(act)"));
});
