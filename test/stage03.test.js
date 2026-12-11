import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {historyGroup,serviceKeys,menuText} from '../menu-ui.js';
import {validBank,shuffle,catalog} from '../campus-ui.js';
test('five approved services and three languages',()=>{
 assert.deepEqual(serviceKeys,['ai','lawyer','research','services','campus']);
 for(const lang of ['uz','ru','en'])for(const key of serviceKeys)assert.notEqual(menuText(lang,key),key);
 assert.equal(menuText('uz','campus'),'Yuristim Campus');
});
test('history groups use Tashkent date boundary and pinned priority',()=>{
 const now=new Date('2026-12-10T20:30:00Z');
 assert.equal(historyGroup({updated_at:'2026-12-10T19:05:00Z'},now),'today');
 assert.equal(historyGroup({updated_at:'2026-12-10T18:55:00Z'},now),'yesterday');
 assert.equal(historyGroup({updated_at:'2026-12-09T18:55:00Z',pinned_at:'2026-12-10'},now),'pinned');
 assert.equal(historyGroup({updated_at:'2026-12-09T18:55:00Z',pinned_at:'2026-12-10',archived_at:'2026-12-10'},now),'older');
});
test('Campus imports exact 100-question format and original course catalog',()=>{
 const data=JSON.parse(readFileSync(new URL('../campus/jpk.json',import.meta.url),'utf8'));
 assert.ok(validBank(data));assert.equal(validBank(data.slice(1)),false);
 assert.ok(catalog['3'].includes('Jinoyat-protsessual huquqi'));
 assert.equal(catalog['4'].length,0);
 const selected=shuffle(data,()=>0.3);assert.equal(new Set(selected.map(x=>x.id)).size,100);assert.equal(data[0].id,1);
});
