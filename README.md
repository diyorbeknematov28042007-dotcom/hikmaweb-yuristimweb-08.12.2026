# Yuristim — yagona huquqiy ekotizim

**Asosiy texnik qo‘llanma va loyiha holati**  
Yangilangan: **2026-12-15, Asia/Tashkent** · Versiya **1.1** · Stage 05 **OPEN** · Repository: [hikmaweb-yuristimweb-08.12.2026](https://github.com/diyorbeknematov28042007-dotcom/hikmaweb-yuristimweb-08.12.2026)

[Yuristim Website](https://yuristimweb.hikmaweb.uz) · Telegram Mini App · Telegram Bot

Bu README yangi dasturchi yoki yangi AI chat uchun birinchi o‘qiladigan hujjatdir. U amaldagi kod, infratuzilma, ishga tushirish, xavfsizlik, sinov, Owner qarorlari va qolgan vazifalarni bir joyga jamlaydi. Tarixiy ma'lumotlar [Stage 01–05 arxivi](docs/stage01-05-history.md) da saqlangan. README va tarixiy hujjat ziddiyatida eng yangi Owner qarori, amaldagi kod va tekshirilgan real holat ustuvor. README ishga tushirish uchun qo‘llanma, lekin platforma production-ready ekanligi haqidagi sertifikat emas.

Eng yangi [14.12.2026 audit va release dalillari](docs/AUDIT-2026-12-14.md): Muloqot biriktirmalari haqiqiy token hisobidan tekshiriladi; Live Voice idempotent sessiya leaselaridan foydalanadi. Jismoniy iPhone/Mini App sinovi alohida qoladi. Pullik Ish rejimi o‘chiq.

[Rasm va kredit bo‘yicha qo‘shimcha tekshiruv](docs/IMAGE-CREDIT-2026-12-14.md): katta telefon rasmini siqishdan oldingi 5 MB to‘sig‘i tuzatildi, HEIC/HEIF uchun mahalliy konvertatsiya qo‘shildi. Bu tekshiruv 0 kreditli tarixiy preview holatini hujjatlashtiradi.

## Versiya 1.1 — 15.12.2026

- **Veb va Mini App**. Muloqot kodi va matematik formulalar resurslari hisobga kirilgach yuklanadi. Ulanish vaqtincha uzilganda qayta urinish mavjud. Administrator sahifasi qisqa ulanish xatosida oxirgi yuklangan ma’lumotni saqlaydi.
- **Telegram Bot**. Savol navbatga yozilgach, Telegram’dagi «yozmoqda» belgisi webhook javobini ushlab turmaydi. Telegram qisqa vaqtga yuborishni cheklasa, tasdiqlangan rad javobidan keyin aynan o‘sha xabar bo‘lagi bir marta takrorlanadi. Yetkazish natijasi noaniq bo‘lsa, bot xabarni qayta yubormaydi. `/jobs` yuborish rad etilgani, bajarilmagani yoki tasdiqlanmaganini ko‘rsatadi. Tayyor javob uchun tarixga olib boradigan Mini App tugmasi chiqadi.
- **Kreditlar**. Bepul AI provayderi bilan muvaffaqiyatli Muloqot javobi va Live Voice ulanish ruxsati uchun 2 kredit hisoblanadi. Mas’uliyat haqidagi bir martalik tasdiq saqlanadi. Har bir so‘rov uchun kreditni alohida tasdiqlash talab etilmaydi. Pullik provayder budjeti va Ish rejimi o‘chiq.
- **Ishga chiqarish mezoni**. Reliz cheklangan pilotga mo‘ljallangan. Ommaviy ishga tushirishdan oldin real zaxira nusxasidan ajratilgan muhitda tiklash, jismoniy iPhone’da Safari va Telegram sinovi, kutilgan yuklama va limit holatlari tekshiriladi.

Vercel veb, Mini App va API’ni bir Git commitidan quradi. Telegram webhook, navbat va cron alohida Cloudflare Worker’da ishlaydi. Vercel’da production commit SHA’sini, Cloudflare’da esa faol Worker versiyasini tekshiring. Worker uchun `npm --prefix bot ci --ignore-scripts`, `npm --prefix bot run check` va `npm --prefix bot run deploy` buyruqlari mavjud. Branch preview o‘z test resurslari bilan ishlaydi.

## 1. Mahsulot va maqsad

Yuristim O‘zbekiston huquqiy axboroti, yuridik ishlar, ta'lim va huquqiy xizmatlarni bitta hisob orqali birlashtiradigan platforma. Uchta kirish kanali bitta foydalanuvchi profili, tarix va kredit hisobidan foydalanadi. Alohida bot foydalanuvchilari bazasi yo‘q.

| Xizmat | Hozirgi kod holati |
|---|---|
| Yuristim AI — Muloqot | Ishlaydigan chat, vaqtinchalik bepul Gemini preview, streaming, tarix, bekor qilish |
| Yuristim AI — Ish | UI va server asoslari mavjud; production rejimi o‘chirilgan |
| Yurist topish | Navigatsiya va yo‘naltirish; to‘liq xizmat ishlab chiqilmagan |
| Yuridik izlanish | Navigatsiya; to‘liq qidiruv/tahlil/kutubxona xizmati ishlab chiqilmagan |
| Interaktiv xizmatlar | Navigatsiya; kalkulyatorlar va amaliy servislar hali ishlab chiqilmagan |
| Yuristim Campus | O‘quv katalogi va JPK savollar banki, kartochkalar, sinov, progress |

Muloqot (chat) — kundalik huquqiy savollar; Ish (work) — murakkab tahlil, hujjatlar va ko‘p bosqichli vazifalar uchun mo‘ljallangan. Modelni foydalanuvchi emas, administrator konfiguratsiyasi belgilaydi. Kengaytirilgan xizmatlar va rejalar mavjud funksiyalar sifatida ko‘rsatilmasligi kerak.

## 2. Ish davom ettiriladigan aniq nuqta

| Element | Oxirgi tasdiqlangan holat |
|---|---|
| Asosiy branch | main |
| Ilova kodi va CI | [main commitlari](https://github.com/diyorbeknematov28042007-dotcom/hikmaweb-yuristimweb-08.12.2026/commits/main/) · [GitHub Actions](https://github.com/diyorbeknematov28042007-dotcom/hikmaweb-yuristimweb-08.12.2026/actions) |
| Amaldagi production domenlari | [Yuristim](https://yuristimweb.hikmaweb.uz) · [Vercel domeni](https://yuristimweb.vercel.app) |
| Vercel deployment | [Production holati va Git SHA](https://vercel.com/diyorbeks-projects-e1b140f4/yuristimweb/deployments) |
| Database | Supabase Yuristimweb. Sxema va amaldagi migratsiyalar Supabase’da tekshiriladi. |
| Stage 05 | Texnik ishlar rivojlangan, yakuniy release gate ochiq |

**Owner Design Update 01 — Winter Edition dizayn ishlarini tasdiqlagan.** Bu README yozilishi yangi funksiyani yoqish, pullik tarif, migration, maxfiy kalit rotatsiyasi yoki qo‘lda deployment uchun ruxsat emas. Git integratsiyasi README commitlari uchun ham avtomatik build boshlashi mumkin. Limitni chetlab o‘tmang; qayta urinishdan avval yangi SHA bo‘yicha mavjud deploymentni tekshiring. Limitning Toshkent yarim tunida yangilanishi tasdiqlanmagan.

### Tarixiy o‘zgarishlar (05.20 dan keyin)
- PR #1: Work ijro xatolari, kredit rezervidan oldingi validatsiya va bekor qilish vaqtida ma'lum token sarfini saqlash.
- PR #2: Work uchun manba va recovery inventari. Mahalliy manba lookup qismi keyingi Owner qarori bilan bekor qilingan.
- PR #3: faqat jonli rasmiy manbalar siyosati; eski legal_sources jadvalidan generation yo‘llarida foydalanish olib tashlangan.
- PR #4: aniq kodeks/modda savollarini Lex.uz dan bevosita olish adapteri; production kodi READY, ammo real Lex.uz fetch va provider javobi hali end-to-end tasdiqlanmagan.
- PR #5: bepul rejim uchun bir martalik tasdiq, uchta zumrad nuqta va streaming kursori kiritilgan. Jismoniy iPhone va Mini App sinovi hali kutilmoqda.

## 3. Texnologiyalar va arxitektura

| Qatlam | Texnologiya va vazifa |
|---|---|
| Frontend | HTML5, CSS, vanilla JavaScript ES modules; React/Next.js ishlatilmaydi |
| Website / Mini App | Bitta Vercel frontend va API; Telegram WebApp muhiti uchun adapter |
| API | Vercel Node.js serverless functions, server-side HTTP/JSON va SSE |
| Ma'lumotlar | Supabase PostgreSQL 17, Auth, RLS, SQL RPC, pg_cron |
| Supabase SDK | @supabase/supabase-js 2.49.4 |
| Bot | Cloudflare Worker, Telegram Bot API, webhook va har daqiqalik Cron Trigger |
| AI | Google Gemini streamGenerateContent SSE; OpenAI Responses SSE, store:false |
| Hujjatlar | pdfjs-dist 5.4.624, mammoth 1.13.1, docx 9.5.1 |
| Matematik ifodalar | KaTeX 0.19.1, lokal bundle |
| Test/build | Node.js node:test, npm test, npm run build, GitHub Actions, SQL regression |
| Backup vositasi | Supabase CLI, Docker, age, tar, SHA-256; operator tomonidan boshqariladi |

Dependency versiyalarini almashtirishdan avval package.json va amaldagi lockfile mavjudligini tekshiring. Node versiyasi uchun Vercel project settings va CI ni tekshiring; Node 22 yoki mos LTS runtime tavsiya etiladi, bu amaldagi production versiyasi haqidagi tasdiq emas.

```mermaid
flowchart TD
  W[Website] --> A[Vercel API]
  M[Telegram Mini App] --> A
  T[Telegram Bot API] --> C[Cloudflare Worker]
  C --> A
  A --> S[Supabase Auth and PostgreSQL]
  S --> Q[Private queues and credit ledger]
  A --> G[AI gateway]
  G --> P[Gemini / OpenAI]
  G --> L[Official website retrieval]
  C --> J[Scheduled consumer and alerts]
  J --> A
```

**Muhim:** Supabase ma'lumotlar va autentifikatsiya backendidir, server-side adapter va AI gateway Vercel da joylashadi. Cloudflare Worker’da BOT_PREFS (D1) va BOT_WAKEUP (Queues) bindinglari tekshirildi. Asosiy hisob, navbat va ledger Supabase PostgreSQL’da; D1 bot afzalliklari, Queue esa wakeup transporti uchun. R2, Vectorize yoki alohida Supabase Edge Functions ushbu auditda tasdiqlanmadi.

## 4. Repository navigatsiyasi

| Fayl / katalog | Vazifa |
|---|---|
| index.html, app.js, styles.css, logo.svg | Kirish, ro‘yxatdan o‘tish, onboarding, umumiy brend |
| auth-flow.js, i18n.js | Auth validatsiyasi, preview roziligi, tarjimalar |
| chat-ui.js, chat.css | Muloqot/Ish UI, composer, streaming, markdown, typing, responsive |
| menu-ui.js | Menyu, suhbatlar va servis navigatsiyasi |
| profile-ui.js | Hisob, profil, xavfsizlik, kredit, vazifa va maxfiylik |
| campus-ui.js, campus/jpk.json | O‘quv funksiyalari va JPK savollar banki |
| documents.js | Fayl matnini ajratish va Word eksport |
| workspace-cache.js | Qisqa muddatli mount-scoped read cache; yozuvda invalidation |
| api/auth.js | Auth, profil, recovery, sessiyalar, o‘chirish review |
| api/telegram.js | OIDC start/link/callback/exchange |
| api/bot.js | Worker uchun bog‘langan Telegram hisobini tekshirish |
| api/chat.js | AI, history, profile, credit, queue, ops API actions |
| server/gateway.js | Authenticated generation, owner scope, kredit va budget |
| server/providers.js | Gemini/OpenAI adapterlari, tarif, prompt, SSE |
| server/capacity.js, server/cancellation.js | Capacity admission, retry, cancel |
| server/legal-source-policy.js, server/live-article.js | Rasmiy URL siyosati va jonli modda olish |
| server/session-security.js, server/password-policy.js | Sessiya chegarasi, revocation, parol himoyasi |
| server/telegram-account.js | Bog‘langan Telegram identifikatorini tekshirish |
| server/bot-jobs.js, server/workspace-jobs.js | Durable queue ijrochi |
| server/work-pipeline-runner.js | Hozir schedule qilinmagan Work step ijrochi |
| server/ops-alerts.js, server/telemetry.js | Hodisa/alert va maxfiylikka mos loglar |
| server/deletion-review.js | Hisobni o‘chirish so‘rovi va review |
| bot/worker.js, bot/wrangler.toml | Cloudflare Worker, webhook va cron |
| supabase/schema/, supabase/post-deploy/, supabase/tests/ | SQL migration, maxsus rollout va regression |
| scripts/release-audit.sql | Read-only agregat release auditi |
| scripts/encrypted-db-backup.sh | Operator shifrlangan backup vositasi |
| test/, .github/workflows/ | Node.js va CI |
| package.json, vercel.json, .env.example | Build, deployment va konfiguratsiya namunasi |
| docs/ | Arxitektura, audit, xavfsizlik, handoff va tarix |

Build static fayllarni dist/ ga nusxalaydi, pdf.js/KaTeX/mammoth/docx kutubxonalarini lokal paketlaydi. api/ va server/ static dist/ ichiga kirmasligi shart. Server source va maxfiy environment qiymatlari brauzerga yuborilmaydi.

## 5. Hisob, autentifikatsiya va Telegram

1. Boshlang‘ich ekranda Kirish / Ro‘yxatdan o‘tish. UZ/RU/EN.
2. Username 8–64 ASCII lotin harfi, raqam, underscore, case-insensitive; boshlang‘ich @ normalizatsiya qilinadi. Parol kamida 8 belgi, maksimal 72 UTF-8 bayt.
3. Server Supabase Auth orqali hisob yaratadi; Telegram bog‘lash va ism kiritish majburiy. Onboarding yakunida restricted sessiya yopiladi va foydalanuvchi username/parol bilan kirishga yo‘naltiriladi.
4. Web Telegram OIDC: authorization code + PKCE, imzolangan state cookie, RS256 token verifikatsiyasi. Callback: APP_URL/api/telegram?action=callback. Telegram-only login avval bog‘langan hisob uchun.
5. Mini App: server HMAC bilan signed initData, yosh va qayta ishlatilmagan proof ni tekshiradi. AES-GCM Secure HttpOnly resume cookie va imzolangan yangi Telegram launch asosida qayta kirish. Explicit logout auto-resume ni to‘xtatadi.
6. Sessiya auth.sessions.created_at dan maksimal 24 soat, oldingi not_after/revocation ham amal qiladi. Refresh deadline ni uzaytirmaydi. Browser sessionStorage tab sessiyasida token saqlaydi; service-role kaliti faqat serverda.
7. Login history va bot xavfsizlik xabari; profil > faol sessiyalar, bitta/boshqa sessiyalarni bekor qilish; Telegram orqali yangi tasdiqlangan login asosida 5 daqiqalik bir martalik password recovery.
8. Username read-only; o‘zgartirish alohida auth migration talab qiladi. Telegram unlink/relink, agar kodda tasdiqlanmasa, mavjud deb hisoblanmaydi.
9. Profil > bog‘langan Telegram hisobi: server getChat orqali faqat ownerga tegishli bog‘langan ID/username va tekshiruv vaqtini oladi. Telegram username o‘zgarsa qayta tekshirish mumkin.

## 6. AI gateway, manbalar va javob UX

### Ruxsat etilgan rasmiy manbalar — Owner qarori
- lex.uz — normativ-huquqiy hujjatlarning asosiy manbasi.
- advice.uz — huquqiy tushuntirishlar.
- yurxizmat.uz — yuridik hujjatlar va namunalar.
- gov.uz — vazirlik/idoralarning rasmiy axborot sahifalari.
- Boshqa vazirlik va idora domenlari rasmiy mansubligi tekshirilib, aniq allowlist ga qo‘shiladi. Hozir barcha mustaqil domenlar avtomatik ruxsat etilmagan.

**Mahalliy huquqiy bilim bazasi, qonun matnlari ombori, vector/embedding corpus yoki localStore yaratmaymiz.** Faqat tasdiqlangan sayt va hujjat manzillari konfiguratsiyasi, real so‘rov paytida olingan vaqtinchalik dalillar. Eski legal_sources jadvali legacy; generation undan ma'lumot olmaydi. Jadvalni Owner ruxsatisiz drop qilmang. Campus o‘quv kontenti va foydalanuvchining suhbat tarixi boshqa maqsaddagi ma'lumotlar; ular AI uchun tasdiqlangan qonunchilik korpusi emas.

**2026-12-13 — Owner yangilangan qarori:** Muloqot modelning mavjud bilimlari va ochiq internet huquqiy manbalari asosida hujjat yuklamasdan javob beradi; Ish — hybrid, foydalanuvchi hujjatlari mavjud bo‘lsa ular, bo‘lmasa mustaqil izlanish va shartli hujjat loyihasi. Ochiq manba huquqiy vakolati bilan bir xil emas: amaldagi norma uchun rasmiy birlamchi manba ustuvor, ikkilamchi sharhlar alohida belgilanadi. Hech bir rejim uchun mahalliy qonunchilik korpusi yaratilmaydi.

Birinchi implementatsiya — server/live-legal-search.js: eski beshta kodeks faqat tezkor manzil optimizatsiyasi; yangi qidiruv Lex.uz /uz/search/all?searchtitle= orqali hujjatlarni dinamik topadi va natijadagi haqiqiy hujjat sahifasini qayta o‘qiydi. Hozir 27 ta xavfsiz ommaviy huquqiy mavzu mappingi mavjud, aniq Lex hujjat URL ham qabul qilinadi. Xom savol, shaxsiy faktlar va fayl matni qidiruv tizimiga yuborilmaydi. 14 soniya umumiy timeout, no-store, faqat Lex HTTPS, faqat aynan bir hujjatga xavfsiz redirect, 16 MB hujjat/2 MB search HTML, maksimal 2 dalil, 3500 belgidan katta modda qisman ekanligi belgilanadi. Muqobil/compound/historical modda to‘liq tasdiqlanmaguncha norma sifatida keltirilmaydi. Gateway va Work executor yangi retrievalga ulangan. Model manba topilmasa umumiy tushuntirish beradi va aynan berilgan hujjat/moddani qayta so‘ramaydi. Tashqi providerga faqat xavfsiz ommaviy so‘rov yuborish, hujjatni haqiqatda o‘qish va manba turini belgilash talab qilinadi.

Bu hali universal ochiq internet qidiruvining birinchi bosqichi. Hozirgi Gemini 3.5 Flash-Lite free tier uchun Google Search grounding mavjud emas (Google rasmiy pricing, 2026-12-13: https://ai.google.dev/gemini-api/docs/pricing). Alohida web-search provider/model tanlovi, maxfiylik va billing gate, boshqa ochiq huquqiy bazalar uchun adapterlar, tarixiy/amaldagi tahrir tekshiruvi va claim-to-citation validatsiyasi keyingi ish. Hozir yangi pullik API yoqilmagan va model o‘zgartirilmagan. Sintetik test haqiqiy Lex HTML/Vercel network/provider smoke test o‘rnini bosmaydi; JPK 121-modda va moddasiz mavzu savoli real muhitda tekshirilishi kerak.

Huquqiy xulosa: aniq hujjat, tegishli modda/qism va bevosita URL. Modelning o‘zi to‘qigan link, bosh sahifa, eski javob yoki search snippet dalil emas. Manba bo‘lmasa foydali umumiy tushuntirish berish mumkin, lekin tasdiqlanmagan aniq norma/jazo fakt sifatida aytilmaydi. Har javobda «men litsenziyalangan huquqshunos emasman» va uzun disclaimer takrorlanmaydi; faqat zarur aniq cheklov bir marta aytiladi.

### Muloqot
Vaqtinchalik Gemini 3.5 Flash-Lite free preview (model ID oxirgi tasdiqlangan: gemini-3.5-flash-lite). Faqat umumiy, maxfiy bo‘lmagan huquqiy savollar. Google bepul xizmatlar shartlariga muvofiq so‘rov/javobdan xizmatni yaxshilashda foydalanishi mumkin; maxfiy va shaxsiy ma'lumot kiritilmaydi. Preview oldingi chat tarixini upstream ga yubormaydi; jonli retrievalga faqat ommaviy hujjat URL va nazorat qilingan huquqiy mavzu yuboriladi, case faktlari uzatilmaydi. Ochiq shaxsiy identifikatorlarni server bloklaydi, lekin heuristic to‘liq maxfiylik kafolati emas.

PR #5: Web/Mini App roziligi birinchi savolda, account va browser sessiyasiga bog‘langan; yangi suhbatda takrorlanmaydi; logout/account o‘zgarishida tozalanadi. Storage ishlamasa mount ichidagi xotira ishlatiladi. Cookie/session qayta yaratilsa qayta tasdiq so‘ralishi mumkin. Har so‘rov server-side privacy validation va general_question talabi saqlanadi. Botda /ask orqali alohida general-question tasdig‘i.

Streaming: server SSE, frontend delta, yakunda persisted javob. Pending holatda uchta zumrad typing nuqtasi, stream vaqtida kursor, yakunda oddiy formatlangan matn va nusxalash/ovoz/Word/qayta generatsiya. Reduced-motion qo‘llab-quvvatlanadi.

### Fayl, rasm va Live Voice — yangi implementatsiya

Birinchi bosqich: `server/attachments.js` xavfsiz private Storage uchun validatsiya va xizmat helperlari; `server/multimodal-input.js` tasdiqlangan model uchun rasm payload builder. Testlar mavjud, production imkoniyati hali yoqilmagan. Bepul Gemini preview ga fayl/rasm uzatilmaydi. 5 MiB pilot limiti, signed upload va cleanup gate, AI kredit rezervi, manifest, UI va Live Voice keyingi implementatsiya: [attachments-voice.md](docs/attachments-voice.md). Local Store yaratilmaydi.

### Ish
OpenAI Responses adapteri, maxsus rejim, fayl va multi-step ledger kodda mavjud. Production Work va pipeline flaglari FALSE; hozir scheduler/public create UI ulanmagan. Ishni test uchun shunchaki yoqmang. Maxfiy huquqiy ma'lumotlar bepul Gemini orqali ishlanmaydi.

Work run: maksimal 8 tartibli step (outline, research, draft, review, finalize); har bir step UUID, lease va checkpoint. Bir run/account, 16 global active cap; bitta running step/run. 044 kontrakti: Owner/user tasdiqlagan umumiy kredit limiti, step rezervi, atomic settlement/checkpoint, faqat boshlang‘ich savol va yakuniy javob chat history ga yoziladi. Ijrochi ikki DB flag va WORK_PIPELINE_EXECUTOR_ENABLED=true talab qiladi. Bekor qilish, noaniq lease/usage, qayta ijro va reconciliation qoidalari [work-pipeline.md](docs/work-pipeline.md) da. To‘liq multi-hour Work va real research hali tayyor emas.

## 7. Kredit, narx va limitlar

| Qoida | Tasdiqlangan loyihaviy qiymat / amaldagi farq |
|---|---|
| Kredit | 1 kredit = 1 so‘m; tarif hisoblangan haqiqiy token xarajatining 4x modeli |
| Free | Haftasiga 2 000 kredit, Toshkent vaqti dushanba 00:00; davrga o‘tmaydi |
| Pro | 49 000 so‘m / 30 kun; 70 000 kredit; haftalik grant alohida |
| Preview | Muvaffaqiyatli Muloqot javobi va berilgan Live Voice ulanish ruxsati 2 kredit. Gemini bepul provider rejimida qoladi. |
| Fayllar | Free 3 ta / 5 MB, Pro 10 ta / 50 MB; 50 MB umumiy cap, 90 000 ajratilgan belgi; faqat Ish |
| Joriy concurrency | Bitta outstanding AI vazifa/account, cross-channel; Pro 5 parallel maqsadi hali joriy emas |

Kredit lotlari boshlanish/expiry vaqtiga qarab ishlaydi, free-first, oldindan rezerv va provider usage asosida yakuniy settlement/refund. Cache token narxi, model, tarif va FX snapshot saqlanadi. Xarajat rezervdan oshsa flaglanadi; noma'lum usage ni taxmin qilib haq olmang. Retry alohida permit oladi. Global daily/monthly paid budget oxirgi auditda 0 USD; provider-side cap ham talab qilinadi. Bu provider invoice kafolati emas. To‘lov/checkout, avtomatik renewal va haqiqiy subscription purchase hali yo‘q; tasdiqlanmagan to‘lov uchun grant bermang.

Gemini nominal quota oxirgi tasdiqlangan: 15 RPM, 250 000 input TPM, 500 RPD; 80% headroom (12 RPM, 200 000 TPM, 400 rolling-day attempts), 8 active/32 waiting konfiguratsiyasi. Joriy account quota, model va tarifni yoqishdan avval provider dashboard dan tekshiring. 25 soniya admission wait, 110 soniya generation timeout, Vercel api/chat.js maxDuration 180 soniya. Faqat response event kelmagan explicit retryable 429 uchun bounded retry; noaniq ijro va 5xx avtomatik qayta yuborilmaydi. Model fallback yo‘q.

## 8. Navbatlar, Bot va monitoring

Cloudflare Worker Telegram webhookni tekshiradi va server API ga gateway secret bilan murojaat qiladi. Worker cron har daqiqada bot/workspace consumer va ops alert drain ni mustaqil chaqiradi. Supabase pg_cron sweep/reconciliation/ops scan taxminan har 5 daqiqada, schema va cron history ni tekshirish kerak.

- Bot oddiy queue oxirgi hujjatlashtirilgan rolloutda yoqilgan: 32 pending/running, 2 running, 10 daqiqalik deadline, 4 daqiqalik lease. Stable job UUID = AI request ID. Telegram update dedupe. Heartbeat 3 daqiqadan eski bo‘lsa yangi job rad etiladi.
- Web/Mini App global durable queue o‘chirilgan, administrator canary alohida. 16 outstanding global, 1 running, 10 daqiqalik deadline, 4 daqiqalik lease. Owner device canary acceptance keyinga qoldirilgan.
- Stop intent durable flag orqali, queued payload cleanup va running request cooperative cancellation. Provider stopdan oldin sarf qilishi mumkin.
- Unknown delivery yoki settlement ni blind replay qilmang. Telegram exactly-once delivery kafolati yo‘q; history, request va ledger orqali tekshiring.
- Bot buyruqlari: /start, /menu, /new, /balance, /ask, /jobs, /stop, /logins; admin /opscheck va shartli /askqueue. Servislar Mini App link orqali.
- Ops incident/outbox faqat agregat kategoriya, son va vaqt. OPS_ADMIN_CHAT_ID konfiguratsiyasi, /opscheck ishlagani avval tasdiqlangan; real avtomatik incident alert yetkazilishi hali acceptance gate.
- Telemetry action/status/duration/allowlisted error codes, prompt, token, foydalanuvchi identifikatori, IP yoki raw secret emas.

## 9. UI va hujjatlar

Brend: asosiy zumrad #00865F, to‘q #005C40, yumshoq #F0FAF5, matn #101114, muted #606878. Minimalistik mobil-first dizayn, light/dark/system, UZ/RU/EN, SVG logo/icons, system font fallback, safe areas va reduced motion. Auth ekranlari pastki qulay zonani saqlaydi; chat workspace safe viewport to‘liq ishlatadi. Header: menyu, Muloqot | Ish, profil.

Suhbatlar: qidirish, nomlash, pin/unpin, archive/restore, soft delete, owner scope. Archived read-only, deleted oddiy API orqali ko‘rinmaydi. Initial latest 200, older 50/page, incremental sync. Profile: ism, username, Telegram, Free/Pro, kredit lotlari va ledger, usage, parol, xavfsizlik, til/mavzu, privacy, AI jobs.

Fayllar (Work UI): text-based PDF, DOCX, TXT, MD, CSV, JSON; browser-local text extraction, foydalanuvchi yuborganda matn providerga yuboriladi va chat history da qolishi mumkin. Original binary fayllar saqlanmaydi. OCR, skan JPG/PNG tahlili, legacy DOC, to‘liq PDF yaratish va Live Voice joriy emas. Word eksport — formatlangan matnli draft; browser speech input/read aloud imkoniyati qurilmaga bog‘liq. Work production disabled bo‘lgani uchun bu funksiyalarni faol xizmat deb reklama qilmang.


### Design Update 01 — Winter Edition (2026-12-13)

Owner tasdiqlagan UI: mavjud qor effekti va original logo saqlanadi; Muloqot | Ish teng 50/50 segment va silliq siljiydigan fon; yon menyu panel-left-open, qo‘shimcha imkoniyat paperclip, ovoz audio-lines, yuborish arrow-up, profil ism bosh harflaridan yumaloq zumrad avatar. Asosiy login bloki (logo, shior va ikkala tugma) responsiv pastroqqa tushirilgan, til boshqaruvi va auth pastki xavfsiz zonasi saqlangan.

Profil: ixcham kredit balansi, haqiqiy weekly lot granted/remaining qiymatlari mavjud bo‘lgandagina progress; batafsil hamyon, tarix va AI sarfi alohida sahifada. Hisob, Xizmatlar, Sozlamalar guruhlari; Telegram identifikatori, login usullari, recovery va sessiyalar Xavfsizlik va kirish bo‘limida, tariflar obuna bo‘limidan ochiladi. Auth funksiyalari, kredit hisoblash va ruxsatlar o‘zgarmagan.

Yuklanish: SVG qorbola va qishki personaj, lokal UZ/RU/EN mavsumiy iboralar (jonli ob-havo da'vosi yo‘q), uch nuqta, skeleton, reduced motion. Animatsiyalar haqiqiy loading holatiga bog‘langan, sun'iy kutish yo‘q. Backend, DB, Worker, provider va rejim flaglari o‘zgartirilmagan. CI va real iPhone / Telegram Mini App vizual sinovi alohida tasdiqlanadi. Vercel limit holati qayta tekshirilmasdan production yangilangan deb hisoblanmasin.

### Design Update 01.1 — Work va qo‘shimcha imkoniyatlar

Owner: Ish rejimi tayyor bo‘lmaganda «Tez orada ko‘rishamiz!» va animatsiyali ishchi chumoli. Original mode availability server status orqali aniqlanadi; ish rejimini yoqmaydi. Paperclip paneli endi composer ustida 8px oralig‘ida ochiladi; native dialog accessibility, Escape va tashqariga bosib yopish saqlanadi. Composer, viewport va keyboard o‘zgarishlarida anchor qayta hisoblanadi; listener/observer yopilganda tozalanadi. Fayl tanlash/ajratish va hujjat prompti o‘z funksiyalari bilan saqlangan. Ish rejimi mavjud emasligini panel ochiq aytadi. Administrator / enabled workspace navbati server ruxsati bilan panelning oxirida ko‘rinadi, tekshiruv holati alohida; yangi ruxsat berilmagan. Real binary upload va Live Voice keyingi scope, mavjud browser speech input saqlangan. Real iOS/Mini App panel geometriyasi va native keyboard acceptance hali zarur.

### Design Update 01.2 — Birlashtirilgan composer

Owner 3-variantni tanladi: qo‘shimcha imkoniyatlar yozish maydonining o‘zida yuqoriga kengayadi, minimal yarim shaffof fon, alohida modal/backdrop yo‘q. Paperclip X ga o‘zgaradi; tashqariga bosish, Escape, rejim/sahifa almashishi va busy holati panelni yopadi. Avvalgi 01.1 anchor dialog geometriyasi bekor qilingan. Fayl biriktirish va hujjat yaratish avvalgi Work gate hamda handlerlarini saqlaydi; Rasm biriktirish — hozircha aniq «Tez orada» belgilangan UI elementi, bosilganda tushuntirish, upload/AI image tahlili yo‘q. Navbat faqat server tasdiqlagan capability bilan ko‘rsatiladi; boot paytida oldindan tekshiriladi, 30 soniyalik mount-scoped cache, server enqueue validation o‘zgarmagan. UZ/RU/EN, reduced motion, mavjud keyboard/safe-area layout saqlangan. Real binary upload, OCR, multimodal AI va Live Voice keyingi scope. Device acceptance va production SHA alohida tekshiriladi.

## 10. Lokal ishga tushirish

Production bazasida eksperiment qilmang. Ishonchli terminal, Git, Node.js mos LTS, npm, Vercel CLI; bot uchun Wrangler; SQL uchun Supabase CLI/Docker kerak bo‘lishi mumkin. CLI versiyasini va --help ni avval tekshiring. Test uchun alohida Supabase va Telegram muhitini ishlating; real provider billing yoki Telegram delivery tasodifan yoqilmasin.

```sh
git clone https://github.com/diyorbeknematov28042007-dotcom/hikmaweb-yuristimweb-08.12.2026.git
cd hikmaweb-yuristimweb-08.12.2026
npm install
npm test
npm run build
```

Build dist/ hosil qiladi. Faqat static server orqali HTML ko‘rinishi ochilishi mumkin, ammo auth/chat API ishlashi uchun Vercel serverless runtime kerak.

```sh
# Vercel CLI o‘rnatilgan, lokal/test loyiha tanlangan bo‘lsa:
cp .env.example .env.local
# .env.local ni lokal test qiymatlari bilan to‘ldiring; commit qilmang.
vercel dev
```

npm run dev script mavjud emas. Vercel dev loyiha linkini so‘rasa ishlab turgan production environmentni emas, ruxsat etilgan test muhitini tanlang. Static build testlari real login/provider/webhook testi emas.

## 11. Environment konfiguratsiyasi

Qiymatlarni README, chat, screenshot, git yoki public logga joylamang. .env.example — faqat nom/placeholder. Vercel project settings > Environment Variables va Cloudflare encrypted secrets orqali boshqaring.

| Vercel server env | Vazifasi |
|---|---|
| SUPABASE_URL | Supabase project API URL |
| SUPABASE_ANON_KEY | Supabase anon key |
| SUPABASE_SERVICE_ROLE_KEY | Privileged server access; brauzerga qat'iyan yuborilmaydi |
| APP_URL | Vercel HTTPS origin, trailing path yo‘q |
| TELEGRAM_BOT_TOKEN | Telegram Bot API |
| TELEGRAM_BOT_USERNAME | Bot nomi konfiguratsiyasi |
| TELEGRAM_WEBHOOK_SECRET | Telegram webhook / bot lookup secret |
| TELEGRAM_OIDC_CLIENT_ID | Telegram Login Widget OIDC client |
| TELEGRAM_OIDC_CLIENT_SECRET | OIDC server secret |
| GEMINI_API_KEY | Muloqot provider |
| OPENAI_API_KEY | Ish provider; mavjud bo‘lishi Work yoqilganini anglatmaydi |
| BOT_GATEWAY_SECRET | Worker-to-AI gateway, webhook secretdan mustaqil |
| TELEGRAM_WELCOME_STICKER | Ixtiyoriy sticker file_id |
| OPS_ADMIN_CHAT_ID | Tasdiqlangan private admin chat destination |
| WORK_PIPELINE_EXECUTOR_ENABLED | Default o‘chiq; faqat release gate dan keyin true |

Oxirgi ikkita runtime sozlamasi kodda mavjud, .env.example da ko‘rinmasa alohida tekshiring; qiymatlarni avtomatik yaratish yoki almashtirish mumkin emas.

Cloudflare Worker: APP_URL (vars), TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, BOT_GATEWAY_SECRET (encrypted secrets); TELEGRAM_WELCOME_STICKER ixtiyoriy. Worker ga Supabase service role yoki AI API key kerak emas. Telegram token/secret rotation ikki xizmat va webhookni birgalikda muvofiqlashtirishni talab qiladi.

## 12. Deployment — mavjud loyiha va yangi muhit

### Mavjud production
- Repository: main, Vercel project yuristimweb; framework Other (null), root repository root.
- vercel.json: npm install, npm run build, dist; api/chat.js 180s; security headers.
- Supabase: Yuristimweb. Project ref: okyacdxtzhlxhldgfbez (identifikator, credential emas).
- Cloudflare Worker: hikmaweb-yuristimweb-08-12-2026; bot/wrangler.toml, cron har daqiqa.
- Oldingi V3 staging repository yoki bot tokenini avtomatik qayta ishlatmang.

**Yangilash:** main CI SUCCESS ni tekshirish → Vercel da aynan latest approved commit uchun production deployment bor-yo‘qligini tekshirish → quota mavjud bo‘lsa bir marta Git-based production deploy → READY, SHA, domain alias, build/runtime errors → device smoke test. Eski deployment ID ni redeploy qilishda u eski SHA ni qurishi mumkin. Environment values yoki flaglar o‘zgartirilmasin. Documentation-only commit uchun qo‘lda production deploy shart emas. Vercel quota cheklovini ko‘p commit/preview bilan tez tugatmaslik uchun bog‘liq vazifalarni bitta tekshirilgan paketga birlashtiring.

### Yangi izolyatsiyalangan muhitni sozlash
1. Yangi test Supabase project; email/password yoqilgan, public self-signup/anonymous disabled. Server admin registration. SQL migratsiyalar tartibini oldin audit qiling, kerakli Auth/roles/extension prerequisite ni tekshiring. Productionda mavjud 001–044 ni qayta ishlatmang. 039/040 maxsus post-deploy migration sifatida allaqachon qo‘llangan.
2. BotFather da yangi test bot, Login Widget OIDC/RS256, client ID/secret; ruxsat etilgan test origin va aniq callback. Mini App URL = test APP_URL.
3. Vercel test loyiha Git import, root Other, environment variables; API Telegram va Worker uchun auth-devwall siz reachable bo‘lishi kerak, lekin user API o‘z authini saqlaydi.
4. Worker ni mos test konfiguratsiya va nom bilan deploy. Production wrangler.toml ni tasodifan test uchun publish qilmang. Kerakli secrets trusted terminal orqali kiriting.
5. Telegram webhook ni xavfsiz terminalda ro‘yxatdan o‘tkazing; faqat to‘g‘ri Worker URL va mos secret. Tokenni shell log/history yoki chatga oshkor qilmang.

```sh
# Faqat tasdiqlangan muhit va terminalda, o‘z env qiymatlaringiz bilan:
curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${WORKER_URL}" \
  --data-urlencode "secret_token=${TELEGRAM_WEBHOOK_SECRET}"
curl -fsS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo"
```

Production deploy va migratsiya tartibi: [stage05-deployment-handoff.md](docs/stage05-deployment-handoff.md). U tarixiy bosqichlarni ham o‘z ichiga oladi; 039/040 allaqachon bajarilgan, qayta pending deb hisoblamang.

## 13. Database, xavfsizlik va maxfiylik

- Supabase Auth + public.profiles; owner scope barcha server actions/RPC larda. Service-role privileged, RLS deny by default, direct anon/authenticated writes va stage-prefixed public execute grants yo‘q (oxirgi audit: 32 public table, RLS 32/32; yangi o‘zgarishda qayta tekshirish kerak).
- Migrationlar 001–015 auth, workspace, ledger, capacity, menu/campus, profile; 016–024 session, cache/bootstrap, recovery/revocation, pagination, cron, budget/ops; 025–040 bot/workspace queue, canary, alerts, erasure review, cross-channel va terminal reconciliation; 041–044 Work checkpoint, deletion inventory, cross-channel, paid step contract.
- Advisory lock per owner, stable UUID, transaction reservation/settlement, strict durable worker identity; ikki marta kredit yechish va cross-channel overlap ga qarshi himoya.
- HSTS, nosniff, no-referrer, Permissions-Policy; CSP Report-Only, hali enforce qilinmagan.
- Parol obvious denylist va rate limit. Supabase comprehensive leaked-password protection oxirgi auditda disabled; uni yopilgan masala deb hisoblamang.
- Maxfiy kalit rotatsiyasi, haqiqiy penetration test, real yuklama, external alert acceptance hali release gate.
- Hisobni butunlay o‘chirish yoqilmagan. Owner tasdiqlagan review request/withdrawal, inventory, active-work guard mavjud; doimiy purge, retention policy, approved processor va backup scope alohida hal qilinadi. [account-erasure-release-gate.md](docs/account-erasure-release-gate.md).

## 14. Backup, restore va recovery

Supabase organization oxirgi tekshiruvda Free. Managed daily restore point bor deb taxmin qilmang. Operator helper scripts/encrypted-db-backup.sh; encrypted off-site destination va alohida restore target Owner tomonidan tanlanishi lozim. Backup va restore ishlarini real production ma'lumotlarida Owner ruxsatisiz bajarmang.

Kerakli private env: YURISTIM_DB_URL, YURISTIM_BACKUP_DIR, YURISTIM_BACKUP_WORKDIR, YURISTIM_AGE_RECIPIENT, YURISTIM_ENCRYPTED_WORKDIR_CONFIRMED=yes. age private key backup archive bilan birga saqlanmaydi. Git repository tashqarisida encrypted working directory va output. Roles/schema/data alohida logical dump, age archive va SHA-256 checksum. Bir xil point-in-time snapshot kafolatlanmaydi; zarur bo‘lsa writes quiesce. Auth/Storage/migration history/third-party konfiguratsiyasi alohida scope.

Synthetic CI PostgreSQL 17 age encryption/checksum/decryption/restore test muvaffaqiyatli; real production backup yoki to‘liq Supabase restore bajarilmagan. Production ustiga restore qilmang, isolated target da outbound bot/provider/cron side effectlarni o‘chiring. RPO/RTO faqat o‘lchovdan keyin yoziladi. [backup-recovery.md](docs/backup-recovery.md).

## 15. Sinov va release checklist

```sh
npm test
npm run build
```

GitHub Actions syntax check, Node regression test, static build va ayrim isolated PostgreSQL sinovlari. SQL testlar supabase/tests/ da. Real production migration oldidan izolyatsiyalangan test, backup va rollback rejasi. scripts/release-audit.sql read-only agregat natijalar qaytaradi; maxfiy ma'lumotlarni chiqarish kerak emas. Live Supabase/MCP orqali schema, RLS, flags, cron va advisor holatini qayta tekshiring.

- [ ] GitHub main oxirgi ilova SHA CI SUCCESS; production aynan shu SHA.
- [ ] Website va Telegram Mini App login/register/resume/logout, duplicate username va linking, recovery, session revocation.
- [ ] Mini App: yangi popup bir marta, ikkinchi savolda chiqmaydi, yangi hisobda qayta so‘raydi; typing/stream/cancel/error, light/dark va iOS keyboard.
- [ ] JK 97-modda kabi non-confidential general query: live official document fetch, exact source link, no fabricated rule; real provider response.
- [ ] Bot /ask, /jobs, /stop va /opscheck; admin alert delivery, fresh worker heartbeat.
- [ ] Web/Mini App administrator canary acceptance (Owner defer qilgan), oddiy queue hali yopiq.
- [ ] Kredit refund, unknown usage, session expiry/cancel, cross-channel guard.
- [ ] Production encrypted backup + isolated complete restore.
- [ ] Owner retention, financial data va account deletion workflow approval.
- [ ] Secret rotation, leaked-password protection, CSP/device acceptance.
- [ ] Paid model/tariffs, FX, provider-side cap va privacy approval; Work billing/scheduler/creation UI; end-to-end.
- [ ] Real representative concurrency/load test; final security/release audit.

Sintetik testlar: 24 parallel create, 32 parallel claim PostgreSQL CI; 34 account queue saturation fixture; encrypted synthetic restore. Bular 1 000 real user throughput, latency SLA yoki production acceptance ni isbotlamaydi. [stage05-closure-evidence.md](docs/stage05-closure-evidence.md).

## 16. Keyingi ishlar — faqat Owner davom etishni so‘raganda

1. Production’dagi aniq commitni qayd eting. Jismoniy iPhone’da Safari va Telegram Mini App orqali kirish, rasm, ovoz va manbaga havolali javobni sinang. Botda `/start`, `/jobs`, `/stop` va javob yetkazilishini tasdiqlang.
2. To‘liq rasmiy saytlar bo‘yicha live search adapteri, domen/redirect allowlist, haqiqiy matn/amaldagi tahrir va aniq claim/citation validation. No local corpus, no sensitive query leak.
3. Work run create + explicit credit ceiling atomic contract, owner-scoped status/cancel UI, trusted scheduler, interrupted paid accounting recovery; default disabled. Approved paid privacy, pricing, provider budget va real testdan keyin.
4. Real encrypted backup/restore, approved deletion/retention processor, coordinated key rotation va leaked-password protection.
5. Real Web/Mini App/Bot, monitoring/alert, concurrency/load va security audit. Stage 05 faqat real evidence bilan yopiladi.
6. Keyingi funksional bosqichlar: Yurist topish, Yuridik izlanish, Interaktiv xizmatlar, Campus content; Owner tasdiqlagan scope bo‘yicha. Eski konsepsiya rejalarini avtomatik ishlab chiqilgan deb hisoblamang.

## 17. Yangi chat yoki dasturchi uchun ish qoidasi

- Avval README, eng yangi main commit, work-pipeline va closure-evidence hujjatlarini o‘qing. Eski chatning to‘liq konteksti bo‘lmasa taxmin qilmang.
- Live GitHub/Vercel/Supabase/Cloudflare holatini kerakli read-only vosita bilan tekshiring; eski READY yoki flag holatini hozirgi fakt sifatida takrorlamang.
- Owner so‘ragan vazifa scope ida ishlang. Material arxitektura/billing/security/retention qarori uchun explicit Owner tasdig‘i. Ruxsatsiz real pul sarflamang, secretlarni almashtirmang, ma'lumot o‘chirmang.
- Faqat yangi testdan o‘tgan kodni main ga birlashtiring; oldingi regression xatolarini yashirmang. CI failure bo‘lsa logdan aniq sababni toping, tuzating, qayta tekshiring.
- Kichik o‘zgarishlarni umumlashtiring. GitHub deploymentlar va Vercel quota ni hisobga oling. Branch va PR lar kod sinovi uchun, README-only ishda keraksiz deploy yo‘q.
- Har yakunlangan ish uchun commit, CI run, migration/deploy holati, real acceptance, qolgan blocker va keyingi qadamni hujjatga qo‘shing. «Yozildi», «sinovdan o‘tdi», «deploy bo‘ldi», «real ishladi» — to‘rtta alohida holat.
- Productionni tekshirmay «100% tayyor» demang. Raqamli completion percentage rasmiy hisob emas.
- Owner ishlashni vaqtincha to‘xtatsa, yashirin schedule yoki davomiy o‘zgartirish boshlamang.

## 18. Qo‘shimcha hujjatlar

- [Stage 01–05 tarixiy README arxivi](docs/stage01-05-history.md)
- [Stage 05 closure evidence](docs/stage05-closure-evidence.md)
- [Work pipeline va 05.22 Owner manba siyosati](docs/work-pipeline.md)
- [Deployment handoff](docs/stage05-deployment-handoff.md)
- [Backup/recovery](docs/backup-recovery.md)
- [Deferred device acceptance](docs/pending-acceptance.md)
- [Account erasure release gate](docs/account-erasure-release-gate.md)

**Yuristim — bitta hisob, uchta platforma, ishonchli rasmiy manbalar.**


### Muloqot va Live Voice kredit hisobi

Ikkala oqim mavjud hamyondan foydalanadi. Veb va Mini App’da yuqori chegara ma’lumot sifatida ko‘rsatiladi. Kredit hisobi yuborish yoki ovozni boshlash amalidan keyin serverda boshlanadi. Server band qilingan summaning ishlatilmagan qismini qaytaradi. Formula tasdiqlangan provayder narxi, USD/UZS kursi va mavjud ×4 koeffitsiyentiga asoslanadi.

- Bepul Gemini rejimida Muloqot 2 kredit band qiladi va yakunlangan javob uchun yechadi. Live Voice serveri ulanish ruxsatini saqlash bilan bir tranzaksiyada 2 kredit hisoblaydi. Google ruxsat bermasa kredit yechilmaydi. Keyinchalik token bo‘yicha hisob yoqilsa, muvaffaqiyatli xizmat uchun 2 kredit minimum qo‘llanadi.
- Muloqotning token bo‘yicha pullik hisobi uchun `CHAT_CREDIT_BILLING_ENABLED`, `GEMINI_PAID_PROJECT_VERIFIED` va alohida `GEMINI_PAID_API_KEY` talab qilinadi. `ai_modes` dagi `chat` narxlari va global USD budjeti tasdiqlangandan keyin `free_preview` o‘chiriladi. Server shu rejimda matn va biriktirma tokenlarini hisoblab, mavjud kredit rezervi va settlement funksiyalaridan foydalanadi. Telegram bot va navbatdagi Muloqot so‘rovlari ham shu hamyon orqali serverda hisoblanadi.
- Live Voice uchun `20261214202641_live_voice_credits.sql` migratsiyasini avval sinov bazasiga qo‘llang. Narx qatori o‘chiq holatda yaratiladi. Voice krediti faol bo‘lganda Cloudflare Worker audio oqimini Google’ga uzatadi va faqat Google qaytargan to‘liq turn sarfini hisobga oladi. Audio yoki transkripsiya bazaga yozilmaydi. Tasdiqlanmagan sarf uchun kredit yechilmaydi. Uzilgan sessiya rezervi rejalashtirilgan vazifa orqali yakunlanadi.
- `LIVE_VOICE_RELAY_URL` aniq Worker domeni va `/live/` yo‘li bilan beriladi. `LIVE_VOICE_RELAY_SECRET` ikkala serverda bir xil bo‘ladi. Worker’da alohida `GEMINI_PAID_LIVE_API_KEY` va `GEMINI_PAID_LIVE_PROJECT_VERIFIED` kerak. Sinov frontendi boshqa domen bo‘lsa, aniq `LIVE_VOICE_CLIENT_ORIGIN` belgilanadi. CSP majburiy qo‘llansa, `connect-src` ga aynan shu Worker domeni qo‘shiladi.
- Live tarifini yoqishdan oldin tanlangan model uchun matn, audio, cache va chiqish narxlarini tasdiqlang. Izolyatsiyalangan hisobda Google qaytargan modality tokenlari to‘liq ekanini, har turn uchun bir marta qayd etilishini va provider hisobi bilan mosligini tekshiring. Provider sarfini sessiya chegarasi va loyiha budjeti bilan sinang. `LIVE_VOICE_METERED_ENABLED` o‘chirilsa, mavjud bepul pilot yo‘li ishlatiladi va qolgan rezervlar yakunlanadi.
