// Per-workspace, in-memory cache only. No localStorage or shared CDN cache for private data.
export function createReadCache({ttl=15000,max=8,now=Date.now}={}){
 const entries=new Map(),pending=new Map();let generation=0;
 function seed(key,value){entries.delete(key);entries.set(key,{value,until:now()+ttl});while(entries.size>max)entries.delete(entries.keys().next().value)}
 function peek(key){const entry=entries.get(key);if(!entry||entry.until<=now()){entries.delete(key);return undefined}return entry.value}
 async function read(key,fetcher){const cached=peek(key);if(cached!==undefined)return cached;if(pending.has(key))return pending.get(key);const v=generation;const flight=Promise.resolve().then(fetcher).then(result=>{if(v===generation)seed(key,result);return result}).finally(()=>{if(pending.get(key)===flight)pending.delete(key)});pending.set(key,flight);return flight}
 function invalidate(){generation++;entries.clear();pending.clear()}
 return {seed,peek,read,invalidate,version:()=>generation};
}
