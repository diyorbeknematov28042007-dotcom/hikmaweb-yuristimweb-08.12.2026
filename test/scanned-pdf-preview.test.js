import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePublicPdf} from '../documents.js';
import {readFileSync} from 'node:fs';
function fixture(texts){
 const calls={rendered:[],destroyed:0,cleaned:0};
 const openPdf=async()=>({promise:Promise.resolve({numPages:texts.length,getPage:async n=>({
  getTextContent:async()=>({items:[{str:texts[n-1],hasEOL:true}]}),
  getViewport:({scale})=>({width:600*scale,height:800*scale}),
  cleanup:()=>calls.cleaned++,
  render:({canvas,viewport,annotationMode})=>{assert.ok(canvas.width<=1280&&canvas.height<=1280);assert.equal(annotationMode,0);calls.rendered.push(n);return {promise:Promise.resolve()}}
 })}),destroy:async()=>{calls.destroyed++}});
 const makeCanvas=()=>({width:0,height:0,getContext:()=>({fillRect(){}}),toDataURL:()=> 'data:image/jpeg;base64,AA=='});
 return {calls,openPdf,makeCanvas};
}
const file={name:'sample.pdf',size:1000};
test('text PDFs preserve all text pages when within context budget',async()=>{
 const a=fixture(['A'.repeat(100),'B'.repeat(50)]);
 const result=await preparePublicPdf(file,{...a});
 assert.equal(result.length,1);assert.match(result[0].text,/\[PAGE 2\]/);
 assert.deepEqual(a.calls.rendered,[]);assert.equal(a.calls.destroyed,1);
});
test('mixed or scanned short PDFs render every page, not only text-bearing pages',async()=>{
 const a=fixture(['A'.repeat(100),'','B'.repeat(60)]);
 const result=await preparePublicPdf(file,{...a,allowImages:true});
 assert.deepEqual(result.map(x=>x.page),[1,2,3]);assert.deepEqual(a.calls.rendered,[1,2,3]);assert.ok(result.every(x=>x.publicImage==='AA=='));assert.equal(a.calls.destroyed,1);
});
test('large or disabled visual PDF fallback refuses whole attachment rather than silently truncating',async()=>{
 const a=fixture(['','','','']);
 await assert.rejects(preparePublicPdf(file,{...a,allowImages:true}),{message:'scanPageLimit'});assert.equal(a.calls.destroyed,1);assert.deepEqual(a.calls.rendered,[]);
 const b=fixture(['']);
 await assert.rejects(preparePublicPdf(file,{...b,allowImages:false}),{message:'scanUnsupported'});
 const c=fixture(['x'.repeat(1000)]);
 await assert.rejects(preparePublicPdf(file,{...c,textBytes:10,allowImages:false}),{message:'attachment_text_limit'});
});
test('queued jobs reject public attachments; UI reuses consent and caps total page slots',()=>{
 const ui=readFileSync(new URL('../chat-ui.js',import.meta.url),'utf8'),api=readFileSync(new URL('../api/chat.js',import.meta.url),'utf8');
 assert.ok(ui.includes('slots:limits.count-files.length-batch.length'));
 assert.ok(ui.includes('allowImages=publicMode&&config.public_images===true'));
 assert.ok(ui.includes('slots:limits.count-files.length-batch.length,allowImages'));
 assert.ok(ui.includes('files.length+batch.length>limits.count'));
 assert.equal(api.split('if(b.attachment_ids!==undefined||b.public_attachments!==undefined)').length-1,2);
});
