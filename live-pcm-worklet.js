// AudioWorklet: mono PCM16 little-endian, 16 kHz, 100 ms chunks.
// Downsample with a streaming weighted average; no microphone audio stored.
class YuristimPCM extends AudioWorkletProcessor {
 constructor(){
  super();this.weight=0;this.sum=0;this.samples=new Int16Array(1600);this.at=0;this.ratio=sampleRate/16000;this.enabled=false;this.generation=0;
  this.port.onmessage=({data})=>{
   this.generation=Number.isSafeInteger(data)&&data>0?data:0;
   this.enabled=data===true||this.generation>0;
   this.weight=this.sum=this.at=0;
   this.samples.fill(0);
  };
 }
 process(inputs,outputs){
  for(const output of outputs)for(const channel of output)channel.fill(0);
  const input=inputs[0]?.[0];if(!this.enabled||!input)return true;
  for(const sample of input){
   let left=1;
   while(left>1e-8){
    const w=Math.min(left,this.ratio-this.weight);this.sum+=sample*w;this.weight+=w;left-=w;
    if(this.weight>=this.ratio-1e-8){const v=Math.max(-1,Math.min(1,this.sum/this.ratio));this.samples[this.at++]=Math.round(v*(v<0?32768:32767));this.sum=this.weight=0;
     if(this.at===1600){const b=new ArrayBuffer(3200),d=new DataView(b);for(let i=0;i<1600;i++)d.setInt16(i*2,this.samples[i],true);this.port.postMessage(this.generation?{generation:this.generation,buffer:b}:b,[b]);this.at=0}
    }
   }
  }
  return true;
 }
}
registerProcessor('yuristim-pcm',YuristimPCM);
