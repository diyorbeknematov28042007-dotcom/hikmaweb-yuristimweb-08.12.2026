// Direct, short-lived WebSocket session. No permanent key, persistent audio or transcripts.
const LIVE_MODEL='gemini-3.8-live';
const SOCKET='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
export function liveSocketUrl(grant,now=Date.now()){
 if(grant?.model!==LIVE_MODEL||typeof grant.token!=='string'||!/^auth_tokens\/[-\w.]{8,8192}$/.test(grant.token)||grant.seconds!==120||!Number.isFinite(Date.parse(grant.expires_at))||Date.parse(grant.expires_at)<=now||Date.parse(grant.expires_at)>now+125000)throw Error('live_invalid');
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
export function createLiveSession({api,lang,onState=()=>{},onTranscript=()=>{},onSeconds=()=>{}}){
 let closed=false,ready=false,muted=false,started=false,ctx=null,stream=null,socket=null,source=null,worklet=null,gain=null,nextTime=0,timer=null,connectTimer=null,deadline=0;
 const players=new Set(),controller=new AbortController();
 function clearPlayback(){for(const p of players){try{p.stop();p.disconnect()}catch{}}players.clear();nextTime=ctx?.currentTime||0}
 function close(reason='stopped'){
  if(closed)return;closed=true;ready=false;controller.abort();clearTimeout(connectTimer);clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hide);
  clearPlayback();if(worklet){worklet.port.onmessage=null;worklet.port.close();try{worklet.disconnect()}catch{}}
  for(const node of [source,gain])try{node?.disconnect()}catch{}
  stream?.getTracks().forEach(t=>t.stop());
  if(socket){socket.onopen=socket.onmessage=socket.onerror=socket.onclose=null;try{socket.close()}catch{}}
  if(ctx)ctx.close().catch(()=>{});onState(reason);
 }
 function hide(){close()}
 function visibility(){if(document.hidden)close()}
 function send(data){
  if(closed||socket?.readyState!==WebSocket.OPEN)return;
  if(socket.bufferedAmount>256000){close('error');return}
  try{socket.send(JSON.stringify(data))}catch{close('error')}
 }
 function play(data,mime){
  if(closed||!ctx)return;if(typeof mime!=='string'||!/^audio\/pcm(?:;rate=24000)?$/.test(mime))throw Error('live_audio_invalid');
  const floats=decodePCM(data),buffer=ctx.createBuffer(1,floats.length,24000);buffer.copyToChannel(floats,0);
  const at=Math.max(ctx.currentTime+.025,nextTime);if(at+buffer.duration-ctx.currentTime>8)throw Error('live_buffer_limit');
  const p=ctx.createBufferSource();p.buffer=buffer;p.connect(ctx.destination);players.add(p);p.onended=()=>{players.delete(p);p.disconnect();if(!players.size&&!closed&&ready)onState(muted?'muted':'listening')};p.start(at);nextTime=at+buffer.duration;onState('speaking');
 }
 let messages=Promise.resolve();
 async function receive(e){
  const raw=typeof e.data==='string'?e.data:await e.data.text();
  if(closed)return;if(raw.length>1000000)throw Error('live_message_limit');
  const x=JSON.parse(raw);if(x.error||x.goAway){close(x.goAway?'expired':'error');return}
  if(Object.hasOwn(x,'setupComplete')){if(ready)return;ready=true;clearTimeout(connectTimer);onState(muted?'muted':'listening');worklet.port.postMessage(!muted);return}
  if(!ready)return;
  const s=x.serverContent;if(!s)return;
  if(s.interrupted)clearPlayback();
  if(typeof s.inputTranscription?.text==='string')onTranscript('user',s.inputTranscription.text.slice(0,1500));
  if(typeof s.outputTranscription?.text==='string')onTranscript('assistant',s.outputTranscription.text.slice(0,1500));
  if(!s.interrupted)for(const part of s.modelTurn?.parts||[])if(part.inlineData?.data)play(part.inlineData.data,part.inlineData.mimeType);
  if(s.turnComplete&&!players.size)onState(muted?'muted':'listening');
 }
 async function start(){
  if(closed||started)return;started=true;onState('connecting');
  try{
   if(!supportedLive())throw Error('live_unsupported');
   document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',hide);if(document.hidden){close();return}
   // Create/resume audio context directly from user gesture; permission before token issuance.
   const A=window.AudioContext||window.webkitAudioContext;ctx=new A();await ctx.resume();
   if(closed)return;
   const captured=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   if(closed){captured.getTracks().forEach(t=>t.stop());return}stream=captured;
   await ctx.audioWorklet.addModule('/live-pcm-worklet.js');if(closed)return;
   source=ctx.createMediaStreamSource(stream);worklet=new AudioWorkletNode(ctx,'yuristim-pcm',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});gain=ctx.createGain();gain.gain.value=0;source.connect(worklet);worklet.connect(gain);gain.connect(ctx.destination);worklet.port.postMessage(false);
   worklet.port.onmessage=e=>{if(!ready||muted||closed)return;try{send({realtimeInput:{audio:{data:pcmBase64(e.data),mimeType:'audio/pcm;rate=16000'}}})}catch{close('error')}};
   const grant=await api('live_token',{lang,consent:'public_voice_v1'},controller.signal);if(closed)return;
   deadline=Date.parse(grant.expires_at);const url=liveSocketUrl(grant),setup=liveSetup(grant);socket=new WebSocket(url);
   connectTimer=setTimeout(()=>close('error'),12000);
   socket.onopen=()=>{if(!closed)send(setup)};
   socket.onmessage=e=>{messages=messages.then(()=>receive(e)).catch(()=>close('error'))};
   socket.onerror=()=>close('error');socket.onclose=()=>close(ready?'stopped':'error');
   if(document.hidden){close();return}
   const tick=()=>{const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));onSeconds(seconds);if(!seconds)close('expired')};timer=setInterval(tick,250);tick();
  }catch(e){close(e?.name==='NotAllowedError'?'permission':e?.message==='rate_limited'?'limit':e?.message==='live_unavailable'?'unavailable':'error')}
 }
 function toggleMute(){
  if(closed||!ready)return muted;muted=!muted;stream?.getAudioTracks().forEach(t=>{t.enabled=!muted});worklet?.port.postMessage(!muted);
  if(muted)send({realtimeInput:{audioStreamEnd:true}});onState(muted?'muted':'listening');return muted;
 }
 return {start,close,toggleMute};
}
