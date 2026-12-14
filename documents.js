// Local document processing. No file bytes are sent to third-party conversion services.
import {PUBLIC_TEXT_BYTES,PUBLIC_FILE_BYTES,PUBLIC_IMAGE_SOURCE_BYTES,PUBLIC_IMAGE_PIXELS,PUBLIC_IMAGE_BYTES,selectedImageMime} from './attachment-policy.js';
import {heicDimensions} from './image-source.js';
const cache=new Map();
function loadScript(url){if(!cache.has(url))cache.set(url,new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=()=>{cache.delete(url);reject(Error('fileError'))};document.head.append(s)}));return cache.get(url)}
export const isSupported=name=>/\.(txt|md|csv|json|pdf|docx)$/i.test(name);
async function openLocalPdf(file){
 const pdfjs=await import('/vendor/pdf/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf/pdf.worker.mjs';
 return pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,maxImageSize:16000000,enableXfa:false,standardFontDataUrl:'/vendor/pdf/standard_fonts/',cMapUrl:'/vendor/pdf/cmaps/',cMapPacked:true,wasmUrl:'/vendor/pdf/wasm/'});
}
export function verifyZipLimits(bytes,maxExpanded=30*1024*1024){
 const d=new DataView(bytes);let end=-1;for(let i=d.byteLength-22;i>=Math.max(0,d.byteLength-65557);i--){if(d.getUint32(i,true)===0x06054b50){end=i;break}}
 if(end<0)throw Error('fileError');const count=d.getUint16(end+10,true),size=d.getUint32(end+12,true),offset=d.getUint32(end+16,true);if(count===65535||count>2000||offset+size>end)throw Error('fileError');
 let at=offset,total=0;for(let i=0;i<count;i++){if(at+46>d.byteLength||d.getUint32(at,true)!==0x02014b50)throw Error('fileError');if(d.getUint16(at+8,true)&1)throw Error('fileError');total+=d.getUint32(at+24,true);if(total>maxExpanded)throw Error('fileError');at+=46+d.getUint16(at+28,true)+d.getUint16(at+30,true)+d.getUint16(at+32,true);if(at>offset+size)throw Error('fileError')}
}
export async function extractDocument(file,limit=90000){
 if(!isSupported(file.name))throw Error('fileError');let text='';
 if(/\.pdf$/i.test(file.name)){
  const task=await openLocalPdf(file);
  try{const pdf=await task.promise;if(pdf.numPages>150)throw Error('fileError');for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n);const content=await page.getTextContent();text+='[PAGE '+n+']\n'+content.items.map(item=>typeof item.str==='string'?item.str+(item.hasEOL?'\n':' '):'').join('')+'\n';if(text.length>limit)throw Error('fileError');page.cleanup()}if(!text.replace(/\[PAGE \d+\]/g,'').trim())throw Error('scanUnsupported')}finally{await task.destroy()}
 }else if(/\.docx$/i.test(file.name)){
  const bytes=await file.arrayBuffer();verifyZipLimits(bytes);await loadScript('/vendor/mammoth.js');const result=await window.mammoth.extractRawText({arrayBuffer:bytes});text=result.value;
 }else text=await file.text();
 if(!text.trim()||text.length>limit||text.includes('\0'))throw Error('fileError');return text;
}
export async function downloadWord(text){
 await loadScript('/vendor/docx.js');
 const d=window.docx;if(!d?.Document||!d?.Packer)throw Error('failed');
 const children=String(text).split(/\r?\n/).map(line=>new d.Paragraph({children:[new d.TextRun({text:line,font:'Calibri',size:24})],spacing:{after:100}}));
 const doc=new d.Document({sections:[{properties:{page:{margin:{top:1440,right:1440,bottom:1440,left:1440}}},children}]});
 const blob=await d.Packer.toBlob(doc);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Yuristim-'+new Date().toISOString().slice(0,10)+'.docx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}

// Re-encode locally: no original photo, HEIC bytes or EXIF go to a conversion service.
export async function preparePublicImage(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>PUBLIC_IMAGE_SOURCE_BYTES)throw Error('attachment_source_limit');
 const mime=selectedImageMime(file),heic=mime==='image/heic'||mime==='image/heif';
 if(heic)heicDimensions(await file.arrayBuffer());
 const urls=[];let canvas=null;
 async function decode(blob){
  const url=URL.createObjectURL(blob);urls.push(url);const img=new Image();
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{img.onload=img.onerror=null;reject(Error('attachment_decode'))},15000);img.onload=()=>{clearTimeout(timer);resolve()};img.onerror=()=>{clearTimeout(timer);reject(Error('attachment_decode'))};img.src=url});
  return img;
 }
 try{
  let img;
  const source=file.type===mime?file:file.slice(0,file.size,mime);
  try{img=await decode(source)}catch(e){
   if(!heic)throw e;
   // Safari uses its native HEIC decoder. Other browsers load this CSP-safe
   // decoder lazily from this origin; no unsafe-eval or external upload.
   try{const {heicTo}=await import('/vendor/heic-to.js');const blob=await heicTo({blob:source,type:'image/jpeg',quality:.85});img=await decode(blob)}catch{throw Error('attachment_decode')}
  }
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>PUBLIC_IMAGE_PIXELS)throw Error('attachment_pixel_limit');
  const scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('attachment_decode');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const q of [.85,.7,.5]){
   const encoded=canvas.toDataURL('image/jpeg',q);
   if(encoded.startsWith('data:image/jpeg;base64,')&&encoded.length-23<=Math.ceil(PUBLIC_IMAGE_BYTES/3)*4)return encoded.slice(23);
  }
  throw Error('attachment_encode');
 }finally{if(canvas)canvas.width=canvas.height=0;for(const url of urls)URL.revokeObjectURL(url)}
}

// A bounded visual fallback for public PDFs, including mixed text/scanned pages.
// Do not silently omit unreadable pages or send any original PDF bytes.
export async function preparePublicPdf(file,{textBytes=PUBLIC_TEXT_BYTES,slots=3,allowImages=false,openPdf,makeCanvas=()=>document.createElement('canvas')}={}){
 if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>PUBLIC_FILE_BYTES||!/\.pdf$/i.test(file.name)||!Number.isSafeInteger(slots)||slots<1||slots>3||!Number.isSafeInteger(textBytes)||textBytes<0||textBytes>PUBLIC_TEXT_BYTES)throw Error('fileError');
 const task=await (openPdf||openLocalPdf)(file);
 try{
  const pdf=await task.promise;
  if(!Number.isSafeInteger(pdf.numPages)||pdf.numPages<1||pdf.numPages>150)throw Error('fileError');
  let text='',visual=false;
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n);
   try{
    const content=await page.getTextContent(),pageText=content.items.map(item=>typeof item.str==='string'?item.str+(item.hasEOL?'\n':' '):'').join('');
    // A text layer can consist solely of a page number or header. Small pages with
    // little text use the visual route, rather than pretending the scan was read.
    if(pageText.trim().length<40){visual=true;break}
    text+='[PAGE '+n+']\n'+pageText+'\n';
    if(new TextEncoder().encode(text).length>textBytes)throw Error('attachment_text_limit');
   }finally{page.cleanup()}
  }
  if(!visual&&text.trim())return [{text}];
  if(!allowImages)throw Error('scanUnsupported');
  if(pdf.numPages>slots)throw Error('scanPageLimit');
  const result=[];
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n),canvas=makeCanvas();
   try{
    const base=page.getViewport({scale:1}),long=Math.max(base.width,base.height);
    if(!Number.isFinite(long)||long<=0||base.width<=0||base.height<=0)throw Error('fileError');
    const viewport=page.getViewport({scale:1280/long});
    canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('fileError');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    await page.render({canvasContext:ctx,canvas,viewport,background:'#ffffff',annotationMode:0}).promise;
    let data='';
    for(const q of [.9,.75,.55]){
     const encoded=canvas.toDataURL('image/jpeg',q);
     if(encoded.startsWith('data:image/jpeg;base64,')&&encoded.length-23<=819200){data=encoded.slice(23);break}
    }
    if(!data)throw Error('fileError');
    result.push({publicImage:data,page:n});
   }finally{canvas.width=canvas.height=0;page.cleanup()}
  }
  return result;
 }finally{await task.destroy()}
}
