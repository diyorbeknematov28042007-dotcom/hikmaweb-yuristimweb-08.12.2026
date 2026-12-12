export const normalizeUsername=value=>String(value??'').trim().replace(/^@/,'').toLowerCase();
export const validUsername=value=>/^[a-z0-9_]{8,64}$/.test(normalizeUsername(value));
export const validPassword=value=>typeof value==='string'&&value.length>=8&&new TextEncoder().encode(value).length<=72;
export function nextProfileStep(profile,pending=false){
 if(!profile.telegram_id)return 'protect';
 if(!profile.display_name)return 'name';
 if(!profile.onboarding_completed)return 'incomplete';
 return pending?'success':'welcome';
}

// A versioned acknowledgement, scoped to the current account and browser session.
// The backend must still validate every free-preview request.
export const previewConsentKey='yuristim.preview-consent.v1';
export function previewConsent(storage,account,confirmNotice){
 let accepted=false;
 const scope=typeof account==='string'&&account?account:null;
 return ()=>{
  if(accepted)return true;
  try{if(scope&&storage?.getItem(previewConsentKey)===scope){accepted=true;return true}}catch{}
  if(!confirmNotice())return false;
  accepted=true;
  try{if(scope)storage?.setItem(previewConsentKey,scope)}catch{}
  return true;
 };
}
