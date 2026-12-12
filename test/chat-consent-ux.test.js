import test from 'node:test';
import assert from 'node:assert/strict';
import {previewConsent,previewConsentKey} from '../auth-flow.js';
import {makePrompt} from '../server/providers.js';
function memory(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}}
test('privacy notice appears once per account and browser session, including remount',()=>{
 const storage=memory();let count=0;const confirm=()=>{count++;return true};
 const acknowledge=previewConsent(storage,'owner',confirm);
 assert.equal(acknowledge(),true);assert.equal(acknowledge(),true);
 assert.equal(previewConsent(storage,'owner',confirm)(),true);assert.equal(count,1);
 assert.equal(previewConsent(storage,'other',confirm)(),true);assert.equal(count,2);
 storage.removeItem(previewConsentKey);
 assert.equal(previewConsent(storage,'owner',confirm)(),true);assert.equal(count,3);
});
test('declining does not save consent and storage denial still permits in-memory acknowledgement',()=>{
 const storage=memory();const refuse=previewConsent(storage,'owner',()=>false);
 assert.equal(refuse(),false);assert.equal(storage.getItem(previewConsentKey),null);
 let count=0;const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 const yes=previewConsent(blocked,'owner',()=>{count++;return true});
 assert.equal(yes(),true);assert.equal(yes(),true);assert.equal(count,1);
});
test('both generation modes discourage routine identity disclaimers but retain source limitations',()=>{
 for(const mode of ['chat','work']){
  const prompt=makePrompt(mode,'uz','',[]);
  assert.match(prompt,/Do not include routine statements/);
  assert.match(prompt,/specific legal claim cannot be verified/);
  assert.match(prompt,/Never claim professional qualifications/);
 }
});
