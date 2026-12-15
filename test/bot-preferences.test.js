import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{readBotPreferences,writeBotPreference,botLanguage} from '../bot/worker.js';

function fixture(){
 const rows=new Map(),calls=[];
 const db={prepare(sql){return {bind(id,value){return {
  async first(){return rows.get(id)||null},
  async run(){const row=rows.get(id)||{lang:null,consent_until:0};if(sql.includes('SET lang='))row.lang=value;else row.consent_until=value;rows.set(id,row);return {success:true}}
 }}}}};
 const env={APP_URL:'https://yuristimweb.vercel.app',TELEGRAM_BOT_TOKEN:'mock',TELEGRAM_WEBHOOK_SECRET:'webhook',BOT_GATEWAY_SECRET:'gateway',BOT_PREFS:db};
 let id=1,registered=true;
 const make=(text,action,from=123)=>new Request('https://worker.example/',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'webhook'},body:JSON.stringify({update_id:id++,...(action?{callback_query:{id:'q',from:{id:from,language_code:'uz'},data:action,message:{chat:{id:from,type:'private'},text:'/start'}}}:{message:{from:{id:from,language_code:'uz'},chat:{id:from,type:'private'},text}})})});
 const fetcher=async(url,opts)=>{const path=new URL(url).pathname,d=JSON.parse(opts.body);calls.push({path,d,headers:opts.headers});if(path==='/api/bot')return Response.json({registered});if(path==='/api/chat')return Response.json(d.action==='bot_enqueue'?{state:'queued'}:{balance:2000,events:[]});return Response.json({ok:true})};
 return {env,rows,calls,make,fetcher,unregister:()=>registered=false};
}
test('bot preference writes are independent, expiry and fail-closed defaults',async()=>{
 const f=fixture(),now=1000;
 assert.equal(botLanguage('ru-RU'),'ru');
 assert.equal((await readBotPreferences(f.env,123,now)).consent,false);
 await writeBotPreference(f.env,123,{lang:'en'},now);
 await writeBotPreference(f.env,123,{consent:true},now);
 assert.deepEqual(await readBotPreferences(f.env,123,now),{available:true,lang:'en',consent:true});
 assert.equal((await readBotPreferences(f.env,123,now+31*86400000)).consent,false);
 await writeBotPreference(f.env,123,{consent:false},now);
 assert.equal((await readBotPreferences(f.env,123,now)).lang,'en');
 assert.equal((await readBotPreferences({},123,now)).consent,false);
});
test('ordinary questions need consent, language persists, revocation blocks ordinary messages, legacy ask remains',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await worker.fetch(f.make('Aliment nima?'),f.env);
  assert.equal(f.calls.some(c=>c.d.action==='bot_enqueue'),false);
  await worker.fetch(f.make('', 'lang:en'),f.env);
  assert.equal((await readBotPreferences(f.env,123)).lang,'en');
  await worker.fetch(f.make('','consent:agree'),f.env);
  await worker.fetch(f.make('Alimony rules?'),f.env);
  let jobs=f.calls.filter(c=>c.d.action==='bot_enqueue');
  assert.equal(jobs.length,1);assert.equal(jobs[0].d.lang,'en');assert.equal(jobs[0].d.general_question,true);
  await worker.fetch(f.make('', 'consent:revoke'),f.env);
  await worker.fetch(f.make('Private question'),f.env);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,1);
  await worker.fetch(f.make('/ask General rules?'),f.env);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,2);
  await worker.fetch(f.make('/nonsense'),f.env);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,2);
  await worker.fetch(f.make('/menu'),f.env);
  const reply=f.calls.filter(c=>c.path.endsWith('/sendMessage')).at(-1);
  assert.ok(reply.d.reply_markup.inline_keyboard.flat().some(b=>b.web_app?.url===f.env.APP_URL));
  assert.ok(reply.d.reply_markup.inline_keyboard.flat().some(b=>b.callback_data==='settings'));
 }finally{globalThis.fetch=original}
});
test('unregistered user keeps Mini App login URL and may choose language; no AI enqueue',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;f.unregister();
 try{
  await worker.fetch(f.make('/start'),f.env);
  const reply=f.calls.filter(c=>c.path.endsWith('/sendMessage')).at(-1);
  assert.equal(reply.d.reply_markup.inline_keyboard[0][0].web_app.url,f.env.APP_URL);
  await worker.fetch(f.make('','lang:ru'),f.env);
  assert.equal((await readBotPreferences(f.env,123)).lang,'ru');
  await worker.fetch(f.make('','consent:agree'),f.env);
  assert.equal((await readBotPreferences(f.env,123)).consent,false);
  assert.equal(f.calls.some(c=>c.d.action==='bot_enqueue'),false);
 }finally{globalThis.fetch=original}
});
test('without settings database, ordinary question fails closed and explicit ask works',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;delete f.env.BOT_PREFS;
 try{await worker.fetch(f.make('Salom'),f.env);assert.equal(f.calls.some(c=>c.d.action==='bot_enqueue'),false);await worker.fetch(f.make('/ask Salom'),f.env);assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,1)}finally{globalThis.fetch=original}
});

test('accepted question wakes consumer immediately without waiting for cron; queue contains no user text',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;const wakes=[];
 f.env.BOT_WAKEUP={send:async body=>{wakes.push(body)}};
 try{
  await worker.fetch(f.make('/ask General rules?'),f.env);
  assert.deepEqual(wakes,[{type:'bot_drain_v1'}]);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,1);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_drain').length,0);
  assert.ok(f.calls.some(c=>c.path.endsWith('/sendChatAction')));
  assert.equal(f.calls.filter(c=>c.path.endsWith('/sendMessage')).length,0);
  let ack=0,retry=0;
  await worker.queue({queue:'yuristim-bot-wakeup',messages:[{body:wakes[0],ack:()=>ack++,retry:()=>retry++}]},f.env);
  assert.equal(ack,1);assert.equal(retry,0);assert.equal(f.calls.filter(c=>c.d.action==='bot_drain').length,1);
  f.env.BOT_WAKEUP={send:async()=>{throw Error('unavailable')}};
  await worker.fetch(f.make('/ask Next?'),f.env);
  assert.ok(f.calls.some(c=>c.path.endsWith('/sendMessage')));
 }finally{globalThis.fetch=original}
});

test('shared notice uses account acknowledgement, versioned button, and the official offer route',async()=>{
 const f=fixture(),original=globalThis.fetch;let acknowledged=false,acks=0;
 globalThis.fetch=async(url,opts)=>{
  const path=new URL(url).pathname,d=JSON.parse(opts.body);
  if(path==='/api/bot')return Response.json({registered:true,notice_version:'free_ai_notice_v2',notice_acknowledged:acknowledged});
  if(path==='/api/chat'&&d.action==='bot_notice_ack'){assert.equal(d.version,'free_ai_notice_v2');assert.equal(d.confirm,true);acks++;acknowledged=true;return Response.json({version:d.version,acknowledged:true})}
  return f.fetcher(url,opts)
 };
 try{
  await worker.fetch(f.make('/ask Salom'),f.env);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,0);
  const buttons=f.calls.filter(c=>c.path.endsWith('/sendMessage')).at(-1).d.reply_markup.inline_keyboard.flat();
  assert.ok(buttons.some(b=>b.text==='Tushundim'&&b.callback_data==='notice:v2:ack'));
  assert.ok(buttons.some(b=>b.text==='Batafsil'&&b.url===f.env.APP_URL+'/ommaviyofferta'));
  await worker.fetch(f.make('','consent:agree'),f.env);assert.equal(acks,0);
  await worker.fetch(f.make('','notice:v2:ack'),f.env);assert.equal(acks,1);
  await worker.fetch(f.make('Salom'),f.env);await worker.fetch(f.make('Yana savol'),f.env);
  assert.equal(f.calls.filter(c=>c.d.action==='bot_enqueue').length,2);
  assert.equal(acks,1);
 }finally{globalThis.fetch=original}
});

test('Telegram write permission service updates are not AI questions or media messages',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  const req=new Request('https://worker.example/',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'webhook'},body:JSON.stringify({update_id:900,message:{from:{id:123,language_code:'uz'},chat:{id:123,type:'private'},write_access_allowed:{from_request:true}}})});
  const res=await worker.fetch(req,f.env);assert.equal(res.status,200);assert.equal(f.calls.length,0);
 }finally{globalThis.fetch=original}
});

test('accepted bot questions and callbacks respond without waiting for Telegram indicators',async()=>{
 const f=fixture(),original=globalThis.fetch;
 const pending=[],indicators=[];
 f.env.BOT_WAKEUP={send:async()=>{}};
 globalThis.fetch=async(url,opts)=>{
  const path=new URL(url).pathname;
  if(path.endsWith('/sendChatAction')||path.endsWith('/answerCallbackQuery')){
   return new Promise(resolve=>indicators.push(()=>resolve(Response.json({ok:true}))));
  }
  return f.fetcher(url,opts);
 };
 const ctx={waitUntil:promise=>pending.push(promise)};
 let timer;
 try{
  const responses=await Promise.race([
   Promise.all([worker.fetch(f.make('/ask General rules?'),f.env,ctx),worker.fetch(f.make('','menu'),f.env,ctx)]),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Webhook waited on an indicator')),1000)}),
  ]);
  assert.deepEqual(responses.map(response=>response.status),[200,200]);
  assert.equal(pending.length,2);
  assert.equal(indicators.length,2);
  assert.equal(f.calls.filter(c=>c.path.endsWith('/sendMessage')).length,1);
 }finally{clearTimeout(timer);indicators.forEach(resolve=>resolve());await Promise.all(pending);globalThis.fetch=original}
});

test('jobs distinguish delivery outcomes and link to saved answers',async()=>{
 const f=fixture(),original=globalThis.fetch;
 globalThis.fetch=async(url,opts)=>{
  if(JSON.parse(opts.body).action==='bot_jobs'){
   return Response.json({jobs:['failed','skipped','unknown'].map(delivery=>({created_at:'2026-12-15T00:00:00Z',state:'completed',delivery}))});
  }
  return f.fetcher(url,opts);
 };
 try{
  assert.equal((await worker.fetch(f.make('/jobs'),f.env)).status,200);
  const reply=f.calls.find(c=>c.path.endsWith('/sendMessage')).d;
  assert.match(reply.text,/Telegram yetkazishni rad etdi/);
  assert.match(reply.text,/Yuborilmadi/);
  assert.match(reply.text,/Yetkazish tasdiqlanmadi/);
  assert.match(reply.text,/suhbatlar tarixidan/);
  assert.equal(reply.reply_markup.inline_keyboard[0][0].web_app.url,f.env.APP_URL);
 }finally{globalThis.fetch=original}
});
