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
 if(path==='/harness'){res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'");res.setHeader('Content-Type','text/html');return res.end('<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/chat.css"><div id="shell"><main id="screen"></main></div>')}
 const file=resolve(dist,'.'+path);if(!file.startsWith(dist+'/'))throw Error('path');
 const data=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'})[extname(file)]||'application/octet-stream');res.end(data);
 }catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'],...(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH}:{})});
const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
await context.grantPermissions(['microphone']);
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
const profile={display_name:'Synthetic test',username:'synthetic_test',balance:2000,lots:[{kind:'weekly',granted:2000,remaining:2000,expires_at:'2026-12-20T19:00:00Z'}]};
let request=null;
let heldGeneration=null,cancelledRequest=null,replyGate=null;
let reply='Synthetic response.';
let failLiveConnection=false;
await page.route('**/api/chat',async route=>{
 const b=route.request().postDataJSON();let data={};
 if(b.action==='bootstrap')data={profile,status,conversations:[]};
 else if(b.action==='status')data=status;
 else if(b.action==='profile_summary')data=profile;
 else if(b.action==='notice_status'||b.action==='notice_ack')data={version:'free_ai_notice_v2',acknowledged:true};
 else if(b.action==='live_capability')data=failLiveConnection?{enabled:true,acknowledged:false,version:'public_voice_v1',fixed_session_charge:true,credit_cap:2}:{enabled:false};
 else if(b.action==='live_notice_ack')data={acknowledged:true,version:'public_voice_v1'};
 else if(b.action==='live_token'&&failLiveConnection)return route.fulfill({status:500,json:{code:'failed'}});
 else if(b.action==='list')data={conversations:[]};
 else if(b.action==='cancel'){cancelledRequest=b.request_id;data={cancelled:false}}
 else if(b.action==='generate'){
  request=b;
  if(heldGeneration){await heldGeneration;return route.abort().catch(()=>{})}
  if(replyGate)await replyGate;
  return route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify({type:'start',conversation_id:'11111111-1111-4111-8111-111111111111'})+'\n\ndata: '+JSON.stringify({type:'delta',text:reply})+'\n\ndata: '+JSON.stringify({type:'done',status:'completed',balance:2000})+'\n\n'})
 }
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
  const jpeg=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg'));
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
 await page.getByRole('heading',{name:'Huquqiy savolingizni bering',exact:true}).waitFor();
 assert.equal(await page.locator('.chat-empty button').count(),0);
 await page.getByRole('button',{name:'Ish Tez orada',exact:true}).click();
 await page.getByRole('heading',{name:'Ish rejimi hali tayyorlanmoqda'}).waitFor();
 const workArt=page.locator('.chat-work-art');
 assert.ok((await workArt.boundingBox()).width<=120);
 assert.equal(await workArt.evaluate(node=>node.getAnimations({subtree:true}).length),0);
 await page.getByRole('button',{name:'Muloqotga qaytish'}).click();
 await page.getByRole('button',{name:'Menyu',exact:true}).click();
 const drawer=page.getByRole('dialog',{name:'Yuristim',exact:true});
 const serviceLink=drawer.getByRole('button',{name:'Interaktiv xizmatlar',exact:true});
 assert.equal(await serviceLink.isVisible(),false);
 assert.ok((await drawer.getByText('Suhbatlar tarixi',{exact:true}).boundingBox()).y<260);
 await drawer.getByText('Xizmatlar',{exact:true}).click();
 await serviceLink.click();
 await page.getByRole('heading',{name:'Interaktiv xizmatlar',exact:true}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Interaktiv xizmatlar',exact:true}).count(),1);
 assert.equal(await page.locator('.interactive-tile').count(),13);
 const iconPaths=await page.locator('.interactive-icon svg path').evaluateAll(paths=>paths.map(path=>path.getAttribute('d')));
 assert.equal(new Set(iconPaths).size,13);
 const serviceSearch=page.getByRole('searchbox',{name:'Xizmatni qidiring'});
 await serviceSearch.fill('davlat');
 assert.equal(await page.locator('.interactive-tile:visible').count(),1);
 await page.getByRole('button',{name:'Davlat boji',exact:true}).click();
 await page.getByRole('button',{name:/Barcha xizmatlar/}).click();
 assert.equal(await serviceSearch.inputValue(),'davlat');
 await serviceSearch.fill('huquqiy yonaltirish');
 assert.equal(await page.getByRole('button',{name:'Huquqiy yo‘naltirish',exact:true}).isVisible(),true);
 await serviceSearch.fill('xxxxx');
 await page.getByText('Mos xizmat topilmadi. Boshqa so‘z yozib ko‘ring.').waitFor();
 await serviceSearch.fill('');
 await page.getByText('Ish haqi va moliya',{exact:true}).click();
 await page.getByRole('button',{name:'BHM kalkulyatori',exact:true}).click();
 await page.getByRole('spinbutton',{name:'Qiymat'}).fill('2');
 await page.getByRole('button',{name:'Hisoblash',exact:true}).click();
 assert.match(await page.locator('.interactive-result').innerText(),/880\D?000/);
 await page.getByRole('button',{name:'Tozalash',exact:true}).click();
 assert.equal(await page.locator('.interactive-result').isVisible(),false);
 await page.getByRole('button',{name:/Barcha xizmatlar/}).click();
 await page.getByRole('button',{name:'Nafaqa',exact:true}).click();
 await page.getByRole('combobox',{name:'Holat turi'}).selectOption('aid');
 assert.equal(await page.getByRole('spinbutton',{name:'Farzandlar soni'}).isVisible(),false);
 await page.getByRole('button',{name:'Hisoblash',exact:true}).click();
 assert.match(await page.locator('.interactive-result').innerText(),/450\D?000/);
 await page.getByRole('button',{name:/Barcha xizmatlar/}).click();
 await page.getByRole('button',{name:'Muloqotga qaytish'}).click();
 failLiveConnection=true;
 const voiceButton=page.getByRole('button',{name:'Jonli ovozli suhbat',exact:true});
 await voiceButton.click();
 const voiceDialog=page.getByRole('dialog',{name:'Jonli ovozli suhbat',exact:true});
 assert.match(await voiceDialog.locator('.live-owl-consent-card').innerText(),/2 kredit/);
 await voiceDialog.getByRole('button',{name:'Tushundim',exact:true}).click();
 await voiceDialog.getByRole('button',{name:'Qayta ulanish',exact:true}).waitFor();
 assert.equal(await voiceDialog.locator('.live-owl-buttons').isVisible(),false);
 assert.equal(await voiceDialog.getByText(/2 kredit/).filter({visible:true}).count(),0);
 assert.ok((await voiceDialog.locator('.live-owl-orb').boundingBox()).width<=88);
 await voiceDialog.getByRole('button',{name:'Muloqotga qaytish',exact:true}).click();
 assert.equal(await voiceDialog.isVisible(),false);
 assert.equal(await voiceButton.evaluate(button=>button===document.activeElement),true);
 failLiveConnection=false;
 await page.getByRole('button',{name:'Profil',exact:true}).click();
 const wallet=page.getByRole('button',{name:/^Kredit balansi/});
 await wallet.waitFor();
 assert.equal(await page.locator('.profile-identity').getByText('Bepul',{exact:true}).count(),0);
 await wallet.click();
 await page.getByText(/21.12.2026.*00:00/).waitFor();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Qo‘shimcha imkoniyatlar',exact:true}).click();
 assert.equal(await page.locator('.inline-attachment-options').getByText('Hujjat yaratish',{exact:true}).count(),0);
 const chooserPromise=page.waitForEvent('filechooser',{timeout:10000});chooserPromise.catch(()=>{});await page.getByRole('button',{name:'Fayl biriktirish',exact:true}).click({timeout:5000});const chooser=await chooserPromise;
 assert.equal(await chooser.element().evaluate(el=>el.isConnected),true);
 await chooser.setFiles([
  {name:'sample.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docx},
  {name:'public-photo.jpg',mimeType:'application/octet-stream',buffer:jpeg}
 ]);
 await page.locator('.chat-chip').nth(1).waitFor();assert.ok(await page.getByRole('button',{name:'Yuborish',exact:true}).isEnabled());
 await page.getByRole('button',{name:'Yuborish',exact:true}).click();await page.getByRole('button',{name:'Tasdiqlayman, yuborish',exact:true}).click();
 await page.getByText('Synthetic response.',{exact:true}).waitFor();
 await page.getByText('2 ta biriktirma · Asl fayllar tarixda saqlanmaydi',{exact:true}).waitFor();
 const menuToggle=page.locator('summary[aria-label="Javob amallari"]');
 const exportAction=page.getByRole('button',{name:'Word faylni yuklash',exact:true});
 assert.equal(await exportAction.isVisible(),false);
 await menuToggle.click();
 await exportAction.waitFor();
 await exportAction.press('Escape');
 assert.equal(await exportAction.isVisible(),false);
 assert.equal(await page.getByText(/YURISTIM_PUBLIC_ATTACHMENT/).count(),0);
 assert.ok(request.public_attachments[0].text.length>6000);assert.equal(request.public_attachments[1].kind,'image');assert.equal(request.public_attachment_consent,true);
 const transcript=page.locator('.chat-messages');
 const input=page.getByRole('textbox',{name:'Savol yozing…'});
 const send=page.getByRole('button',{name:'Yuborish',exact:true});
 reply=['## Audit report','- First point','- Second point',
  '| One | Two | Three | Four | Five | Six |','|---|---|---|---|---|---|','| A | B | C | D | E | F |',
  ...Array.from({length:35},(_,i)=>'Sample paragraph '+(i+1)+' with sufficient text to wrap on a phone.')
 ].join('\n');
 await input.fill('Synthetic layout question.');
 await send.click();
 await page.getByRole('heading',{name:'Audit report'}).waitFor();
 assert.equal(await transcript.getByRole('listitem').count(),2);
 const tableRegion=transcript.getByRole('region',{name:'Jadval'});
 await page.setViewportSize({width:320,height:568});
 assert.ok(await tableRegion.evaluate(el=>el.scrollWidth>el.clientWidth));
 assert.equal(await transcript.evaluate(el=>el.scrollWidth),await transcript.evaluate(el=>el.clientWidth));

 let releaseReply;
 replyGate=new Promise(resolve=>{releaseReply=resolve});
 reply='The following test reply was delivered.';
 try{
  await input.fill('Synthetic follow-up.');
  await send.click();
  await page.getByRole('button',{name:'To‘xtatish',exact:true}).waitFor();
  assert.equal(await page.locator('.chat-announcement').textContent(),'Yozmoqda…');
  await transcript.evaluate(el=>{el.scrollTop=120});
  const latest=page.getByRole('button',{name:'So‘nggi xabarga o‘tish'});
  await latest.waitFor();
  releaseReply();
  await transcript.getByText(reply,{exact:true}).waitFor();
  assert.equal(await page.locator('.chat-announcement').textContent(),'Javob tayyor.');
  assert.equal(await transcript.evaluate(el=>el.scrollTop),120);
  await latest.click();
  assert.ok(await transcript.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop<=1));
  await latest.waitFor({state:'hidden'});

  await page.setViewportSize({width:390,height:430});
  await input.fill('A long draft\n'.repeat(12));
  const composerBox=await page.locator('.chat-composer').boundingBox();
  assert.ok(composerBox.height<120&&composerBox.y+composerBox.height<=430);
  await page.setViewportSize({width:1363,height:936});
  const answer=transcript.getByRole('heading',{name:'Audit report'});
  assert.ok((await answer.boundingBox()).width<=736);
 }finally{
  releaseReply();replyGate=null;reply='Synthetic response.';
  await page.setViewportSize({width:390,height:844});
 }
 let releaseGeneration;
 heldGeneration=new Promise(resolve=>{releaseGeneration=resolve});
 try{
  const draft='Synthetic question to cancel before the server starts.';
  const composer=page.locator('.chat-input');
  await composer.fill(draft);
  const pendingRequest=page.waitForRequest(r=>r.url().endsWith('/api/chat')&&r.postDataJSON()?.action==='generate');
  await page.getByRole('button',{name:'Yuborish',exact:true}).click();
  const pending=await pendingRequest;
  const cancellation=page.waitForResponse(r=>r.url().endsWith('/api/chat')&&r.request().postDataJSON()?.action==='cancel');
  await page.getByRole('button',{name:'To‘xtatish',exact:true}).click();
  await cancellation;
  await page.waitForFunction(value=>document.querySelector('.chat-input')?.value===value,draft,{timeout:3000});
  assert.equal(cancelledRequest,pending.postDataJSON().request_id);
 }finally{releaseGeneration();heldGeneration=null}
 const baseMode=status.modes[0];
 status.modes[0]={...baseMode,free_preview:false,credit_cap:120};
 try{
  await page.reload();
  await page.evaluate(async()=>{const {mountChat}=await import('/chat-ui.js');window.disposeChat=mountChat({root:document.querySelector('#screen'),token:async()=>'synthetic',accountId:'11111111-1111-4111-8111-111111111111',onLogout:()=>{},lang:'uz',platform:'web'})});
  await page.locator('.chat-status').waitFor({state:'hidden'});
  await page.locator('.chat-input').fill('Synthetic metered question.');
  assert.doesNotMatch(await page.locator('.chat-disclaimer').innerText(),/120 kredit/);
  await page.evaluate(()=>{window.confirm=()=>{throw Error('Unexpected per-question credit confirmation')}});
  await page.getByRole('button',{name:'Yuborish',exact:true}).click();
  await page.getByText('Synthetic response.',{exact:true}).waitFor();
  assert.equal(request.text,'Synthetic metered question.');
  assert.equal(request.credit_cap,undefined);
 }finally{status.modes[0]=baseMode}
 const phoneImages=await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=4032;c.height=3024;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,c.width,c.height);g.addColorStop(0,'#00865f');g.addColorStop(1,'#ffffff');x.fillStyle=g;x.fillRect(0,0,c.width,c.height);
  return ['image/jpeg','image/png','image/webp'].map(type=>({type,data:c.toDataURL(type,.85).split(',')[1]}));
 });
 const {heic}=JSON.parse(await readFile(new URL('./fixtures/public-blue-heic.json',import.meta.url),'utf8'));
 phoneImages.push({type:'image/heic',data:heic});
 for(const image of phoneImages){

  await page.reload();
  await page.evaluate(async()=>{const {mountChat}=await import('/chat-ui.js');window.disposeChat=mountChat({root:document.querySelector('#screen'),token:async()=>'synthetic',accountId:'11111111-1111-4111-8111-111111111111',onLogout:()=>{},lang:'uz',platform:'web'})});
  await page.locator('.chat-status').waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Qo‘shimcha imkoniyatlar',exact:true}).click();
  const wait=page.waitForEvent('filechooser',{timeout:10000});wait.catch(()=>{});await page.getByRole('button',{name:'Rasm biriktirish',exact:true}).click();const picker=await wait;
  const ext=image.type==='image/heic'?'heic':image.type.split('/')[1];await picker.setFiles({name:'phone.'+ext,mimeType:image.type,buffer:Buffer.from(image.data,'base64')});
  await page.locator('.chat-chip').waitFor();
  await page.getByRole('button',{name:'Yuborish',exact:true}).click();await page.getByRole('button',{name:'Tasdiqlayman, yuborish',exact:true}).click();await page.getByText('Synthetic response.',{exact:true}).waitFor();
  assert.equal(request.public_attachments[0].kind,'image');
  const verified=validatePublicAttachments(request,'web',false,{mode:'chat',provider:'gemini',model:'gemini-3.5-flash-lite',enabled:true,free_preview:true},()=>false,{GEMINI_API_KEY:'synthetic',PUBLIC_IMAGE_PREVIEW_ENABLED:'true'});assert.equal(verified.images.length,1);
 }
 const live=await page.evaluate(async()=>{
  const {createLiveSession}=await import('/live-voice.js'),states=[],calls=[],seconds=[],texts=[];
  const OriginalSocket=window.WebSocket,OriginalContext=window.AudioContext,originalCapture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),contexts=[],streams=[];
  let audio=0,audioEnds=0,currentSocket;
  window.AudioContext=class extends OriginalContext{constructor(...args){super(...args);contexts.push(this)}};
  navigator.mediaDevices.getUserMedia=async constraints=>{const stream=await originalCapture(constraints);streams.push(stream);return stream};
  const pcm=btoa(String.fromCharCode(...new Uint8Array(4800)));
  const longPcm=pcm.repeat(5);
  const modelAudio=data=>({modelTurn:{parts:[{inlineData:{data,mimeType:'audio/pcm;rate=24000'}}]}});
  const reply=serverContent=>currentSocket.onmessage?.({data:JSON.stringify({serverContent})});
  window.WebSocket=class{
   static OPEN=1;
   constructor(){currentSocket=this;this.readyState=1;this.bufferedAmount=0;setTimeout(()=>this.onopen?.(),0)}
   send(raw){
    const x=JSON.parse(raw);
    if(x.setup)setTimeout(()=>this.onmessage?.({data:JSON.stringify({setupComplete:{}})}),20);
    if(x.realtimeInput?.audio)audio++;
    if(x.realtimeInput?.audioStreamEnd)audioEnds++;
   }
   close(){this.readyState=3}
  };
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const wait=async fn=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,30))}throw Error('fake live pipeline timed out')};
  const api=async(action,b)=>{calls.push({action,state:b.state});if(action==='live_token')return {session_id:b.session_id,token:'auth_tokens/synthetic-live-token',model:'gemini-3.8-live',seconds:120,expires_at:new Date(Date.now()+120000).toISOString(),setup:{model:'models/gemini-3.8-live',generationConfig:{responseModalities:['AUDIO']},systemInstruction:{parts:[{text:'Synthetic public test.'}]}}};return {updated:true}};
  let session;
  try{
   session=createLiveSession({api,lang:'uz',onState:x=>states.push(x),onSeconds:x=>seconds.push({value:x,active:calls.some(c=>c.state==='active')}),onTranscript:(role,text)=>texts.push({role,text})});
   await session.start();await wait(()=>audio>0);
   reply({...modelAudio(pcm),inputTranscription:{text:'Synthetic input'},outputTranscription:{text:'Synthetic reply'}});
   await wait(()=>states.at(-1)==='speaking');
   const beforeReply=audio;
   await delay(260);
   if(audio!==beforeReply||states.at(-1)!=='speaking')throw Error('microphone resumed between answer chunks');
   reply({...modelAudio(longPcm),turnComplete:true});
   await delay(190);
   if(audio!==beforeReply||states.at(-1)!=='speaking')throw Error('microphone resumed before buffered audio finished');
   await wait(()=>audio>beforeReply);
   if(texts.length!==2)throw Error('voice transcript was lost');

   reply(modelAudio(longPcm));await wait(()=>states.at(-1)==='speaking');
   const beforeSkip=audio;
   session.skipReply();await wait(()=>states.at(-1)==='skipping');
   reply(modelAudio(pcm));await delay(170);
   if(audio!==beforeSkip||states.at(-1)!=='skipping')throw Error('skip resumed microphone while model was still answering');
   reply({turnComplete:true});await wait(()=>audio>beforeSkip);

   reply({...modelAudio(longPcm),turnComplete:true});await wait(()=>states.at(-1)==='speaking');
   const beforeMute=audio,muted=session.toggleMute();
   if(!muted||streams[0].getAudioTracks()[0].enabled)throw Error('mute did not disable captured track');
   if(audioEnds!==0)throw Error('mute during answer interrupted input handling');
   await wait(()=>states.at(-1)==='muted');await delay(140);
   if(audio!==beforeMute)throw Error('microphone was reopened by playback after manual mute');
   session.toggleMute();await wait(()=>audio>beforeMute);
   currentSocket.onclose({code:1006,wasClean:false});
   await wait(()=>contexts.every(c=>c.state==='closed')&&calls.some(c=>c.state==='closed'));
   return {states,audio,calls,seconds,stopped:streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))};
  }finally{session?.close();window.WebSocket=OriginalSocket;window.AudioContext=OriginalContext;navigator.mediaDevices.getUserMedia=originalCapture}
 });
 assert.ok(live.audio>0);assert.ok(live.states.includes('speaking'));assert.ok(live.states.includes('muted'));assert.equal(live.states.at(-1),'disconnected');assert.ok(live.stopped);assert.ok(live.seconds.length&&live.seconds.every(x=>x.active));assert.ok(live.calls.some(x=>x.state==='closed'));
 assert.deepEqual(failures,[]);
 const authPage=await browser.newPage({viewport:{width:390,height:844}});
 try{
  const assets=[];
  authPage.on('request',request=>assets.push(new URL(request.url()).pathname));
  await authPage.route('https://telegram.org/js/telegram-web-app.js',route=>route.fulfill({contentType:'application/javascript',body:''}));
  await authPage.addInitScript(()=>{
   const schedule=window.setTimeout.bind(window);
   window.setTimeout=(callback,delay,...args)=>schedule(callback,delay===15000?80:delay,...args);
  });
  await authPage.route('**/api/auth',route=>{
   const body=route.request().postDataJSON();
   if(body.action==='login')return route.fulfill({json:{session:{access_token:'synthetic',refresh_token:'synthetic',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'11111111-1111-4111-8111-111111111111'}}}});
   if(body.action==='profile')return route.fulfill({json:{...profile,id:'11111111-1111-4111-8111-111111111111',telegram_id:123,onboarding_completed:true}});
   return route.fulfill({status:400,json:{code:'invalid_request'}});
  });
  let recovered=false;
  await authPage.route('**/api/chat',async route=>{
   const {action}=route.request().postDataJSON();
   if(action==='bootstrap'&&!recovered){await new Promise(resolve=>setTimeout(resolve,200));return route.abort().catch(()=>{})}
   if(action==='status'&&!recovered)return route.fulfill({json:{unexpected:true}});
   if(action==='bootstrap')return route.fulfill({json:{profile,status,conversations:[]}});
   if(action==='status')return route.fulfill({json:status});
   return route.fulfill({json:{enabled:false}});
  });
  await authPage.clock.setFixedTime(new Date('2026-12-16T09:00:00Z'));
  await authPage.goto(base+'/index.html');
  assert.ok(await authPage.locator('.seasonal-flake').count()>0);
  await authPage.getByRole('button',{name:'Ro‘yxatdan o‘tish',exact:true}).click();
  assert.equal(await authPage.locator('.seasonal-flake').count(),0);
  await authPage.locator('.auth-seasonal-mark').waitFor({state:'visible'});
  await authPage.clock.setFixedTime(new Date());
  await authPage.getByText('Kamida 8 ta belgi.',{exact:true}).waitFor();
  await authPage.locator('#password').fill('é'.repeat(37));
  await authPage.getByText('Parol juda uzun. Uni qisqartiring.',{exact:true}).waitFor();
  await authPage.locator('#username').fill('synthetic_test');
  await authPage.locator('#password').fill('synthetic-password');
  await authPage.locator('#repeat').fill('different-password');
  assert.equal(await authPage.locator('#repeat').getAttribute('aria-invalid'),'true');
  await authPage.locator('#repeat').fill('synthetic-password');
  await authPage.getByText('Parollar mos keldi.',{exact:true}).waitFor();
  await authPage.locator('.auth-switch').getByRole('button',{name:'Kirish',exact:true}).click();
  assert.equal(await authPage.locator('#username').inputValue(),'synthetic_test');
  assert.equal(await authPage.locator('#password').inputValue(),'');
  assert.equal(await authPage.getByRole('button',{name:'Telegram orqali kirish',exact:true}).count(),0);
  assert.equal(await authPage.getByText('Yuristim hisobingizga kiring.',{exact:true}).count(),0);
  assert.ok(!assets.some(path=>/\/(?:chat-ui\.js|chat\.css|katex\/)/.test(path)));
  await authPage.locator('#username').fill('synthetic_test');
  await authPage.locator('#password').fill('synthetic-password');
  await authPage.locator('#submit').click();
  const retry=authPage.getByRole('button',{name:'Qayta urinish',exact:true});
  await retry.waitFor({state:'visible'});
  assert.match(await authPage.locator('.chat-status').textContent(),/Chat holatini yuklab bo‘lmadi/);
  assert.equal(await authPage.locator('#screen').getAttribute('aria-live'),null);
  recovered=true;
  await retry.click();
  await authPage.locator('.chat-status').waitFor({state:'hidden'});
  assert.ok(assets.includes('/chat-ui.js')&&assets.includes('/chat.css'));
  assert.ok(await authPage.evaluate(()=>typeof window.renderMathInElement==='function'));
 }finally{await authPage.close()}
 for(const mini of [false,true]){
  const signup=await browser.newPage({viewport:{width:390,height:844}});
  let finishMiniResume;
  const miniResumeGate=new Promise(resolve=>{finishMiniResume=resolve});
  try{
   const actions=[],profileID='22222222-2222-4222-8222-222222222222';
   const session={access_token:'synthetic',refresh_token:'synthetic',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:profileID}};
   await signup.route('https://telegram.org/js/telegram-web-app.js',route=>route.fulfill({contentType:'application/javascript',body:''}));
   if(mini)await signup.addInitScript(()=>{window.Telegram={WebApp:{initData:'synthetic-signed-init-data',ready(){},expand(){},onEvent(){}}}});
   await signup.route('https://oauth.telegram.org/auth?*',route=>route.fulfill({status:302,headers:{location:base+'/index.html?telegram=success'}}));
   await signup.route('**/api/telegram?*',route=>{
    const action=new URL(route.request().url()).searchParams.get('action');
    actions.push(action);
    if(action==='signup'){
     assert.equal(route.request().method(),'POST');
     return route.fulfill({json:{url:'https://oauth.telegram.org/auth?state=fixture'}});
    }
    return route.fulfill({json:{session}});
   });
   await signup.route('**/api/auth',async route=>{
    const data=route.request().postDataJSON();actions.push(data.action);
    if(data.action==='mini_resume'){
     await miniResumeGate;
     return route.fulfill({status:404,json:{code:'telegram_unlinked'}});
    }
    if(data.action==='telegram_signup'){
     assert.equal(data.platform,'mini');assert.equal(data.initData,'synthetic-signed-init-data');
     return route.fulfill({json:{session}});
    }
    if(data.action==='profile')return route.fulfill({json:{...profile,id:profileID,telegram_id:123,onboarding_completed:true}});
    return route.fulfill({status:400,json:{code:'invalid_request'}});
   });
   await signup.route('**/api/chat',route=>route.fulfill({json:{profile,status,conversations:[]}}));
   if(mini)await signup.clock.setFixedTime(new Date('2026-12-17T07:00:00+05:00'));
   await signup.goto(base+'/index.html');
   if(mini){
    await signup.getByRole('heading',{name:'Ma’lumotlaringiz yuklanmoqda…',exact:true}).waitFor();
    const owl=signup.locator('.auth-loading-owl');
    await signup.locator('.auth-loading-owl.is-flying').waitFor({state:'visible'});
    assert.equal(await owl.evaluate(image=>getComputedStyle(image).animationName),'owl-fly-in');
    const flight=await owl.evaluate(image=>{
     const shell=image.closest('#shell').getBoundingClientRect();
     const animation=image.getAnimations().find(item=>item.animationName==='owl-fly-in');
     const duration=animation.effect.getTiming().duration;
     animation.pause();animation.currentTime=0;
     const start=image.getBoundingClientRect();
     animation.currentTime=duration*.45;
     const midway=image.getBoundingClientRect();
     animation.currentTime=duration;
     const landing=image.getBoundingClientRect();
     return {offscreen:start.right<=shell.left,inside:midway.right>shell.left&&midway.left<landing.left,centered:Math.abs(landing.left+landing.width/2-shell.left-shell.width/2)<2};
    });
    assert.deepEqual(flight,{offscreen:true,inside:true,centered:true});
    assert.equal(await signup.locator('.loading-flake').count(),6);
    assert.equal(await signup.getByText('Hisobingiz tekshirilmoqda.',{exact:true}).count(),0);
    await signup.emulateMedia({reducedMotion:'reduce'});
    await signup.waitForFunction(()=>!document.querySelector('.loading-flake'));
    assert.equal(await owl.evaluate(image=>getComputedStyle(image).animationName),'none');
    finishMiniResume();
    await signup.clock.setFixedTime(new Date());
    await signup.emulateMedia({reducedMotion:'no-preference'});
    await signup.evaluate(()=>{
     document.addEventListener('animationstart',event=>{
      if(event.animationName!=='owl-fly-in')return;
      const flight=event.target.getAnimations().find(animation=>animation.animationName==='owl-fly-in');
      flight?.finished.then(()=>{document.documentElement.dataset.owlLanded='true'},()=>{});
     });
    });
   }
   await signup.getByRole('button',{name:mini?'Boshlash':'Telegram bilan davom etish',exact:true}).click();
   await signup.locator('#shell.chat-active').waitFor();
   if(mini)assert.equal(await signup.locator('html').getAttribute('data-owl-landed'),'true');
   assert.deepEqual(actions,mini?['mini_resume','telegram_signup','profile']:['signup','exchange','profile']);
   assert.equal(await signup.locator('#username').count(),0);
  }finally{finishMiniResume();await signup.close()}
 }
 const adminPage=await browser.newPage({viewport:{width:390,height:844}});
 try{
  let snapshots=0;
  await adminPage.route('**/api/admin',route=>{
   snapshots++;
   if(snapshots===2)return route.fulfill({status:503,json:{error:'unavailable'}});
   return route.fulfill({json:{total:26,matched:26,as_of:new Date().toISOString(),users:[{username:'synthetic_owner',display_name:'Synthetic owner'}]}});
  });
  await adminPage.goto(base+'/admin.html');
  await adminPage.getByRole('heading',{name:'Synthetic owner',exact:true}).waitFor();
  await adminPage.getByRole('button',{name:'Keyingi',exact:true}).click();
  await adminPage.getByText('Xizmat vaqtincha mavjud emas.',{exact:true}).waitFor();
  assert.equal(await adminPage.getByRole('heading',{name:'Synthetic owner',exact:true}).isVisible(),true);
  const refreshed=adminPage.waitForRequest(r=>r.url().endsWith('/api/admin'));
  await adminPage.getByRole('button',{name:'Yangilash',exact:true}).click();
  assert.equal((await refreshed).postDataJSON().offset,0);
 }finally{await adminPage.close()}
 console.log(JSON.stringify({browser:'Chromium',actual_parsers:{text_pdf:true,scanned_pdf:true,docx_over_6kb:true,jpeg_empty_mime:true},picker_connected:true,consented_streaming_ui:true,server_validation:true,phone_sized_jpeg_png_webp_flow:true,png_over_5mb_prepared_locally:true,actual_heic_conversion:true,fake_microphone_worklet_playback_mute_cleanup:true,mic_pauses_through_audio_playback_and_skipped_replies:true,telegram_first_web_and_mini_onboarding:true,provider:'MOCKED - no real provider claim'}));
}catch(e){await page.screenshot({path:'/tmp/yuristim-browser-failure.png'});console.error(JSON.stringify({ui:await page.locator('#screen').innerText(),pageErrors:failures}));throw e}finally{await context.close();await browser.close();await new Promise(r=>server.close(r))}
