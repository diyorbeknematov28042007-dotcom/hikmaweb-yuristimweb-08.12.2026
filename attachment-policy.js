// Shared browser/server limits. Encoded media stays below Vercel's 4.5 MB body ceiling.
export const PUBLIC_TEXT_BYTES=90000;
export const PUBLIC_IMAGE_BYTES=600*1024;
export const PUBLIC_FILE_COUNT=3;
export const PUBLIC_FILE_BYTES=5*1024*1024;
// Local photo input only. Uploaded JPEG remains capped at PUBLIC_IMAGE_BYTES.
export const PUBLIC_IMAGE_SOURCE_BYTES=20*1024*1024;
export const PUBLIC_IMAGE_PIXELS=16000000;
export function selectedImageMime(file){
 const ext=String(file?.name||'').split('.').pop().toLowerCase();
 const expected={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif'}[ext];
 let supplied=String(file?.type||'').toLowerCase();if(supplied==='image/jpg')supplied='image/jpeg';if(supplied==='image/x-png')supplied='image/png';
 // iOS Files/WebViews can omit MIME. An explicit conflicting MIME is still rejected.
 const mime=supplied&&supplied!=='application/octet-stream'?supplied:expected;
 const heif=m=>m==='image/heic'||m==='image/heif';
 if(!['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(mime)||expected&&mime!==expected&&!(heif(mime)&&heif(expected)))throw Error('attachment_type');
 return mime;
}
