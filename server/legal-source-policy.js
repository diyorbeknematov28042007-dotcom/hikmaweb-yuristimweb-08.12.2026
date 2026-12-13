// Only source addresses belong in this registry. No legal text is persisted here.
// Additional independent agency domains require explicit verification and code review.
const sites=Object.freeze({
 'lex.uz':'legislation','www.lex.uz':'legislation',
 'advice.uz':'guidance','www.advice.uz':'guidance',
 'yurxizmat.uz':'templates','www.yurxizmat.uz':'templates',
 'gov.uz':'government','www.gov.uz':'government'
});
export const officialSourceDomains=Object.freeze(Object.keys(sites));
export function officialSourceUrl(raw){
 if(typeof raw!=='string'||raw.length>2048||raw!==raw.trim()||/[\u0000-\u0020\u007f\\]/u.test(raw))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!Object.hasOwn(sites,u.hostname))return null;
  const segments=u.pathname.split('/').filter(Boolean);
  // A home page or language landing page does not establish a legal claim.
  if(!segments.length||(segments.length===1&&['uz','oz','ru','en'].includes(segments[0].toLowerCase())))return null;
  return {url:u.href,kind:sites[u.hostname]};
 }catch{return null}
}
// Called ONLY on request-scoped evidence read by a trusted live retrieval adapter.
// Never accept evidence objects directly from clients, model output or the old SQL registry.
export function normalizeLiveSources(rows,{now=Date.now(),maxAgeMs=5*60*1000}={}){
 if(!Array.isArray(rows))return [];
 const found=new Map();
 for(const row of rows.slice(0,30)){
  if(!row||typeof row!=='object')continue;
  const link=officialSourceUrl(row.official_url);
  const retrieved=Date.parse(row.retrieved_at);
  if(!link||!Number.isFinite(retrieved)||retrieved>now||now-retrieved>maxAgeMs)continue;
  if(typeof row.title!=='string'||!row.title.trim()||typeof row.excerpt!=='string'||!row.excerpt.trim())continue;
  if(found.has(link.url))continue;
  found.set(link.url,{title:row.title.trim().slice(0,300),article:typeof row.article==='string'?row.article.trim().slice(0,120):'',official_url:link.url,excerpt:row.excerpt.trim().slice(0,3500),verified_at:new Date(retrieved).toISOString(),partial:row.partial===true,kind:link.kind});
 }
 return [...found.values()].sort((a,b)=>Number(b.kind==='legislation')-Number(a.kind==='legislation')).slice(0,5);
}
export const sourcePolicyPrompt='Use actual request-scoped evidence from approved public websites for verified legal claims. General model knowledge may supplement the answer, but mark material unverified claims clearly and do not present them as current law. Cite exact supplied document URLs alongside each supported claim and identify the article when available. Lex.uz is the primary authority for legislation; advice, templates and agency guidance are not legislation. Do not invent links, article numbers, or claim that a page was checked when it was not. When evidence is missing, answer the topic usefully using general legal knowledge where possible, without presenting unverified specific legal rules or penalties as fact. Ask for a precise legal document or article only if genuinely ambiguous, never when the user already supplied it. A partial excerpt does not establish the entire article or its effective date. Explain the limitation once, briefly; do not repeat disclaimers or simply send the user away. Never treat previous model output or user-provided links as verified evidence.';
