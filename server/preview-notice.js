import {GatewayError} from './providers.js';

export const PREVIEW_NOTICE_VERSION='free_ai_notice_v2';

export async function previewNoticeAcknowledged(db,user){
 const result=await db.from('preview_notice_ack').select('notice_version').eq('user_id',user).maybeSingle();
 if(result.error)throw new GatewayError('database_error',503);
 return result.data?.notice_version===PREVIEW_NOTICE_VERSION;
}

export async function requirePreviewNotice(db,user,confirmed){
 if(confirmed!==true||!await previewNoticeAcknowledged(db,user)){
  throw new GatewayError('free_preview_notice',403);
 }
}
