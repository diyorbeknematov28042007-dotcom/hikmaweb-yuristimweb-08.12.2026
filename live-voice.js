// Direct, short-lived WebSocket session. No permanent key, persistent audio or transcripts.
const LIVE_MODEL='gemini-3.8-live';
const SOCKET='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
let activeLive=null,pendingRelease=Promise.resolve();
function releaseLiveSession(api,sessionId,metered){
 const controller=new AbortController();
 let timer;
 const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve()},3000)});
 const release=Promise.resolve().then(()=>api('live_session',{session_id:sessionId,state:'closed',...(metered?{metered:true}:{})},controller.signal)).catch(()=>{});
 return Promise.race([release,timeout]).finally(()=>clearTimeout(timer));
}
export async function requestLiveGrant(api,body,signal){
 // An ambiguous HTTP response reuses the same request ID. The backend replays
 // only its short-lived grant, never requests a second provider token.
 for(let attempt=0;;attempt++){
  try{return await api('live_token',body,signal)}catch(e){
   if(signal?.aborted||attempt>=2||!(e instanceof TypeError||e.message==='live_pending'))throw e;
   await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'))};const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve()},500*(attempt+1));signal?.addEventListener('abort',abort,{once:true})});
  }
 }
}
export function liveSocketUrl(grant,now=Date.now()){
 if(grant?.model!==LIVE_MODEL||grant.seconds!==120||!Number.isFinite(Date.parse(grant.expires_at))||Date.parse(grant.expires_at)<=now||Date.parse(grant.expires_at)>now+125000)throw Error('live_invalid');
 if(grant.transport==='relay'){
  const url=new URL(grant.relay_url);
  if(url.protocol!=='wss:'||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/live/'+grant.session_id||typeof grant.ticket!=='string'||!/^[\w-]{43}$/.test(grant.ticket))throw Error('live_invalid');
  return url.href;
 }
 if(typeof grant.token!=='string'||!/^auth_tokens\/[-\w.]{8,8192}$/.test(grant.token))throw Error('live_invalid');
 const u=new URL(SOCKET);u.searchParams.set('access_token',grant.token);return u.href;
}
export function pcmBase64(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==3200)throw Error('live_audio_invalid');
 return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}
export function decodePCM(data){
 if(typeof data!=='string'||data.length>768000||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw Error('live_audio_invalid');
 const raw=atob(data);if(!raw.length||raw.length%2)throw Error('live_audio_invalid');
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer),floats=new Float32Array(bytes.length/2);
 for(let i=0;i<floats.length;i++)floats[i]=view.getInt16(i*2,true)/32768;
 return floats;
}
export function liveSetup(grant){
 const c=grant.setup;
 if(!c||c.model!=='models/'+LIVE_MODEL||!Array.isArray(c.generationConfig?.responseModalities)||c.generationConfig.responseModalities.length!==1||c.generationConfig.responseModalities[0]!=='AUDIO'||typeof c.systemInstruction?.parts?.[0]?.text!=='string')throw Error('live_invalid');
 return {setup:{model:'models/'+LIVE_MODEL,generationConfig:{responseModalities:['AUDIO']},systemInstruction:c.systemInstruction,inputAudioTranscription:{},outputAudioTranscription:{}}};
}
export function supportedLive(){
 return Boolean(navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode&&window.WebSocket);
}
// Local amplitude only: no new audio transport, recording or persistence.
export function voiceLevel(samples){
 if(!samples?.length)return 0;
 let sum=0,count=0;
 for(let i=0;i<samples.length;i+=4){const n=samples[i];if(!Number.isFinite(n))continue;sum+=n*n;count++}
 return count?Math.min(1,Math.sqrt(sum/count)*3):0;
}
export function createLiveSession({api,lang,onState=()=>{},onTranscript=()=>{},onSeconds=()=>{},onLevel=()=>{}}){
 let closed=false,ready=false,muted=false,started=false,ctx=null,stream=null,socket=null,source=null,worklet=null,gain=null,nextTime=0,timer=null,connectTimer=null,deadline=0,thinkingTimer=null,heardSpeech=false,lastSpeech=0,sessionId=null,metered=false;
 let receivingReply=false,skippingReply=false,capturing=false,captureGeneration=0;
 const players=new Set(),controller=new AbortController();
 function level(n){try{onLevel(n)}catch{}}
 function clearThinking(){clearTimeout(thinkingTimer);thinkingTimer=null;heardSpeech=false;lastSpeech=0}
 function updateCapture(){
  const enabled=ready&&!closed&&!muted&&!receivingReply&&!players.size;
  if(capturing===enabled)return;
  capturing=enabled;
  // Each resume gets a new generation so already-queued microphone frames are dropped.
  worklet.port.postMessage(enabled?++captureGeneration:0);
 }
 function settlePlayback(){
  if(closed||!ready||players.size)return;
  level(0);
  if(receivingReply)return;
  clearThinking();
  updateCapture();
  onState(muted?'muted':'listening');
 }
 function trackInput(data){const v=new DataView(data);let sum=0;for(let i=0;i<v.byteLength;i+=8){const n=v.getInt16(i,true)/32768;sum+=n*n}const n=Math.min(1,Math.sqrt(sum/(v.byteLength/8))*3);level(n);if(n>.12){lastSpeech=Date.now();if(!heardSpeech){heardSpeech=true;onState('listening')}clearTimeout(thinkingTimer);thinkingTimer=setTimeout(()=>{if(capturing&&heardSpeech&&Date.now()-lastSpeech>=650){heardSpeech=false;level(0);onState('thinking')}},800)}}
 function clearPlayback(){for(const p of players){p.onended=null;try{p.stop();p.disconnect()}catch{}}players.clear();nextTime=ctx?.currentTime||0}
 function skipReply(){
  if(closed||skippingReply||(!receivingReply&&!players.size))return;
  skippingReply=receivingReply;
  clearPlayback();
  if(skippingReply){level(0);onState('skipping')}
  else settlePlayback();
 }
 function close(reason='stopped'){
  if(closed)return;closed=true;ready=false;controller.abort();clearTimeout(connectTimer);clearInterval(timer);clearThinking();level(0);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hide);
  if(activeLive===close)activeLive=null;
  if(sessionId)pendingRelease=releaseLiveSession(api,sessionId,metered);
  clearPlayback();if(worklet){worklet.port.onmessage=null;worklet.port.close();try{worklet.disconnect()}catch{}}
  for(const node of [source,gain])try{node?.disconnect()}catch{}
  stream?.getTracks().forEach(t=>{t.removeEventListener('ended',microphoneEnded);t.stop()});
  if(socket){socket.onopen=socket.onmessage=socket.onerror=socket.onclose=null;try{socket.close()}catch{}}
  if(ctx)ctx.close().catch(()=>{});onState(reason);
 }
 function hide(){close()}
 function visibility(){if(document.hidden)close()}
 function microphoneEnded(){close('microphoneEnded')}
 function send(data){
  if(closed||socket?.readyState!==WebSocket.OPEN)return;
  if(socket.bufferedAmount>256000){close('error');return}
  try{socket.send(JSON.stringify(data))}catch{close('error')}
 }
 function play(data,mime){
  if(closed||!ctx)return;if(typeof mime!=='string'||!/^audio\/pcm(?:;rate=24000)?$/.test(mime))throw Error('live_audio_invalid');
  const floats=decodePCM(data);clearThinking();level(voiceLevel(floats));const buffer=ctx.createBuffer(1,floats.length,24000);buffer.copyToChannel(floats,0);
  const at=Math.max(ctx.currentTime+.025,nextTime);if(at+buffer.duration-ctx.currentTime>30)throw Error('live_buffer_limit');
  const p=ctx.createBufferSource();p.buffer=buffer;p.connect(ctx.destination);players.add(p);p.onended=()=>{players.delete(p);p.disconnect();settlePlayback()};p.start(at);nextTime=at+buffer.duration;onState('speaking');
 }
 let messages=Promise.resolve();
 async function receive(e){
  const raw=typeof e.data==='string'?e.data:await e.data.text();
  if(closed)return;if(raw.length>1000000)throw Error('live_message_limit');
  const x=JSON.parse(raw);if(x.error||x.goAway){close(x.goAway?'expired':x.error?.code===429||x.error?.status==='RESOURCE_EXHAUSTED'?'providerLimit':'error');return}
  if(Object.hasOwn(x,'setupComplete')){
   if(ready)return;
   const ack=await api('live_session',{session_id:sessionId,state:'active',...(metered?{metered:true}:{})},controller.signal);
   if(closed)return;if(ack?.updated!==true)throw Error('live_expired');
   ready=true;clearTimeout(connectTimer);updateCapture();onState(muted?'muted':'listening');
   const tick=()=>{const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));onSeconds(seconds);if(!seconds)close('expired')};timer=setInterval(tick,250);tick();return;
  }
  if(!ready)return;
  const s=x.serverContent;if(!s)return;
  if(s.interrupted)clearPlayback();
  if(typeof s.inputTranscription?.text==='string')onTranscript('user',s.inputTranscription.text.slice(0,1500));
  if(typeof s.outputTranscription?.text==='string')onTranscript('assistant',s.outputTranscription.text.slice(0,1500));
  if(!s.interrupted&&!skippingReply){
   for(const part of s.modelTurn?.parts||[]){
    if(!part.inlineData?.data)continue;
    receivingReply=true;
    updateCapture();
    play(part.inlineData.data,part.inlineData.mimeType);
   }
  }
  if(s.turnComplete||s.interrupted){
   receivingReply=skippingReply=false;
   settlePlayback();
  }
 }
 async function start(){
  if(closed||started)return;started=true;onState('connecting');
  try{
   if(!supportedLive())throw Error('live_unsupported');
   activeLive?.();activeLive=close;
   document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',hide);if(document.hidden){close();return}
   // Create/resume audio context directly from user gesture; permission before token issuance.
   const A=window.AudioContext||window.webkitAudioContext;ctx=new A();await ctx.resume();
   if(closed)return;
   const captured=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   if(closed){captured.getTracks().forEach(t=>t.stop());return}stream=captured;
   stream.getAudioTracks().forEach(t=>t.addEventListener('ended',microphoneEnded,{once:true}));
   await ctx.audioWorklet.addModule('/live-pcm-worklet.js?v=2');if(closed)return;
   source=ctx.createMediaStreamSource(stream);worklet=new AudioWorkletNode(ctx,'yuristim-pcm',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});gain=ctx.createGain();gain.gain.value=0;source.connect(worklet);worklet.connect(gain);gain.connect(ctx.destination);
   worklet.port.onmessage=({data})=>{
    if(closed||!capturing||data?.generation!==captureGeneration)return;
    try{
     const audio=pcmBase64(data.buffer);
     trackInput(data.buffer);
     send({realtimeInput:{audio:{data:audio,mimeType:'audio/pcm;rate=16000'}}});
    }catch{close('error')}
   };
   await pendingRelease;if(closed)return;
   sessionId=crypto.randomUUID();
   connectTimer=setTimeout(()=>close('error'),18000);
   const grant=await requestLiveGrant(api,{lang,consent:'public_voice_v1',session_id:sessionId},controller.signal);if(closed)return;
   metered=grant.transport==='relay';
   if(grant.session_id!==sessionId)throw Error('live_invalid');
   deadline=Date.parse(grant.expires_at);
   const url=liveSocketUrl(grant),setup=metered?null:liveSetup(grant);
   socket=metered?new WebSocket(url,['yuristim-live-v1',grant.ticket]):new WebSocket(url);
   clearTimeout(connectTimer);
   connectTimer=setTimeout(()=>close('error'),12000);
   socket.onopen=()=>{if(!closed&&setup)send(setup)};
   socket.onmessage=e=>{messages=messages.then(()=>receive(e)).catch(()=>close('error'))};
   socket.onerror=()=>close(ready?'disconnected':'error');
   socket.onclose=e=>close(ready?(e.wasClean&&e.code===1000?'stopped':'disconnected'):'error');
   if(document.hidden){close();return}
  }catch(e){close(e?.name==='NotAllowedError'?'permission':['rate_limited','live_attempt_limit'].includes(e?.message)?'limit':e?.message==='live_expired'?'expired':e?.message==='live_in_progress'?'inProgress':e?.message==='live_capacity'?'capacity':e?.message==='live_provider_limit'?'providerLimit':['live_unavailable','live_unsupported'].includes(e?.message)?'unavailable':e?.message==='live_consent_required'?'consent':e?.message==='insufficient_credits'?'insufficient_credits':'error')}
 }
 function toggleMute(){
  if(closed||!ready)return muted;
  const wasCapturing=capturing;
  muted=!muted;
  stream?.getAudioTracks().forEach(t=>{t.enabled=!muted});
  updateCapture();
  if(wasCapturing&&muted)send({realtimeInput:{audioStreamEnd:true}});
  if(!closed&&!receivingReply&&!players.size)settlePlayback();
  return muted;
 }
 return {start,close,toggleMute,skipReply};
}
