// Request-scoped official document lookup. Only addresses, never a stored legal corpus.
const codes=[
 {title:'Jinoyat-protsessual kodeksi',id:'111460',alias:/\b(?:jinoyat[\s-]+protsessual kodeks|jpk)\b|\bjinoyat[\s-]+protsessual kodeksi\w*/iu},
 {title:'Jinoyat kodeksi',id:'111453',alias:/\b(?:jinoyat kodeks\w*|jk)\b/iu},
 {title:'Fuqarolik protsessual kodeksi',id:'3517337',alias:/\b(?:fuqarolik[\s-]+protsessual kodeks\w*|fpk)\b/iu},
 {title:'Mehnat kodeksi',id:'6257288',alias:/\b(?:mehnat kodeks\w*|mk)\b/iu},
 {title:'Oila kodeksi',id:'104720',alias:/\b(?:oila kodeks\w*)\b/iu}
];
export function resolveArticle(question){
 if(typeof question!=='string'||question.length>100000)return null;
 const q=question.normalize('NFKC').replace(/[ʻʼ‘’]/gu,"'").replace(/[–—−]/gu,'-');
 const matches=codes.filter(c=>c.alias.test(q));
 const nums=[...q.matchAll(/(?<![\d-])(\d{1,4})\s*[- ]?\s*modda\w*/giu)];
 if(matches.length!==1||nums.length!==1||Number(nums[0][1])<1)return null;
 // No historical version or compound article guesses.
 if(/\b(?:19|20)\d{2}\b|oldingi tahrir|avvalgi tahrir/iu.test(q))return null;
 return {title:matches[0].title,id:matches[0].id,article:nums[0][1]};
}
function decode(s){
 const named={amp:'&',quot:'"',apos:"'",nbsp:' ',lt:'<',gt:'>',ndash:'–',mdash:'—',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”'};
 return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,k)=>{
  if(k[0]!=='#')return named[k.toLowerCase()]??m;
  const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
  return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):m;
 });
}
export function extractArticle(html,target){
 if(typeof html!=='string'||!target||! /^\d{1,4}$/.test(target.article))return null;
 const plain=decode(html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|svg|head|nav|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<sup\b[^>]*>([\s\S]*?)<\/sup\s*>/gi,' $1 ').replace(/<\/?(?:div|p|h[1-6]|li|tr|section|br|article|td)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'')).split(/\r?\n/).map(l=>l.replace(/[\t\u00a0 ]+/g,' ').trim()).filter(Boolean);
 const norm=s=>s.toLowerCase().replace(/[ʻʼ‘’']/gu,'').replace(/[\s-]+/g,' ');
 if(!norm(plain.join(' ')).includes(norm(target.title)))return null;
 const heading=/^(\d{1,4})(?:\s+\d+|\^\d+|-\d+)?\s*[-–—]?\s*modda[.:\s]/iu;
 const candidates=[];
 for(let i=0;i<plain.length;i++){
  const h=plain[i].match(heading);
  if(!h||h[1]!==target.article||!new RegExp('^'+target.article+'\\s*[-–—]?\\s*modda[.:\\s]','iu').test(plain[i]))continue;
  let j=i+1;while(j<plain.length&&!heading.test(plain[j]))j++;
  // Reject table-of-contents hits and excerpts without a closing article boundary.
  if(j===plain.length)continue;
  const body=plain.slice(i+1,j).filter(l=>!/^oldingi tahrirga qarang\.?$/iu.test(l));
  if(body.join(' ').length<60||!body.some(l=>l.length>=45))continue;
  const excerpt=[plain[i],...body].join('\n');
  if(excerpt.length>3500)continue; // Never silently truncate the requested article.
  candidates.push(excerpt);
 }
 return candidates.length===1?candidates[0]:null;
}
export async function retrieveOfficialArticle({question,signal},{fetcher=fetch,clock=Date.now}={}){
 const target=resolveArticle(question);
 if(!target||signal?.aborted)return [];
 // The URL is entirely constructed from a fixed document ID. No case facts leave the server.
 const url='https://lex.uz/docs/-'+target.id;
 const abort=AbortSignal.timeout(8000);
 const combined=signal?AbortSignal.any([abort,signal]):abort;
 try{
  const res=await fetcher(url,{redirect:'error',cache:'no-store',headers:{accept:'text/html'},signal:combined});
  if(!res.ok||!/^text\/html\b/i.test(res.headers.get('content-type')||'')||!res.body)return [];
  const reader=res.body.getReader();const decoder=new TextDecoder('utf-8');let size=0,html='';
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12*1024*1024)return [];html+=decoder.decode(value,{stream:true})}html+=decoder.decode()}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const excerpt=extractArticle(html,target);if(!excerpt)return [];
  return [{title:target.title,article:target.article+'-modda',official_url:url,excerpt,retrieved_at:new Date(clock()).toISOString()}];
 }catch{return []}
}
