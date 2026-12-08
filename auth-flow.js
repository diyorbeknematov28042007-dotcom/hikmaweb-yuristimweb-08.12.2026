export const normalizeUsername=value=>String(value??'').trim().replace(/^@/,'').toLowerCase();
export const validUsername=value=>/^[a-z0-9_]{8,64}$/.test(normalizeUsername(value));
export const validPassword=value=>typeof value==='string'&&value.length>=8&&new TextEncoder().encode(value).length<=72;
export function nextProfileStep(profile,pending=false){
 if(!profile.telegram_id)return 'protect';
 if(!profile.display_name)return 'name';
 if(!profile.onboarding_completed)return 'incomplete';
 return pending?'success':'welcome';
}
