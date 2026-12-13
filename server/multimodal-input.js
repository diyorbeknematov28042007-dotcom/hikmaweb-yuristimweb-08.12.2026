// Provider payload builders only. Activation requires server-side authorization, model allowlist,
// tested vision token reservation, one-time attachment lease, and privacy consent.
import {sniffAttachment,MAX_ANALYSIS_BYTES} from './attachments.js';
const imageTypes=new Set(['image/png','image/jpeg','image/webp']);
const error=code=>Object.assign(Error(code),{code});
export function mediaParts(config,files,{confirmedNonPrivate=false,approvedPaidModel=false}={}){
 if(!Array.isArray(files)||!files.length||files.length>10)throw error('attachment_limit');
 if(config?.provider==='gemini'){
  // No user uploads to the current free Gemini preview. A future paid/private route needs explicit approval.
  if(config.free_preview||!approvedPaidModel)throw error('attachment_provider_disabled');
 }else if(config?.provider!=='openai'||config.mode!=='work'||config.free_preview||!approvedPaidModel)throw error('attachment_provider_disabled');
 if(!confirmedNonPrivate&&config.provider==='gemini')throw error('attachment_consent_required');
 let total=0;
 return files.map(f=>{
  if(!f||!imageTypes.has(f.mime)||!(f.bytes instanceof Uint8Array)||!sniffAttachment(f.bytes,f.mime))throw error('attachment_type');
  total+=f.bytes.length;if(total>MAX_ANALYSIS_BYTES)throw error('attachment_limit');
  const data=Buffer.from(f.bytes).toString('base64');
  return config.provider==='gemini'?{inlineData:{mimeType:f.mime,data}}:{type:'input_image',image_url:'data:'+f.mime+';base64,'+data,detail:'high'};
 });
}
export function buildImageMessage(config,text,files,authorization){
 if(typeof text!=='string'||!text.trim()||text.length>100000)throw error('attachment_invalid');
 const media=mediaParts(config,files,authorization);
 return config.provider==='gemini'?{role:'user',parts:[{text},...media]}:{role:'user',content:[{type:'input_text',text},...media]};
}
