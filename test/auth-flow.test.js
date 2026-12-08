import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeUsername,validUsername,validPassword,nextProfileStep} from '../auth-flow.js';
import {languages,words,errorCodes} from '../i18n.js';
test('username rules and normalization',()=>{assert.equal(normalizeUsername('@Yuristim_01'),'yuristim_01');assert.equal(validUsername('@Yuristim_01'),true);assert.equal(validUsername('@short'),false);assert.equal(validUsername('юристим123'),false);assert.equal(validUsername('a'.repeat(65)),false)});
test('password length and UTF-8 limit',()=>{assert.equal(validPassword('12345678'),true);assert.equal(validPassword('1234567'),false);assert.equal(validPassword('🙂'.repeat(19)),false)});
test('Telegram is required before name, including resumed accounts',()=>{assert.equal(nextProfileStep({telegram_id:null,display_name:null}), 'protect');assert.equal(nextProfileStep({telegram_id:null,display_name:'Test'}),'protect');assert.equal(nextProfileStep({telegram_id:123,display_name:null}),'name')});
test('completed registration requires explicit login, existing account proceeds',()=>{const p={telegram_id:123,display_name:'Test',onboarding_completed:true};assert.equal(nextProfileStep(p,true),'success');assert.equal(nextProfileStep(p,false),'welcome');assert.equal(nextProfileStep({...p,onboarding_completed:false}),'incomplete')});
test('all three languages cover the same UI and error keys',()=>{const keys=Object.keys(words.uz).sort();for(const l of languages){assert.deepEqual(Object.keys(words[l]).sort(),keys);for(const k of keys)assert.ok(words[l][k]);for(const key of Object.values(errorCodes))assert.ok(words[l][key])}});
