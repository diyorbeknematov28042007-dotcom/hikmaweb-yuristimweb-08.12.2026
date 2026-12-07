export default {async fetch(request,env){
 if(!env.TELEGRAM_WEBHOOK_SECRET||!env.TELEGRAM_BOT_TOKEN||!env.APP_URL)return new Response('Not configured',{status:503});
 if(request.method!=='POST'||request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.TELEGRAM_WEBHOOK_SECRET)return new Response('Forbidden',{status:403});
 const update=await request.json(), m=update.message;
 if(m?.chat?.type==='private'&&/^\/start(?:\s|$)/.test(m.text||'')){
 let registered=false;
 try{const lookup=await fetch(new URL('/api/bot',env.APP_URL),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({telegram_id:m.from.id})});if(lookup.ok)registered=(await lookup.json()).registered===true}catch{}
 const r=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:m.chat.id,text:registered?'Yuristimga xush kelibsiz! Hisobingizga Telegram orqali kiring.':'Yuristimga xush kelibsiz! Hisobingizga kiring yoki ro‘yxatdan o‘ting.',reply_markup:{inline_keyboard:[[{text:registered?'Yuristimni ochish':'Kirish yoki ro‘yxatdan o‘tish',web_app:{url:env.APP_URL}}]]}})});
 if(!r.ok)return new Response('Telegram error',{status:502});
 }return new Response('OK');
}};