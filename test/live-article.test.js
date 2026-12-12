import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveArticle,extractArticle,retrieveOfficialArticle} from '../server/live-article.js';

const target={title:'Jinoyat kodeksi',id:'111453',article:'97'};
const articleBody='This synthetic paragraph represents legal content in a test fixture only. It has enough characters to distinguish it from a contents heading.';
const html='<html><body><div>Jinoyat kodeksi</div><div>97-modda. Test heading</div><div>98-modda. Next heading</div><section><div>97-modda. Test heading</div><p>'+articleBody+'</p><div>98-modda. Next heading</div><p>Unrelated next article.</p></section></body></html>';
test('resolve explicit article without confusing procedural and substantive codes',()=>{
 assert.deepEqual(resolveArticle('Jinoyat kodeksining 97-moddasi nima?'),target);
 assert.deepEqual(resolveArticle('JK 97-modda'),target);
 assert.equal(resolveArticle('JPK 97-moddasi').id,'111460');
 assert.equal(resolveArticle('Jinoyat-protsessual kodeksining 97-moddasi').id,'111460');
 assert.equal(resolveArticle('JK 97 va JPK 98-modda'),null);
 assert.equal(resolveArticle('JK 97-1-modda'),null);
 assert.equal(resolveArticle('2020 yilda JK 97-modda'),null);
 assert.equal(resolveArticle('97-modda'),null);
});
test('extract actual body, skip contents heading and next article',()=>{
 assert.equal(extractArticle(html,target),'97-modda. Test heading\n'+articleBody);
 assert.equal(extractArticle(html.replace('Jinoyat kodeksi','Other document'),target),null);
 assert.equal(extractArticle('<div>Jinoyat kodeksi</div><div>97-modda. Heading only</div><div>98-modda. Other</div>',target),null);
 assert.equal(extractArticle(html.replace(articleBody,'x'.repeat(3501)),target),null);
});
test('only fixed official URL is fetched; no question or personal data in URL',async()=>{
 let called=0;
 const sources=await retrieveOfficialArticle({question:'JK 97-modda test private detail'},{fetcher:async(url,options)=>{
  called++;assert.equal(url,'https://lex.uz/docs/-111453');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}});
 }});
 assert.equal(called,1);assert.equal(sources.length,1);assert.equal(sources[0].article,'97-modda');assert.match(sources[0].excerpt,/synthetic paragraph/);
 assert.deepEqual(await retrieveOfficialArticle({question:'97-modda'},{fetcher:()=>{throw Error('unexpected fetch')}}),[]);
});
test('network error, non-HTML response and aborted request do not produce sources',async()=>{
 const q={question:'JK 97-modda'};
 for(const fetcher of [async()=>{throw Error('network')},async()=>new Response('fake',{headers:{'content-type':'application/json'}}),async()=>new Response('',{status:404})])
  assert.deepEqual(await retrieveOfficialArticle(q,{fetcher}),[]);
 assert.deepEqual(await retrieveOfficialArticle({...q,signal:AbortSignal.abort()},{fetcher:()=>{throw Error('unexpected fetch')}}),[]);
});
