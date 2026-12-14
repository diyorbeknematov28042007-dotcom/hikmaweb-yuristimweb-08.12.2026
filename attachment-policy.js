// Shared browser/server limits. Encoded media stays below Vercel's 4.5 MB body ceiling.
export const PUBLIC_TEXT_BYTES=90000;
export const PUBLIC_IMAGE_BYTES=600*1024;
export const PUBLIC_FILE_COUNT=3;
export const PUBLIC_FILE_BYTES=5*1024*1024;
export function selectedImageMime(file){
 const ext=String(file?.name||'').split('.').pop().toLowerCase();
 const expected={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[ext];
 const supplied=String(file?.type||'').toLowerCase();
 // iOS Files/WebViews can omit MIME. An explicit conflicting MIME is still rejected.
 const mime=supplied&&supplied!=='application/octet-stream'?supplied:expected;
 if(!['image/jpeg','image/png','image/webp'].includes(mime)||expected&&mime!==expected)throw Error('attachment_type');
 return mime;
}
