import {relayLive} from './live-relay.js';

const messages={
 uz:{welcome:'Assalomu alaykum! Yuristim AI bilan huquqiy savollaringizni muhokama qiling. Bot faqat Muloqot rejimida ishlaydi.',register:'Yuristimga xush kelibsiz! Savol yuborish uchun avval hisobingizni yarating va Telegramni bog‘lang.',open:'Yuristimni ochish',login:'Kirish yoki ro‘yxatdan o‘tish',new:'Yangi suhbat',chat:'Yuristim AI',lawyer:'Yurist topish',research:'Yuridik izlanish',services:'Interaktiv xizmatlar',work:'Ish rejimi',ask:'Huquqiy savolingizni yozing.',fresh:'Yangi suhbat boshlandi.',redirect:'Ushbu xizmat veb-sayt yoki Mini App orqali ishlaydi. Maxsus sahifa keyin ulanadi.',disabled:'AI xizmati hali faollashtirilmagan.',credits:'Kredit balansingiz yetarli emas.',busy:'Oldingi so‘rov hali yakunlanmagan.',error:'So‘rov bajarilmadi. Qayta urinib ko‘ring.',balance:'Kredit balansi'},
 ru:{welcome:'Здравствуйте! Задавайте юридические вопросы Yuristim AI. Бот работает только в режиме общения.',register:'Добро пожаловать! Сначала создайте аккаунт и привяжите Telegram.',open:'Открыть Yuristim',login:'Войти или зарегистрироваться',new:'Новый чат',chat:'Yuristim AI',lawyer:'Найти юриста',research:'Юридический поиск',services:'Интерактивные услуги',work:'Рабочий режим',ask:'Напишите юридический вопрос.',fresh:'Новый чат начат.',redirect:'Этот сервис работает в веб-сайте или Mini App. Отдельная страница будет подключена позднее.',disabled:'AI пока не активирован.',credits:'Недостаточно кредитов.',busy:'Предыдущий запрос ещё выполняется.',error:'Не удалось выполнить запрос. Попробуйте снова.',balance:'Баланс кредитов'},
 en:{welcome:'Hello! Ask Yuristim AI your legal questions. This bot uses Conversation mode only.',register:'Welcome! Create an account and link Telegram before asking questions.',open:'Open Yuristim',login:'Sign in or register',new:'New chat',chat:'Yuristim AI',lawyer:'Find a lawyer',research:'Legal research',services:'Interactive services',work:'Work mode',ask:'Write your legal question.',fresh:'New conversation started.',redirect:'This service runs on the website or Mini App. Its dedicated page will be linked later.',disabled:'AI is not activated yet.',credits:'Insufficient credits.',busy:'Your previous request is still running.',error:'Could not complete the request. Try again.',balance:'Credit balance'}
};
for(const [language,extra] of Object.entries({"uz":{"preview":"Bepul sinov: faqat umumiy huquqiy savollar. Shaxsiy yoki maxfiy ma’lumotlarni yubormang. Google so‘rov va javoblardan xizmatlarini yaxshilash uchun foydalanishi mumkin. Umumiy savolni /ask buyrug‘idan keyin yozing.","workPending":"Biz sizning ish muhitingiz ustida ishlayapmiz.","daily":"Bugungi AI so‘rovlari chegarasiga yetildi."},"ru":{"preview":"Бесплатный тест: только общие правовые вопросы без личных и конфиденциальных данных. Google может использовать запросы и ответы для улучшения сервисов. Напишите общий вопрос после /ask.","workPending":"Мы работаем над вашей рабочей средой.","daily":"Достигнут дневной лимит AI."},"en":{"preview":"Free preview: general legal questions only, without personal or confidential information. Google may use prompts and responses to improve services. Type a general question after /ask.","workPending":"We are working on your workspace.","daily":"Daily AI limit reached."}}))Object.assign(messages[language],extra);
for(const [lang,extra] of Object.entries({"uz":{"queued":"Savolingiz navbatga qabul qilindi. Javob shu yerga yuboriladi.","full":"Navbat to‘la. Birozdan keyin urinib ko‘ring.","jobs":"Oxirgi vazifalar","none":"Vazifalar mavjud emas.","running":"Bajarilmoqda","completed":"Yakunlandi","failed":"Bajarilmadi","expired":"Navbat muddati tugadi","interrupted":"Uzildi — suhbatlar tarixini tekshiring","deliveryPending":"Yetkazish kutilmoqda","deliverySent":"Yuborildi","deliveryUncertain":"Yetkazish tasdiqlanmadi"},"ru":{"queued":"Вопрос поставлен в очередь. Ответ придёт сюда.","full":"Очередь заполнена. Попробуйте позже.","jobs":"Последние задания","none":"Заданий нет.","running":"Выполняется","completed":"Завершено","failed":"Ошибка","expired":"Время ожидания истекло","interrupted":"Прервано — проверьте историю","deliveryPending":"Ожидает доставки","deliverySent":"Отправлено","deliveryUncertain":"Доставка не подтверждена"},"en":{"queued":"Your question is queued. The answer will arrive here.","full":"Queue full. Try again later.","jobs":"Recent jobs","none":"No jobs yet.","running":"Running","completed":"Completed","failed":"Failed","expired":"Queue expired","interrupted":"Interrupted — check conversation history","deliveryPending":"Delivery pending","deliverySent":"Sent","deliveryUncertain":"Delivery not confirmed"}}))Object.assign(messages[lang],extra);
const botUI={
 uz:{settings:'Sozlamalar',language:'Til',privacy:'Maxfiylik',agree:'Tushundim, roziman',revoke:'Rozilikni bekor qilish',consented:'Rozilik saqlandi. Endi savolingizni oddiy xabar qilib yozing.',revoked:'Rozilik bekor qilindi. Oddiy xabarlar AI ga yuborilmaydi.',notice:'Bot faqat umumiy huquqiy savollar uchun. Google bepul xizmatida savol va javoblardan xizmatni yaxshilash uchun foydalanilishi mumkin. Shaxsiy yoki maxfiy ma’lumot yozmang. Rozilik 30 kun amal qiladi; uni sozlamalarda bekor qilishingiz mumkin.',active:'Rozilik faol',inactive:'Rozilik berilmagan',menuTitle:'Xizmatni tanlang:',languageSaved:'Til o‘zgartirildi.',choose:'Bot tilini tanlang:',help:'Savolingizni yozing yoki menyudan xizmat tanlang. /menu — menyu, /settings — sozlamalar, /new — yangi suhbat, /stop — to‘xtatish.',unknown:'Bunday buyruq mavjud emas. /help orqali yordam oling.',media:'Bu bot faqat matnli savollarni qabul qiladi. Fayl, rasm va boshqa xizmatlar uchun Mini App’ni oching.',long:'Savol juda uzun. 12 000 belgigacha qisqartiring.',resend:'Rozilikdan keyin savolingizni qayta yuboring.',unavailable:'Bot sozlamalari vaqtincha mavjud emas. Umumiy savol uchun /ask buyrug‘idan foydalaning.',busyWait:'Savolingiz qabul qilindi. Javob odatda bir daqiqa ichida tayyorlana boshlaydi.',status:'Vazifalar holati',back:'Menyu',notAllowed:'Bu buyruq mavjud emas.',canaryOff:'Sinov navbati o‘chiq.',retry:'Xizmat vaqtincha band. Birozdan keyin qayta urinib ko‘ring.',waiting:'Kutilmoqda',openSettings:'Bot sozlamalari',linked:'Hisobni boshqarish',history:'Kirishlar tarixi'},
 ru:{settings:'Настройки',language:'Язык',privacy:'Конфиденциальность',agree:'Понимаю, согласен',revoke:'Отозвать согласие',consented:'Согласие сохранено. Пишите вопросы обычными сообщениями.',revoked:'Согласие отозвано. Обычные сообщения не отправляются в ИИ.',notice:'Только общие правовые вопросы. Google может использовать запросы и ответы бесплатного сервиса для его улучшения. Не сообщайте личные или конфиденциальные данные. Согласие действует 30 дней; его можно отозвать в настройках.',active:'Согласие активно',inactive:'Нет согласия',menuTitle:'Выберите сервис:',languageSaved:'Язык изменён.',choose:'Выберите язык бота:',help:'Напишите вопрос или выберите сервис. /menu — меню, /settings — настройки, /new — новый чат, /stop — остановка.',unknown:'Неизвестная команда. Используйте /help.',media:'Бот принимает текстовые вопросы. Для файлов, изображений и других услуг откройте Mini App.',long:'Сократите вопрос до 12 000 символов.',resend:'После согласия отправьте вопрос снова.',unavailable:'Настройки временно недоступны. Для общего вопроса используйте /ask.',busyWait:'Вопрос принят. Обычно обработка начинается в течение минуты.',status:'Статус заданий',back:'Меню',notAllowed:'Команда недоступна.',canaryOff:'Тестовая очередь отключена.',retry:'Сервис временно занят. Попробуйте позже.',waiting:'Ожидание',openSettings:'Настройки бота',linked:'Управление аккаунтом',history:'История входов'},
 en:{settings:'Settings',language:'Language',privacy:'Privacy',agree:'I understand and agree',revoke:'Withdraw consent',consented:'Consent saved. Send questions as ordinary messages.',revoked:'Consent withdrawn. Ordinary messages will not be sent to AI.',notice:'General legal questions only. Google may use free-service prompts and answers to improve its services. Do not share personal or confidential information. Consent lasts 30 days and can be withdrawn in settings.',active:'Consent active',inactive:'Consent not given',menuTitle:'Choose a service:',languageSaved:'Language updated.',choose:'Choose your bot language:',help:'Send a question or choose a service. /menu — menu, /settings — settings, /new — new chat, /stop — cancel.',unknown:'Unknown command. Use /help.',media:'This bot accepts text questions. Open the Mini App for files, images and other services.',long:'Shorten the question to 12,000 characters.',resend:'After consenting, send your question again.',unavailable:'Bot settings are temporarily unavailable. Use /ask for general questions.',busyWait:'Question accepted. Processing usually starts within one minute.',status:'Job status',back:'Menu',notAllowed:'This command is unavailable.',canaryOff:'Test queue is disabled.',retry:'Service temporarily busy. Try again later.',waiting:'Waiting',openSettings:'Bot settings',linked:'Manage account',history:'Sign-in history'}
};
export const botLanguage=code=>typeof code==='string'&&['uz','ru','en'].includes(code.slice(0,2).toLowerCase())?code.slice(0,2).toLowerCase():'uz';
const allowedLang=x=>['uz','ru','en'].includes(x);
const CONSENT_MS=30*24*60*60*1000;
export async function readBotPreferences(env,id,now=Date.now()){
 if(!env.BOT_PREFS)return {available:false,lang:null,consent:false};
 try{const row=await env.BOT_PREFS.prepare('SELECT lang, consent_until FROM bot_preferences WHERE telegram_id = ?').bind(String(id)).first();return {available:true,lang:allowedLang(row?.lang)?row.lang:null,consent:Number(row?.consent_until)>now}}catch{return {available:false,lang:null,consent:false}}
}
export async function writeBotPreference(env,id,change,now=Date.now()){
 if(!env.BOT_PREFS)throw Error('preferences_unavailable');
 const key=String(id);
 if(allowedLang(change.lang))await env.BOT_PREFS.prepare('INSERT INTO bot_preferences (telegram_id,lang) VALUES (?,?) ON CONFLICT(telegram_id) DO UPDATE SET lang=excluded.lang').bind(key,change.lang).run();
 else if(typeof change.consent==='boolean')await env.BOT_PREFS.prepare('INSERT INTO bot_preferences (telegram_id,consent_until) VALUES (?,?) ON CONFLICT(telegram_id) DO UPDATE SET consent_until=excluded.consent_until').bind(key,change.consent?now+CONSENT_MS:0).run();
 else throw Error('preferences_invalid');
}
const settingsMenu=(u,t,url,consent)=>({inline_keyboard:[[{text:u.language,callback_data:'settings:language'},{text:u.privacy,callback_data:'settings:privacy'}],[{text:t.balance,callback_data:'balance'},{text:u.history,callback_data:'logins'}],[{text:u.linked,web_app:{url}}],[{text:u.back,callback_data:'menu'}]]});
const languageMenu=u=>({inline_keyboard:[[{text:"O‘zbekcha",callback_data:'lang:uz'},{text:'Русский',callback_data:'lang:ru'},{text:'English',callback_data:'lang:en'}],[{text:u.settings,callback_data:'settings'}]]});
const NOTICE_VERSION='free_ai_notice_v2';
const jobDeliveryLabels={
 uz:{failed:'Telegram yetkazishni rad etdi',skipped:'Yuborilmadi',history:'Javobni Yuristim suhbatlar tarixidan oching'},
 ru:{failed:'Telegram отклонил доставку',skipped:'Не отправлено',history:'Откройте ответ в истории Yuristim'},
 en:{failed:'Telegram rejected delivery',skipped:'Not sent',history:'Open the answer in your Yuristim history'},
};
const sharedNoticeWords={
 uz:{notice:'Yuristim AI xato qilishi mumkin. Shaxsiy yoki maxfiy ma’lumotlarni yubormang. Google bepul xizmatidagi savol va javoblardan xizmatlarini yaxshilashda foydalanishi mumkin.',agree:'Tushundim',details:'Batafsil',resend:'Tasdiqlagach, savolingizni qayta yuboring.',consented:'Tushundim tasdig‘i saqlandi. Endi savolingizni yozing.',revoked:'Tasdiq bekor qilindi.',unavailable:'Tasdiqlash xizmati vaqtincha mavjud emas. Keyinroq qayta urinib ko‘ring.'},
 ru:{notice:'Yuristim AI может ошибаться. Не отправляйте личные или конфиденциальные данные. Google может использовать запросы и ответы бесплатного сервиса для его улучшения.',agree:'Понятно',details:'Подробнее',resend:'После подтверждения отправьте вопрос снова.',consented:'Подтверждение сохранено. Напишите свой вопрос.',revoked:'Подтверждение отозвано.',unavailable:'Подтверждение временно недоступно. Попробуйте позже.'},
 en:{notice:'Yuristim AI can make mistakes. Do not send personal or confidential information. Google may use free-service prompts and responses to improve its services.',agree:'I understand',details:'Learn more',resend:'After acknowledging, send your question again.',consented:'Acknowledgement saved. Send your question.',revoked:'Acknowledgement withdrawn.',unavailable:'Acknowledgement is temporarily unavailable. Try again later.'}
};
const consentMenu=(u,active,url,shared=false)=>({inline_keyboard:[[{text:active?u.revoke:u.agree,callback_data:shared?(active?'notice:v2:revoke':'notice:v2:ack'):(active?'consent:revoke':'consent:agree')}],...(shared?[[{text:u.details,url:new URL('/ommaviyofferta',url).href}]]:[]),[{text:u.settings,callback_data:'settings'}]]});

export function splitText(s,max=3800){const chunks=[];let rest=String(s);while(rest.length>max){let i=rest.lastIndexOf('\n',max);if(i<max/2)i=max;if(/[\uD800-\uDBFF]/.test(rest[i-1]))i--;chunks.push(rest.slice(0,i));rest=rest.slice(i)}if(rest)chunks.push(rest);return chunks}
async function telegram(env,method,data){const r=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('telegram_http_error');const d=await r.json();if(d.ok!==true)throw Error('telegram_api_error');return true}
async function backend(env,path,data){const secret=path==='/api/chat'?env.BOT_GATEWAY_SECRET:env.TELEGRAM_WEBHOOK_SECRET;if(!secret)return {ok:false,status:503,data:{code:'provider_unconfigured'}};const r=await fetch(new URL(path,env.APP_URL),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify(data),signal:AbortSignal.timeout(['bot_drain','workspace_drain','bot_message'].includes(data.action)?175000:12000)});return {ok:r.ok,status:r.status,data:await r.json().catch(()=>({}))}}
const serviceUrl=(url,service)=>{const u=new URL(url);u.searchParams.set('service',service);return u.href};
const menu=(t,url,u=botUI.uz)=>({inline_keyboard:[[{text:'💬 '+t.chat,callback_data:'ai'},{text:'➕ '+t.new,callback_data:'new'}],[{text:'⚖️ '+t.lawyer,callback_data:'lawyer'}],[{text:'🔎 '+t.research,callback_data:'research'},{text:'📋 '+t.services,callback_data:'services'}],[{text:'🎓 Yuristim Campus',web_app:{url:serviceUrl(url,'campus')}}],[{text:'✦ '+t.work,callback_data:'work'}],[{text:'⚙️ '+u.settings,callback_data:'settings'}],[{text:t.open,web_app:{url}}]]});
export default {async scheduled(event,env,ctx){
 const operations=[backend(env,'/api/chat',{action:'bot_drain'}),backend(env,'/api/chat',{action:'ops_alert_drain'}),backend(env,'/api/chat',{action:'workspace_drain'})];
 if(env.ATTACHMENTS_CLEANUP_ENABLED==='true')operations.push(backend(env,'/api/chat',{action:'attachment_cleanup'}).then(q=>{if(!q.ok||q.data?.state!=='processed'||q.data?.failed>0)throw Error('attachment cleanup failed');return q}));
 const results=await Promise.allSettled(operations);
 if(results.some(q=>q.status==='rejected'||!q.value.ok))throw Error('scheduled backend operation failed');
},async queue(batch,env){
 // Only an internal wake-up signal; questions and identity remain in the existing database.
 if(batch.queue!=='yuristim-bot-wakeup')throw Error('Unexpected queue');
 for(const message of batch.messages){
  if(message.body?.type!=='bot_drain_v1'){message.ack();continue}
  try{const q=await backend(env,'/api/chat',{action:'bot_drain'});if(!q.ok)throw Error('Drain unavailable');message.ack()}catch{message.retry({delaySeconds:5})}
 }
},async fetch(request,env,ctx){
 if(new URL(request.url).pathname.startsWith('/live/'))return relayLive(request,env,ctx);
 if(!env.TELEGRAM_WEBHOOK_SECRET||!env.TELEGRAM_BOT_TOKEN||!env.APP_URL)return new Response('Not configured',{status:503});
 if(request.method!=='POST'||request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.TELEGRAM_WEBHOOK_SECRET)return new Response('Forbidden',{status:403});
 let update;try{update=await request.json()}catch{return new Response('Bad request',{status:400})}
 const callback=update.callback_query,m=callback?.message||update.message,from=callback?.from||m?.from;
 if(m?.chat?.type!=='private'||!Number.isSafeInteger(from?.id))return new Response('OK');
 if(from.id<=0||m.chat.id!==from.id||!Number.isSafeInteger(update.update_id)||update.update_id<0)return new Response('OK');
 let pref=await readBotPreferences(env,from.id);let lang=pref.lang||botLanguage(from.language_code),t=messages[lang],u=botUI[lang];const chat_id=m.chat.id;
 const reply=(text,reply_markup)=>telegram(env,'sendMessage',{chat_id,text,...(reply_markup?{reply_markup}:{})});
 const input=callback?'':typeof m.text==='string'?m.text.trim():'',command=input.split(/\s+/)[0].split('@')[0].toLowerCase(),action=callback?.data;
 let accepted=false;
 if(callback){
  const acknowledgement=telegram(env,'answerCallbackQuery',{callback_query_id:callback.id}).catch(()=>false);
  if(ctx?.waitUntil)ctx.waitUntil(acknowledgement);else await acknowledgement;
 }
 try{
 // Telegram write access is not a registration, subscription or AI question.
 if(!callback&&m.write_access_allowed){return new Response('OK')}
 if(command==='/language'||action==='settings:language'){await reply(u.choose,languageMenu(u));return new Response('OK')}
 if(typeof action==='string'&&/^lang:(uz|ru|en)$/.test(action)){
  const next=action.slice(5);await writeBotPreference(env,from.id,{lang:next});lang=next;t=messages[lang];u=botUI[lang];await reply(u.languageSaved,settingsMenu(u,t,env.APP_URL,pref.consent));return new Response('OK')
 }
 if(command==='/help'){await reply(u.help,menu(t,env.APP_URL,u));return new Response('OK')}
 if(command==='/opscheck'&&!callback){
  const d=await backend(env,'/api/chat',{action:'ops_check',telegram_id:from.id});
  if(!d.ok){await reply(d.status===403?u.notAllowed:t.error);return new Response('OK')}
  const x=d.data;const stamp=x.checked_at?new Intl.DateTimeFormat('uz-UZ',{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(x.checked_at)):'—';
  await reply('Yuristim — administrator nazorati\nQabul qiluvchi chat tasdiqlandi.\nFaol hodisalar: '+x.active+'\nOxirgi monitoring: '+stamp+'\nBot navbati: '+(x.queue_enabled?'faol':'o‘chiq')+ '\nAdministrator sinov navbati: '+(x.canary_enabled?'faol':'o‘chiq')+'\nWorker aloqasi: '+(x.consumer_recent?'mavjud':'tasdiqlanmagan'));return new Response('OK');
 }
 const lookup=await backend(env,'/api/bot',{telegram_id:from.id});
 if(!lookup.ok){await reply(u.retry);return new Response('OK')}
 if(!lookup.data.registered){await reply(t.register,{inline_keyboard:[[{text:t.login,web_app:{url:env.APP_URL}}],[{text:u.language,callback_data:'settings:language'}]]});return new Response('OK')}
 const shared=lookup.data.notice_version===NOTICE_VERSION;
 const sharedAvailable=shared&&typeof lookup.data.notice_acknowledged==='boolean';
 if(shared){u={...u,...sharedNoticeWords[lang]};pref={...pref,available:sharedAvailable,consent:sharedAvailable&&lookup.data.notice_acknowledged===true}}
 if(command==='/settings'||action==='settings'){
  await reply(u.openSettings+'\n'+(pref.available?(pref.consent?u.active:u.inactive):u.unavailable),settingsMenu(u,t,env.APP_URL,pref.consent));return new Response('OK')
 }
 if(action==='settings:privacy'||command==='/privacy'){
  await reply(pref.available?u.notice+'\n\n'+(pref.consent?u.active:u.inactive):u.unavailable,pref.available?consentMenu(u,pref.consent,env.APP_URL,shared):undefined);return new Response('OK')
 }
 if(shared&&['consent:agree','consent:revoke'].includes(action)){
  await reply(pref.available?u.notice:u.unavailable,pref.available?consentMenu(u,pref.consent,env.APP_URL,true):undefined);return new Response('OK')
 }
 if(shared&&['notice:v2:ack','notice:v2:revoke'].includes(action)){
  if(!sharedAvailable){await reply(u.unavailable);return new Response('OK')}
  const ack=action==='notice:v2:ack',q=await backend(env,'/api/chat',{action:ack?'bot_notice_ack':'bot_notice_revoke',telegram_id:from.id,version:NOTICE_VERSION,confirm:true});
  if(!q.ok||q.data.version!==NOTICE_VERSION||q.data.acknowledged!==ack){await reply(u.unavailable);return new Response('OK')}
  await reply(ack?u.consented:u.revoked,ack?menu(t,env.APP_URL,u):settingsMenu(u,t,env.APP_URL,false));return new Response('OK')
 }
 if(!shared&&action==='consent:revoke'){await writeBotPreference(env,from.id,{consent:false});await reply(u.revoked,settingsMenu(u,t,env.APP_URL,false));return new Response('OK')}
 if(!shared&&action==='consent:agree'){await writeBotPreference(env,from.id,{consent:true});await reply(u.consented,menu(t,env.APP_URL,u));return new Response('OK')}
 if(command==='/stop'){
  const d=await backend(env,'/api/chat',{action:'bot_cancel',telegram_id:from.id});
  const labels={uz:['To‘xtatish so‘rovi qabul qilindi. Holatini /jobs orqali tekshiring.','To‘xtatiladigan bot vazifasi yo‘q.'],ru:['Запрос на остановку принят. Проверьте /jobs.','Нет активного задания бота.'],en:['Stop requested. Check /jobs for status.','No active bot job to stop.']}[lang];
  await reply(d.ok?labels[d.data.cancelled?0:1]:t.error);return new Response('OK');
 }
 if(command==='/jobs'){
  const d=await backend(env,'/api/chat',{action:'bot_jobs',telegram_id:from.id});
  if(!d.ok){await reply(t.error);return new Response('OK')}
  const labels={sent:t.deliverySent,pending:t.deliveryPending,unknown:t.deliveryUncertain,...jobDeliveryLabels[lang]};
  const jobs=d.data.jobs||[];
  const lines=jobs.map(j=>new Intl.DateTimeFormat(lang,{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(j.created_at))+' · '+(j.error_code==='cancelled'?({uz:'Bekor qilindi',ru:'Отменено',en:'Cancelled'}[lang]):j.cancel_requested&&j.state==='running'?({uz:'To‘xtatilmoqda',ru:'Остановка',en:'Stopping'}[lang]):j.state==='queued'?u.waiting:t[j.state]||t.error)+' · '+(labels[j.delivery]||t.deliveryUncertain));
  const showHistory=jobs.some(j=>j.state==='completed'&&['failed','unknown','skipped'].includes(j.delivery));
  await reply(t.jobs+'\n\n'+(lines.join('\n')||t.none)+(showHistory?'\n\n'+labels.history:''),showHistory?{inline_keyboard:[[{text:t.open,web_app:{url:env.APP_URL}}]]}:undefined);return new Response('OK');
 }
 if(command==='/logins'||action==='logins'){
  const d=await backend(env,'/api/chat',{action:'bot_logins',telegram_id:from.id});
  if(!d.ok){await reply(t.error);return new Response('OK')}
  const labels={uz:['🔐 Oxirgi kirishlar','Kirishlar hali qayd etilmagan','Parol','Telegram orqali','Mini App'],ru:['🔐 Последние входы','Записей пока нет','Пароль','Через Telegram','Mini App'],en:['🔐 Recent sign-ins','No sign-ins recorded yet','Password','Via Telegram','Mini App']}[lang];
  const lines=(d.data.events||[]).map(e=>new Intl.DateTimeFormat(lang,{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(e.created_at))+' · '+(e.platform==='mini'?'Mini App':'Web')+' · '+labels[e.method==='password'?2:e.method==='telegram_oidc'?3:4]);
  await reply(labels[0]+' (Toshkent)\n\n'+(lines.join('\n')||labels[1]),menu(t,env.APP_URL,u));return new Response('OK')
 }
 if(command==='/start'||command==='/menu'||action==='menu'){if(command==='/start'&&env.TELEGRAM_WELCOME_STICKER)await telegram(env,'sendSticker',{chat_id,sticker:env.TELEGRAM_WELCOME_STICKER}).catch(()=>false);await reply(command==='/start'?t.welcome:u.menuTitle,menu(t,env.APP_URL,u));return new Response('OK')}
 if(action==='ai'){await reply(pref.consent?t.ask:pref.available?u.notice:u.unavailable,pref.consent||!pref.available?undefined:consentMenu(u,false,env.APP_URL,shared));return new Response('OK')}
 if(action==='work'){await reply(t.workPending,{inline_keyboard:[[{text:t.open,web_app:{url:serviceUrl(env.APP_URL,'work')}}]]});return new Response('OK')}
 if(['lawyer','research','services'].includes(action)){await reply(t.redirect,{inline_keyboard:[[{text:t.open,web_app:{url:serviceUrl(env.APP_URL,action)}}]]});return new Response('OK')}
 if(action==='new'||command==='/new'){const q=await backend(env,'/api/chat',{action:'bot_new',telegram_id:from.id});await reply(q.ok?t.fresh:q.data.code==='request_in_progress'?t.busy:t.error);return new Response('OK')}
 if(command==='/balance'||action==='balance'){const q=await backend(env,'/api/chat',{action:'bot_status',telegram_id:from.id});await reply(q.ok?t.balance+': '+q.data.balance:t.error);return new Response('OK')}
 const canary=command==='/askqueue',explicit=command==='/ask'||canary,confirmed=shared?pref.consent:(explicit||pref.consent);const question=explicit?input.slice(input.split(/\s+/)[0].length).trim():input;
 if(callback){await reply(u.menuTitle,menu(t,env.APP_URL,u));return new Response('OK')}
 if(command.startsWith('/')&&!explicit){await reply(u.unknown);return new Response('OK')}
 if(!input){await reply(u.media,{inline_keyboard:[[{text:t.open,web_app:{url:env.APP_URL}}]]});return new Response('OK')}
 if(!question){await reply(pref.consent?t.ask:pref.available?u.notice:u.unavailable,pref.consent||!pref.available?undefined:consentMenu(u,false,env.APP_URL,shared));return new Response('OK')}
 if(question.length>12000){await reply(u.long);return new Response('OK')}
 if(!confirmed){await reply(pref.available?u.notice+'\n\n'+u.resend:u.unavailable,pref.available?consentMenu(u,false,env.APP_URL,shared):undefined);return new Response('OK')}
 const queued=await backend(env,'/api/chat',{action:'bot_enqueue',telegram_id:from.id,update_id:update.update_id,lang,text:question,general_question:true,canary});
 if(!queued.ok){if(queued.status===403){await reply(u.notAllowed);return new Response('OK')}if(queued.status<500){await reply(queued.status===429?u.retry:t.error);return new Response('OK')}return new Response('Queue unavailable',{status:503})}
 if(queued.data.state==='duplicate')return new Response('OK');
 if(canary&&queued.data.state==='disabled'){await reply(u.canaryOff);return new Response('OK')}
 if(queued.data.state!=='disabled'){
  accepted=queued.data.state==='queued';
  if(accepted){
   // The DB job is committed before sending the wake-up. Cron remains a fallback.
   const wake=env.BOT_WAKEUP?env.BOT_WAKEUP.send({type:'bot_drain_v1'}).then(()=>true).catch(()=>false):Promise.resolve(false);
   const typing=telegram(env,'sendChatAction',{chat_id,action:'typing'}).catch(()=>false);
   if(ctx?.waitUntil)ctx.waitUntil(typing);else await typing;
   if(await wake)return new Response('OK');
  }
  await reply(accepted?u.busyWait:queued.data.state==='busy'?t.busy:queued.data.state==='full'?t.full:queued.data.state==='private'?u.notice:t.error);
  return new Response('OK');
 }
 await telegram(env,'sendChatAction',{chat_id,action:'typing'}).catch(()=>false);
 accepted=true;
 const q=await backend(env,'/api/chat',{action:'bot_message',telegram_id:from.id,update_id:update.update_id,mode:'chat',lang,text:question,general_question:confirmed});
 if(q.data.duplicate)return new Response('OK');
 if(!q.ok){const e={provider_unconfigured:t.disabled,insufficient_credits:t.credits,request_in_progress:t.busy,free_preview_notice:t.preview,free_preview_private:t.preview,gateway_daily_limit:t.daily,capacity_unconfigured:t.disabled};await reply(e[q.data.code]||t.error);return new Response('OK')}
 for(const part of splitText(q.data.text||t.error))await reply(part);
 return new Response('OK');
 }catch{if(accepted)return new Response('Accepted; check history',{status:200});try{await reply(pref.available?u.retry:u.unavailable);return new Response('OK')}catch{return new Response('Temporarily unavailable',{status:503})}}
}};
