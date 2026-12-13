// Synchronous image-analysis pilot. Server-only; never persist bytes or native image payloads.
import {GatewayError,calculateCost,reservation} from './providers.js';
import {authorizeAttachmentPilot} from './attachment-service.js';
import {validateAttachmentBatch,readPrivateAttachment,sniffAttachment} from './attachments.js';
import {buildImageMessage} from './multimodal-input.js';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function fail(code,status=400){throw new GatewayError(code,status)}
export function imageIds(body,platform,durable=false){
 if(body.attachment_ids===undefined)return [];
 const ids=body.attachment_ids;
 if(!Array.isArray(ids)||ids.length>3||ids.some(x=>typeof x!=='string'||!uuid.test(x))||new Set(ids.map(x=>x.toLowerCase())).size!==ids.length)fail('attachment_invalid');
 if(ids.length&&(platform!=='web'&&platform!=='mini'||body.mode!=='work'||durable||body.regenerate===true||body.attachment_consent!==true))fail('attachment_provider_disabled',403);
 return ids.map(x=>x.toLowerCase());
}
export function visionConfigured(config,env=process.env){
 return env.ATTACHMENTS_ANALYSIS_ENABLED==='true'&&env.ATTACHMENTS_TOKEN_COUNT_APPROVED==='true'&&config?.provider==='openai'&&config.mode==='work'&&config.enabled===true&&config.free_preview===false&&typeof config.model==='string'&&/^[-\w.:]{1,100}$/.test(config.model)&&env.ATTACHMENTS_VISION_MODEL===config.model&&Boolean(env.OPENAI_API_KEY);
}
// The image count endpoint must be verified for the exact configured model and account before enabling.
// Reserve the entire configured input ceiling before any provider request, not the base64 length.
export function imageBudget(config,messages,prompt){
 reservation(config,messages,prompt); // existing text validation and pricing checks
 const input=Number(config.max_input_tokens),output=Number(config.max_output_tokens);
 if(!Number.isSafeInteger(input)||input<1||!Number.isSafeInteger(output)||output<1||!Number.isSafeInteger(input+output))fail('pricing_unconfigured',503);
 return {reserve:Math.max(1,calculateCost(config,input,output).credits),tokens:input+output};
}
// Bounded image dimension header checks. This is NOT a full decoder/malware scan.
export function imageDimensions(bytes,mime){
 if(!sniffAttachment(bytes,mime))fail('attachment_type');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
 const ascii=(at,s)=>at+s.length<=n&&[...s].every((c,i)=>bytes[at+i]===c.charCodeAt(0));
 let width=0,height=0;
 if(mime==='image/png'){
  if(n<33||d.getUint32(8)!==13||!ascii(12,'IHDR'))fail('attachment_type');
  width=d.getUint32(16);height=d.getUint32(20);
  // Reject animated PNG and require an actual IDAT and IEND chunk.
  let at=8,idat=false,end=false;
  while(at+12<=n){const size=d.getUint32(at);if(size>n-at-12)fail('attachment_type');if(ascii(at+4,'acTL'))fail('attachment_type');if(ascii(at+4,'IDAT')&&size>0)idat=true;if(ascii(at+4,'IEND')){end=size===0&&at+12===n;break}at+=12+size}
  if(!idat||!end)fail('attachment_type');
 }else if(mime==='image/jpeg'){
  if(n<12||bytes[n-2]!==255||bytes[n-1]!==217)fail('attachment_type');
  let at=2;
  while(at+4<=n&&bytes[at]===255){while(at<n&&bytes[at]===255)at++;const marker=bytes[at++];if(marker===218||marker===217)break;if(at+2>n)break;const len=d.getUint16(at);if(len<2||at+len>n)fail('attachment_type');if([192,193,194].includes(marker)&&len>=8){height=d.getUint16(at+3);width=d.getUint16(at+5);break}at+=len}
 }else if(mime==='image/webp'){
  if(n<30||d.getUint32(4,true)+8!==n)fail('attachment_type');
  let at=12,visual=false;
  while(at+8<=n){const size=d.getUint32(at+4,true),p=at+8;if(size>n-p||p+size+(size%2)>n)fail('attachment_type');
   if(ascii(at,'ANIM')||ascii(at,'ANMF'))fail('attachment_type');
   if(ascii(at,'VP8X')){if(size!==10||bytes[p]&2)fail('attachment_type');width=1+bytes[p+4]+256*bytes[p+5]+65536*bytes[p+6];height=1+bytes[p+7]+256*bytes[p+8]+65536*bytes[p+9]}
   else if(ascii(at,'VP8 ')&&size>=10&&bytes[p+3]===157&&bytes[p+4]===1&&bytes[p+5]===42){const w=d.getUint16(p+6,true)&16383,h=d.getUint16(p+8,true)&16383;if(width&&(width!==w||height!==h))fail('attachment_type');width=w;height=h;visual=true}
   else if(ascii(at,'VP8L')&&size>=5&&bytes[p]===47){const bits=d.getUint32(p+1,true),w=(bits&16383)+1,h=((bits>>>14)&16383)+1;if(width&&(width!==w||height!==h))fail('attachment_type');width=w;height=h;visual=true}
   at=p+size+(size%2);
  }
  if(!visual)fail('attachment_type');
 }
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>4096||height>4096||width*height>12000000)fail('attachment_type');
 return {width,height};
}
export async function claimImageMessage(a,user,ids,config,text,{env=process.env,clock=Date.now,authorize=authorizeAttachmentPilot}={}){
 if(!visionConfigured(config,env))fail('attachment_provider_disabled',503);
 const limits=await authorize(a,user,{env});
 if(!Array.isArray(ids)||!ids.length||ids.length>Math.min(3,limits.count)||ids.some(x=>typeof x!=='string'||!uuid.test(x))||new Set(ids).size!==ids.length)fail('attachment_invalid');
 const r=await a.rpc('attachment_consume_images_v1',{p_user:user,p_ids:ids});
 if(r.error)fail(['attachment_not_ready','attachment_invalid','attachment_limit'].includes(r.error.message)?r.error.message:'database_error',409);
 const rows=r.data;
 if(!Array.isArray(rows)||rows.length!==ids.length||rows.some(x=>!ids.includes(x.id)||x.state!=='consumed'))fail('attachment_not_ready',409);
 validateAttachmentBatch(rows,user,limits.count===10,{clock});
 const files=[];
 try{for(const id of ids){const row=rows.find(x=>x.id===id);const f=await readPrivateAttachment(a.storage,{...row,state:'ready'},user,{clock});files.push(f);imageDimensions(f.bytes,f.mime)}return buildImageMessage(config,text,files,{approvedPaidModel:true})}
 catch(e){if(e instanceof GatewayError)throw e;fail(['attachment_type','attachment_invalid','attachment_expired','attachment_not_ready'].includes(e?.code)?e.code:'attachment_invalid',400)}
 finally{for(const f of files)f.bytes.fill(0)}
}
