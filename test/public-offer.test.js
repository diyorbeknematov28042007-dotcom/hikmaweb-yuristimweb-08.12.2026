import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public offer route is isolated and included in build',()=>{
 const config=JSON.parse(read('vercel.json')),pkg=JSON.parse(read('package.json'));
 assert.ok(config.rewrites.some(r=>r.source==='/ommaviyofferta'&&r.destination==='/ommaviyofferta.html'));
 assert.match(pkg.scripts.build,/cp ommaviyofferta\.html offer\.css index\.html/);
 const html=read('ommaviyofferta.html');
 assert.match(html,/noindex,nofollow/);assert.match(html,/Tasdiqlanmagan/);
 assert.match(html,/href="\/offer\.css"/);assert.equal((html.match(/<section id="s\d+">/g)||[]).length,12);
 assert.doesNotMatch(html,/<script|<form/i);
});
