import test from 'node:test';
import assert from 'node:assert/strict';
import {publicSearchPlan,findLexDocuments,extractLiveEvidence,retrieveLiveLegalSources} from '../server/live-legal-search.js';
import {normalizeLiveSources} from '../server/legal-source-policy.js';
import {makePrompt} from '../server/providers.js';

const htmlResponse=s=>new Response(s,{headers:{'content-type':'text/html; charset=utf-8'}});
const paragraph='Synthetic test paragraph only; this is not a legal text. It contains enough characters for an article body.';
const jpk='<html><head><title>Jinoyat-protsessual kodeksi</title></head><body><h1>Jinoyat-protsessual kodeksi</h1><div>121-modda. Example</div><div>122-modda. Next</div><div>121-modda. Example</div>'+Array.from({length:45},(_,i)=>'<p>'+paragraph+' '+i+'</p>').join('')+'<div>121<sup>1</sup>-modda. Different article</div><p>Other article content must not appear in the excerpt.</p><div>122-modda. Next</div></body></html>';
test('JPK 121 long article is returned as an explicitly marked partial excerpt, not discarded',async()=>{
 const seen=[];const rows=await retrieveLiveLegalSources({question:'JPK 121-moddasi'},{fetcher:async(u,o)=>{seen.push(u);assert.equal(o.redirect,'manual');return htmlResponse(jpk)}});
 assert.deepEqual(seen,['https://lex.uz/uz/docs/-111460']);
 assert.equal(rows.length,1);assert.equal(rows[0].article,'121-modda');assert.equal(rows[0].partial,true);assert.ok(rows[0].excerpt.length<=3500);assert.doesNotMatch(rows[0].excerpt,/Other article content/);
 assert.equal(normalizeLiveSources(rows)[0].partial,true);
});
test('discover a document outside the five-code registry and read its article',async()=>{
 const seen=[];const title='Fuqarolik kodeksi';const fixture='<h1>'+title+'</h1><div>10-modda. Example</div><p>'+paragraph+'</p><div>11-modda. Next</div>';
 const rows=await retrieveLiveLegalSources({question:'Fuqarolik kodeksi 10-moddasi, private detail ExampleName'},{fetcher:async(u)=>{seen.push(u);if(u.includes('/search/all?'))return htmlResponse('<a href="/uz/docs/-123456">O‘zbekiston Respublikasining Fuqarolik kodeksi</a><a href="https://evil.example/docs/-123456">Fuqarolik kodeksi</a>');return htmlResponse(fixture.replace('<h1>'+title+'</h1>','<h1>O‘zbekiston Respublikasining '+title+'</h1>'))}});
 assert.equal(seen.length,2);assert.equal(new URL(seen[0]).searchParams.get('searchtitle'),title);assert.doesNotMatch(seen.join(' '),/ExampleName|evil/);assert.equal(rows[0].official_url,'https://lex.uz/uz/docs/-123456');assert.equal(rows[0].article,'10-modda');
});
test('search terms are controlled public labels; case facts and file content are not forwarded',()=>{
 assert.deepEqual(publicSearchPlan('Ish beruvchi meni ishdan bo‘shatdi. Person ABC [FILE: Soliq shaxsiy ma’lumot]').titles,['Mehnat kodeksi']);
 assert.deepEqual(publicSearchPlan('Completely unknown personal details').titles,[]);
 assert.equal(publicSearchPlan('JK 97-1-modda').article,null);
 assert.equal(publicSearchPlan('2020 yilda JPK 121-modda').historical,true);
});
test('discovery rejects foreign hosts, amendments and irrelevant links',()=>{
 const a=findLexDocuments('<a href="https://lex.uz.evil.test/docs/-123456">Fuqarolik kodeksi</a><a href="/docs/-123457">Fuqarolik kodeksiga o‘zgartirish va qo‘shimchalar kiritish</a><a href="/docs/-123458">Other act</a><a href="/docs/-123459">Fuqarolik kodeksi</a>','Fuqarolik kodeksi');
 assert.deepEqual(a.map(x=>x.url),['https://lex.uz/uz/docs/-123459']);
});
test('redirect to same document permitted; other origin and document rejected',async()=>{
 let n=0;const same=await retrieveLiveLegalSources({question:'JPK 121-modda'},{fetcher:async()=>++n===1?new Response(null,{status:302,headers:{location:'https://www.lex.uz/docs/111460'}}):htmlResponse(jpk)});assert.equal(same.length,1);
 for(const location of ['https://evil.test/docs/-111460','https://lex.uz/docs/-111453','http://lex.uz/docs/-111460']){
  n=0;assert.deepEqual(await retrieveLiveLegalSources({question:'JPK 121-modda'},{fetcher:async()=>{n++;return new Response(null,{status:302,headers:{location}})}}),[]);assert.equal(n,1);
 }
});
test('no article or matching body means no verified source, and model may still explain generally',()=>{
 assert.equal(extractLiveEvidence('<h1>Jinoyat-protsessual kodeksi</h1><div>122-modda. Other</div><p>'+paragraph+'</p><div>123-modda. Next</div>',{title:'Jinoyat-protsessual kodeksi',article:'121',question:'JPK 121-modda'}),null);
 const chat=makePrompt('chat','uz','',[]),work=makePrompt('work','uz','',[]);
 assert.match(chat,/Never ask for the article or document again when already specified/);assert.match(chat,/general legal knowledge/);assert.match(work,/do not make uploading a prerequisite/);
});
