// One cancellation watcher per warm server instance, not one database poll per stream.
// Durable cancellation flag remains authoritative across server instances.
const pending=new Map();
let timer=null,polling=false;
export function notifyCancellation(user,id){
 const entry=pending.get(id);
 if(entry?.user===user)entry.abort();
}
export function watchCancellation(a,user,id,abort){
 const entry={user,abort};pending.set(id,entry);
 if(!timer){
  timer=setInterval(async()=>{
   if(polling||!pending.size)return;polling=true;
   try{
    const ids=[...pending.keys()];
    for(let i=0;i<ids.length;i+=100){
     const q=await a.from('ai_requests').select('id,user_id').in('id',ids.slice(i,i+100)).eq('cancel_requested',true).eq('status','running');
     if(!q.error)for(const row of q.data||[])notifyCancellation(row.user_id,row.id);
    }
   }catch{}finally{polling=false}
  },4500+Math.floor(Math.random()*1500));
  timer.unref?.();
 }
 return ()=>{if(pending.get(id)===entry)pending.delete(id);if(!pending.size&&timer){clearInterval(timer);timer=null}};
}
