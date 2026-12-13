import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('attachment menu expands within the composer, not a modal, and cleans up listeners',()=>{
 const ui=file('chat-ui.js'),css=file('chat.css');
 assert.match(ui,/composer.append\(options,fileRow,controls\)/);
 assert.match(ui,/options.hidden=false/);
 assert.match(ui,/options.hidden=true/);
 assert.match(ui,/add.innerHTML=svg\('close'\)/);
 assert.match(ui,/add.setAttribute\('aria-expanded','true'\)/);
 assert.match(ui,/document.removeEventListener\('pointerdown',outsideAttachment,true\)/);
 assert.match(ui,/document.removeEventListener\('keydown',escapeAttachment\)/);
 assert.doesNotMatch(ui,/attachment-dialog|attachmentGeometry|positionAttachment/);
 assert.match(css,/\.chat-composer\.attachment-expanded\{[^}]*color-mix/);
 assert.match(css,/\.inline-attachment-options\[hidden\]\{display:none!important\}/);
 assert.doesNotMatch(css,/attachment-dialog::backdrop/);
});
test('image option defaults to unavailable and upload requires Work and server analysis capability',()=>{
 const ui=file('chat-ui.js');
 assert.match(ui,/let uploadCapability=false,analysisCapability=false/);
 assert.match(ui,/analysis=enabled&&r.image_analysis===true/);
 assert.match(ui,/attachmentAction\('image',t\('image'\),work&&analysisCapability\?'':t\('soon'\),\(\)=>\{if\(work&&analysisCapability\)openUploadTest\(true\);else explain\(t\('imageSoon'\)\)\}\)/);
 assert.match(ui,/mode!=='work'\|\|!uploadCapability\|\|analyze&&!analysisCapability/);
 assert.match(ui,/attachment_ids:mediaIds,attachment_consent:true/);
 assert.match(ui,/mediaIds.length&&\(!analysisCapability\|\|mode!=='work'\)/);
});
test('attachment redesign retains current file extraction, document action and server gated queue',()=>{
 const ui=file('chat-ui.js');
 assert.match(ui,/async function attach\(\)\{if\(mode!=='work'\)/);
 assert.match(ui,/await extractDocument\(f,limits.text-total\)/);
 assert.match(ui,/textarea.value=t\('documentPrompt'\)\+textarea.value/);
 assert.match(ui,/queueAccess&&\(queueAccess.canary\|\|queueAccess.enabled\)/);
 assert.match(ui,/submitQueued\(canary\)/);
 assert.match(ui,/queueAccess=\{canary:d.canary===true,enabled:d.enabled===true\}/);
 assert.match(ui,/art.innerHTML=workAntArt/);
 assert.match(ui,/unavailable=!inService&&mode==='work'&&!status\?\.modes/);
});
