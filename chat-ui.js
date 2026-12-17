import {PUBLIC_TEXT_BYTES,PUBLIC_FILE_COUNT,PUBLIC_FILE_BYTES,PUBLIC_IMAGE_SOURCE_BYTES} from './attachment-policy.js';
import {extractDocument,isSupported,downloadWord,preparePublicImage,preparePublicPdf} from './documents.js';
import {mountMenu,menuText} from './menu-ui.js';
import {mountCampus} from './campus-ui.js';
import {mountInteractive} from './interactive-ui.js';
import {mountProfile,avatarInitials} from './profile-ui.js';
import {createReadCache} from './workspace-cache.js';
import {runAttachmentUpload,validateUploadFile} from './attachment-upload.js';
import {createLiveSession,supportedLive} from './live-voice.js';
// Shared Web and Telegram Mini App workspace; provider credentials stay on the server.
const W={
uz:{ask:'Huquqiy savolingizni bering',chat:'Muloqot',work:'Ish',placeholder:'Savol yozing…',menu:'Menyu',profile:'Profil',new:'Yangi suhbat',history:'Suhbatlar',empty:'Suhbatlar mavjud emas',credits:'Kredit',loading:'Ma’lumotlar yuklanmoqda…',disabled:'AI hali faollashtirilmagan. Model va API sozlamalari kutilmoqda.',send:'Yuborish',stop:'To‘xtatish',copy:'Nusxalash',copied:'Nusxalandi',listen:'Ovozli o‘qish',regen:'Qayta generatsiya',add:'Qo‘shimcha imkoniyatlar',mic:'Ovozli savol',signout:'Chiqish',theme:'Mavzu',light:'Kunduzgi',dark:'Tungi',system:'Tizim',language:'Til',close:'Yopish',file:'Hujjatlar va fayllar',fileHint:'PDF, DOCX, TXT, MD, CSV, JSON · hajm va kontekst cheklovlari amal qiladi',workOnly:'Fayllar faqat Ish rejimida.',document:'Hujjat yaratish',documentPrompt:'Quyidagi ma’lumotlar asosida rasmiy hujjat loyihasini tuzing: ',export:'Word faylni yuklash',scanUnsupported:'Skanerlangan PDF uchun OCR kerak. Hozircha matnli PDF yuklang.',unsupported:'Bu qurilmada ovozli kiritish mavjud emas.',voiceInfo:'Ovozli kiritish qurilmangiz yoki brauzer xizmati orqali ishlashi mumkin.',fileError:'Fayl formati, hajmi yoki ajratilgan matn chegaradan oshdi.',remove:'Olib tashlash',failed:'So‘rov bajarilmadi. Qayta urinib ko‘ring.',insufficient_credits:'Kredit yetarli emas.',provider_unconfigured:'AI modeli hali faollashtirilmagan.',request_in_progress:'Oldingi so‘rov bajarilmoqda.',rate_limited:'Juda ko‘p so‘rov. Birozdan keyin urinib ko‘ring.',context_too_long:'Suhbat yoki fayl hajmi model chegarasidan oshdi. Yangi suhbat boshlang.',unauthorized:'Sessiya tugagan. Qayta kiring.',profile_incomplete:'Hisobni sozlash talab qilinadi.',cancelled:'Javob to‘xtatildi.',legal:'AI javobi huquqiy axborotdir; muhim qarorlar uchun rasmiy manbani tekshiring.',listError:'Suhbatlarni yuklab bo‘lmadi.'},
ru:{ask:'Задайте юридический вопрос',chat:'Общение',work:'Работа',placeholder:'Ваш вопрос…',menu:'Меню',profile:'Профиль',new:'Новый чат',history:'Чаты',empty:'Чатов пока нет',credits:'Кредиты',loading:'Загрузка данных…',disabled:'AI ещё не активирован. Ожидаются настройки модели и API.',send:'Отправить',stop:'Остановить',copy:'Копировать',copied:'Скопировано',listen:'Прочитать вслух',regen:'Повторить ответ',add:'Дополнительные возможности',mic:'Голосовой вопрос',signout:'Выйти',theme:'Тема',light:'Светлая',dark:'Тёмная',system:'Системная',language:'Язык',close:'Закрыть',file:'Документы и файлы',fileHint:'PDF, DOCX, TXT, MD, CSV, JSON · действуют лимиты файлов и контекста',workOnly:'Файлы доступны в режиме работы.',document:'Создать документ',documentPrompt:'Подготовьте проект официального документа на основе следующих данных: ',export:'Скачать Word',scanUnsupported:'Для сканированного PDF требуется OCR. Пока используйте PDF с текстом.',unsupported:'Голосовой ввод недоступен на этом устройстве.',voiceInfo:'Голосовой ввод может использовать сервис устройства или браузера.',fileError:'Формат, размер файла или объём текста превышает лимит.',remove:'Удалить',failed:'Не удалось выполнить запрос. Повторите попытку.',insufficient_credits:'Недостаточно кредитов.',provider_unconfigured:'AI-модель ещё не активирована.',request_in_progress:'Предыдущий запрос ещё выполняется.',rate_limited:'Слишком много запросов. Попробуйте позже.',context_too_long:'Превышен лимит контекста модели. Начните новый чат.',unauthorized:'Сессия истекла. Войдите снова.',profile_incomplete:'Необходимо настроить аккаунт.',cancelled:'Ответ остановлен.',legal:'Ответ AI носит информационный характер; проверяйте официальные источники.',listError:'Не удалось загрузить чаты.'},
en:{ask:'Ask your legal question',chat:'Conversation',work:'Work',placeholder:'Your question…',menu:'Menu',profile:'Profile',new:'New chat',history:'Chats',empty:'No conversations yet',credits:'Credits',loading:'Loading data…',disabled:'AI is not active yet. Model and API configuration are pending.',send:'Send',stop:'Stop',copy:'Copy',copied:'Copied',listen:'Read aloud',regen:'Regenerate',add:'More options',mic:'Voice input',signout:'Sign out',theme:'Theme',light:'Light',dark:'Dark',system:'System',language:'Language',close:'Close',file:'Documents and files',fileHint:'PDF, DOCX, TXT, MD, CSV, JSON · file and context limits apply',workOnly:'Files are available in Work mode only.',document:'Create a document',documentPrompt:'Draft a formal document based on the following information: ',export:'Download Word',scanUnsupported:'Scanned PDFs require OCR. Please use a text-based PDF for now.',unsupported:'Voice input is unavailable on this device.',voiceInfo:'Voice input may use your device or browser service.',fileError:'Unsupported format or file/text limit exceeded.',remove:'Remove',failed:'Could not complete the request. Try again.',insufficient_credits:'Insufficient credits.',provider_unconfigured:'The AI model is not active yet.',request_in_progress:'Your previous request is still running.',rate_limited:'Too many requests. Try again later.',context_too_long:'Context or file exceeds the model limit. Start a new chat.',unauthorized:'Session expired. Sign in again.',profile_incomplete:'Account setup is required.',cancelled:'Response stopped.',legal:'AI provides legal information; verify official sources before important decisions.',listError:'Could not load conversations.'}
};

for(const [language,extra] of Object.entries({"uz":{"queued":"So‘rov navbatda. Bo‘sh quvvat kutilmoqda…","gateway_busy":"Hozir so‘rovlar ko‘p. Birozdan keyin qayta urinib ko‘ring.","gateway_daily_limit":"Bugungi AI so‘rovlari chegarasiga yetildi.","capacity_unconfigured":"AI quvvati hali sozlanmagan.","capacity_token_limit":"Savol modelning token chegarasidan oshdi.","capacity_unavailable":"AI boshqaruv tizimi vaqtincha band.","provider_rate":"AI xizmati vaqtincha band. Birozdan keyin urinib ko‘ring.","provider_unavailable":"AI xizmati vaqtincha ishlamayapti.","provider_billing":"AI xizmatining to‘lov sozlamalarini tekshirish kerak.","provider_credentials":"AI xizmatining ulanish sozlamalari tekshirilmoqda."},"ru":{"queued":"Запрос в очереди. Ожидаем свободные ресурсы…","gateway_busy":"Слишком много запросов. Попробуйте немного позже.","gateway_daily_limit":"Достигнут дневной лимит AI.","capacity_unconfigured":"Лимиты AI ещё не настроены.","capacity_token_limit":"Запрос превышает лимит токенов модели.","capacity_unavailable":"Система AI временно занята.","provider_rate":"Сервис AI временно занят. Попробуйте позже.","provider_unavailable":"Сервис AI временно недоступен.","provider_billing":"Требуется проверка оплаты сервиса AI.","provider_credentials":"Требуется проверка подключения AI."},"en":{"queued":"Request queued. Waiting for capacity…","gateway_busy":"High demand. Please try again shortly.","gateway_daily_limit":"Daily AI limit reached.","capacity_unconfigured":"AI capacity is not configured yet.","capacity_token_limit":"The request exceeds the token limit.","capacity_unavailable":"AI gateway is temporarily busy.","provider_rate":"AI service is busy. Try again shortly.","provider_unavailable":"AI service is temporarily unavailable.","provider_billing":"AI service billing needs attention.","provider_credentials":"AI connection configuration needs attention."}}))Object.assign(W[language],extra);
for(const [language,extra] of Object.entries({"uz":{"workPending":"Biz sizning ish muhitingiz ustida ishlayapmiz","workPendingNote":"Ish rejimi hozircha mavjud emas.","backChat":"Muloqotga qaytish","freeNotice":"Bepul sinov: faqat umumiy huquqiy savollar. Shaxsiy yoki maxfiy ma’lumotlarni kiritmang. Google so‘rov va javoblardan xizmatlarini yaxshilashda foydalanishi mumkin.","freeConfirm":"Bu umumiy huquqiy savol ekanini va unda shaxsiy yoki maxfiy ma’lumotlar yo‘qligini tasdiqlaysizmi? Google bepul rejimdagi so‘rov va javoblardan xizmatlarini yaxshilashda foydalanishi mumkin.","free_preview_notice":"Faqat umumiy, maxfiy bo‘lmagan savol yuboring.","free_preview_private":"Shaxsiy yoki maxfiy ma’lumotlarni olib tashlang."},"ru":{"workPending":"Мы работаем над вашей рабочей средой","workPendingNote":"Режим работы пока недоступен.","backChat":"Вернуться к общению","freeNotice":"Бесплатный тест: только общие правовые вопросы, без личных и конфиденциальных данных. Google может использовать запросы и ответы для улучшения сервисов.","freeConfirm":"Подтверждаете, что вопрос общий и не содержит личных или конфиденциальных данных? Google может использовать запросы и ответы для улучшения сервисов.","free_preview_notice":"Отправьте только общий вопрос без конфиденциальных данных.","free_preview_private":"Удалите личные и конфиденциальные данные."},"en":{"workPending":"We are working on your workspace","workPendingNote":"Work mode is not available yet.","backChat":"Back to Conversation","freeNotice":"Free preview: general legal questions only. Do not enter personal or confidential data. Google may use prompts and responses to improve its services.","freeConfirm":"Confirm this is a general legal question without personal or confidential data. Google may use free-tier prompts and responses to improve its services.","free_preview_notice":"Send a general, non-confidential question only.","free_preview_private":"Remove personal or confidential information."}}))Object.assign(W[language],extra);
for(const [language,extra] of Object.entries({"uz":{"freeShort":"Shaxsiy va maxfiy ma’lumotlarni kiritmang.","details":"Batafsil","privacy":"Bepul sinov va maxfiylik","balanceLabel":"Kredit balansi"},"ru":{"freeShort":"Не вводите личные и конфиденциальные данные.","details":"Подробнее","privacy":"Бесплатный режим и конфиденциальность","balanceLabel":"Баланс кредитов"},"en":{"freeShort":"Do not enter personal or confidential data.","details":"Details","privacy":"Free preview and privacy","balanceLabel":"Credit balance"}}))Object.assign(W[language],extra);
for(const [l,x] of Object.entries({uz:{typing:'Yozmoqda…',freeConfirm:'Bepul Muloqot rejimida faqat umumiy savollar bering. Shaxsiy va maxfiy ma’lumotlarni kiritmang. Google so‘rov va javoblardan xizmatlarini yaxshilashda foydalanishi mumkin. Tushundim.'},ru:{typing:'Пишет…',freeConfirm:'В бесплатном режиме задавайте только общие вопросы. Не вводите личные и конфиденциальные данные. Google может использовать запросы и ответы для улучшения сервисов.'},en:{typing:'Writing…',freeConfirm:'Use free Conversation mode only for general questions. Do not enter personal or confidential data. Google may use prompts and responses to improve its services.'}}))Object.assign(W[l],x);
for(const [language,labels] of Object.entries({
 uz:{older:'Avvalgi xabarlarni yuklash',latest:'So‘nggi xabarga o‘tish',table:'Jadval',answerReady:'Javob tayyor.',statusRetry:'Qayta urinish',statusUnavailable:'Chat holatini yuklab bo‘lmadi.',request_timeout:'Ulanish vaqti tugadi. Qayta urinib ko‘ring.'},
 ru:{older:'Загрузить предыдущие сообщения',latest:'К последнему сообщению',table:'Таблица',answerReady:'Ответ готов.',statusRetry:'Повторить',statusUnavailable:'Не удалось загрузить состояние чата.',request_timeout:'Время ожидания истекло. Попробуйте снова.'},
 en:{older:'Load earlier messages',latest:'Go to latest message',table:'Table',answerReady:'Response ready.',statusRetry:'Retry',statusUnavailable:'Could not load the chat status.',request_timeout:'Connection timed out. Try again.'}
}))Object.assign(W[language],labels);
for(const [l,x] of Object.entries({uz:{budget_limit:'AI xarajatlari chegarasiga yetildi. Keyinroq urinib ko‘ring.',budget_unavailable:'AI xarajat nazorati vaqtincha mavjud emas.'},ru:{budget_limit:'Достигнут лимит расходов AI.',budget_unavailable:'Контроль расходов AI временно недоступен.'},en:{budget_limit:'AI spending limit reached.',budget_unavailable:'AI spending control is temporarily unavailable.'}}))Object.assign(W[l],x);
for(const [l,x] of Object.entries({"uz":{"queueCanary":"Navbatda bajarish (sinov)","queueAccepted":"Vazifa navbatga olindi. Profil → AI vazifalari orqali holatini tekshiring.","queueUnavailable":"Sinov navbati hozircha mavjud emas.","queueBusy":"Boshqa faol vazifa mavjud.","queueFull":"Navbat to‘la. Keyinroq urinib ko‘ring.","queueUnknown":"Qabul qilinganligi tasdiqlanmadi. Qayta yuborishdan avval AI vazifalarini tekshiring."},"ru":{"queueCanary":"Выполнить в очереди (тест)","queueAccepted":"Задание принято. Проверьте Профиль → Задания AI.","queueUnavailable":"Тестовая очередь недоступна.","queueBusy":"Есть другое активное задание.","queueFull":"Очередь заполнена.","queueUnknown":"Приём не подтверждён. Проверьте задания перед повторной отправкой."},"en":{"queueCanary":"Run in queue (test)","queueAccepted":"Job accepted. Check Profile → AI jobs.","queueUnavailable":"Test queue unavailable.","queueBusy":"Another job is active.","queueFull":"Queue full. Try again later.","queueUnknown":"Acceptance not confirmed. Check AI jobs before resubmitting."}}))Object.assign(W[l],x);
for(const [l,x] of Object.entries({uz:{workPending:'Ish rejimi hali tayyorlanmoqda',workPendingNote:'Hozir huquqiy savollaringizni Muloqot rejimida berishingiz mumkin.',workFileNote:'Ish rejimida · hozircha mavjud emas',workFileReady:'Ish rejimida mavjud',queueChecking:'Navbat imkoniyati tekshirilmoqda…'},ru:{workPending:'Рабочий режим ещё готовится',workPendingNote:'Пока вы можете задавать правовые вопросы в чате.',workFileNote:'В режиме работы · пока недоступно',workFileReady:'Доступно в режиме работы',queueChecking:'Проверяем доступ к очереди…'},en:{workPending:'Work mode is still in development',workPendingNote:'You can ask legal questions in Conversation for now.',workFileNote:'Work mode · currently unavailable',workFileReady:'Available in Work mode',queueChecking:'Checking queue access…'}}))Object.assign(W[l],x);
const workAntArt='<svg viewBox="0 0 220 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="110" cy="171" rx="76" ry="8" fill="#00865F" opacity=".12"/><g stroke-linecap="round" stroke-linejoin="round"><g fill="none" stroke="#005C40" stroke-width="5"><path d="M83 111 66 138 48 145M108 122 100 151 83 160M132 114 150 142 169 145"/><path d="M77 117 60 149 44 155M114 127 116 157 135 162M138 120 158 153 177 155"/></g><ellipse cx="66" cy="105" rx="30" ry="26" fill="#005C40"/><ellipse cx="109" cy="108" rx="25" ry="23" fill="#00865F"/><circle cx="147" cy="78" r="30" fill="#00865F"/><path d="M133 52q-9-22-25-23M157 49q6-22 22-25" fill="none" stroke="#005C40" stroke-width="4"/><circle cx="108" cy="29" r="4" fill="#00865F"/><circle cx="179" cy="24" r="4" fill="#00865F"/><path d="M119 63q0-29 28-29t29 29Z" fill="#E8BC64" stroke="#B38437" stroke-width="1.5"/><path d="M114 63h66" stroke="#B38437" stroke-width="7"/><ellipse cx="137" cy="79" rx="5" ry="7" fill="#fff"/><ellipse cx="158" cy="79" rx="5" ry="7" fill="#fff"/><circle cx="138" cy="81" r="2.5" fill="#101114"/><circle cx="159" cy="81" r="2.5" fill="#101114"/><path d="M139 92q8 6 16-1" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M119 111q15 5 25 15" fill="none" stroke="#005C40" stroke-width="5"/><g><rect x="143" y="113" width="49" height="36" rx="6" fill="#DDF5E9" stroke="#005C40" stroke-width="2.5"/><path d="M157 113v-5q0-5 5-5h10q5 0 5 5v5M144 128h47" fill="none" stroke="#005C40" stroke-width="2.5"/><rect x="164" y="125" width="7" height="6" rx="2" fill="#005C40"/></g></g></svg>';
for(const [l,x] of Object.entries({uz:{file:'Fayl biriktirish',image:'Rasm biriktirish',imageSoon:'Rasm biriktirish va tahlili tez orada qo‘shiladi.',soon:'Tez orada',workOnlyShort:'Ish rejimida',closeOptions:'Imkoniyatlarni yopish',queueShort:'Navbatda bajarish'},ru:{file:'Прикрепить файл',image:'Прикрепить изображение',imageSoon:'Прикрепление и анализ изображений появятся позже.',soon:'Скоро',workOnlyShort:'В режиме работы',closeOptions:'Закрыть возможности',queueShort:'Выполнить в очереди'},en:{file:'Attach file',image:'Attach image',imageSoon:'Image attachments and analysis are coming soon.',soon:'Soon',workOnlyShort:'In Work mode',closeOptions:'Close options',queueShort:'Run in queue'}}))Object.assign(W[l],x);
const paths={check:'<path d="m5 12 4 4 10-10"/>',back:'<path d="m15 18-6-6 6-6"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',down:'<path d="M12 5v14m-6-6 6 6 6-6"/>',voiceMic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',voiceMicOff:'<path d="m3 3 18 18M9 9v2a3 3 0 0 0 4 3m2-4V5a3 3 0 0 0-5-2M5 10v2a7 7 0 0 0 12 5M19 10v2m-7 7v3m-4 0h8"/>',captions:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10H8a2 2 0 0 0 0 4h2m7-4h-2a2 2 0 0 0 0 4h2"/>',phoneOff:'<path d="M3 15c0-5 18-5 18 0v3h-5v-4H8v4H3z"/>',image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',document:'<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M8 15h8m-4-4v8"/>',queue:'<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',plus:'<path d="m21 11.5-8.7 8.7a5.5 5.5 0 0 1-7.8-7.8L14.7 2.2a3.5 3.5 0 0 1 5 5L9.4 17.4a1.5 1.5 0 0 1-2.1-2.1l9.2-9.2"/>',mic:'<path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4"/>',send:'<path d="m12 19 0-14m-6 6 6-6 6 6"/>',stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',volume:'<path d="M11 5 6 9H3v6h3l5 4ZM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',refresh:'<path d="M20 11a8 8 0 1 0-2 6m2-12v6h-6"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
const svg=n=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[n]||'')+'</svg>';
const starterTopics={
 uz:{label:'Savol namunalari',topics:[['Ish va ta’til','Yillik mehnat ta’tiliga qanday chiqaman?'],['Shartnoma','Shartnomani imzolashdan oldin nimalarni tekshirishim kerak?']]},
 ru:{label:'Примеры вопросов',topics:[['Работа и отпуск','Как оформить ежегодный оплачиваемый отпуск?'],['Договор','Что проверить перед подписанием договора?']]},
 en:{label:'Example questions',topics:[['Work and leave','How do I request annual leave?'],['Contracts','What should I check before signing a contract?']]}
};
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x}
function iconBtn(n,label,fn,cls='chat-icon'){const b=el('button',cls);b.type='button';b.innerHTML=svg(n);b.setAttribute('aria-label',label);b.title=label;b.onclick=fn;return b}
function textBtn(label,fn,cls='chat-option'){const b=el('button',cls,label);b.type='button';b.onclick=fn;return b}
const normalize=v=>String(v??'');
function inline(parent,s){
 const pattern=/(\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60|https:\/\/(?:www\.)?lex\.uz\/[^\s<>()[\]{}]+)/g;let from=0;
 for(const m of s.matchAll(pattern)){parent.append(document.createTextNode(s.slice(from,m.index)));const v=m[0];if(v.startsWith('**'))parent.append(el('strong','',v.slice(2,-2)));else if(v.charCodeAt(0)===96)parent.append(el('code','',v.slice(1,-1)));else{const link=el('a','',v);link.href=v;link.target='_blank';link.rel='noopener noreferrer';parent.append(link)}from=m.index+v.length}
 parent.append(document.createTextNode(s.slice(from)));
}
for(const [language,extra] of Object.entries({
 uz:{attachment_text_limit:'Ajratilgan matn 90 KB dan oshdi. Hujjatni qismlarga bo‘ling.',attachment_type:'JPG, PNG, WebP yoki HEIC/HEIF rasm tanlang.',attachment_invalid:'Biriktirma yaroqsiz. Faylni qayta tanlang.',attachment_provider_disabled:'Biriktirma tahlili vaqtincha mavjud emas.',attachment_token_check_failed:'Fayl kontekstini tekshirib bo‘lmadi. Qayta urinib ko‘ring.',provider_rate:'Google so‘rov limiti vaqtincha tugadi. Birozdan keyin urinib ko‘ring.',provider_credentials:'AI provayderiga ulanish sozlamalarida muammo bor.'},
 ru:{attachment_text_limit:'Извлечённый текст превышает 90 КБ. Разделите документ.',attachment_type:'Выберите JPG, PNG, WebP или HEIC/HEIF.',attachment_invalid:'Некорректное вложение. Выберите файл заново.',attachment_provider_disabled:'Анализ вложений временно недоступен.',attachment_token_check_failed:'Не удалось проверить контекст файла. Повторите попытку.',provider_rate:'Временно исчерпан лимит Google. Попробуйте позже.',provider_credentials:'Ошибка настройки подключения к AI.'},
 en:{attachment_text_limit:'Extracted text exceeds 90 KB. Split the document.',attachment_type:'Choose JPG, PNG, WebP or HEIC/HEIF.',attachment_invalid:'Invalid attachment. Select the file again.',attachment_provider_disabled:'Attachment analysis is temporarily unavailable.',attachment_token_check_failed:'Could not check file context. Try again.',provider_rate:'Google request limit reached. Try again shortly.',provider_credentials:'AI provider connection is misconfigured.'}
}))Object.assign(W[language],extra);
for(const [language,extra] of Object.entries({
 uz:{attachment_source_limit:'Rasmni tayyorlash uchun asl hajm 20 MB dan oshmasligi kerak.',attachment_pixel_limit:'Rasm 16 megapikseldan katta. Kichraytirib qayta tanlang.',attachment_decode:'Rasmni o‘qib bo‘lmadi. Boshqa nusxasini tanlang.',attachment_encode:'Rasmni xavfsiz hajmgacha siqib bo‘lmadi. Kichraytirib qayta tanlang.'},
 ru:{attachment_source_limit:'Исходное изображение должно быть не больше 20 МБ.',attachment_pixel_limit:'Изображение больше 16 Мп. Уменьшите его.',attachment_decode:'Не удалось прочитать изображение. Выберите другую копию.',attachment_encode:'Не удалось сжать изображение до безопасного размера. Уменьшите его.'},
 en:{attachment_source_limit:'The source photo must be at most 20 MB for local preparation.',attachment_pixel_limit:'Image exceeds 16 megapixels. Resize it and try again.',attachment_decode:'Could not decode this image. Choose another copy.',attachment_encode:'Could not compress this image to a safe size. Resize it and try again.'}
}))Object.assign(W[language],extra);
const responseActionLabels={uz:'Javob amallari',ru:'Действия с ответом',en:'Response actions'};
const creditQuote={
 uz:n=>`Ko‘pi bilan ${n} kredit band qilinadi. Ishlatilmagan qismi qaytariladi.`,
 ru:n=>`Будет зарезервировано до ${n} кредитов. Неиспользованные кредиты вернутся на баланс.`,
 en:n=>`Up to ${n} credits will be reserved. Unused credits will return to your balance.`
};
const fixedVoiceQuote={
 uz:n=>`Ulanish ruxsati tayyor bo‘lganda ${n} kredit yechiladi.`,
 ru:n=>`При выдаче разрешения на подключение спишется ${n} кредита.`,
 en:n=>`${n} credits are charged when the connection grant is issued.`
};
const meteredVoiceNotice={
 uz:'Ovoz Yuristim orqali Google Gemini’ga uzatiladi. Audio va transkripsiya tarixga saqlanmaydi. Shaxsiy yoki maxfiy ma’lumot aytmang.',
 ru:'Аудио передаётся в Google Gemini через Yuristim. Аудио и расшифровка не сохраняются в истории. Не сообщайте личные или конфиденциальные данные.',
 en:'Audio is relayed to Google Gemini through Yuristim. Audio and transcripts are not saved in history. Do not share personal or confidential information.'
};
const fence=String.fromCharCode(96).repeat(3);
const attachmentHistoryLabel={
 uz:count=>count+' ta biriktirma · Asl fayllar tarixda saqlanmaydi',
 ru:count=>'Вложения: '+count+' · Исходные файлы не хранятся в истории',
 en:count=>count+(count==='1'?' attachment':' attachments')+' · Original files are not kept in history'
};
const attachmentMarker=/\n\[YURISTIM_(?:PUBLIC|IMAGE)_ATTACHMENT: (\d+); original (?:material is|images are) not retained in chat history\]$/;
const listItem=/^ *(?:([-*+])|(\d{1,9})[.)])\s+(.+)$/;
export function renderAnswer(node,text,tableLabel='Table'){
 node.replaceChildren();const lines=normalize(text).split('\n');let i=0;
 while(i<lines.length){
  const line=lines[i];
  if(line.startsWith(fence)){
   const data=[];i++;
   while(i<lines.length&&!lines[i].startsWith(fence))data.push(lines[i++]);
   if(i<lines.length)i++;
   const pre=el('pre');pre.append(el('code','',data.join('\n')));node.append(pre);continue;
  }
  if(line.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{2,}/.test(lines[i+1])){
   const wrap=el('div','chat-table-scroll'),table=el('table'),head=el('thead'),row=el('tr');
   wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',tableLabel);
   const cells=value=>value.trim().replace(/^\||\|$/g,'').split('|').map(cell=>cell.trim());
   for(const value of cells(line)){const cell=el('th');cell.scope='col';inline(cell,value);row.append(cell)}
   head.append(row);table.append(head);i+=2;
   const body=el('tbody');
   while(i<lines.length&&lines[i].includes('|')){
    const row=el('tr');
    for(const value of cells(lines[i++])){const cell=el('td');inline(cell,value);row.append(cell)}
    body.append(row);
   }
   table.append(body);wrap.append(table);node.append(wrap);continue;
  }
  const first=listItem.exec(line);
  if(first){
   const ordered=Boolean(first[2]),list=el(ordered?'ol':'ul');
   if(ordered)list.start=Number(first[2]);
   for(let item=first;item&&Boolean(item[2])===ordered;item=listItem.exec(lines[++i]||'')){
    const li=el('li');
    if(ordered)li.value=Number(item[2]);
    inline(li,item[3]);list.append(li);
   }
   node.append(list);continue;
  }
  const heading=/^(#{1,4})\s+(.*)$/.exec(line);
  if(heading){
   const h=el('h'+Math.min(4,heading[1].length+1));inline(h,heading[2]);node.append(h);
  }else if(line.trim()){
   const p=el('p');inline(p,line);node.append(p);
  }else node.append(el('div','chat-line-gap'));
  i++;
 }
 if(typeof window.renderMathInElement==='function')try{window.renderMathInElement(node,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'\\(',right:'\\)',display:false}],throwOnError:false,trust:false,maxExpand:200,maxSize:20})}catch{}
}
async function* events(body){const reader=body.getReader(),decoder=new TextDecoder();let buffer='';try{while(true){const {done,value}=await reader.read();buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});let m;while((m=/\r?\n\r?\n/.exec(buffer))){const block=buffer.slice(0,m.index);buffer=buffer.slice(m.index+m[0].length);for(const line of block.split(/\r?\n/)){if(line.startsWith('data:'))yield JSON.parse(line.slice(5))}}if(done)break}}finally{try{await reader.cancel()}catch{}reader.releaseLock()}}
export function mountChat({root,token,accountId,onLogout,lang:initialLang,platform,onLanguage,onSessionExpired}){
 let lang=W[initialLang]?initialLang:'uz',mode='chat',conversation=null,rows=[],status=null,files=[],busy=false,disposed=false,active=null,recognition=null,speaking=false,stopRequested=false,epoch=0,service='ai',archivedThread=false,menu=null,disposeCampus=null,disposeProfile=null,loadingThread=false,olderAvailable=false,olderLoading=false;
 const cache=createReadCache();let bootFlight=null,profileIdentity=null,statusUnavailable=false,statusFlight=null;
 const t=k=>W[lang][k]||W.uz[k]||W[lang].failed;
 const noticeVersion='free_ai_notice_v2';let noticeChecking=false,liveCreditCap=0,fixedVoiceCharge=false;
 const noticeWords={
  uz:{title:'Muhim ma’lumot',copy:'Yuristim AI xato qilishi mumkin. Shaxsiy yoki maxfiy ma’lumotlarni yubormang. Google bepul xizmatidagi so‘rov va javoblardan xizmatlarini yaxshilashda foydalanishi mumkin.',ok:'Tushundim',details:'Batafsil',cancel:'Bekor qilish',error:'Tasdiqni saqlab bo‘lmadi. Qayta urinib ko‘ring.'},
  ru:{title:'Важная информация',copy:'Yuristim AI может ошибаться. Не отправляйте личные или конфиденциальные данные. Google может использовать запросы и ответы бесплатного сервиса для его улучшения.',ok:'Понятно',details:'Подробнее',cancel:'Отмена',error:'Не удалось сохранить подтверждение. Повторите попытку.'},
  en:{title:'Important information',copy:'Yuristim AI can make mistakes. Do not send personal or confidential information. Google may use free-service prompts and responses to improve its services.',ok:'I understand',details:'Learn more',cancel:'Cancel',error:'Could not save acknowledgement. Please try again.'}
 };
 async function acknowledgePreview(){
  if(noticeChecking||disposed)return false;
  noticeChecking=true;
  try{
   const state=await rawApi('notice_status');if(disposed)return false;
   if(state.version===noticeVersion&&state.acknowledged===true)return true;
   if(state.version!==noticeVersion||noticeDialog.open||dialog.open)return false;
   const w=noticeWords[lang]||noticeWords.uz;
   textarea.blur();noticeDialog.replaceChildren();
   const h=el('h2','',w.title);h.id='preview-notice-title';
   const p=el('p','chat-privacy-copy',w.copy),a=el('a','notice-detail',w.details);
   a.href='/ommaviyofferta';a.target='_blank';a.rel='noopener noreferrer';
   const err=el('p','notice-error');err.setAttribute('role','alert');
   const actions=el('div','notice-actions'),cancel=textBtn(w.cancel,()=>noticeDialog.close(),'chat-option'),ok=textBtn(w.ok,async()=>{
    if(ok.disabled||disposed)return;ok.disabled=cancel.disabled=true;err.textContent='';
    try{const result=await rawApi('notice_ack',{version:noticeVersion,confirm:true});
     if(result.version!==noticeVersion||result.acknowledged!==true)throw Error('failed');
     if(noticeDialog.open&&!disposed){noticeDialog.returnValue='accepted';noticeDialog.close('accepted')}
    }catch{if(!disposed){err.textContent=w.error;ok.disabled=cancel.disabled=false}}
   },'chat-option chat-primary');
   actions.append(cancel,ok);noticeDialog.append(h,p,a,err,actions);noticeDialog.returnValue='';
   const answer=new Promise(resolve=>noticeDialog.addEventListener('close',()=>resolve(noticeDialog.returnValue==='accepted'),{once:true}));
   noticeDialog.showModal();ok.focus({preventScroll:true});return await answer;
  }catch(e){if(!disposed)report(e.message||'failed');return false}
  finally{noticeChecking=false}
 }

 const shell=root.closest('#shell');shell.classList.add('chat-active');root.className='screen chat-screen';root.removeAttribute('aria-live');root.replaceChildren();
 const top=el('div','chat-header'),menuBtn=iconBtn('menu',t('menu'),()=>panel('menu')),seg=el('div','chat-segment'),profileBtn=iconBtn('user',t('profile'),()=>panel('profile'));
 const chatBtn=textBtn(t('chat'),()=>setMode('chat'),'chat-mode'),workBtn=textBtn(t('work'),()=>setMode('work'),'chat-mode');
 profileBtn.classList.add('chat-avatar-button');const avatar=el('span','chat-avatar','Y');avatar.setAttribute('aria-hidden','true');profileBtn.replaceChildren(avatar);
 function updateIdentity(p){if(!p||disposed)return;profileIdentity=p;avatar.textContent=avatarInitials(p.display_name||p.username);profileBtn.title=t('profile');profileBtn.setAttribute('aria-label',t('profile'))}
 const serviceTitle=el('div','chat-service-title');
 const serviceBack=iconBtn('back',t('backChat'),()=>setMode('chat'),'chat-icon chat-service-back');
 serviceTitle.hidden=serviceBack.hidden=true;
 seg.append(chatBtn,workBtn);seg.dataset.mode='chat';top.append(menuBtn,serviceBack,seg,serviceTitle,profileBtn);
 const banner=el('div','chat-status'),transcript=el('div','chat-transcript'),messages=el('div','chat-messages'),error=el('p','chat-error');
 error.setAttribute('role','alert');
 const bannerText=el('span');bannerText.setAttribute('role','status');
 const statusRetry=textBtn(t('statusRetry'),retryStatus,'chat-option chat-status-retry');
 statusRetry.hidden=true;banner.append(bannerText,statusRetry);
 const announcement=el('p','chat-announcement');announcement.setAttribute('role','status');
 messages.tabIndex=-1;
 const nearLatest=()=>messages.scrollHeight-messages.scrollTop-messages.clientHeight<=48;
 const jump=iconBtn('down',t('latest'),()=>{
  messages.focus({preventScroll:true});
  messages.scrollTop=messages.scrollHeight;
  updateJump();
 },'chat-icon chat-jump');
 function updateJump(){jump.hidden=loadingThread||transcript.hidden||nearLatest()}
 jump.hidden=true;
 messages.addEventListener('scroll',updateJump,{passive:true});
 const transcriptSize=new ResizeObserver(updateJump);
 transcriptSize.observe(messages);
 transcript.append(messages,jump);
 const composer=el('form','chat-composer'),fileRow=el('div','chat-files'),controls=el('div','chat-controls');
 const add=iconBtn('plus',t('add'),()=>toggleAttachment()),textarea=el('textarea','chat-input');textarea.rows=1;textarea.maxLength=12000;textarea.placeholder=t('placeholder');textarea.setAttribute('aria-label',t('placeholder'));
 const mic=iconBtn('mic',t('mic'),()=>mode==='chat'&&!recognition?openLiveVoice():voice()),send=iconBtn('send',t('send'),()=>sendQuestion(false),'chat-send');
 const foot=el('div','chat-disclaimer');const footText=el('span','',t('legal'));const details=textBtn(t('details'),()=>panel('privacy'),'chat-privacy-link');details.hidden=true;foot.append(footText,details);
 const options=el('section','inline-attachment-options');options.id='chat-attachment-options';options.hidden=true;options.setAttribute('role','group');options.setAttribute('aria-label',t('add'));controls.append(add,textarea,mic,send);composer.append(options,fileRow,controls);root.append(top,banner,transcript,error,composer,foot,announcement);
 const pending=el('section','chat-work-pending');pending.hidden=true;pending.setAttribute('role','status');const art=el('div','chat-work-art');art.setAttribute('aria-hidden','true');art.innerHTML=workAntArt;const pendingTitle=el('h1'),back=textBtn(t('backChat'),()=>setMode('chat'),'chat-option chat-primary chat-work-back');pending.append(art,pendingTitle,back);root.append(pending);
 const servicePage=el('section','stage3-service-page');servicePage.hidden=true;root.append(servicePage);
 const dialog=el('dialog','chat-panel');root.append(dialog);
 const noticeDialog=el('dialog','chat-panel preview-notice-dialog');noticeDialog.setAttribute('aria-labelledby','preview-notice-title');root.append(noticeDialog);
 let attachmentOpen=false,queueAccess=null,queueFlight=null,queueCheckedAt=0;
 const liveDialog=el('dialog','chat-panel live-owl-dialog');root.append(liveDialog);
 let liveAllowed=false,liveFlight=null,liveSession=null,liveCheckedAt=0,liveAcknowledged=false,liveNoticeKnown=false;
 const liveNoticeVersion='public_voice_v1';
 const liveLabels={uz:{title:'Jonli ovozli suhbat',notice:'Faqat umumiy huquqiy savollar. Ovoz Google Gemini xizmatiga uzatiladi va bepul xizmatni yaxshilashda foydalanilishi mumkin. Shaxsiy yoki maxfiy ma’lumot aytmang. Sinov 2 daqiqagacha; yozuv va transkripsiya Yuristim tarixiga saqlanmaydi.',start:'Roziman, boshlash',stop:'Tugatish',mute:'Mikrofon',connecting:'Ulanmoqda…',listening:'Tinglayapman…',speaking:'Javob berilmoqda…',muted:'Mikrofon o‘chiq',stopped:'Suhbat tugadi',expired:'Sinov vaqti tugadi',error:'Ulanish amalga oshmadi',permission:'Mikrofon ruxsati berilmadi'},ru:{title:'Живой голосовой диалог',notice:'Только общие правовые вопросы. Аудио передаётся Google Gemini и может использоваться для улучшения бесплатного сервиса. Не сообщайте личные или конфиденциальные данные. До 2 минут; аудио и расшифровка не сохраняются в истории Yuristim.',start:'Согласен, начать',stop:'Завершить',mute:'Микрофон',connecting:'Подключение…',listening:'Слушаю…',speaking:'Отвечаю…',muted:'Микрофон выключен',stopped:'Диалог завершён',expired:'Время теста истекло',error:'Ошибка подключения',permission:'Нет доступа к микрофону'},en:{title:'Live Voice',notice:'General legal questions only. Audio is sent to Google Gemini and may be used to improve the free service. Do not disclose personal or confidential information. Up to 2 minutes; audio and transcripts are not saved in Yuristim history.',start:'Agree and start',stop:'End session',mute:'Microphone',connecting:'Connecting…',listening:'Listening…',speaking:'Speaking…',muted:'Microphone muted',stopped:'Session ended',expired:'Test time ended',error:'Connection failed',permission:'Microphone permission denied'}};
 const voiceUI={
 uz:{brand:'Yuristim',ready:'Ovozli suhbatga tayyormisiz?',thinking:'O‘ylayapman…',captions:'Subtitrlar',you:'Siz',retry:'Qayta ulanish',dictation:'Ovozdan matnga',dictationStop:'Ovoz kiritishni to‘xtatish',limit:'Ulanish limiti. Birozdan keyin urinib ko‘ring.',providerLimit:'Google ovoz kvotasi tugadi.',unavailable:'Jonli ovoz vaqtincha mavjud emas.',unmute:'Mikrofonni yoqish',mute:'Mikrofonni o‘chirish'},
 ru:{brand:'Yuristim',ready:'Готовы к диалогу?',thinking:'Думаю…',captions:'Субтитры',you:'Вы',retry:'Повторить',dictation:'Голосовой ввод',dictationStop:'Остановить голосовой ввод',limit:'Лимит подключений. Повторите позже.',providerLimit:'Лимит Google исчерпан.',unavailable:'Голосовой режим временно недоступен.',unmute:'Включить микрофон',mute:'Выключить микрофон'},
 en:{brand:'Yuristim',ready:'Ready to talk?',thinking:'Thinking…',captions:'Captions',you:'You',retry:'Reconnect',dictation:'Voice typing',dictationStop:'Stop voice typing',limit:'Connection limit. Try again later.',providerLimit:'Google voice quota reached.',unavailable:'Live Voice is temporarily unavailable.',unmute:'Unmute microphone',mute:'Mute microphone'}
 };
 const voiceFailureLabels={
  uz:{error:'Ulanish amalga oshmadi. Qayta ulaning yoki savolingizni chatda yozing.',permission:'Brauzer sozlamalarida mikrofon ruxsatini yoqing va qayta ulaning.',inProgress:'Oldingi ovozli sessiya hali yopilmadi. Birozdan keyin qayta ulaning.',capacity:'Hozir barcha ovozli ulanishlar band. Birozdan keyin qayta ulaning.',disconnected:'Ovozli ulanish uzildi.',microphoneEnded:'Mikrofon o‘chdi yoki unga kirish to‘xtadi.'},
  ru:{error:'Не удалось подключиться. Попробуйте снова или задайте вопрос в чате.',permission:'Разрешите доступ к микрофону в настройках браузера и подключитесь снова.',inProgress:'Предыдущий сеанс ещё закрывается. Повторите подключение чуть позже.',capacity:'Все голосовые подключения заняты. Повторите позже.',disconnected:'Голосовое соединение прервано.',microphoneEnded:'Микрофон отключён или доступ к нему потерян.'},
  en:{error:'Could not connect. Reconnect or ask your question in chat.',permission:'Allow microphone access in your browser settings and reconnect.',inProgress:'Your previous voice session is still closing. Try reconnecting shortly.',capacity:'All voice connections are in use. Try again shortly.',disconnected:'The voice connection dropped.',microphoneEnded:'The microphone was disconnected or access was lost.'}
 };
 const voicePlaybackLabels={
  uz:{speaking:'Yuristim javob beryapti. Mikrofon pauzada.',skip:'Javobni o‘tkazish',skipping:'Javob yakunlanishi kutilmoqda…'},
  ru:{speaking:'Yuristim отвечает. Микрофон на паузе.',skip:'Пропустить ответ',skipping:'Завершаем ответ…'},
  en:{speaking:'Yuristim is speaking. Microphone paused.',skip:'Skip answer',skipping:'Waiting for the response to finish…'}
 };
 const liveNoticeWords={
 uz:{heading:'Muhim ma’lumot',copy:'Ovoz Google Gemini xizmatiga yuboriladi va bepul xizmatni yaxshilashda ishlatilishi mumkin. Shaxsiy yoki maxfiy ma’lumot aytmang. Ovoz va transkripsiya Yuristim tarixida saqlanmaydi. Suhbat 2 daqiqagacha.',accept:'Tushundim',details:'Batafsil',cancel:'Bekor qilish',start:'Boshlash',revoke:'Ovozli suhbat roziligini bekor qilish',revoked:'Ovozli suhbat roziligi bekor qilindi.'},
 ru:{heading:'Важная информация',copy:'Аудио передаётся Google Gemini и может использоваться для улучшения бесплатного сервиса. Не сообщайте личные или конфиденциальные данные. Аудио и расшифровка не сохраняются в истории Yuristim. До 2 минут.',accept:'Понятно',details:'Подробнее',cancel:'Отмена',start:'Начать',revoke:'Отозвать согласие на голосовой диалог',revoked:'Согласие на голосовой диалог отозвано.'},
 en:{heading:'Important information',copy:'Audio is sent to Google Gemini and may be used to improve its free service. Do not share personal or confidential information. Audio and transcripts are not saved in Yuristim history. Sessions last up to 2 minutes.',accept:'I understand',details:'Learn more',cancel:'Cancel',start:'Start',revoke:'Withdraw voice consent',revoked:'Voice consent withdrawn.'}
 };
 function refreshLiveCapability(force=false){
  if(disposed||mode!=='chat')return Promise.resolve(false);
  if(liveFlight)return liveFlight;
  if(!force&&Date.now()-liveCheckedAt<30000)return Promise.resolve(liveAllowed);
  liveFlight=rawApi('live_capability').then(r=>{if(disposed)return false;liveAllowed=r.enabled===true;fixedVoiceCharge=r.fixed_session_charge===true;liveCreditCap=Number.isSafeInteger(r.credit_cap)&&r.credit_cap>0?r.credit_cap:0;liveNoticeKnown=liveAllowed&&r.version===liveNoticeVersion&&typeof r.acknowledged==='boolean';liveAcknowledged=liveNoticeKnown&&r.acknowledged===true;liveCheckedAt=Date.now();return liveAllowed&&liveNoticeKnown}).catch(()=>{liveAllowed=false;liveNoticeKnown=false;liveAcknowledged=false;return false}).finally(()=>{liveFlight=null});return liveFlight;
 }
 async function openLiveVoice(){
  if(disposed||busy||mode!=='chat'||service!=='ai'||archivedThread||loadingThread||dialog.open||noticeDialog.open||liveDialog.open)return;
  if(!supportedLive()){report('unsupported');return}
  const l={...liveLabels[lang],...voiceUI[lang],...voicePlaybackLabels[lang],...voiceFailureLabels[lang],insufficient_credits:t('insufficient_credits')},w=liveNoticeWords[lang]||liveNoticeWords.uz;
  // Do not await a network request on the usual path: iOS needs the user's tap to resume audio.
  const instant=liveAllowed&&liveNoticeKnown&&Date.now()-liveCheckedAt<300000;
  if(!instant&&!(await refreshLiveCapability(true))){if(!disposed)error.textContent=l.unavailable;return}
  if(disposed||busy||mode!=='chat'||service!=='ai'||archivedThread||loadingThread||dialog.open||noticeDialog.open||liveDialog.open)return;
  const creditCap=liveCreditCap;
  stopAttachment();textarea.blur();recognition?.abort();if('speechSynthesis'in window)speechSynthesis.cancel();
  liveDialog.replaceChildren();liveDialog.setAttribute('aria-labelledby','live-owl-title');liveDialog.dataset.phase='ready';
  const head=el('div','live-owl-header'),title=el('h2','',l.title);title.id='live-owl-title';head.append(title);
  const center=el('div','live-owl-center'),orb=el('div','live-owl-orb'),halo=el('span','live-owl-halo'),image=el('img','live-owl-image');image.src='/logo.svg';image.alt='';image.draggable=false;orb.setAttribute('aria-hidden','true');orb.append(halo,image);orb.dataset.state='ready';
  const state=el('p','live-owl-state');state.setAttribute('role','status');
  const seconds=el('p','live-owl-seconds');seconds.hidden=true;seconds.setAttribute('aria-label',lang==='uz'?'Qolgan vaqt':lang==='ru'?'Оставшееся время':'Time remaining');
  center.append(orb,state,seconds);
  const transcript=el('div','live-owl-transcript');transcript.hidden=true;let lines=[],captionOn=false,session=null,ended=false;
  const footer=el('div','live-owl-footer'),start=textBtn(w.start,()=>begin(false),'chat-option chat-primary live-owl-start'),bar=el('div','live-owl-buttons');start.hidden=true;bar.hidden=true;
  const backToChat=textBtn(t('backChat'),end,'chat-option live-owl-start');
  const consent=el('div','live-owl-consent'),consentCard=el('div','live-owl-consent-card');consent.hidden=true;consentCard.setAttribute('role','group');consentCard.setAttribute('aria-labelledby','live-consent-title');
  const voiceQuote=creditCap?(fixedVoiceCharge?fixedVoiceQuote:creditQuote)[lang](creditCap):'';
  const quote=el('small','chat-credit-cap',voiceQuote);quote.hidden=!voiceQuote;center.append(quote);
  const noticeTitle=el('h3','',w.heading);noticeTitle.id='live-consent-title';
  const details=el('a','notice-detail',w.details);details.href='/ommaviyofferta';details.target='_blank';details.rel='noopener noreferrer';
  const accept=textBtn(w.accept,()=>begin(true),'chat-option chat-primary'),cancel=textBtn(w.cancel,end,'chat-option');
  const consentError=el('p','notice-error');consentError.setAttribute('role','alert');const consentActions=el('div','notice-actions');consentActions.append(cancel,accept);consentCard.append(noticeTitle,el('p','',creditCap&&!fixedVoiceCharge?meteredVoiceNotice[lang]:w.copy));if(voiceQuote)consentCard.append(el('p','chat-credit-cap',voiceQuote));consentCard.append(details,consentError,consentActions);consent.append(consentCard);
  function control(path,label,fn,cls=''){return iconBtn(path,label,fn,'live-owl-button '+cls)}
  const mute=control('voiceMic',l.mute,()=>{if(!session)return;const off=session.toggleMute();mute.innerHTML=svg(off?'voiceMicOff':'voiceMic');mute.setAttribute('aria-pressed',String(off));mute.setAttribute('aria-label',off?l.unmute:l.mute);mute.title=off?l.unmute:l.mute});
  const cc=control('captions',l.captions,()=>{captionOn=!captionOn;cc.setAttribute('aria-pressed',String(captionOn));transcript.hidden=!captionOn;if(captionOn)transcript.scrollTop=transcript.scrollHeight});
  const stop=control('phoneOff',l.stop,end,'live-owl-end');mute.disabled=true;mute.setAttribute('aria-pressed','false');cc.setAttribute('aria-pressed','false');
  const skip=textBtn(l.skip,()=>session?.skipReply(),'chat-option live-owl-start');skip.hidden=true;
  bar.append(mute,cc,stop);footer.append(start,skip,bar,backToChat);liveDialog.append(head,center,transcript,footer,consent);
  function showConsent(){
   liveAcknowledged=false;consent.hidden=false;footer.hidden=true;quote.hidden=true;seconds.hidden=true;state.textContent='';accept.focus({preventScroll:true});
  }
  function updateState(k){
   if(ended)return;state.textContent=l[k]||l.error;orb.dataset.state=k;
   const active=['listening','thinking','speaking','skipping','muted'].includes(k);
   mute.disabled=!active;
   const previousFocus=document.activeElement;
   skip.hidden=k!=='speaking';
   if(['stopped','expired','error','permission','limit','providerLimit','unavailable','consent','inProgress','capacity','disconnected','microphoneEnded','insufficient_credits'].includes(k)){
    session=null;liveSession=null;seconds.hidden=true;mute.disabled=true;mute.setAttribute('aria-pressed','false');mute.innerHTML=svg('voiceMic');mute.setAttribute('aria-label',l.mute);mute.title=l.mute;orb.style.setProperty('--voice-level','0');
    if(k==='consent'){showConsent();consentError.textContent=l.unavailable;return}
    if(creditCap){cache.invalidate();refreshStatus()}
    liveDialog.dataset.phase='recovery';bar.hidden=true;quote.hidden=true;backToChat.hidden=false;
    transcript.hidden=!captionOn||!lines.length;
    start.hidden=false;start.disabled=false;start.textContent=l.retry;
    start.focus({preventScroll:true});
   }else if(active){
    bar.hidden=false;quote.hidden=true;backToChat.hidden=true;liveDialog.dataset.phase='active';
    if(previousFocus===backToChat||(k!=='speaking'&&previousFocus===skip))mute.focus({preventScroll:true});
   }
  }
  function begin(acknowledge){
   if(session||ended||disposed||!liveDialog.open)return;
   if(!acknowledge&&!liveAcknowledged){showConsent();return}
   // Record an explicit first-use acknowledgement. Audio cannot be transmitted until the token is granted.
   const ack=acknowledge?rawApi('live_notice_ack',{version:liveNoticeVersion,confirm:true}).then(r=>{if(r.version!==liveNoticeVersion||r.acknowledged!==true)throw Error('live_consent_required');liveAcknowledged=true;return true}).catch(()=>false):Promise.resolve(true);
   consentError.textContent='';consent.hidden=true;footer.hidden=false;bar.hidden=true;start.disabled=true;start.hidden=true;lines=[];transcript.hidden=true;transcript.replaceChildren();seconds.hidden=true;
   liveDialog.dataset.phase='connecting';quote.hidden=!voiceQuote;backToChat.hidden=false;backToChat.focus({preventScroll:true});
   const voiceApi=async(action,body,signal)=>{if(!await ack)throw Error('live_consent_required');return rawApi(action,body,signal)};
   session=createLiveSession({api:voiceApi,lang,onState:updateState,onLevel:n=>{if(!ended)orb.style.setProperty('--voice-level',String(n))},onSeconds:n=>{seconds.hidden=false;seconds.textContent=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')},onTranscript:(role,text)=>{if(ended)return;const last=lines.at(-1);if(last?.role===role)last.text=(last.text+text).slice(-2000);else lines.push({role,text});lines=lines.slice(-6);transcript.replaceChildren(...lines.map(row=>{const p=el('p','');p.append(el('strong','',row.role==='user'?l.you+': ':l.brand+': '),document.createTextNode(row.text));return p}));if(captionOn){transcript.hidden=false;transcript.scrollTop=transcript.scrollHeight}}});
   liveSession=session;session.start();
  }
  function cleanup(){if(ended)return;ended=true;session?.close();if(creditCap){cache.invalidate();refreshStatus()}session=null;liveSession=null;lines=[];transcript.replaceChildren()}
  function end(){cleanup();if(liveDialog.open)liveDialog.close();if(!disposed)mic.focus({preventScroll:true})}
  liveDialog.addEventListener('close',cleanup,{once:true});liveDialog.showModal();
  if(!liveAcknowledged)showConsent();
  else if(instant||navigator.userActivation?.isActive)begin(false);
  else{state.textContent=l.ready;start.hidden=false;start.focus({preventScroll:true})}
 }

 for(const [language,extra] of Object.entries({uz:{inProgress:'Boshqa oynada ovozli suhbat ochiq.',capacity:'Ovozli suhbat band. Birozdan keyin urinib ko‘ring.'},ru:{inProgress:'Голосовой сеанс открыт в другом окне.',capacity:'Голосовые сеансы заняты. Попробуйте чуть позже.'},en:{inProgress:'A voice session is open in another window.',capacity:'Voice sessions are busy. Try again shortly.'}}))Object.assign(liveLabels[language],extra);
 let uploadCapability=false,analysisCapability=false,uploadCapabilityFlight=null,uploadTestController=null;
 const uploadLabels={
 uz:{title:'Fayl yuklash sinovi',notice:'Faqat maxfiy bo‘lmagan sinov fayli. 5 MB gacha. Vaqtincha saqlanadi; AI tahliliga yuborilmaydi. Bekor qilinganda serverdagi nusxa muddati tugagach o‘chiriladi.',pick:'Fayl yoki rasm tanlash',upload:'Sinov uchun yuklash',ready:'Yuklandi va tekshirildi. AI tahlili hali ulanmagan.',loading:'Yuklanmoqda…',checking:'Tekshirilmoqda…',cancel:'Bekor qilish',error:'Yuklash amalga oshmadi. Qayta urinib ko‘ring.'},
 ru:{title:'Тест загрузки',notice:'Только неконфиденциальный тестовый файл до 5 МБ. Временное хранение, без анализа ИИ. После отмены серверная копия удаляется по истечении срока.',pick:'Выбрать файл или изображение',upload:'Загрузить для теста',ready:'Загружено и проверено. Анализ ИИ ещё не подключён.',loading:'Загрузка…',checking:'Проверка…',cancel:'Отмена',error:'Не удалось загрузить файл. Повторите попытку.'},
 en:{title:'Attachment upload test',notice:'Use a non-confidential test file only, up to 5 MB. Temporary storage; no AI analysis. After cancellation, any server copy is removed after expiry.',pick:'Choose file or image',upload:'Upload for testing',ready:'Uploaded and checked. AI analysis is not connected yet.',loading:'Uploading…',checking:'Checking…',cancel:'Cancel',error:'Upload failed. Please try again.'}};
 function refreshUploadCapability(){
  if(disposed||uploadCapabilityFlight||mode!=='work'||!status?.modes?.some(x=>x.mode==='work'&&x.enabled))return;
  uploadCapabilityFlight=api('attachment_capability').then(r=>{if(disposed)return;const enabled=r.upload_test===true,analysis=enabled&&r.image_analysis===true;if(enabled!==uploadCapability||analysis!==analysisCapability){uploadCapability=enabled;analysisCapability=analysis;if(attachmentOpen)renderAttachmentOptions()}}).catch(()=>{uploadCapability=false;analysisCapability=false;if(attachmentOpen)renderAttachmentOptions()}).finally(()=>{uploadCapabilityFlight=null});
 }
 function openUploadTest(analyze=false){
  if(disposed||busy||mode!=='work'||!uploadCapability||analyze&&!analysisCapability||dialog.open)return;
  stopAttachment();const l=uploadLabels[lang]||uploadLabels.uz;
  const imageLabels={uz:{notice:'Maxfiy bo‘lmagan rasmni tanlang. Yuborish tugmasini bosganingizda rasm OpenAI modeliga tahlil uchun uzatiladi. Kredit sarflanadi. Asl rasm suhbat tarixida saqlanmaydi.',attach:'Biriktirish',question:'Rasmni tahlil qiling.',reattach:'Rasmni qayta biriktiring.'},ru:{notice:'Выберите неконфиденциальное изображение. При отправке оно передаётся модели OpenAI для анализа, расходуются кредиты. Оригинал не сохраняется в истории чата.',attach:'Прикрепить',question:'Проанализируйте изображение.',reattach:'Прикрепите изображение заново.'},en:{notice:'Choose a non-confidential image. Sending it submits the image to OpenAI for analysis and uses credits. The original is not stored in chat history.',attach:'Attach',question:'Analyze the image.',reattach:'Attach the image again.'}}[lang];
  dialog.replaceChildren();const head=el('div','chat-panel-head'),title=el('h2','',analyze?t('image'):l.title);title.id='chat-panel-title';head.append(title,iconBtn('close',t('close'),()=>dialog.close()));dialog.setAttribute('aria-labelledby',title.id);
  const notice=el('p','chat-privacy-copy',analyze?imageLabels.notice:l.notice),picker=el('input');picker.type='file';picker.accept=analyze?'.png,.jpg,.jpeg,.webp':'.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp';picker.setAttribute('aria-label',l.pick);picker.className='attachment-test-picker';
  const preview=el('img','attachment-test-preview');preview.hidden=true;preview.alt='';const progress=el('progress','attachment-test-progress');progress.max=100;progress.value=0;progress.hidden=true;progress.setAttribute('aria-label',l.loading);
  const msg=el('p','attachment-test-status');msg.setAttribute('role','status');
  let selected=null,previewUrl=null;
  const clearPreview=()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;preview.removeAttribute('src');preview.hidden=true};
  const cancel=textBtn(l.cancel,()=>{uploadTestController?.abort();dialog.close()},'chat-option');
  const upload=textBtn(analyze?imageLabels.attach:l.upload,async()=>{
   if(!selected||uploadTestController||disposed||!dialog.open)return;
   if(analyze&&(files.filter(f=>f.attachmentId).length>=3||files.length>=(status?.attachmentLimits?.count||3)||files.reduce((n,f)=>n+f.size,0)+selected.size>5*1024*1024)){msg.textContent=t('fileError');return}
   const controller=new AbortController();uploadTestController=controller;picker.disabled=upload.disabled=true;progress.hidden=false;progress.value=0;msg.textContent=l.loading;
   try{const result=await runAttachmentUpload({api,accountId,file:selected,signal:controller.signal,onProgress:p=>{if(!disposed&&dialog.open&&!controller.signal.aborted){progress.value=p;msg.textContent=p===100?l.checking:l.loading+' '+p+'%'}}});if(!disposed&&dialog.open&&!controller.signal.aborted){if(analyze){files.push({name:result.name,size:result.bytes,text:'',attachmentId:result.id});if(!textarea.value.trim())textarea.value=imageLabels.question;renderFiles();syncControls();dialog.close()}else{msg.textContent=l.ready;selected=null;picker.value=''}}}
   catch{if(!disposed&&dialog.open&&!controller.signal.aborted)msg.textContent=l.error}
   finally{if(uploadTestController===controller)uploadTestController=null;if(!disposed&&dialog.open){picker.disabled=false;upload.disabled=!selected}}
  },'chat-option chat-primary');upload.disabled=true;
  picker.onchange=()=>{clearPreview();selected=null;msg.textContent='';progress.hidden=true;try{const file=picker.files?.[0];if(file){const meta=validateUploadFile(file);if(analyze&&!meta.type.startsWith('image/'))throw Error('attachment_type');selected=file;if(meta.type.startsWith('image/')){previewUrl=URL.createObjectURL(file);preview.src=previewUrl;preview.hidden=false}}}catch{picker.value='';msg.textContent=t('fileError')}upload.disabled=!selected};
  dialog.addEventListener('close',()=>{uploadTestController?.abort();clearPreview();selected=null;picker.value=''}, {once:true});
  dialog.append(head,notice,picker,preview,progress,msg,upload,cancel);dialog.showModal();
 }

 add.setAttribute('aria-controls',options.id);add.setAttribute('aria-expanded','false');
 function stopAttachment(restoreFocus=false){
  attachmentOpen=false;options.hidden=true;composer.classList.remove('attachment-expanded');add.setAttribute('aria-expanded','false');add.innerHTML=svg('plus');add.title=t('add');add.setAttribute('aria-label',add.title);
  if(restoreFocus&&!disposed&&!composer.hidden&&!add.disabled)add.focus({preventScroll:true});
 }
 function attachmentAction(icon,label,fn){
  const button=textBtn('',fn,'inline-attachment-action');
  button.innerHTML=svg(icon);
  button.append(el('span','inline-attachment-label',label));
  return button;
 }
 function renderAttachmentOptions(){
  if(!attachmentOpen||disposed)return;
  const work=mode==='work'&&status?.modes?.some(entry=>entry.mode==='work'&&entry.enabled);
  const publicMode=status?.modes?.find(entry=>entry.mode==='chat');
  const publicDocs=mode==='chat'&&publicMode?.public_documents===true;
  const publicImages=mode==='chat'&&publicMode?.public_images===true;
  options.replaceChildren();
  if(work||publicDocs)options.append(attachmentAction('plus',t('file'),()=>{stopAttachment();attach()}));
  if(publicImages||(work&&analysisCapability))options.append(attachmentAction('image',t('image'),()=>{
   if(publicImages){stopAttachment();attach(true)}else openUploadTest(true);
  }));
  if(work)options.append(attachmentAction('document',t('document'),()=>{
   stopAttachment();textarea.value=t('documentPrompt')+textarea.value;
   textarea.dispatchEvent(new Event('input'));textarea.focus();
  }));
  if(mode==='chat')options.append(attachmentAction('voiceMic',voiceUI[lang].dictation,()=>{stopAttachment();voice()}));
  if(work&&uploadCapability)options.append(attachmentAction('plus',uploadLabels[lang].title,()=>openUploadTest(false)));
  if(mode==='chat'&&queueAccess&&(queueAccess.canary||queueAccess.enabled)){
   const canary=queueAccess.canary===true;options.append(attachmentAction('queue',canary?t('queueCanary'):t('queueShort'),()=>{stopAttachment();submitQueued(canary)}));
  }
 }
 function refreshQueueAccess(){
  if(disposed||mode!=='chat'||archivedThread||loadingThread||queueFlight)return;
  if(queueAccess&&Date.now()-queueCheckedAt<30000)return;
  queueFlight=api('workspace_jobs').then(d=>{if(disposed)return;const before=Boolean(queueAccess&&(queueAccess.canary||queueAccess.enabled)),oldCanary=queueAccess?.canary===true;queueAccess={canary:d.canary===true,enabled:d.enabled===true};queueCheckedAt=Date.now();const after=queueAccess.canary||queueAccess.enabled;if(attachmentOpen&&(before!==after||oldCanary!==queueAccess.canary))renderAttachmentOptions()}).catch(()=>{if(disposed)return;const hadAccess=queueAccess&&(queueAccess.canary||queueAccess.enabled);queueAccess=null;queueCheckedAt=0;if(attachmentOpen&&hadAccess)renderAttachmentOptions()}).finally(()=>{queueFlight=null});
 }
 function toggleAttachment(){
  if(attachmentOpen){stopAttachment(true);return}
  if(busy||disposed||loadingThread||archivedThread||composer.hidden||dialog.open)return;
  attachmentOpen=true;options.hidden=false;options.setAttribute('aria-label',t('add'));composer.classList.add('attachment-expanded');add.setAttribute('aria-expanded','true');add.innerHTML=svg('close');add.title=t('closeOptions');add.setAttribute('aria-label',add.title);renderAttachmentOptions();refreshQueueAccess();refreshUploadCapability();refreshLiveCapability();
 }
 function outsideAttachment(e){if(attachmentOpen&&!composer.contains(e.target))stopAttachment()}
 function escapeAttachment(e){if(attachmentOpen&&e.key==='Escape'){e.preventDefault();stopAttachment(true)}}
 document.addEventListener('pointerdown',outsideAttachment,true);document.addEventListener('keydown',escapeAttachment);
 dialog.addEventListener('close',()=>{if(dialog.open)return;disposeProfile?.();disposeProfile=null;dialog.classList.remove('profile-dialog','profile-mini');dialog.removeAttribute('aria-labelledby')});
 composer.addEventListener('submit',e=>{e.preventDefault();if(busy)stop();else sendQuestion(false)});
 function resizeComposer(){
  textarea.style.height='auto';
  if(textarea.value)textarea.style.height=Math.min(100,textarea.scrollHeight)+'px';
 }
 textarea.addEventListener('input',()=>{
  const follow=nearLatest();
  resizeComposer();syncControls();
  if(follow)messages.scrollTop=messages.scrollHeight;
 });
 textarea.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.ctrlKey){e.preventDefault();sendQuestion(false)}});
 const report=k=>{if(!disposed)error.textContent=k?t(k):''};
 function setMode(v){if(busy||!['chat','work'].includes(v))return;stopAttachment();if(service!=='ai')openService('ai');if(mode!==v)files=[];mode=v;report('');renderFiles();syncControls();if(v==='chat')refreshLiveCapability()}
 function syncControls(){if(disposed)return;const interactive=service==='services',inService=service!=='ai',unavailable=!inService&&mode==='work'&&!status?.modes?.find(x=>x.mode==='work')?.enabled;root.classList.toggle('stage3-service-open',inService);root.classList.toggle('stage3-archived-thread',archivedThread&&!inService);servicePage.hidden=!inService;seg.hidden=inService;serviceTitle.hidden=!inService;serviceTitle.textContent=inService?menuText(lang,service):'';
  menuBtn.hidden=interactive;serviceBack.hidden=!interactive;
  serviceBack.title=t('backChat');serviceBack.setAttribute('aria-label',serviceBack.title);
  if(interactive){serviceTitle.setAttribute('role','heading');serviceTitle.setAttribute('aria-level','1')}
  else{serviceTitle.removeAttribute('role');serviceTitle.removeAttribute('aria-level')}
  banner.hidden=inService;error.hidden=inService;root.classList.toggle('work-pending',unavailable);pending.hidden=!unavailable;transcript.hidden=unavailable||inService;jump.title=t('latest');jump.setAttribute('aria-label',jump.title);updateJump();composer.hidden=unavailable||inService||archivedThread;if(attachmentOpen&&(composer.hidden||busy||loadingThread))stopAttachment();foot.hidden=unavailable||inService;pendingTitle.textContent=t('workPending');back.textContent=t('backChat');chatBtn.textContent=t('chat');workBtn.textContent=t('work');if(status&&!status.modes.some(entry=>entry.mode==='work'&&entry.enabled))workBtn.append(el('small','chat-mode-status',menuText(lang,'comingSoon')));profileBtn.setAttribute('aria-label',t('profile'));profileBtn.title=t('profile');chatBtn.setAttribute('aria-pressed',String(mode==='chat'));workBtn.setAttribute('aria-pressed',String(mode==='work'));chatBtn.disabled=workBtn.disabled=busy;textarea.placeholder=t('placeholder');textarea.setAttribute('aria-label',t('placeholder'));add.disabled=mic.disabled=busy||archivedThread||loadingThread;syncVoiceButton();textarea.disabled=busy||archivedThread||loadingThread;menuBtn.disabled=profileBtn.disabled=busy;send.innerHTML=svg(busy?'stop':'send');send.title=t(busy?'stop':'send');send.setAttribute('aria-label',send.title);send.disabled=busy?(!active||stopRequested):loadingThread||archivedThread||inService||!status?.modes?.find(x=>x.mode===mode)?.enabled||(!textarea.value.trim()&&!files.length);const free=status?.modes?.find(x=>x.mode===mode)?.free_preview===true;footText.textContent=free?t('freeShort'):t('legal');details.hidden=!free;details.textContent=t('details');updateStatusBanner(inService,unavailable);syncStarters();if(attachmentOpen)renderAttachmentOptions()}
 function updateStatusBanner(inService,unavailable){
  const label=archivedThread?menuText(lang,'archivedNotice'):!status?t(statusUnavailable?'statusUnavailable':'loading'):status.modes.find(x=>x.mode===mode)?.enabled||unavailable?'':t('disabled');
  if(bannerText.textContent!==label)bannerText.textContent=label;
  statusRetry.hidden=!statusUnavailable||Boolean(status)||archivedThread;
  statusRetry.textContent=t('statusRetry');banner.hidden=inService||!label;
 }
 async function rawApi(action,body={},signal){
  const auth=await token();if(disposed&&!(action==='live_session'&&body.state==='closed'))throw Error('unauthorized');
  const controller=action==='generate'?null:new AbortController();
  const abort=()=>controller?.abort(signal.reason);
  let timer,timedOut=false;
  if(controller){
   if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
   timer=setTimeout(()=>{timedOut=true;controller.abort()},15000);
  }
  try{
   const response=await fetch('/api/chat',{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({action,...body}),signal:controller?.signal??signal,cache:'no-store',keepalive:action==='live_session'});
   if(action==='generate'&&response.ok&&response.headers.get('content-type')?.includes('text/event-stream'))return response;
   const data=await response.json().catch(()=>({}));
   if(timedOut)throw Error('request_timeout');
   if(!response.ok){
    if(response.status===401&&['session_expired','unauthorized'].includes(data.code)&&!disposed)onSessionExpired?.();
    throw Error(data.code||(action==='generate'&&response.status===413?'context_too_long':'failed'));
   }
   return action==='status'?verifiedStatus(data):data;
  }catch(error){if(timedOut)throw Error('request_timeout');throw error}
  finally{clearTimeout(timer);if(controller)signal?.removeEventListener('abort',abort)}
 }
 function cacheKey(action,body){if(action==='profile_summary'||action==='status')return action;if(action==='list'&&!body.query&&!body.archived&&!body.offset)return 'list';if(action==='history'&&body.after_id==null)return 'history:'+body.conversation_id;return null}
 async function api(action,body={},signal){
  if(['generate','conversation_mutate','profile_preferences'].includes(action)){cache.invalidate();try{return await rawApi(action,body,signal)}finally{cache.invalidate()}}
  const key=cacheKey(action,body);if(!key)return rawApi(action,body,signal);
  await token();if(disposed)throw Error('unauthorized');
  if(bootFlight&&!key.startsWith('history:'))await bootFlight;
  try{return await cache.read(key,()=>rawApi(action,body,signal))}catch(e){if(e.message!=='stale_read'||disposed)throw e;await token();if(disposed)throw Error('unauthorized');return cache.read(key,()=>rawApi(action,body,signal))}
 }
 function verifiedStatus(value){
  if(!Array.isArray(value?.modes)||!Number.isFinite(value.balance))throw Error('failed');
  return value;
 }
 function bootstrapWorkspace(){
  if(bootFlight)return bootFlight;
  const version=cache.version();
  bootFlight=rawApi('bootstrap').then(data=>{
   if(disposed||cache.version()!==version)return;
   const next=verifiedStatus(data.status);
   cache.seed('profile_summary',data.profile);cache.seed('status',next);cache.seed('list',{conversations:data.conversations});
   status=next;statusUnavailable=false;syncControls();const p=data.profile;updateIdentity(p);refreshQueueAccess();if(p&&!dialog.open&&!busy){if(p.theme)applyTheme(p.theme);if(p.language&&p.language!==lang)applyLanguage(p.language)}
  }).catch(()=>{}).finally(()=>{bootFlight=null});
  return bootFlight;
 }
 async function refreshStatus(){
  if(statusFlight)return statusFlight;
  statusFlight=api('status').then(next=>{
   if(!disposed){status=next;statusUnavailable=false;syncControls()}
  }).catch(()=>{
   if(!disposed&&!status){statusUnavailable=true;syncControls()}
  }).finally(()=>{statusFlight=null});
  return statusFlight;
 }
 async function retryStatus(){
  if(disposed||status||bootFlight||statusFlight)return;
  statusUnavailable=false;syncControls();
  await bootstrapWorkspace();
  if(!disposed&&!status)await refreshStatus();
 }
 function renderFiles(){
  fileRow.replaceChildren();
  for(const file of files){
   const chip=el('div','chat-chip'),name=el('span','chat-chip-name',file.name);
   name.title=file.name;
   chip.append(name,iconBtn('close',t('remove')+' '+file.name,()=>{
    files=files.filter(item=>item!==file);renderFiles();syncControls();
   }));
   fileRow.append(chip);
  }
 }
 function loadingSkeleton(){const pending=el('div','chat-history-skeleton');pending.setAttribute('role','status');pending.setAttribute('aria-label',t('loading'));for(let i=0;i<4;i++)pending.append(el('i'));return pending}
 function syncStarters(){
  const starters=messages.querySelector('.chat-starters');
  if(starters)starters.hidden=mode!=='chat'||Boolean(busy||archivedThread||loadingThread||textarea.value||files.length)||!status?.modes?.some(entry=>entry.mode==='chat'&&entry.enabled);
 }
 function blank(){
  const box=el('div','chat-empty'),logo=el('img');logo.src='/logo.svg';logo.alt='Yuristim';
  const {label,topics}=starterTopics[lang];
  const starters=el('div','chat-starters');starters.setAttribute('role','group');starters.setAttribute('aria-label',label);
  for(const [caption,question] of topics)starters.append(textBtn(caption,()=>{
   if(textarea.disabled||textarea.value)return;
   textarea.value=question;
   textarea.focus({preventScroll:true});
   textarea.dispatchEvent(new Event('input',{bubbles:true}));
  },'chat-starter'));
  box.append(logo,el('h1','',t('ask')),starters);messages.append(box);syncStarters();
 }
 function renderRows(scroll='end'){
  const height=messages.scrollHeight,top=messages.scrollTop;
  const follow=scroll==='end'||(scroll==='follow'&&nearLatest());
  messages.replaceChildren();
  if(!rows.length)blank();
  if(conversation&&olderAvailable&&rows[0]?.id){
   const button=textBtn(t(olderLoading?'loading':'older'),loadOlder,'chat-older');
   button.disabled=olderLoading||busy;messages.append(button);
  }
  for(const row of rows){
   const wrap=el('article','chat-message '+row.role),content=el('div','chat-content');
   if(row.role!=='assistant'){
    const marker=attachmentMarker.exec(row.content);
    content.textContent=marker?row.content.slice(0,marker.index):row.content;
    if(marker)content.append(el('small','chat-attachment-history',attachmentHistoryLabel[lang](marker[1])));
    wrap.append(content);messages.append(wrap);continue;
   }
   if(!row.pending)renderAnswer(content,row.content,t('table'));
   else if(row.content){content.classList.add('chat-streaming');content.textContent=row.content}
   else{
    const dots=el('span','chat-typing');dots.setAttribute('aria-hidden','true');
    dots.append(el('span','chat-typing-label',t('typing')));
    for(let i=0;i<3;i++){const dot=el('i');dot.setAttribute('aria-hidden','true');dots.append(dot)}
    content.append(dots);
   }
   wrap.append(content);
   if(row.content&&!row.pending){
    const bar=el('div','chat-tools');
    const copy=iconBtn('copy',t('copy'),async()=>{
     try{
      await navigator.clipboard.writeText(row.content);
      copy.innerHTML=svg('check');copy.title=t('copied');copy.classList.add('chat-copied');
      announcement.textContent=t('copied');
     }catch{report('failed')}
    });
    bar.append(copy,
     iconBtn('volume',t('listen'),()=>speak(row.content)));
    const more=el('details','chat-response-actions'),summary=el('summary','chat-icon'),choices=el('div','chat-response-options');
    summary.innerHTML=svg('more');summary.title=responseActionLabels[lang];
    summary.setAttribute('aria-label',summary.title);more.name='chat-response-actions';
    const closeActions=()=>{more.open=false;summary.focus({preventScroll:true})};
    more.addEventListener('keydown',event=>{if(event.key==='Escape'&&more.open){event.stopPropagation();closeActions()}});
    more.addEventListener('toggle',updateJump);
    choices.append(textBtn(t('export'),async()=>{closeActions();try{await downloadWord(row.content)}catch{report('failed')}},'chat-response-option'));
    if(row===rows.at(-1)&&!archivedThread)choices.append(textBtn(t('regen'),()=>{closeActions();sendQuestion(true)},'chat-response-option'));
    more.append(summary,choices);bar.append(more);wrap.append(bar);
   }
   messages.append(wrap);
  }
  messages.scrollTop=follow?messages.scrollHeight:scroll==='prepend'?top+messages.scrollHeight-height:top;
  updateJump();
 }
 function download(text){const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=el('a');a.href=url;a.download='Yuristim-'+new Date().toISOString().slice(0,10)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 function speak(text){if(!('speechSynthesis'in window)){report('unsupported');return}if(speaking){speechSynthesis.cancel();speaking=false;return}const u=new SpeechSynthesisUtterance(text.slice(0,16000));u.lang={uz:'uz-UZ',ru:'ru-RU',en:'en-US'}[lang];speaking=true;u.onend=u.onerror=()=>speaking=false;speechSynthesis.speak(u)}
 function syncVoiceButton(){
  const recording=!!recognition;
  const live=mode==='chat'&&!recording;
  const label=recording?voiceUI[lang].dictationStop:live?liveLabels[lang].title:voiceUI[lang].dictation;
  const icon=live?'mic':'voiceMic';
  if(mic.dataset.icon!==icon){mic.innerHTML=svg(icon);mic.dataset.icon=icon}
  mic.classList.toggle('recording',recording);
  mic.title=label;mic.setAttribute('aria-label',label);
 }
 function voice(){if(recognition){recognition.stop();return}const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){report('unsupported');return}if(!window.confirm(t('voiceInfo')))return;recognition=new R();recognition.lang={uz:'uz-UZ',ru:'ru-RU',en:'en-US'}[lang];recognition.interimResults=false;recognition.onresult=e=>{textarea.value+=(textarea.value?' ':'')+e.results[0][0].transcript;textarea.dispatchEvent(new Event('input'))};recognition.onerror=()=>report('unsupported');recognition.onend=()=>{recognition=null;syncVoiceButton()};try{recognition.start();syncVoiceButton()}catch{recognition=null;syncVoiceButton();report('unsupported')}}
 async function loadOlder(){if(busy||olderLoading||!conversation||!rows[0]?.id)return;const id=conversation,version=epoch,before=String(rows[0].id);olderLoading=true;renderRows('prepend');try{const d=await api('history_before',{conversation_id:id,before_id:before});if(disposed||version!==epoch||conversation!==id)return;const seen=new Set(rows.map(x=>String(x.id)));rows=[...d.messages.filter(x=>!seen.has(String(x.id))),...rows];olderAvailable=d.has_more===true;report('')}catch(e){if(!disposed&&version===epoch)report(e.message)}finally{if(!disposed&&version===epoch){olderLoading=false;renderRows('prepend')}}}
 function fresh(){if(busy)return;olderAvailable=olderLoading=false;openService('ai');loadingThread=false;epoch++;conversation=null;archivedThread=false;rows=[];files=[];textarea.value='';resizeComposer();renderFiles();renderRows();report('');syncControls();if(dialog.open)dialog.close()}
 async function openThread(item){if(busy)return;const id=item.id;openService('ai');const version=++epoch;if(dialog.open)dialog.close();loadingThread=true;olderAvailable=olderLoading=false;conversation=null;rows=[];archivedThread=!!item.archived_at;mode='chat';files=[];textarea.value='';resizeComposer();renderFiles();messages.replaceChildren(loadingSkeleton());syncControls();try{const d=await api('history',{conversation_id:id});if(disposed||version!==epoch)return;conversation=id;rows=d.messages;olderAvailable=rows.length===200;renderRows();report('')}catch(e){if(!disposed&&version===epoch){renderRows();report(e.message)}}finally{if(!disposed&&version===epoch){loadingThread=false;syncControls()}}}
 const publicFileWords={
 uz:{title:'Ochiq materiallar',copy:'Faqat ommaviy yoki shaxssizlantirilgan hujjat va rasmlarni yuboring. Matn va rasm Google Gemini bepul xizmatiga uzatiladi va xizmatni yaxshilashda ishlatilishi mumkin. Asl material chat tarixiga saqlanmaydi; AI javobi saqlanadi. Shaxsiy ma’lumotlarni aniqlash tekshiruvi mukammal emas.',accept:'Tasdiqlayman, yuborish',cancel:'Bekor qilish',details:'Batafsil',question:'Biriktirilgan materialni tushuntiring.',hint:'3 ta faylgacha · har biri 5 MB · jami matn 90 KB; model konteksti ham tekshiriladi',scan:'PDF tasvirini tahlil qilish hozircha mavjud emas.',scanLimit:'Skanerlangan yoki katta PDF uchun bir so‘rovda ko‘pi bilan 3 sahifa. Hujjatni qismlarga bo‘ling.',page:'sahifa'},
 ru:{title:'Открытые материалы',copy:'Отправляйте только общедоступные или обезличенные материалы. Текст и изображения передаются в бесплатный Google Gemini и могут использоваться для улучшения сервиса. Исходные материалы не сохраняются в истории, ответ AI сохраняется. Проверка личных данных не идеальна.',accept:'Подтвердить и отправить',cancel:'Отмена',details:'Подробнее',question:'Объясните приложенные материалы.',hint:'До 3 файлов · по 5 МБ · текст до 90 КБ; учитывается контекст модели',scan:'Анализ изображений PDF пока недоступен.',scanLimit:'До 3 страниц сканированного или большого PDF за запрос. Разделите документ.',page:'стр.'},
 en:{title:'Public materials',copy:'Send only public or de-identified materials. Text and images go to free Google Gemini and may be used to improve its service. Original attachments are not saved in history; AI answers are saved. Personal-data detection is imperfect.',accept:'Confirm and send',cancel:'Cancel',details:'Learn more',question:'Explain the attached materials.',hint:'Up to 3 files · 5 MB each · 90 KB extracted text; model context also applies',scan:'PDF image analysis is temporarily unavailable.',scanLimit:'Up to 3 pages of a scanned or large PDF per request. Split the document.',page:'page'}
 };
 async function confirmPublicFiles(){
  if(disposed||noticeDialog.open||dialog.open||noticeChecking)return false;
  const w=publicFileWords[lang]||publicFileWords.uz;noticeChecking=true;
  try{
   textarea.blur();noticeDialog.replaceChildren();const h=el('h2','',w.title);h.id='preview-notice-title';
   const p=el('p','chat-privacy-copy',w.copy),a=el('a','notice-detail',w.details);a.href='/ommaviyofferta';a.target='_blank';a.rel='noopener noreferrer';
   const names=el('p','chat-privacy-copy',files.map(f=>f.name).join(' · '));
   const actions=el('div','notice-actions'),cancel=textBtn(w.cancel,()=>noticeDialog.close(),'chat-option'),ok=textBtn(w.accept,()=>noticeDialog.close('accepted'),'chat-option chat-primary');
   actions.append(cancel,ok);noticeDialog.append(h,p,names,a,actions);noticeDialog.returnValue='';
   const answer=new Promise(resolve=>noticeDialog.addEventListener('close',()=>resolve(noticeDialog.returnValue==='accepted'),{once:true}));
   noticeDialog.showModal();ok.focus({preventScroll:true});return await answer;
  }finally{noticeChecking=false}
 }
 function imageIssue(code,f,stage){
  report(code);const known=['image/jpeg','image/png','image/webp','image/heic','image/heif'];
  rawApi('attachment_diagnostic',{code,stage,format:known.includes(f?.type)?f.type:'unknown',size_class:!f?'unknown':f.size<=5*1024*1024?'le5mb':f.size<=PUBLIC_IMAGE_SOURCE_BYTES?'le20mb':'gt20mb',platform}).catch(()=>{});
 }
 async function attach(image=false){
  const selectedMode=mode,selectedEpoch=epoch,publicMode=mode==='chat',config=status?.modes?.find(x=>x.mode===mode),w=publicFileWords[lang]||publicFileWords.uz;
  if(publicMode&&!(image?config?.public_images:config?.public_documents)||!publicMode&&(mode!=='work'||image)){report('workOnly');return}
  const imageFormats='.jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif';
  const documents='.pdf,.docx,.txt,.md,.csv,.json',allowImages=publicMode&&config.public_images===true;
  const isImage=f=>image||allowImages&&!isSupported(f.name)&&(/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)||f.type.startsWith('image/'));
  const input=el('input');input.type='file';input.multiple=true;input.accept=image?imageFormats:allowImages?documents+','+imageFormats:documents;
  input.hidden=true;root.append(input);const removePicker=()=>input.remove();input.addEventListener('cancel',removePicker,{once:true});
  input.onchange=async()=>{
   const limits=publicMode?{count:PUBLIC_FILE_COUNT,bytes:PUBLIC_FILE_BYTES,text:PUBLIC_TEXT_BYTES}:status?.attachmentLimits||{count:3,bytes:5*1024*1024,text:90000};
   const selected=[...input.files];removePicker();
   if(busy||disposed||loadingThread||archivedThread||service!=='ai'||mode!==selectedMode||epoch!==selectedEpoch||!selected.length)return;
   const oversizedImage=selected.find(f=>isImage(f)&&f.size>PUBLIC_IMAGE_SOURCE_BYTES);
   if(oversizedImage){imageIssue('attachment_source_limit',oversizedImage,'source');return}
   const invalid=selected.some(f=>!f.size||!isImage(f)&&(f.size>limits.bytes||!isSupported(f.name)));
   if(files.length+selected.length>limits.count||invalid||selected.reduce((n,f)=>n+f.size,0)+files.reduce((n,f)=>n+f.size,0)>50*1024*1024){report('fileError');return}
   let currentFile=null,currentIsImage=false,total=files.reduce((n,f)=>n+(publicMode?new TextEncoder().encode(f.text||'').length:(f.text||'').length),0);
   busy=true;syncControls();report('loading');
   try{
    const batch=[];
    for(const f of selected){
     currentFile=f;
     currentIsImage=isImage(f);
     if(files.length+batch.length>=limits.count)throw Error('scanPageLimit');
     const name=f.name.replace(/[\r\n]/g,' ').slice(0,150);
     if(currentIsImage){batch.push({name,text:'',size:f.size,publicImage:await preparePublicImage(f)});continue}
     if(publicMode&&/\.pdf$/i.test(f.name)){
      const parts=await preparePublicPdf(f,{textBytes:limits.text-total,slots:limits.count-files.length-batch.length,allowImages});
      for(const part of parts){total+=new TextEncoder().encode(part.text||'').length;batch.push({name:part.page?name+' · '+w.page+' '+part.page:name,text:part.text||'',size:part.page?Math.ceil(f.size/parts.length):f.size,...(part.publicImage?{publicImage:part.publicImage}:{})})}
      continue;
     }
     const text=await extractDocument(f,limits.text-total);
     total+=publicMode?new TextEncoder().encode(text).length:text.length;if(total>limits.text)throw Error('fileError');
     batch.push({name,text,size:f.size});
    }
    if(files.length+batch.length>limits.count)throw Error('scanPageLimit');
    if(disposed||mode!==selectedMode||epoch!==selectedEpoch)return;files.push(...batch);renderFiles();report('');
   }catch(e){if(!disposed){if(publicMode&&e.message==='scanPageLimit')error.textContent=w.scanLimit;else if(currentIsImage)imageIssue(['attachment_type','attachment_source_limit','attachment_pixel_limit','attachment_decode','attachment_encode'].includes(e.message)?e.message:'fileError',currentFile,'prepare');else if(e.message==='attachment_text_limit')report(e.message);else if(publicMode&&e.message==='scanUnsupported')error.textContent=w.scan;else report(e.message==='scanUnsupported'?'scanUnsupported':'fileError')}}
   finally{busy=false;if(!disposed)syncControls()}
  };input.click()
 }
 async function panel(kind){if(busy||disposed)return;stopAttachment();if(kind==='menu'){menu?.toggle();return}if(dialog.open)return;disposeProfile?.();disposeProfile=null;dialog.replaceChildren();dialog.classList.toggle('profile-dialog',kind==='profile');if(kind==='profile'){dialog.classList.toggle('profile-mini',platform==='mini');disposeProfile=mountProfile(dialog,{lang,api,auth:async(action,body)=>{const a=await token();const res=await fetch('/api/auth',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+a,'Content-Type':'application/json'},body:JSON.stringify({action,...body})});const d=await res.json().catch(()=>({}));if(!res.ok){if(d.code==='session_expired'&&!disposed)onSessionExpired?.();throw Error(d.code||'failed')}return d},onLanguage:applyLanguage,onTheme:applyTheme,onIdentity:updateIdentity,onLogout,onOpenJob:j=>{cache.invalidate();openThread({id:j.conversation_id,archived_at:j.ai_conversations?.archived_at})},onClose:()=>dialog.close(),localTheme:()=>{try{return localStorage.getItem('yuristim.theme')||'system'}catch{return 'system'}}});if(!dialog.open)dialog.showModal();dialog.querySelector('#profile-page-title')?.focus({preventScroll:true});return}const head=el('div','chat-panel-head'),title=el('h2','',t(kind==='privacy'?'privacy':'add'));title.id='chat-panel-title';title.tabIndex=-1;title.setAttribute('autofocus','');head.append(title,iconBtn('close',t('close'),()=>dialog.close()));dialog.append(head);dialog.setAttribute('aria-labelledby',title.id);dialog.showModal();title.focus({preventScroll:true});if(kind==='privacy'){dialog.append(el('p','chat-privacy-copy',t('freeNotice')));const a=el('a','notice-detail',t('details'));a.href='/ommaviyofferta';a.target='_blank';a.rel='noopener noreferrer';dialog.append(a);const w=liveNoticeWords[lang]||liveNoticeWords.uz,msg=el('p','chat-privacy-copy');msg.setAttribute('role','status');const revoke=textBtn(w.revoke,async()=>{revoke.disabled=true;try{const r=await rawApi('live_notice_revoke',{version:liveNoticeVersion,confirm:true});if(r.version!==liveNoticeVersion||r.acknowledged!==false)throw Error('failed');liveAcknowledged=false;liveNoticeKnown=false;liveCheckedAt=0;msg.textContent=w.revoked}catch{msg.textContent=voiceUI[lang].unavailable}finally{revoke.disabled=false}},'chat-option');dialog.append(revoke,msg)}
 }
 function applyLanguage(l){if(!W[l]||disposed)return;stopAttachment();lang=l;onLanguage?.(l);document.documentElement.lang=l;syncControls();renderRows('follow');menu?.relabel();if(service!=='ai')openService(service)}
 function applyTheme(value){if(!['light','dark','system'].includes(value))value='system';try{localStorage.setItem('yuristim.theme',value)}catch{}if(value==='system')document.documentElement.removeAttribute('data-theme');else document.documentElement.dataset.theme=value}
 let queueDraft=null;
 async function submitQueued(canary){
  if(busy||disposed||loadingThread||olderLoading||service!=='ai'||archivedThread||mode!=='chat'||!status?.modes?.find(x=>x.mode==='chat')?.enabled)return;
  const text=textarea.value.trim();if(!text||files.length||text.length>12000){report('context_too_long');return}
  if(!(await acknowledgePreview()))return;
  if(disposed||busy||loadingThread||olderLoading||service!=='ai'||archivedThread)return;
  const identity=JSON.stringify([conversation,text,mode,lang,canary]);
  const id=queueDraft?.identity===identity?queueDraft.id:crypto.randomUUID();queueDraft={identity,id};
  busy=true;report('');syncControls();
  try{
   const d=await rawApi('workspace_enqueue',{mode,platform,lang,conversation_id:conversation,request_id:id,text,general_question:true,canary});
   if(disposed)return;
   if(['queued','duplicate'].includes(d.state)){queueDraft=null;textarea.value='';textarea.style.height='auto';cache.invalidate();report('queueAccepted');menu?.refresh()}
   else{queueDraft=null;report(d.state==='busy'?'queueBusy':d.state==='full'?'queueFull':'queueUnavailable')}
  }catch(e){if(!disposed)report(['free_preview_private','free_preview_notice'].includes(e.message)?e.message:'queueUnknown')}
  finally{busy=false;if(!disposed)syncControls()}
 }
 async function sendQuestion(regenerate){
  if(busy||olderLoading||loadingThread||disposed||service!=='ai'||archivedThread||!status?.modes?.find(x=>x.mode===mode)?.enabled)return;
  if(regenerate&&!conversation)return;
  const publicChat=mode==='chat',selectedMode=mode,selectedEpoch=epoch;
  if(publicChat&&!(await acknowledgePreview()))return;
  if(disposed||busy||loadingThread||olderLoading||service!=='ai'||archivedThread)return;
  const publicFiles=!regenerate&&publicChat?files.slice():[];
  if(publicFiles.length&&!(await confirmPublicFiles()))return;
  if(disposed||busy||loadingThread||olderLoading||service!=='ai'||archivedThread||mode!==selectedMode||epoch!==selectedEpoch||publicFiles.length&&(mode!=='chat'||files.length!==publicFiles.length||files.some((f,i)=>f!==publicFiles[i])))return;
  let text=textarea.value.trim();if(!text&&publicFiles.length)text=(publicFileWords[lang]||publicFileWords.uz).question;
  const publicPayload=publicFiles.map(f=>f.publicImage?{kind:'image',data:f.publicImage}:{kind:'text',text:f.text});
  const mediaIds=regenerate?[]:files.filter(f=>f.attachmentId).map(f=>f.attachmentId),textFiles=mode==='work'?files.filter(f=>!f.attachmentId):[];if(mediaIds.length&&(!analysisCapability||mode!=='work')){report('provider_unconfigured');return}if(!regenerate&&textFiles.length){text+='\n\n'+textFiles.map(f=>'[FILE: '+f.name+']\n'+f.text+'\n[/FILE]').join('\n\n')}
  if(!regenerate&&(!text||text.length>(mode==='work'?100000:12000))){report('context_too_long');return}
  const oldRows=rows.slice(),oldText=textarea.value,oldFiles=files.slice(),id=crypto.randomUUID(),controller=new AbortController();
  const request={id,controller,started:false};active=request;busy=true;stopRequested=false;report('');
  if(!regenerate){rows.push({role:'user',content:text+(publicFiles.length?'\n[YURISTIM_PUBLIC_ATTACHMENT: '+publicFiles.length+'; original material is not retained in chat history]':'')+(mediaIds.length?'\n[YURISTIM_IMAGE_ATTACHMENT: '+mediaIds.length+'; original images are not retained in chat history]':''),mode});textarea.value='';resizeComposer();files=[];renderFiles()}
  const answer={role:'assistant',content:'',mode,pending:true};
  rows.push(answer);renderRows();syncControls();
  announcement.textContent=t('typing');
  let done=false,frame=null,delta='',streamText=null;
  function paintStream(){
   frame=null;if(disposed||!delta)return;
   const follow=nearLatest();
   if(!streamText){
    const content=messages.lastElementChild?.querySelector('.chat-content');
    if(!content)return;
    content.classList.add('chat-streaming');
    streamText=document.createTextNode('');content.replaceChildren(streamText);
   }
   streamText.appendData(delta);delta='';
   if(follow)messages.scrollTop=messages.scrollHeight;
   updateJump();
  }
  const deadline=setTimeout(()=>controller.abort(),135000);
  try{const response=await api('generate',{mode,platform,lang,conversation_id:conversation,request_id:id,text,regenerate,general_question:publicChat,...(publicPayload.length?{public_attachments:publicPayload,public_attachment_consent:true}:{}),...(mediaIds.length?{attachment_ids:mediaIds,attachment_consent:true}:{})},controller.signal);
   for await(const event of events(response.body)){
    if(disposed)break;
    if(event.type==='start'){
     request.started=true;conversation=event.conversation_id;
     if(stopRequested)api('cancel',{request_id:id}).catch(()=>{});
    }
    if(event.type==='queued'){announcement.textContent='';report('queued')}
    if(event.type==='delta'){
     if(!answer.content)report('');
     answer.content+=event.text;delta+=event.text;
     if(frame===null)frame=requestAnimationFrame(paintStream);
    }
    if(event.type==='done'){
     done=true;status.balance=event.balance;
     if(event.status==='cancelled'){announcement.textContent='';report('cancelled')}
     else{report('');announcement.textContent=t('answerReady')}
     break;
    }
    if(event.type==='error')throw Error(event.code||'failed');
   }
   if(!done&&!disposed)throw Error('failed');
  }catch(e){if(!disposed){announcement.textContent='';if(!request.started){rows=oldRows;textarea.value=oldText;files=mediaIds.length?oldFiles.filter(f=>!f.attachmentId):oldFiles;renderFiles()}else if(conversation){try{const d=await api('history',{conversation_id:conversation});rows=d.messages}catch{}}if(request.started&&publicFiles.length&&!answer.content&&!stopRequested){files=oldFiles;textarea.value=oldText;renderFiles()}report(e.name==='AbortError'?'cancelled':e.message)}}
  finally{if(frame!==null)cancelAnimationFrame(frame);answer.pending=false;if(!answer.content)rows=rows.filter(row=>row!==answer);cache.invalidate();clearTimeout(deadline);active=null;busy=false;stopRequested=false;if(!disposed){resizeComposer();renderRows('follow');syncControls();refreshStatus();menu?.refresh()}}
 }
 async function stop(){
   if(!active||stopRequested)return;
   const request=active;
   stopRequested=true;syncControls();
   const cancel=api('cancel',{request_id:request.id});
   if(!request.started)request.controller.abort();
   try{await cancel}catch{request.controller.abort()}
  }
 send.onclick=()=>busy?stop():sendQuestion(false);
 try{applyTheme(localStorage.getItem('yuristim.theme')||'system')}catch{applyTheme('system')}
 let syncFlight=false;
 const sync=()=>{if(disposed||busy||document.hidden||loadingThread||olderLoading||syncFlight)return;refreshStatus();if(service!=='ai'||messages.contains(document.activeElement))return;if(conversation){const id=conversation,version=epoch,after=rows.at(-1)?.id;syncFlight=true;api('history',{conversation_id:id,...(after?{after_id:String(after)}:{})}).then(d=>{if(!disposed&&!busy&&service==='ai'&&id===conversation&&version===epoch&&!messages.contains(document.activeElement)){if(after){if(d.messages.length){const known=new Set(rows.map(x=>String(x.id)));rows=[...rows,...d.messages.filter(x=>!known.has(String(x.id)))];renderRows('follow')}}else if(d.messages.length||rows.length){const first=d.messages[0]?.id;const earlier=first==null?[]:rows.filter(x=>x.id!=null&&BigInt(x.id)<BigInt(first));rows=[...earlier,...d.messages];if(!earlier.length)olderAvailable=d.messages.length===200;renderRows('follow')}}}).catch(()=>{}).finally(()=>{syncFlight=false})}};
 const timer=setInterval(sync,45000+Math.floor(Math.random()*15000));document.addEventListener('visibilitychange',sync);
 function openService(key){if(busy||disposed)return;stopAttachment();loadingThread=false;olderLoading=false;epoch++;disposeCampus?.();disposeCampus=null;service=key;servicePage.replaceChildren();report('');if(key==='campus'){disposeCampus=mountCampus(servicePage,{lang,api,onExit:()=>openService('ai')})}else if(key==='services'){disposeCampus=mountInteractive(servicePage,{lang})}else if(key!=='ai'){const card=el('div','stage3-service-placeholder');const logo=el('img');logo.src='/logo.svg';logo.alt='';card.append(logo,el('h1','',menuText(lang,key)),el('p','',menuText(lang,'pending')),textBtn(menuText(lang,'return'),()=>openService('ai'),'chat-option chat-primary'));servicePage.append(card)}syncControls();menu?.relabel();if(key==='ai')renderRows()}
 bootstrapWorkspace();
 menu=mountMenu(shell,{lang:()=>lang,api,onNew:fresh,onOpen:openThread,onService:openService,isBusy:()=>busy,isSelected:k=>service===k,onMutation:(row,op)=>{if(row.id===conversation){if(op==='delete')fresh();else if(op==='archive'||op==='restore'){archivedThread=op==='archive';syncControls()}}}});
 const entry=new URLSearchParams(location.search).get('service');if(['lawyer','research','services','campus'].includes(entry)){openService(entry);const url=new URL(location.href);url.searchParams.delete('service');history.replaceState(null,'',url.pathname+url.search+url.hash)}else if(entry==='work'){setMode('work');const url=new URL(location.href);url.searchParams.delete('service');history.replaceState(null,'',url.pathname+url.search+url.hash)}
 renderRows();syncControls();refreshLiveCapability();if(bootFlight)bootFlight.then(()=>{if(!disposed&&!status)refreshStatus()});
 return ()=>{disposed=true;transcriptSize.disconnect();if(noticeDialog.open)noticeDialog.close();liveSession?.close();if(liveDialog.open)liveDialog.close();uploadTestController?.abort();stopAttachment();document.removeEventListener('pointerdown',outsideAttachment,true);document.removeEventListener('keydown',escapeAttachment);if(dialog.open)dialog.close();cache.invalidate();disposeProfile?.();menu?.dispose();disposeCampus?.();clearInterval(timer);document.removeEventListener('visibilitychange',sync);active?.controller.abort();recognition?.abort();if('speechSynthesis'in window)speechSynthesis.cancel();shell.classList.remove('chat-active');document.documentElement.removeAttribute('data-theme')};
}
