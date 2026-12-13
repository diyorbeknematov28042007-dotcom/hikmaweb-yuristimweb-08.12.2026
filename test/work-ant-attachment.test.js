import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attachmentGeometry} from '../chat-ui.js';
test('attachment bottom follows composer rather than the header or viewport center',()=>{
 assert.deepEqual(attachmentGeometry({top:720,left:12,width:366},{top:0,left:0,width:390,layoutHeight:844,safeTop:142}),{bottom:132,left:12,width:366,maxHeight:562});
 assert.deepEqual(attachmentGeometry({top:390,left:12,width:366},{top:0,left:0,width:390,layoutHeight:844,safeTop:142}),{bottom:462,left:12,width:366,maxHeight:232});
});
test('desktop attachment stays within composer and visual viewport',()=>{
 assert.deepEqual(attachmentGeometry({top:640,left:304,width:800},{top:0,left:0,width:1280,layoutHeight:800,safeTop:100}),{bottom:168,left:494,width:420,maxHeight:524});
 assert.equal(attachmentGeometry({top:80,left:8,width:300},{top:100,left:0,width:320,layoutHeight:600,safeTop:100}).maxHeight,0);
});
test('attachment redesign retains current file extraction, document action and server gated queue',()=>{
 const ui=readFileSync(new URL('../chat-ui.js',import.meta.url),'utf8');
 assert.match(ui,/async function attach\(\)\{if\(mode!=='work'\)/);
 assert.match(ui,/await extractDocument\(f,limits.text-total\)/);
 assert.match(ui,/textarea.value=t\('documentPrompt'\)\+textarea.value/);
 assert.match(ui,/if\(d.canary\|\|d.enabled\)marker.append/);
 assert.match(ui,/submitQueued\(d.canary===true\)/);
 assert.match(ui,/window.visualViewport\?\.removeEventListener\('resize',scheduleAttachment\)/);
 assert.match(ui,/attachmentObserver\?\.disconnect\(\)/);
 assert.match(ui,/art.innerHTML=workAntArt/);
 assert.match(ui,/unavailable=!inService&&mode==='work'&&!status\?\.modes/);
});
