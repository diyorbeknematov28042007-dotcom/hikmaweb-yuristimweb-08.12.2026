// Free-preview public attachments. Raw document text and images are not stored in chat history.
import {GatewayError} from './providers.js';
import {imageDimensions} from './image-analysis.js';
import {PUBLIC_TEXT_BYTES,PUBLIC_IMAGE_BYTES,PUBLIC_FILE_COUNT} from '../attachment-policy.js';
export {PUBLIC_TEXT_BYTES,PUBLIC_IMAGE_BYTES,PUBLIC_FILE_COUNT};
const fail=(code='attachment_invalid',status=400)=>{throw new GatewayError(code,status)};
export function publicAttachmentEnabled(config,env=process.env){
 return config?.mode==='chat'&&config.provider==='gemini'&&config.free_preview===true&&config.enabled===true&&config.model==='gemini-3.5-flash-lite'&&Boolean(env.GEMINI_API_KEY);
}
export function validatePublicAttachments(body,platform,durable,config,privateCheck,env=process.env){
 const raw=body.public_attachments;
 if(raw===undefined)return {documents:[],images:[],count:0};
 if(!['web','mini'].includes(platform)||durable||body.regenerate===true||body.mode!=='chat'||body.attachment_ids!==undefined||!publicAttachmentEnabled(config,env))fail('attachment_provider_disabled',403);
 if(body.public_attachment_consent!==true||body.general_question!==true)fail('free_preview_notice');
 if(!Array.isArray(raw)||raw.length<1||raw.length>PUBLIC_FILE_COUNT)fail();
 const documents=[],images=[];let bytes=0;
 for(const f of raw){
  if(!f||typeof f!=='object'||Array.isArray(f))fail();
  if(f.kind==='text'){
   if(typeof f.text!=='string'||!f.text.trim()||f.text.includes('\0')||Object.keys(f).some(k=>!['kind','text'].includes(k)))fail();
   bytes+=Buffer.byteLength(f.text,'utf8');if(bytes>PUBLIC_TEXT_BYTES)fail('context_too_long',413);
   if(privateCheck(f.text))fail('free_preview_private');
   documents.push(f.text);
  }else if(f.kind==='image'){
   if(env.PUBLIC_IMAGE_PREVIEW_ENABLED!=='true')fail('attachment_provider_disabled',503);
   if(Object.keys(f).some(k=>!['kind','data'].includes(k))||typeof f.data!=='string'||f.data.length>Math.ceil(PUBLIC_IMAGE_BYTES/3)*4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(f.data))fail();
   const decoded=Buffer.from(f.data,'base64');
   if(decoded.length>PUBLIC_IMAGE_BYTES||decoded.toString('base64')!==f.data)fail();
   try{const dim=imageDimensions(decoded,'image/jpeg');if(dim.width>1280||dim.height>1280)fail()}finally{decoded.fill(0)}
   images.push({inlineData:{mimeType:'image/jpeg',data:f.data}});
  }else fail();
 }
 return {documents,images,count:raw.length};
}
export const publicAttachmentMarker=count=>'[YURISTIM_PUBLIC_ATTACHMENT: '+count+'; original material is not retained in chat history]';
export function publicDocumentContext(text,docs){
 return text+docs.map((d,i)=>'\n\n[PUBLIC DOCUMENT '+(i+1)+']\n'+d+'\n[/PUBLIC DOCUMENT]').join('');
}
