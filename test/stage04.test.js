import test from 'node:test';
import assert from 'node:assert/strict';
import {profileSections,creditBreakdown,passwordValid} from '../profile-ui.js';
test('profile exposes agreed sections',()=>assert.deepEqual(profileSections,['wallet','account','security','plans','subscription','login','language','theme']));
test('wallet separates all credit lots without double counting',()=>assert.deepEqual(creditBreakdown([{kind:'weekly',remaining:1500},{kind:'subscription',remaining:500},{kind:'purchase',remaining:10},{kind:'purchase',remaining:20}]).map(x=>x.total),[1500,500,30]));
test('password change validates confirmation and byte length',()=>{assert.ok(passwordValid('oldpass123','newpass123','newpass123'));assert.ok(!passwordValid('oldpass123','newpass123','wrong'));assert.ok(!passwordValid('oldpass123','oldpass123','oldpass123'));assert.ok(!passwordValid('oldpass123','é'.repeat(40),'é'.repeat(40)))});
