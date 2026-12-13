const messages={
 uz:{welcome:'Assalomu alaykum! Yuristim AI bilan huquqiy savollaringizni muhokama qiling. Bot faqat Muloqot rejimida ishlaydi.',register:'Yuristimga xush kelibsiz! Savol yuborish uchun avval hisobingizni yarating va Telegramni bog‘lang.',open:'Yuristimni ochish',login:'Kirish yoki ro‘yxatdan o‘tish',new:'Yangi suhbat',chat:'Yuristim AI',lawyer:'Yurist topish',research:'Yuridik izlanish',services:'Interaktiv xizmatlar',work:'Ish rejimi',ask:'Huquqiy savolingizni yozing.',fresh:'Yangi suhbat boshlandi.',redirect:'Ushbu xizmat veb-sayt yoki Mini App orqali ishlaydi. Maxsus sahifa keyin ulanadi.',disabled:'AI xizmati hali faollashtirilmagan.',credits:'Kredit balansingiz yetarli emas.',busy:'Oldingi so‘rov hali yakunlanmagan.',error:'So‘rov bajarilmadi. Qayta urinib ko‘ring.',balance:'Kredit balansi'},
 ru:{welcome:'Здравствуйте! Задавайте юридические вопросы Yuristim AI. Бот работает только в режиме общения.',register:'Добро пожаловать! Сначала создайте аккаунт и привяжите Telegram.',open:'Открыть Yuristim',login:'Войти или зарегистрироваться',new:'Новый чат',chat:'Yuristim AI',lawyer:'Найти юриста',research:'Юридический поиск',services:'Интерактивные услуги',work:'Рабочий режим',ask:'Напишите юридический вопрос.',fresh:'Новый чат начат.',redirect:'Этот сервис работает в веб-сайте или Mini App. Отдельная страница будет подключена позднее.',disabled:'AI пока не активирован.',credits:'Недостаточно кредитов.',busy:'Предыдущий запрос ещё выполняется.',error:'Не удалось выполнить запрос. Попробуйте снова.',balance:'Баланс кредитов'},
 en:{welcome:'Hello! Ask Yuristim AI your legal questions. This bot uses Conversation mode only.',register:'Welcome! Create an account and link Telegram before asking questions.',open:'Open Yuristim',login:'Sign in or register',new:'New chat',chat:'Yuristim AI',lawyer:'Find a lawyer',research:'Legal research',services:'Interactive services',work:'Work mode',ask:'Write your legal question.',fresh:'New conversation started.',redirect:'This service runs on the website or Mini App. Its dedicated page will be linked later.',disabled:'AI is not activated yet.',credits:'Insufficient credits.',busy:'Your previous request is still running.',error:'Could not complete the request. Try again.',balance:'Credit balance'}
};
for(const [language,extra] of Object.entries({"uz":{"preview":"Bepul sinov: faqat umumiy huquqiy savollar. Shaxsiy yoki maxfiy ma’lumotlarni yubormang. Google so‘rov va javoblardan xizmatlarini yaxshilash uchun foydalanishi mumkin. Umumiy savolni /ask buyrug‘idan keyin yozing.","workPending":"Biz sizning ish muhitingiz ustida ishlayapmiz.","daily":"Bugungi AI so‘rovlari chegarasiga yetildi."},"ru":{"preview":"Бесплатный тест: только общие правовые вопросы без личных и конфиденциальных данных. Google может использовать запросы и ответы для улучшения сервисов. Напишите общий вопрос после /ask.","workPending":"Мы работаем над вашей рабочей средой.","daily":"Достигнут дневной лимит AI."},"en":{"preview":"Free preview: general legal questions only, without personal or confidential information. Google may use prompts and responses to improve services. Type a general question after /ask.","workPending":"We are working on your workspace.","daily":"Daily AI limit reached."}}))Object.assign(messages[language],extra);
for(const [lang,extra] of Object.entries({"uz":{"queued":"Savolingiz navbatga qabul qilindi. Javob shu yerga yuboriladi.","full":"Navbat to‘la. Birozdan keyin urinib ko‘ring.","jobs":"Oxirgi vazifalar","none":"Vazifalar mavjud emas.","running":"Bajarilmoqda","completed":"Yakunlandi","failed":"Bajarilmadi","expired":"Navbat muddati tugadi","interrupted":"Uzildi — suhbatlar tarixini tekshiring","deliveryPending":"Yetkazish kutilmoqda","deliverySent":"Yuborildi","deliveryUncertain":"Yetkazish tasdiqlanmadi"},"ru":{"queued":"Вопрос поставлен в очередь. Ответ придёт сюда.","full":"Очередь заполнена. Попробуйте позже.","jobs":"Последние задания","none":"Заданий нет.","running":"Выполняется","completed":"Завершено","failed":"Ошибка","expired":"Время ожидания истекло","interrupted":"Прервано — проверьте историю","deliveryPending":"Ожидает доставки","deliverySent":"Отправлено","deliveryUncertain":"Доставка не подтверждена"},"en":{"queued":"Your question is queued. The answer will arrive here.","full":"Queue full. Try again later.","jobs":"Recent jobs","none":"No jobs yet.","running":"Running","completed":"Completed","failed":"Failed","expired":"Queue expired","interrupted":"Interrupted — check conversation history","deliveryPending":"Delivery pending","deliverySent":"Sent","deliveryUncertain":"Delivery not confirmed"}}))Object.assign(messages[lang],extra);
export const botLanguage=code=>messages[code?.slice(0,2)]?code.slice(0,2):'uz';
export function splitText(s,max=3800){const chunks=[];let rest=String(s);while(rest.length>max){let i=rest.lastIndexOf('\n',max);if(i<max/2)i=max;if(/[\uD800-\uDBFF]/.test(rest[i-1]))i--;chunks.push(rest.slice(0,i));rest=rest.slice(i)}if(rest)chunks.push(rest);return chunks}
async function telegram(env,method,data){const r=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return r.ok}
async function backend(env,path,data){const secret=path==='/api/chat'?env.BOT_GATEWAY_SECRET:env.TELEGRAM_WEBHOOK_SECRET;if(!secret)return {ok:false,status:503,data:{code:'provider_unconfigured'}};const r=await fetch(new URL(path,env.APP_URL),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify(data)});return {ok:r.ok,status:r.status,data:await r.json().catch(()=>({}))}}
const serviceUrl=(url,service)=>{const u=new URL(url);u.searchParams.set('service',service);return u.href};
const menu=(t,url)=>({inline_keyboard:[[{text:'💬 '+t.chat,callback_data:'ai'},{text:'➕ '+t.new,callback_data:'new'}],[{text:'⚖️ '+t.lawyer,callback_data:'lawyer'}],[{text:'🔎 '+t.research,callback_data:'research'},{text:'📋 '+t.services,callback_data:'services'}],[{text:'🎓 Yuristim Campus',web_app:{url:serviceUrl(url,'campus')}}],[{text:'✦ '+t.work,callback_data:'work'}],[{text:t.open,web_app:{url}}]]});
export default {async scheduled(event,env,ctx){
 const operations=[backend(env,'/api/chat',{action:'bot_drain'}),backend(env,'/api/chat',{action:'ops_alert_drain'}),backend(env,'/api/chat',{action:'workspace_drain'})];
 if(env.ATTACHMENTS_CLEANUP_ENABLED==='true')operations.push(backend(env,'/api/chat',{action:'attachment_cleanup'}).then(q=>{if(!q.ok||q.data?.state!=='processed'||q.data?.failed>0)throw Error('attachment cleanup failed');return q}));
 const results=await Promise.allSettled(operations);
 if(results.some(q=>q.status==='rejected'||!q.value.ok))throw Error('scheduled backend operation failed');
},async fetch(request,env){
 if(!env.TELEGRAM_WEBHOOK_SECRET||!env.TELEGRAM_BOT_TOKEN||!env.APP_URL)return new Response('Not configured',{status:503});
 if(request.method!=='POST'||request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.TELEGRAM_WEBHOOK_SECRET)return new Response('Forbidden',{status:403});
 let update;try{update=await request.json()}catch{return new Response('Bad request',{status:400})}
 const callback=update.callback_query,m=callback?.message||update.message,from=callback?.from||m?.from;
 if(m?.chat?.type!=='private'||!Number.isSafeInteger(from?.id))return new Response('OK');
 const lang=botLanguage(from.language_code),t=messages[lang],chat_id=m.chat.id;
 const reply=(text,reply_markup)=>telegram(env,'sendMessage',{chat_id,text,...(reply_markup?{reply_markup}:{})});
 const input=m.text||'',command=input.split(/\s+/)[0].split('@')[0],action=callback?.data;
 if(callback)await telegram(env,'answerCallbackQuery',{callback_query_id:callback.id}).catch(()=>false);
 try{
 if(command==='/opscheck'&&!callback){
  const d=await backend(env,'/api/chat',{action:'ops_check',telegram_id:from.id});
  if(!d.ok){await reply(d.status===403?'Bu buyruq mavjud emas.':t.error);return new Response('OK')}
  const x=d.data;const stamp=x.checked_at?new Intl.DateTimeFormat('uz-UZ',{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(x.checked_at)):'—';
  await reply('Yuristim — administrator nazorati\nQabul qiluvchi chat tasdiqlandi.\nFaol hodisalar: '+x.active+'\nOxirgi monitoring: '+stamp+'\nBot navbati: '+(x.queue_enabled?'faol':'o‘chiq')+ '\nAdministrator sinov navbati: '+(x.canary_enabled?'faol':'o‘chiq')+'\nWorker aloqasi: '+(x.consumer_recent?'mavjud':'tasdiqlanmagan'));return new Response('OK');
 }
 const lookup=await backend(env,'/api/bot',{telegram_id:from.id});
 if(!lookup.ok){await reply(t.error);return new Response('OK')}
 if(!lookup.data.registered){await reply(t.register,{inline_keyboard:[[{text:t.login,web_app:{url:env.APP_URL}}]]});return new Response('OK')}
 if(command==='/stop'){
  const d=await backend(env,'/api/chat',{action:'bot_cancel',telegram_id:from.id});
  const labels={uz:['To‘xtatish so‘rovi qabul qilindi. Holatini /jobs orqali tekshiring.','To‘xtatiladigan bot vazifasi yo‘q.'],ru:['Запрос на остановку принят. Проверьте /jobs.','Нет активного задания бота.'],en:['Stop requested. Check /jobs for status.','No active bot job to stop.']}[lang];
  await reply(d.ok?labels[d.data.cancelled?0:1]:t.error);return new Response('OK');
 }
 if(command==='/jobs'){
  const d=await backend(env,'/api/chat',{action:'bot_jobs',telegram_id:from.id});
  if(!d.ok){await reply(t.error);return new Response('OK')}
  const lines=(d.data.jobs||[]).map(j=>new Intl.DateTimeFormat(lang,{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(j.created_at))+' · '+(j.error_code==='cancelled'?({uz:'Bekor qilindi',ru:'Отменено',en:'Cancelled'}[lang]):j.cancel_requested&&j.state==='running'?({uz:'To‘xtatilmoqda',ru:'Остановка',en:'Stopping'}[lang]):j.state==='queued'?t.queued:t[j.state]||t.error)+' · '+(j.delivery==='sent'?t.deliverySent:j.delivery==='pending'?t.deliveryPending:t.deliveryUncertain));
  await reply(t.jobs+'\n\n'+(lines.join('\n')||t.none));return new Response('OK');
 }
 if(command==='/logins'){
  const d=await backend(env,'/api/chat',{action:'bot_logins',telegram_id:from.id});
  if(!d.ok){await reply(t.error);return new Response('OK')}
  const labels={uz:['🔐 Oxirgi kirishlar','Kirishlar hali qayd etilmagan','Parol','Telegram orqali','Mini App'],ru:['🔐 Последние входы','Записей пока нет','Пароль','Через Telegram','Mini App'],en:['🔐 Recent sign-ins','No sign-ins recorded yet','Password','Via Telegram','Mini App']}[lang];
  const lines=(d.data.events||[]).map(e=>new Intl.DateTimeFormat(lang,{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(e.created_at))+' · '+(e.platform==='mini'?'Mini App':'Web')+' · '+labels[e.method==='password'?2:e.method==='telegram_oidc'?3:4]);
  await reply(labels[0]+' (Toshkent)\n\n'+(lines.join('\n')||labels[1]),menu(t,env.APP_URL));return new Response('OK')
 }
 if(command==='/start'||command==='/menu'){if(env.TELEGRAM_WELCOME_STICKER)await telegram(env,'sendSticker',{chat_id,sticker:env.TELEGRAM_WELCOME_STICKER}).catch(()=>false);await reply(t.welcome+'\n\n'+t.preview,menu(t,env.APP_URL));return new Response('OK')}
 if(action==='ai'){await reply(t.preview);return new Response('OK')}
 if(action==='work'){await reply(t.workPending,{inline_keyboard:[[{text:t.open,web_app:{url:serviceUrl(env.APP_URL,'work')}}]]});return new Response('OK')}
 if(['lawyer','research','services'].includes(action)){await reply(t.redirect,{inline_keyboard:[[{text:t.open,web_app:{url:serviceUrl(env.APP_URL,action)}}]]});return new Response('OK')}
 if(action==='new'||command==='/new'){const q=await backend(env,'/api/chat',{action:'bot_new',telegram_id:from.id});await reply(q.ok?t.fresh:q.data.code==='request_in_progress'?t.busy:t.error);return new Response('OK')}
 if(command==='/balance'){const q=await backend(env,'/api/chat',{action:'bot_status',telegram_id:from.id});await reply(q.ok?t.balance+': '+q.data.balance:t.error);return new Response('OK')}
 const canary=command==='/askqueue',confirmed=command==='/ask'||canary;const question=confirmed?input.slice(input.split(/\s+/)[0].length).trim():input;
 if(!question||!confirmed){await reply(t.preview,menu(t,env.APP_URL));return new Response('OK')}
 const queued=await backend(env,'/api/chat',{action:'bot_enqueue',telegram_id:from.id,update_id:update.update_id,lang,text:question,general_question:true,canary});
 if(!queued.ok){if(queued.status===403){await reply('Bu buyruq mavjud emas.');return new Response('OK')}return new Response('Queue unavailable',{status:503})}
 if(queued.data.state==='duplicate')return new Response('OK');
 if(canary&&queued.data.state==='disabled'){await reply('Sinov navbati hozircha o‘chiq.');return new Response('OK')}
 if(queued.data.state!=='disabled'){
  await reply(queued.data.state==='queued'?t.queued:queued.data.state==='busy'?t.busy:queued.data.state==='full'?t.full:queued.data.state==='private'?t.preview:t.error);
  return new Response('OK');
 }
 await telegram(env,'sendChatAction',{chat_id,action:'typing'}).catch(()=>false);
 const q=await backend(env,'/api/chat',{action:'bot_message',telegram_id:from.id,update_id:update.update_id,mode:'chat',lang,text:question,general_question:confirmed});
 if(q.data.duplicate)return new Response('OK');
 if(!q.ok){const e={provider_unconfigured:t.disabled,insufficient_credits:t.credits,request_in_progress:t.busy,free_preview_notice:t.preview,free_preview_private:t.preview,gateway_daily_limit:t.daily,capacity_unconfigured:t.disabled};await reply(e[q.data.code]||t.error);return new Response('OK')}
 for(const part of splitText(q.data.text||t.error))await reply(part);
 return new Response('OK');
 }catch{await reply(t.error).catch(()=>false);return new Response('OK')}
}};
