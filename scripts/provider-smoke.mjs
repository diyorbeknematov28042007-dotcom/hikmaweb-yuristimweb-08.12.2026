// Explicit opt-in only. Runs in Vercel's build environment; never exports keys,
// audio, transcripts or tokens. Uses only public synthetic material, no OpenAI.
import {readFile} from 'node:fs/promises';
import {verifyGeminiPublicImageTokens,providerStream} from '../server/providers.js';
import {liveEnabled,liveTokenRequest,liveKey,LIVE_MODEL,LIVE_SECONDS} from '../server/live-voice.js';
import {liveSocketUrl,liveSetup,pcmBase64} from '../live-voice.js';
if(process.env.YURISTIM_PROVIDER_SMOKE!=='true'){
 if(process.argv.includes('--if-enabled'))process.exit(0);
 console.error('provider_smoke: blocked; explicitly enable YURISTIM_PROVIDER_SMOKE with a verified free-tier project');process.exit(2);
}
const result={text:false,image:false,live_setup:false,live_audio:false,live_transcription:false};let stage='configuration';
const fail=code=>{throw Object.assign(Error('provider smoke failed'),{safeCode:code})};
try{
 if(!liveEnabled())fail('free_tier_or_key_not_configured');
 const config={mode:'chat',provider:'gemini',model:'gemini-3.5-flash-lite',enabled:true,free_preview:true,max_input_tokens:12000,max_output_tokens:128};
 const {jpeg}=JSON.parse(await readFile(new URL('./fixtures/public-blue.json',import.meta.url),'utf8'));
 for(const kind of ['text','image']){
  stage=kind;
  const messages=[{role:'user',content:kind==='text'?'Public synthetic training material. The sample agreement requires written notice. What form of notice does this fictional agreement require?':'Name the dominant color in this synthetic image. Answer with the color only.'}];
  const images=kind==='image'?[{inlineData:{mimeType:'image/jpeg',data:jpeg}}]:[];
  await verifyGeminiPublicImageTokens(config,messages,'Answer this public synthetic test briefly in English.',images,AbortSignal.timeout(15000));
  let text='',usage=false,terminal=false;
  for await(const e of providerStream(config,messages,'Answer this public synthetic test briefly in English.',AbortSignal.timeout(20000),fetch,{publicImages:images})){
   if(e.type==='delta')text+=e.text;if(e.type==='usage')usage=true;if(e.type==='terminal')terminal=true;
  }
  if(!usage||!terminal||!(kind==='image'?/blue/i.test(text):/writ/i.test(text)))fail('unexpected_synthetic_answer');
  result[kind]=true;
 }
 stage='live';
 const payload=liveTokenRequest('uz');
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':liveKey()},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
 if(!r.ok)fail('token_http_'+r.status);
 const token=await r.json();
 const grant={token:token.name,model:LIVE_MODEL,setup:payload.bidiGenerateContentSetup,expires_at:payload.expireTime,seconds:LIVE_SECONDS};
 await new Promise((resolve,reject)=>{
  const ws=new WebSocket(liveSocketUrl(grant));let finished=false,queue=Promise.resolve();
  const end=error=>{if(finished)return;finished=true;clearTimeout(timer);try{ws.close()}catch{};if(error)reject(error);else resolve()};
  const error=code=>Object.assign(Error('live smoke failed'),{safeCode:code});
  const timer=setTimeout(()=>end(error('live_timeout')),20000);
  ws.onopen=()=>ws.send(JSON.stringify(liveSetup(grant)));
  ws.onerror=()=>end(error('live_socket_error'));
  ws.onclose=()=>{if(!finished)end(error('live_closed_before_reply'))};
  ws.onmessage=e=>{queue=queue.then(async()=>{
   const raw=typeof e.data==='string'?e.data:await e.data.text();const x=JSON.parse(raw);
   if(x.error)return end(error('live_provider_error'));
   if(Object.hasOwn(x,'setupComplete')){
    result.live_setup=true;
    ws.send(JSON.stringify({realtimeInput:{audio:{data:pcmBase64(new ArrayBuffer(3200)),mimeType:'audio/pcm;rate=16000'}}}));
    ws.send(JSON.stringify({realtimeInput:{audioStreamEnd:true}}));
    ws.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text:'Say only Salom in Uzbek.'}]}],turnComplete:true}}));
   }
   const s=x.serverContent;if(!s)return;
   if(s.modelTurn?.parts?.some(p=>p.inlineData?.mimeType?.startsWith('audio/pcm')&&p.inlineData.data))result.live_audio=true;
   if(s.outputTranscription?.text?.trim())result.live_transcription=true;
   if(s.turnComplete&&result.live_audio&&result.live_transcription)end();
  }).catch(()=>end(error('live_invalid_message')))};
 });
 console.log(JSON.stringify({event:'provider_smoke',result,scope:'real Gemini API; synthetic material; no microphone or physical device test'}));
}catch(e){
 console.error(JSON.stringify({event:'provider_smoke',stage,result,error:e.safeCode||(['provider_rate','provider_credentials','attachment_token_check_failed'].includes(e.code)?e.code:'integration_failed')}));process.exitCode=1;
}
