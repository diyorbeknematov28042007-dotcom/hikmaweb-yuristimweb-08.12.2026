// Only records or withdraws a request. No deletion or account locking.
export async function deletionReview(a,c,user,sid,b){
 const action={deletion_review:'status',deletion_request:'request',deletion_withdraw:'withdraw'}[b.action];
 if(!action)return {status:400,body:{code:'invalid_request'}};
 if(action==='request'){
  if(b.confirm!==true||typeof b.current_password!=='string'||b.current_password.length<8||Buffer.byteLength(b.current_password,'utf8')>72)return {status:400,body:{code:'invalid_password'}};
  const quota=await a.rpc('take_auth_rate_limit',{p_bucket:'stage514-deletion:'+user.id,p_limit:3,p_seconds:300});
  if(quota.error)return {status:503,body:{code:'unavailable'}};
  if(!quota.data)return {status:429,body:{code:'rate_limited'}};
  const p=await a.from('profiles').select('username,onboarding_completed').eq('id',user.id).single();
  if(p.error)return {status:503,body:{code:'unavailable'}};
  if(!p.data?.onboarding_completed)return {status:403,body:{code:'profile_incomplete'}};
  const v=await c.auth.signInWithPassword({email:p.data.username+'@accounts.yuristim.invalid',password:b.current_password});
  if(v.error?.status>=500||v.error?.name==='AuthRetryableFetchError')return {status:503,body:{code:'unavailable'}};
  if(v.error||v.data?.user?.id!==user.id||!v.data?.session)return {status:403,body:{code:'invalid_current_password'}};
  // Discard the temporary password-verification session before recording the request.
  const signedOut=await c.auth.signOut({scope:'local'}).catch(()=>({error:true}));
  if(signedOut?.error)return {status:503,body:{code:'unavailable'}};
 }else if(action==='withdraw'&&b.confirm!==true)return {status:400,body:{code:'invalid_request'}};
 const q=await a.rpc('stage514_deletion_request',{p_user:user.id,p_session:sid,p_action:action});
 if(q.error)return {status:q.error.message==='session_expired'?401:503,body:{code:q.error.message==='session_expired'?'session_expired':'unavailable'}};
 return {status:200,body:q.data};
}
