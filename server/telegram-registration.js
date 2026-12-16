import {createHash} from 'node:crypto';

const profileFields='id,username,onboarding_completed';
const unavailable=()=>Object.assign(new Error('Telegram registration unavailable'),{status:503,code:'unavailable'});
export const accountEmail=username=>username+'@accounts.yuristim.invalid';
export const isGeneratedUsername=username=>/^tg_[a-f0-9]{20}$/.test(username);
export const needsFirstPassword=user=>user?.app_metadata?.yuristim_password_pending===true;

export async function profileForTelegram(admin,telegramId){
 const result=await admin.from('profiles').select(profileFields).eq('telegram_id',telegramId).maybeSingle();
 if(result.error)throw unavailable();
 return result.data;
}

function registrationIdentity(telegramId){
 const hash=createHash('sha256').update('yuristim:telegram-registration:v1:'+telegramId).digest();
 const uuid=Buffer.from(hash.subarray(0,16));
 uuid[6]=(uuid[6]&0x0f)|0x80;
 uuid[8]=(uuid[8]&0x3f)|0x80;
 const hex=uuid.toString('hex');
 return {
  id:[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-'),
  username:'tg_'+hash.subarray(16,26).toString('hex'),
 };
}

function displayName({name,first_name,last_name}){
 const fullName=typeof name==='string'?name:[first_name,last_name].filter(part=>typeof part==='string').join(' ');
 const clean=fullName.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu,' ').replace(/\s+/gu,' ').trim();
 return Array.from(clean).slice(0,100).join('').trim()||'Yuristim';
}

// Call only after validating Telegram's OIDC token or signed Mini App data.
export async function registerTelegramProfile(admin,identity){
 const telegramId=identity?.id;
 if(!Number.isSafeInteger(telegramId)||telegramId<=0)throw unavailable();
 const existing=await profileForTelegram(admin,telegramId);
 if(existing)return existing;

 // Both entry points derive the same Auth identity, so concurrent attempts and retries converge.
 const {id,username}=registrationIdentity(telegramId);
 const email=accountEmail(username);
 const metadata={yuristim_telegram_id:String(telegramId),yuristim_password_pending:true};
 const created=await admin.auth.admin.createUser({id,email,email_confirm:true,app_metadata:metadata});
 const auth=created.error?await admin.auth.admin.getUserById(id):created;
 const user=auth.data?.user;
 if(auth.error||user?.id!==id||user.email!==email||user.app_metadata?.yuristim_telegram_id!==metadata.yuristim_telegram_id){
  const linked=await profileForTelegram(admin,telegramId);
  if(linked)return linked;
  throw unavailable();
 }

 const profile=await admin.from('profiles').insert({
  id,username,display_name:displayName(identity),telegram_id:telegramId,telegram_linked_at:new Date().toISOString(),
 }).select(profileFields).single();
 if(!profile.error&&profile.data)return profile.data;
 const linked=await profileForTelegram(admin,telegramId);
 if(linked)return linked;
 // A retry can finish the profile using the same verified Auth identity.
 throw unavailable();
}

export async function telegramLoginLink(admin,profile){
 const result=await admin.auth.admin.generateLink({type:'magiclink',email:accountEmail(profile.username)});
 const hash=result.data?.properties?.hashed_token;
 if(result.error||result.data?.user?.id!==profile.id||!hash)throw unavailable();
 return hash;
}
