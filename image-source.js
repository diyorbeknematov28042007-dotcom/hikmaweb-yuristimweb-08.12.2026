// Inspect HEIC dimensions before the optional local decoder allocates pixel buffers.
import {PUBLIC_IMAGE_PIXELS} from './attachment-policy.js';
const error=code=>{throw Error(code)};
export function heicDimensions(buffer){
 const d=new DataView(buffer),n=d.byteLength;
 const tag=at=>String.fromCharCode(d.getUint8(at),d.getUint8(at+1),d.getUint8(at+2),d.getUint8(at+3));
 if(n<24||tag(4)!=='ftyp')error('attachment_decode');
 const ftyp=d.getUint32(0);if(ftyp<16||ftyp>n)error('attachment_decode');
 const brands=[tag(8)];for(let i=16;i+4<=ftyp;i+=4)brands.push(tag(i));
 if(!brands.some(b=>['heic','heix','hevc','hevx'].includes(b)))error('attachment_decode');
 let boxes=0,width=0,height=0;
 function walk(start,end,depth){
  if(depth>5)error('attachment_decode');
  for(let at=start;at<end;){
   if(++boxes>2048||at+8>end)error('attachment_decode');
   let size=d.getUint32(at),header=8;const type=tag(at+4);
   if(size===1){if(at+16>end)error('attachment_decode');const v=d.getBigUint64(at+8);if(v>BigInt(n))error('attachment_decode');size=Number(v);header=16}
   else if(size===0)size=end-at;
   if(size<header||size>end-at)error('attachment_decode');
   const body=at+header,limit=at+size;
   if(type==='meta'){if(body+4>limit)error('attachment_decode');walk(body+4,limit,depth+1)}
   else if(type==='iprp'||type==='ipco')walk(body,limit,depth+1);
   else if(type==='ispe'){
    if(body+12>limit)error('attachment_decode');const w=d.getUint32(body+4),h=d.getUint32(body+8);
    if(!w||!h||w*h>PUBLIC_IMAGE_PIXELS)error('attachment_pixel_limit');
    if(w*h>width*height){width=w;height=h}
   }
   at=limit;
  }
 }
 walk(0,n,0);if(!width)error('attachment_decode');return {width,height};
}
