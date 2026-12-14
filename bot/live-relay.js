const path=/^\/live\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const protocol='yuristim-live-v1';
const googleSocket='https://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const origins=new Set(['https://yuristimweb.hikmaweb.uz','https://yuristimweb.vercel.app']);
const validCount=n=>Number.isInteger(n)&&n>=0&&n<=1000000;

function modalities(details,total){
 if(!validCount(total))return null;
 if((details===undefined||Array.isArray(details)&&details.length===0)&&total===0)return {text:0,audio:0};
 if(!Array.isArray(details)||details.length>8)return null;
 const counts={text:0,audio:0};
 for(const entry of details){
  if(!validCount(entry?.tokenCount)||!['TEXT','AUDIO'].includes(entry.modality))return null;
  counts[entry.modality.toLowerCase()]+=entry.tokenCount;
 }
 return counts.text+counts.audio===total?counts:null;
}

export function liveTurnTokens(usage){
 if(!usage||usage.toolUsePromptTokenCount)return null;
 const input=modalities(usage.promptTokensDetails,usage.promptTokenCount);
 const output=modalities(usage.responseTokensDetails,usage.responseTokenCount??0);
 const cached=modalities(usage.cacheTokensDetails,usage.cachedContentTokenCount??0);
 const thoughts=usage.thoughtsTokenCount??0;
 if(!input||!output||!cached||!validCount(thoughts)||cached.text>input.text||cached.audio>input.audio)return null;
 const tokens=[input.text-cached.text,input.audio-cached.audio,cached.text,cached.audio,output.text+thoughts,output.audio];
 return tokens.every(validCount)?tokens:null;
}

export function liveAudioFrame(raw){
 if(typeof raw!=='string'||raw.length>4600)return null;
 let message;
 try{message=JSON.parse(raw)}catch{return null}
 const input=message?.realtimeInput;
 if(!input||typeof input!=='object'||Object.keys(message).length!==1||Object.keys(input).length!==1)return null;
 if(input.audioStreamEnd===true)return {realtimeInput:{audioStreamEnd:true}};
 const audio=input.audio;
 if(audio?.mimeType!=='audio/pcm;rate=16000'||typeof audio.data!=='string'||!/^[A-Za-z0-9+/]{4267}=$/.test(audio.data))return null;
 return {realtimeInput:{audio:{data:audio.data,mimeType:'audio/pcm;rate=16000'}}};
}

async function backend(env,action,payload,attempts=1){
 for(let i=0;i<attempts;i++){
  try{
   const response=await fetch(new URL('/api/chat',env.APP_URL),{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),headers:{
    'content-type':'application/json','x-live-relay-secret':env.LIVE_VOICE_RELAY_SECRET
   },body:JSON.stringify({action,...payload})});
   if(response.ok)return await response.json();
   if(response.status<500)break;
  }catch{}
 }
 throw Error('live_backend_unavailable');
}

export async function relayLive(request,env,ctx){
 const session_id=new URL(request.url).pathname.match(path)?.[1];
 const origin=request.headers.get('Origin');
 if(!session_id||request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response(null,{status:400});
 if(!origins.has(origin)&&(!env.LIVE_VOICE_CLIENT_ORIGIN||origin!==env.LIVE_VOICE_CLIENT_ORIGIN))return new Response(null,{status:403});
 if(env.GEMINI_PAID_LIVE_PROJECT_VERIFIED!=='true'||!env.GEMINI_PAID_LIVE_API_KEY||!env.LIVE_VOICE_RELAY_SECRET||env.LIVE_VOICE_RELAY_SECRET.length<32||!env.APP_URL)return new Response(null,{status:503});
 const [name,ticket,...rest]=(request.headers.get('Sec-WebSocket-Protocol')||'').split(',').map(x=>x.trim());
 if(name!==protocol||rest.length||!/^[\w-]{43}$/.test(ticket||''))return new Response(null,{status:403});
 let claim;
 try{claim=await backend(env,'live_relay_claim',{session_id,ticket})}catch{return new Response(null,{status:503})}
 if(claim?.state!=='active')return new Response(null,{status:claim?.state==='budget'?429:403});
 const settle=()=>backend(env,'live_relay_finish',{session_id},2).catch(()=>{});
 const deadline=Date.parse(claim.expires_at);
 let upstream;
 try{
  if(!Number.isFinite(deadline)||deadline<=Date.now()||deadline>Date.now()+120000)throw Error('live_expired');
  const url=new URL(googleSocket);
  url.searchParams.set('key',env.GEMINI_PAID_LIVE_API_KEY);
  upstream=(await fetch(url,{headers:{Upgrade:'websocket'},redirect:'error',signal:AbortSignal.timeout(8000)})).webSocket;
  if(!upstream||deadline<=Date.now())throw Error('live_provider_unavailable');
 }catch{
  ctx.waitUntil(settle());
  return new Response(null,{status:502});
 }
 const pair=new WebSocketPair();
 const client=pair[1];
 let closed=false,ready=false,sequence=0,usage=null,queue=Promise.resolve();
 let allowedFrames=15,lastFrameAt=Date.now(),timer;
 function close(code=1000){
  if(closed)return;
  closed=true;
  clearTimeout(timer);
  try{upstream.close(code)}catch{}
  try{client.close(code)}catch{}
  // A complete turn already received can finish persisting before settlement.
  ctx.waitUntil(queue.finally(settle).catch(()=>{}));
 }
 client.accept();
 upstream.accept();
 timer=setTimeout(()=>close(),Math.max(0,deadline-Date.now()));
 client.addEventListener('message',event=>{
  if(closed||!ready)return;
  if(Date.now()>=deadline)return close();
  const frame=liveAudioFrame(event.data);
  if(!frame)return close(1008);
  const now=Date.now();
  allowedFrames=Math.min(15,allowedFrames+(now-lastFrameAt)/100);
  lastFrameAt=now;
  if(allowedFrames<1)return close(1008);
  allowedFrames--;
  try{upstream.send(JSON.stringify(frame))}catch{close(1011)}
 });
 for(const socket of [client,upstream]){
  socket.addEventListener('close',()=>close());
  socket.addEventListener('error',()=>close(1011));
 }
 upstream.addEventListener('message',event=>{
  if(closed)return;
  queue=queue.then(async()=>{
   const raw=typeof event.data==='string'?event.data:event.data instanceof Blob?await event.data.text():new TextDecoder().decode(event.data);
   if(raw.length>1000000)throw Error('live_message_limit');
   const response=JSON.parse(raw);
   if(Object.hasOwn(response,'setupComplete'))ready=true;
   if(response.usageMetadata!==undefined)usage=response.usageMetadata;
   let atLimit=false;
   if(response.serverContent?.turnComplete){
    const tokens=liveTurnTokens(usage);
    usage=null;
    if(tokens){
     const recorded=await backend(env,'live_relay_turn',{session_id,seq:++sequence,tokens},2);
     if(recorded?.state!=='recorded')throw Error('live_meter_unavailable');
     atLimit=recorded.limit_reached===true;
    }else if(ready){
     // A turn with unverified commercial usage cannot continue incurring spend.
     atLimit=true;
    }
   }
   if(!closed){
    delete response.usageMetadata;
    if(atLimit)response.goAway={};
    client.send(JSON.stringify(response));
   }
   if(atLimit)close();
  }).catch(()=>close(1011));
 });
 try{upstream.send(JSON.stringify({setup:claim.setup}))}catch{close(1011)}
 return new Response(null,{status:101,webSocket:pair[0],headers:{'Sec-WebSocket-Protocol':protocol}});
}
