import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

export const ADMIN_ORIGIN='https://yuristimweb.hikmaweb.uz';
export const ADMIN_HOST='yuristimweb.hikmaweb.uz';
export const ADMIN_COOKIE='__Host-yuristim-admin';
export const SESSION_SECONDS=86400;
export const adminConfigured=(env=process.env)=>typeof env.YURISTIM_ADMIN_PASSWORD==='string'&&env.YURISTIM_ADMIN_PASSWORD.length>=8&&Buffer.byteLength(env.YURISTIM_ADMIN_PASSWORD)<=512;
const digest=value=>createHash('sha256').update(value).digest();
export function verifyAdminPassword(value,env=process.env){
 return adminConfigured(env)&&typeof value==='string'&&Buffer.byteLength(value)<=512&&timingSafeEqual(digest(value),digest(env.YURISTIM_ADMIN_PASSWORD));
}
export function sameAdminOrigin(req){
 return req.headers.host===ADMIN_HOST&&req.headers.origin===ADMIN_ORIGIN;
}
export function newAdminToken(){return randomBytes(32).toString('base64url')}
export function adminTokenHash(token,env=process.env){
 if(!adminConfigured(env)||typeof token!=='string'||!(/^[A-Za-z0-9_-]{43}$/).test(token))return null;
 return createHmac('sha256',env.YURISTIM_ADMIN_PASSWORD).update('yuristim-admin:v1:'+token).digest('hex');
}
export function readAdminCookie(req){
 const found=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(ADMIN_COOKIE+'='));
 return found.length===1?found[0].slice(ADMIN_COOKIE.length+1):null;
}
export function adminCookie(token='',age=0){
 return ADMIN_COOKIE+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
}
export function adminQuery(body){
 const offset=body.offset??0,search=body.search??'';
 if(!Number.isSafeInteger(offset)||offset<0||offset>100000||typeof search!=='string'||search.length>100)return null;
 return {p_offset:offset,p_limit:25,p_search:search.trim()};
}
