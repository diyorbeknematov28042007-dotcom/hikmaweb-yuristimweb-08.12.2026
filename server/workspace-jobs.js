import {runGeneration} from './gateway.js';
import {GatewayError} from './providers.js';

// No retries after an ambiguous execution. The request ID is the persistent job ID.
export async function drainWorkspaceJob(a,{generate=runGeneration}={}){
 const q=await a.rpc('stage511_claim');
 if(q.error)throw new GatewayError('database_error',503);
 const j=q.data;if(!j)return {state:'idle'};
 let state='failed',thread=null,code=null;
 try{
  const session=await a.rpc('stage5_session_deadline',{p_user:j.user_id,p_session:j.session_id});
  if(session.error)throw new GatewayError('database_error',503);
  if(!session.data){state='cancelled';code='session_expired'}
  else{
   const result=await generate(a,j.user_id,{request_id:j.id,conversation_id:j.conversation_id,mode:j.mode,lang:j.lang,text:j.question,general_question:j.general_question},j.platform,()=>{},undefined,{durable:true});
   state=result.status==='completed'?'completed':result.status==='cancelled'?'cancelled':'failed';
   thread=result.conversation_id||null;
  }
 }catch(e){if(e?.code==='cancelled')state='cancelled';code=typeof e?.code==='string'&&/^[a-z_]{1,64}$/.test(e.code)?e.code:'failed'}
 // The durable request may exist even if a response was lost.
 if(state!=='completed'){
  const result=await a.from('ai_requests').select('conversation_id,status').eq('id',j.id).eq('user_id',j.user_id).maybeSingle();
  if(result.error)throw new GatewayError('settlement_pending',503);
  if(result.data){if(['running','review'].includes(result.data.status))return {state:'pending_reconciliation'};thread=result.data.conversation_id;if(result.data.status==='completed'){state='completed';code=null}else if(result.data.status==='cancelled'){state='cancelled';code=null}}
 }
 const done=await a.rpc('stage511_finish',{p_id:j.id,p_state:state,p_thread:thread,p_code:code});
 if(done.error||!done.data)throw new GatewayError('settlement_pending',503);
 return {state};
}
