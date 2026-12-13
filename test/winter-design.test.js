import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {avatarInitials,weeklyCreditProgress,creditBreakdown} from '../profile-ui.js';

test('personal avatar uses at most two name initials and handles missing names',()=>{
 assert.equal(avatarInitials('N D'),'ND');
 assert.equal(avatarInitials('  Diyorbek  Nematov '),'DN');
 assert.equal(avatarInitials('O‘tkir'),'O');
 assert.equal(avatarInitials('Иван Петров'),'ИП');
 assert.equal(avatarInitials(null),'Y');
 assert.equal(avatarInitials('!!!'),'Y');
});
test('weekly progress uses only real granted weekly lots, not total wallet or a hard-coded plan',()=>{
 const lots=[{kind:'weekly',granted:2000,remaining:1500},{kind:'subscription',granted:70000,remaining:68000},{kind:'purchase',granted:1000,remaining:500}];
 assert.deepEqual(weeklyCreditProgress(lots),{total:2000,remaining:1500,percent:75});
 assert.deepEqual(creditBreakdown(lots).map(x=>x.total),[1500,68000,500]);
 assert.deepEqual(weeklyCreditProgress([{kind:'weekly',granted:2000,remaining:0}]),{total:2000,remaining:0,percent:0});
 assert.equal(weeklyCreditProgress([{kind:'weekly',remaining:1500}]),null);
 assert.equal(weeklyCreditProgress([{kind:'weekly',granted:2000,remaining:2001}]),null);
 assert.equal(weeklyCreditProgress([]),null);
});
test('design retains seasonal snow, equal mode layout, real streaming, and reduced motion',()=>{
 const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
 const css=file('chat.css'), auth=file('app.js'), ui=file('chat-ui.js'), styles=file('styles.css');
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/chat-segment\[data-mode="work"\]::before/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(auth,/mountSeasonalSnow\(\)/);
 assert.match(auth,/function winterArt\(wait\)/);
 assert.match(styles,/\.screen\.home\{padding-top:clamp\(32px,12dvh,112px\)/);
 assert.match(ui,/seg\.dataset\.mode=mode/);
 assert.match(ui,/onIdentity:updateIdentity/);
 assert.match(ui,/classList\.add\('chat-streaming'\)/);
 assert.match(ui,/messages\.replaceChildren\(loadingSkeleton\(\)\)/);
});
