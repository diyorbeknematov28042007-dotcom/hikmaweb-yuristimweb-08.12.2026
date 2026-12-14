import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectedImageMime,PUBLIC_IMAGE_SOURCE_BYTES,PUBLIC_IMAGE_BYTES,PUBLIC_FILE_BYTES} from '../attachment-policy.js';
import {heicDimensions} from '../image-source.js';
import {imageContextInstruction,calculateCost} from '../server/providers.js';
import {preparePublicImage} from '../documents.js';
const fixture=JSON.parse(readFileSync(new URL('../scripts/fixtures/public-blue-heic.json',import.meta.url),'utf8'));
const binary=Buffer.from(fixture.heic,'base64');
const buffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
test('HEIC/HEIF hints and common JPEG/PNG aliases are accepted without accepting active or animated formats',()=>{
 for(const type of ['image/heic','image/heif',''])assert.match(selectedImageMime({name:'iphone.heic',type}),/^image\/hei[cf]$/);
 assert.equal(selectedImageMime({name:'photo.jpg',type:'image/jpg'}),'image/jpeg');
 assert.equal(selectedImageMime({name:'photo.png',type:'image/x-png'}),'image/png');
 for(const type of ['image/svg+xml','text/html','image/heic-sequence'])assert.throws(()=>selectedImageMime({name:'photo.heic',type}));
 assert.equal(PUBLIC_FILE_BYTES,5*1024*1024);assert.equal(PUBLIC_IMAGE_BYTES,600*1024);assert.equal(PUBLIC_IMAGE_SOURCE_BYTES,20*1024*1024);
});
test('real HEIC dimensions are checked before a local decoder; malformed and oversized metadata fail closed',()=>{
 assert.deepEqual(heicDimensions(buffer(binary)),{width:320,height:240});
 assert.throws(()=>heicDimensions(new ArrayBuffer(12)),{message:'attachment_decode'});
 const oversized=Buffer.from(binary),at=oversized.indexOf(Buffer.from('ispe'));assert.ok(at>0);oversized.writeUInt32BE(16000001,at+8);
 assert.throws(()=>heicDimensions(buffer(oversized)),{message:'attachment_pixel_limit'});
 const malformed=Buffer.from(binary);malformed.writeUInt32BE(0xffffffff,0);assert.throws(()=>heicDimensions(buffer(malformed)),{message:'attachment_decode'});
});
test('oversized photo input is rejected before accessing any browser decoder',async()=>{
 await assert.rejects(preparePublicImage({size:PUBLIC_IMAGE_SOURCE_BYTES+1}),{message:'attachment_source_limit'});
 await assert.rejects(preparePublicImage({size:0}),{message:'attachment_source_limit'});
});
test('current images receive a positive availability instruction, while absent historical images remain unavailable',()=>{
 assert.match(imageContextInstruction(1),/current request includes image data/);
 assert.doesNotMatch(imageContextInstruction(1),/not included in this request/);
 assert.match(imageContextInstruction(0),/not included in this request/);
});
test('verified free mode remains zero credits; enabling metered mode without configured prices stays blocked',()=>{
 const config={mode:'chat',provider:'gemini',free_preview:true};
 assert.deepEqual(calculateCost(config,10000,2000),{usd:0,credits:0});
 assert.throws(()=>calculateCost({...config,free_preview:false},10000,2000),{code:'pricing_unconfigured'});
});
test('image diagnostics record only allowlisted technical fields, rejecting untrusted exception text',async()=>{
 const {observeAttachmentClientError}=await import('../server/telemetry.js');const logs=[];const logger={warn:s=>logs.push(JSON.parse(s))};
 const r={code:'attachment_decode',stage:'prepare',format:'image/heic',size_class:'le5mb',platform:'web',filename:'private-name.heic',contents:'PRIVATE CONTENT'};
 assert.equal(observeAttachmentClientError(r,logger),true);assert.equal(JSON.stringify(logs).includes('PRIVATE'),false);assert.equal(JSON.stringify(logs).includes('private-name'),false);
 assert.equal(observeAttachmentClientError({...r,code:'private exception text'},logger),false);assert.equal(logs.length,1);
});
