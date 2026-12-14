// Local browser integration: actual PDF.js, Mammoth and canvas; API responses are mocked.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {Document,Paragraph,Packer} from 'docx';
import {validatePublicAttachments} from '../server/public-attachments.js';
const dist=resolve('dist');
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/harness'){res.setHeader('Content-Type','text/html');return res.end('<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/chat.css"><div id="shell"><main id="screen"></main></div>')}
 const file=resolve(dist,'.'+path);if(!file.startsWith(dist+'/'))throw Error('path');
 const data=await readFile(file);res.setHeader('Content-Type',({'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.css':'text/css','.svg':'image/svg+xml'})[extname(file)]||'application/octet-stream');res.end(data);
 }catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH}:{})});
const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
const failures=[];page.on('pageerror',e=>failures.push(e.message));
function pdf(objects){
 const parts=[Buffer.from('%PDF-1.4\n')],offsets=[0];let length=parts[0].length;
 for(let i=0;i<objects.length;i++){offsets.push(length);const b=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),Buffer.isBuffer(objects[i])?objects[i]:Buffer.from(objects[i]),Buffer.from('\nendobj\n')]);parts.push(b);length+=b.length}
 const xref=length;parts.push(Buffer.from(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));return Buffer.concat(parts);
}
const line='Public training material. Read the sample agreement carefully before signing. ';
const stream=Buffer.from('BT /F1 9 Tf 40 800 Td 12 TL '+Array.from({length:55},()=>`(${line}) Tj T*`).join(' ')+' ET');
const textPdf=pdf(['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 840] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`),stream,Buffer.from('\nendstream')])]);
const docx=await Packer.toBuffer(new Document({sections:[{children:Array.from({length:100},()=>new Paragraph(line))}]}));
const status={balance:2000,attachmentLimits:{count:3,bytes:5242880,text:90000},modes:[{mode:'chat',enabled:true,free_preview:true,public_documents:true,public_images:true},{mode:'work',enabled:false}]};
let request=null;
await page.route('**/api/chat',async route=>{
 const b=route.request().postDataJSON();let data={};
 if(b.action==='bootstrap')data={profile:{display_name:'Synthetic test',username:'synthetic_test'},status,conversations:[]};
 else if(b.action==='status')data=status;
 else if(b.action==='notice_status'||b.action==='notice_ack')data={version:'free_ai_notice_v2',acknowledged:true};
 else if(b.action==='live_capability')data={enabled:false};
 else if(b.action==='list')data={conversations:[]};
 else if(b.action==='generate'){request=b;return route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify({type:'start',conversation_id:'11111111-1111-4111-8111-111111111111'})+'\n\ndata: '+JSON.stringify({type:'delta',text:'Synthetic response.'})+'\n\ndata: '+JSON.stringify({type:'done',status:'completed',balance:2000})+'\n\n'})}
 await route.fulfill({json:data});
});
try{
 await page.goto(base+'/harness');
 const docs=await page.evaluate(async({pdf,docx})=>{
  const d=await import('/documents.js');
  const file=(base64,name,type)=>new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],name,{type});
  const p=await d.preparePublicPdf(file(pdf,'sample.pdf','application/pdf'),{allowImages:true});
  const text=await d.extractDocument(file(docx,'sample.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
  const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#0044ff';ctx.fillRect(0,0,64,64);
  const jpeg=await (await fetch(c.toDataURL('image/jpeg'))).blob();
  const image=await d.preparePublicImage(new File([jpeg],'photo.jpg',{type:''}));
  return {pdfText:p[0].text,docxText:text,image,jpeg:await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(jpeg)})};
 },{pdf:textPdf.toString('base64'),docx:docx.toString('base64')});
 assert.ok(docs.pdfText.includes(line.trim()));assert.ok(docs.docxText.length>6000);assert.ok(docs.image.length>0);
 const jpeg=Buffer.from(docs.jpeg,'base64'),paint=Buffer.from('q 400 0 0 400 20 20 cm /I1 Do Q');
 const scan=pdf(['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 440 440] /Resources << /XObject << /I1 4 0 R >> >> /Contents 5 0 R >>',Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),jpeg,Buffer.from('\nendstream')]),Buffer.concat([Buffer.from(`<< /Length ${paint.length} >>\nstream\n`),paint,Buffer.from('\nendstream')])]);
 const scanned=await page.evaluate(async base64=>{const d=await import('/documents.js');return d.preparePublicPdf(new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],'scan.pdf',{type:'application/pdf'}),{allowImages:true})},scan.toString('base64'));
 assert.equal(scanned.length,1);assert.ok(scanned[0].publicImage.length>0);
 const validated=validatePublicAttachments({mode:'chat',general_question:true,public_attachment_consent:true,public_attachments:[{kind:'image',data:docs.image},{kind:'image',data:scanned[0].publicImage},{kind:'text',text:docs.docxText}]},'web',false,{mode:'chat',provider:'gemini',model:'gemini-3.5-flash-lite',enabled:true,free_preview:true},()=>false,{GEMINI_API_KEY:'synthetic',PUBLIC_IMAGE_PREVIEW_ENABLED:'true'});
 assert.equal(validated.count,3);
 await page.evaluate(async()=>{const {mountChat}=await import('/chat-ui.js');window.disposeChat=mountChat({root:document.querySelector('#screen'),token:async()=>'synthetic',accountId:'11111111-1111-4111-8111-111111111111',onLogout:()=>{},lang:'uz',platform:'web'})});
 await page.locator('.chat-status').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Qo‘shimcha imkoniyatlar',exact:true}).click();
 const chooserPromise=page.waitForEvent('filechooser',{timeout:10000});chooserPromise.catch(()=>{});await page.getByRole('button',{name:'Fayl biriktirish',exact:true}).click({timeout:5000});const chooser=await chooserPromise;
 assert.equal(await chooser.element().evaluate(el=>el.isConnected),true);
 await chooser.setFiles({name:'sample.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docx});
 await page.locator('.chat-chip').waitFor();assert.ok(await page.getByRole('button',{name:'Yuborish',exact:true}).isEnabled());
 await page.getByRole('button',{name:'Yuborish',exact:true}).click();await page.getByRole('button',{name:'Tasdiqlayman, yuborish',exact:true}).click();
 await page.getByText('Synthetic response.',{exact:true}).waitFor();assert.ok(request.public_attachments[0].text.length>6000);assert.equal(request.public_attachment_consent,true);
 assert.deepEqual(failures,[]);
 console.log(JSON.stringify({browser:'Chromium',actual_parsers:{text_pdf:true,scanned_pdf:true,docx_over_6kb:true,jpeg_empty_mime:true},picker_connected:true,consented_streaming_ui:true,server_validation:true,provider:'MOCKED - no real provider claim'}));
}catch(e){await page.screenshot({path:'/tmp/yuristim-browser-failure.png'});console.error(JSON.stringify({ui:await page.locator('#screen').innerText(),pageErrors:failures}));throw e}finally{await context.close();await browser.close();await new Promise(r=>server.close(r))}
