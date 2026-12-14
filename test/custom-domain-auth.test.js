import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loginOrigin,TELEGRAM_LOGIN_SCOPE} from '../api/telegram.js';
test('both production hosts have their own fixed OAuth origin; unknown hosts are rejected',()=>{
 assert.equal(loginOrigin('yuristimweb.hikmaweb.uz'),'https://yuristimweb.hikmaweb.uz');
 assert.equal(loginOrigin('yuristimweb.vercel.app'),'https://yuristimweb.vercel.app');
 for(const host of ['evil.example','yuristimweb.hikmaweb.uz.evil.example','yuristimweb.hikmaweb.uz:443','https://yuristimweb.hikmaweb.uz',undefined,['yuristimweb.hikmaweb.uz']])assert.equal(loginOrigin(host),null);
 assert.equal(TELEGRAM_LOGIN_SCOPE,'openid profile telegram:bot_access');
});
test('OAuth flows and exchange cookies are bound to their original origin',()=>{
 const s=readFileSync(new URL('../api/telegram.js',import.meta.url),'utf8');
 assert.ok(s.includes("base=loginOrigin(req.headers.host)"));
 assert.ok(s.includes("flow.origin!==base"));
 assert.ok(s.includes("x.origin!==base"));
 assert.ok(s.includes("scope:TELEGRAM_LOGIN_SCOPE"));
 assert.ok(s.includes("HttpOnly; Secure; SameSite=Lax"));
});
test('auth input viewport uses scroll, does not shrink controls, and releases reserved bottom space while editing',()=>{
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 const js=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.ok(css.includes('#shell:not(.chat-active) .screen form>*{flex-shrink:0}'));
 assert.match(css, /#shell:not\(\.chat-active\)\.auth-editing\{padding-bottom:calc\(max\(var\(--safe-bottom\),var\(--tg-bottom,0px\)\) \+ 8px\)\}/);
 assert.ok(js.includes("shell.classList.toggle('auth-editing'"));
 assert.ok(js.includes("screen.scrollTop+=box.bottom-view.bottom+14"));
});
