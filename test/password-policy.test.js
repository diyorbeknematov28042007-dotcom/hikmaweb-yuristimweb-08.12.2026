import test from 'node:test';
import assert from 'node:assert/strict';
import {weakNewPassword} from '../server/password-policy.js';
test('reject obvious common, repeated and username-identical new passwords',()=>{for(const x of ['12345678','PASSWORD123','qwerty123','abcabcabc','11111111','    password123 ','１２３４５６７８','Yuristim123'])assert.equal(weakNewPassword(x),true);assert.equal(weakNewPassword('ExampleUser','exampleuser'),true)});
test('allow diverse passphrases without arbitrary composition rules',()=>{for(const x of ['orchid river paper moon','O‘zbekcha uzun ibora','V8$8dZ_2','1234567890 with words','   word mountain bird   '])assert.equal(weakNewPassword(x),false);assert.equal(weakNewPassword('short'),true)});
