import {parseArticleReference,resolveArticle} from './live-article.js';

// Public search vocabulary and document addresses, NOT legislation text or a local corpus.
// Never forward a user's raw case description, uploaded documents, or arbitrary search terms.
const topics=[
 [/fuqarolik\s+kodeks|\bfk\b|гражданск\w*\s+кодекс|civil code/iu,'Fuqarolik kodeksi'],
 [/ma['’ʻʼ]?muriy\s+javobgarlik|\bmjtk\b|административн\w*\s+ответственност/iu,'Ma’muriy javobgarlik to‘g‘risidagi kodeks'],
 [/ma['’ʻʼ]?muriy\s+sud\s+ish|\bmsiyutk\b/iu,'Ma’muriy sud ishlarini yuritish to‘g‘risidagi kodeks'],
 [/iqtisodiy\s+protsessual|\bipk\b/iu,'Iqtisodiy protsessual kodeks'],
 [/soliq|налог|tax\b/iu,'Soliq kodeksi'],
 [/konstitutsiya|конституци|constitution/iu,'Konstitutsiya'],
 [/mehnat|ish\s+beruvchi|ishdan\s+bo['’ʻʼ]?shat|ta['’ʻʼ]?til|труд|employment/iu,'Mehnat kodeksi'],
 [/aliment|nikoh|ajrash|семейн|алименты|divorce/iu,'Oila kodeksi'],
 [/meros|vasiyat|наследств|inheritance/iu,'Fuqarolik kodeksi'],
 [/jinoyat.protsessual|\bjpk\b|so['’ʻʼ]?roq|tergov|surishtiruv|уголовно.процессуальн/iu,'Jinoyat-protsessual kodeksi'],
 [/jinoyat\s+kodeks|\bjk\b|jinoiy\s+javobgarlik|уголовный кодекс/iu,'Jinoyat kodeksi'],
 [/fuqarolik\s+protsessual|\bfpk\b/iu,'Fuqarolik protsessual kodeksi'],
 [/iste['’ʻʼ]?molchi|потребител|consumer/iu,'Iste’molchilarning huquqlarini himoya qilish'],
 [/advokat|адвокат|advocacy/iu,'Advokatura'],
 [/prokuratura|прокуратур/iu,'Prokuratura'],
 [/notari|нотари/iu,'Notariat'],
 [/davlat\s+boji|госпошлин/iu,'Davlat boji'],
 [/ijro\s+ishi|sud\s+hujjatlarini\s+ijro/iu,'Sud hujjatlari va boshqa organlar hujjatlarini ijro etish'],
 [/yer\s+kodeks|земельный кодекс/iu,'Yer kodeksi'],
 [/uy.joy|жилищн/iu,'Uy-joy kodeksi'],
 [/ekolog|atrof.muhit|tabiatni\s+muhofaza|эколог/iu,'Tabiatni muhofaza qilish'],
 [/tadbirkor|mas['’ʻʼ]?uliyati\s+cheklangan|\bmchj\b/iu,'Mas’uliyati cheklangan jamiyatlar'],
 [/shaxsga\s+doir\s+ma['’ʻʼ]?lumot|персональн/iu,'Shaxsga doir ma’lumotlar'],
 [/ta['’ʻʼ]?lim|образовани/iu,'Ta’lim'],
 [/murojaat|обращени/iu,'Jismoniy va yuridik shaxslarning murojaatlari'],
 [/pensiya|пенси/iu,'Davlat pensiya ta’minoti'],
 [/bankrot|to['’ʻʼ]?lovga\s+qobiliyatsiz/iu,'To‘lovga qobiliyatsizlik']
];
const hosts=new Set(['lex.uz','www.lex.uz']);
const norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/[ʻʼ‘’‘']/gu,'').replace(/[–—-]/g,' ').replace(/\s+/g,' ').trim();
const words=s=>[...new Set(norm(s).match(/[\p{L}]{4,}/gu)||[])].filter(w=>!['modda','moddasi','kodeksi','qonuni','respublikasi','ozbekiston','haqida','qanday','nima','uchun','bilan','to grisida','bering','tushuntir'].includes(w));
function decode(s){return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|nbsp|lt|gt);/gi,(m,k)=>{const n=k[0]==='#'?(k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1))):null;return n!==null?(n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):m):({amp:'&',quot:'"',apos:"'",nbsp:' ',lt:'<',gt:'>'}[k.toLowerCase()]||m)})}
function lines(html){return decode(html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|svg|head|nav|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<sup\b[^>]*>([\s\S]*?)<\/sup\s*>/gi,'^$1').replace(/<\/?(?:div|p|h[1-6]|li|tr|section|br|article|td)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'')).split(/\r?\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean)}
function lexUrl(raw,base='https://lex.uz'){
 try{const u=new URL(raw,base);if(u.protocol!=='https:'||!hosts.has(u.hostname)||u.username||u.password||u.port)return null;const m=u.pathname.match(/^\/(?:(?:uz|oz|ru|en)\/)?(?:docs|acts)\/-?(\d{3,12})\/?$/);if(!m||u.search||u.hash)return null;return 'https://lex.uz/uz/docs/-'+m[1]}catch{return null}
}
export function publicSearchPlan(question){
 if(typeof question!=='string'||question.length>100000)return {direct:[],titles:[],article:null,explicit:false};
 const q=question.split(/\[FILE:/i,1)[0];
 const reference=parseArticleReference(q);
 const fixed=resolveArticle(q);
 const direct=[...new Set((q.match(/https:\/\/(?:www\.)?lex\.uz\/(?:[a-z]{2}\/)?(?:docs|acts)\/-?\d{3,12}(?![\w/?#-])/gi)||[]).map(x=>lexUrl(x)).filter(Boolean))].slice(0,2);
 const titles=[...new Set(topics.filter(([re])=>re.test(q)).map(([,title])=>title))].slice(0,2);
 if(fixed)direct.unshift('https://lex.uz/uz/docs/-'+fixed.id);
 return {direct:[...new Set(direct)].slice(0,2),titles:fixed?[fixed.title]:titles,...reference,fixed};
}
async function readHtml(url,fetcher,signal,maxBytes,allowSearch=false){
 let current=url;
 for(let i=0;i<3;i++){
  if(signal.aborted)return null;
  const r=await fetcher(current,{signal,redirect:'manual',cache:'no-store',headers:{accept:'text/html'}});
  if([301,302,303,307,308].includes(r.status)){
   const dest=r.headers.get('location');if(!dest)return null;
   let u;try{u=new URL(dest,current)}catch{return null}
   // Only redirects to the same document or same public search query, never another host/path.
   const before=lexUrl(current),after=lexUrl(u.href);
   if(before&&before===after){current=u.href;continue}
   if(allowSearch&&u.protocol==='https:'&&hosts.has(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname===new URL(url).pathname&&u.search===new URL(url).search){current=u.href;continue}
   return null;
  }
  if(!r.ok||!/^text\/html\b/i.test(r.headers.get('content-type')||'')||!r.body)return null;
  const reader=r.body.getReader(),decoder=new TextDecoder();let count=0,html='';
  try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>maxBytes)return null;html+=decoder.decode(value,{stream:true})}html+=decoder.decode()}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  return html;
 }
 return null;
}
export function findLexDocuments(html,title){
 const wanted=norm(title),keys=words(title),out=new Map();
 for(const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a\s*>/gi)){
  const url=lexUrl(decode(m[1]||m[2]));if(!url)continue;
  const name=decode(m[3].replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim(),n=norm(name);
  if(name.length<8||name.length>350||/qo shimcha malumot|qoshimcha malumot|подробнее|o.zgartirish|qoshimchalar kiritish|oz kuchini yoqot/i.test(n))continue;
  const score=keys.filter(w=>n.includes(w)).length;
  if(!n.includes(wanted)&&(!keys.length||score<keys.length))continue;
  out.set(url,{url,title:name,score:score+(n.includes(wanted)?10:0)-(n.length>120?2:0)});
 }
 return [...out.values()].sort((a,b)=>b.score-a.score).slice(0,3);
}
const heading=/^(\d{1,4})(?:\s*\^\s*\d+|\s+\d+|-\d+)?\s*[-–—]?\s*modda(?:[.:\s]|$)/iu;
function capParagraphs(text,limit=3500){
 if(text.length<=limit)return {excerpt:text,partial:false};
 const a=text.split('\n');let out='';for(const p of a){if(out.length+p.length+1>limit-65)break;out+=(out?'\n':'')+p}
 if(out.length<80){const stop=text.lastIndexOf(' ',limit-65);out=text.slice(0,stop>80?stop:limit-65)}
 return {excerpt:out+'\n[Excerpt only — remaining text not included.]',partial:true};
}
export function extractLiveEvidence(html,{title,article,question}){
 // The Lex.uz document container excludes the navigation and table of contents.
 // A publication block after the final clause marks a known end to the legal text.
 const documentStart=/<div\b[^>]*\bid=['"]divCont['"][^>]*>/i.exec(html);
 let document=documentStart?html.slice(documentStart.index+documentStart[0].length):html;
 let hasPublicationBoundary=false;
 if(documentStart){
  const publication=document.lastIndexOf('<div class="PUBLICATION_ORIGIN"');
  if(publication>0&&document.lastIndexOf('<div class="CLAUSE_')<publication){
   document=document.slice(0,publication);
   hasPublicationBoundary=true;
  }
  document=document.replace(/<div class="lx_elem2">\s*<div class="lx_elem3">[\s\S]*?<\/div>\s*<\/div>/gi,'');
 }
 const plain=lines(document),joined=norm(plain.join(' '));
 if(title&&!joined.includes(norm(title)))return null;
 // Explicit repeal notices are not evidence of current law.
 if(plain.slice(0,30).some(x=>/^(hujjat\s+)?o.z kuchini yo.qotgan|утратил силу|document is no longer in force/iu.test(x)))return null;
 const sections=[];
 for(let i=0;i<plain.length;i++){
  const m=plain[i].match(heading);if(!m)continue;
  let j=i+1;while(j<plain.length&&!heading.test(plain[j]))j++;
  if(j===plain.length&&!hasPublicationBoundary)continue;
  const body=plain.slice(i+1,j).filter(l=>!/^oldingi tahrirga qarang\.?$/iu.test(l)&&!/^lexuz sharhi$/iu.test(l)&&!/^(\(|\[)\d{1,4}[-\s]modda\b/iu.test(l));
  if(body.join(' ').length<60||!body.some(l=>l.length>=45))continue;
  const id=plain[i].match(/^(\d{1,4})\s*[-–—]?\s*modda(?:[.:\s]|$)/iu)?.[1];
  if(article&&id!==article)continue;
  const text=[plain[i],...body].join('\n');sections.push({id,text,header:plain[i]});
 }
 if(article){
  const distinct=[...new Map(sections.map(x=>[norm(x.text),x])).values()];
  if(distinct.length!==1)return null;
  return {...capParagraphs(distinct[0].text),article:article+'-modda'};
 }
 const keys=words(String(question).split(/\[FILE:/i,1)[0]).slice(0,24),rank=sections.map(x=>{const text=norm(x.text),header=norm(x.header);return {...x,score:keys.filter(w=>text.includes(w)).length+2*keys.filter(w=>header.includes(w)).length}}).filter(x=>x.score>=2).sort((a,b)=>b.score-a.score);
 if(!rank.length)return null;
 return {...capParagraphs(rank[0].text),article:rank[0].id?rank[0].id+'-modda':''};
}
export async function retrieveLiveLegalSources({question,signal,lang},{fetcher=fetch,clock=Date.now}={}){
 const plan=publicSearchPlan(question);if(signal?.aborted||plan.historical||plan.explicit&&!plan.article||plan.article&&!plan.fixed&&!plan.direct.length&&plan.titles.length!==1)return [];
 const timeout=AbortSignal.timeout(14000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
 const result=[];
 async function fetchDocument(doc){
  try{
   const html=await readHtml(doc.url,fetcher,combined,16*1024*1024);if(!html)return null;
   // Direct links supplied by users are only addresses; evidence comes from the fetched page.
   const title=doc.title||decode(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').replace(/<[^>]*>/g,' ').trim();
   if(!title)return null;
   const evidence=extractLiveEvidence(html,{title:doc.title||null,article:plan.article,question});
   if(!evidence)return null;
   return {title,article:evidence.article,official_url:doc.url,excerpt:evidence.excerpt,partial:evidence.partial,retrieved_at:new Date(clock()).toISOString()};
  }catch{return null}
 }
 for(const url of plan.direct){
  const row=await fetchDocument({url,title:plan.fixed?.title});if(row)result.push(row);
 }
 if(result.length||plan.fixed||combined.aborted)return result.slice(0,2);
 // Discover actual document links from the public Lex search results, not guessed IDs.
 const searches=await Promise.all(plan.titles.map(async title=>{try{const url=new URL('https://lex.uz/uz/search/all');url.searchParams.set('searchtitle',title);const html=await readHtml(url.href,fetcher,combined,2*1024*1024,true);return html?findLexDocuments(html,title):[]}catch{return []}}));
 const docs=[...new Map(searches.flat().map(d=>[d.url,d])).values()].slice(0,3);
 for(const row of await Promise.all(docs.map(fetchDocument)))if(row)result.push(row);
 return result.slice(0,2);
}
