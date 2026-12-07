import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyTelegram} from '../api/auth.js';
import bot from '../bot/worker.js';
process.env.TELEGRAM_BOT_TOKEN='test-only-token';
function signed(fields={}){
 const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:123456}),query_id:'test',...fields});
 const data=[...p].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const key=createHmac('sha256','WebAppData').update(process.env.TELEGRAM_BOT_TOKEN).digest();
 p.set('hash',createHmac('sha256',key).update(data).digest('hex'));return p.toString();
}
test('accepts valid Telegram data',()=>assert.equal(verifyTelegram(signed()).id,123456));
test('rejects modified Telegram user',()=>{const p=new URLSearchParams(signed());p.set('user',JSON.stringify({id:99}));assert.throws(()=>verifyTelegram(p.toString()))});
test('rejects expired data',()=>assert.throws(()=>verifyTelegram(signed({auth_date:'1'}))));
test('rejects future timestamp',()=>assert.throws(()=>verifyTelegram(signed({auth_date:String(Math.floor(Date.now()/1000)+600)}))));
test('rejects duplicate hash',()=>assert.throws(()=>verifyTelegram(signed()+'&hash='+'a'.repeat(64))));
test('rejects duplicate user',()=>assert.throws(()=>verifyTelegram(signed()+'&user=x')));
test('rejects invalid user ID',()=>assert.throws(()=>verifyTelegram(signed({user:JSON.stringify({id:-1})}))));
test('rejects invalid timestamp',()=>assert.throws(()=>verifyTelegram(signed({auth_date:'NaN'}))));
test('bot fails closed without configuration',async()=>assert.equal((await bot.fetch(new Request('https://example.com',{method:'POST'}),{})).status,503));
test('bot rejects missing webhook secret',async()=>assert.equal((await bot.fetch(new Request('https://example.com',{method:'POST'}),{TELEGRAM_WEBHOOK_SECRET:'secret',TELEGRAM_BOT_TOKEN:'token',APP_URL:'https://example.com'})).status,403));
