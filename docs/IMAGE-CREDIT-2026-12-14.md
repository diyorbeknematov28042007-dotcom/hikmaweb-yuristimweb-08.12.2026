# Rasm yuklash va kredit tekshiruvi — 14.12.2026

Bu qo‘shimcha tekshiruv rasm hali bloklanayotgani va Muloqot/Live Voice kredit yechmagani haqidagi Owner xabaridan keyin bajarildi. Bu hujjat kod va sinov dalillarini qayd etadi; deployment holatini tasdiqlamaydi.

## Topilgan sabablar

- 4032×3024 telefon rasmi sifatida yaratilgan PNG taxminan 12 MB bo‘ldi. Eski kod uni JPEGga siqishdan oldin umumiy 5 MB fayl chegarasi bilan rad etdi. Xato brauzerda qayta chiqarildi.
- Eski rasm tanlash va tayyorlash yo‘li HEIC/HEIFni qabul qilmas edi. iPhone Photos bu formatdan foydalanishi mumkin.
- Serverdagi rasm konteksti yo‘riqnomasi faqat Work biriktirmalarini hisoblar edi. Muloqot rasmi yuborilganda ham avvalgi rasm mavjud emasligi haqidagi yo‘riqnoma qo‘shilardi. Joriy rasmlar alohida hisoblanadigan qilib tuzatildi. Bu Owner ko‘rgan rad javobining aynan sababi ekanligi hali tasdiqlanmagan.

## Yangi ishlash tartibi

| Chegara | Amaldagi qiymat |
| --- | --- |
| Rasmning qurilmada tayyorlanadigan asl nusxasi | 20 MiB gacha |
| Dekodlangan rasm | 16 megapikselgacha |
| Serverga yuboriladigan JPEG | 600 KiB gacha, uzun tomoni 1280 pikselgacha |
| Oddiy hujjatning asl nusxasi | 5 MiB, o‘zgarmagan |
| Muloqot biriktirmalari | Jami 3 qism, o‘zgarmagan |

JPG/PNG/WebP/HEIC/HEIF mahalliy tayyorlanadi. Safari avval o‘z dekoderidan foydalanadi; HEICni tabiiy ocholmaydigan brauzer faqat shu domendan kechiktirib yuklanadigan `heic-to` CSP variantini ishlatadi. Tashqi konvertatsiya xizmati ishlatilmaydi. Serverga asl HEIC va EXIF o‘rniga canvasdan qayta kodlangan JPEG yuboriladi.

Hajm, piksel, format, dekodlash va siqish xatolari foydalanuvchiga farqli xabar beradi. Yangi diagnostika faqat oldindan ruxsat etilgan texnik qiymatlarni yozadi: xato kodi, bosqich, format, hajm sinfi va web/mini. Fayl nomi, fayl tarkibi, foydalanuvchi IDsi va xom exception yozilmaydi. Diagnostika avtorizatsiya va 10/minut cheklovidan o‘tadi.

## Nega kredit olinmagan?

Production bazasi o‘qib tekshirildi: `chat` rejimi Gemini bilan yoqilgan, `free_preview=true`; input/output/cached narxlari va USD/UZS kursi kiritilmagan. Amaldagi `calculateCost` bu bepul rejim uchun aniq 0 USD va 0 kredit qaytaradi. Tekshirilgan yakunlangan so‘rovlarda ham 0 kredit qayd etilgan.

Live Voice bepul pilot sifatida alohida sessiya yo‘lidan foydalanadi. U token va sessiya holatini hisobga oladi, ammo kredit ledgeriga ulanmagan. Shu sabab uzoqroq yoki bir nechta suhbatdan keyin ham kredit kamaymaydi. Interfeysdagi ma’lumot va ovoz roziligi matniga hozirgi 0 kredit holati qo‘shildi.

Tariflar, `free_preview`, provayder billing sozlamalari, balanslar va eski so‘rovlar o‘zgartirilmadi. Pullik Ish rejimi o‘chiqligicha qoladi. Pullik hisoblash uchun tasdiqlangan narxlar va, Live Voice uchun, server ishonadigan usage/billing oqimi kerak; mijoz yuborgan davomiylik asosida qarz yozilmadi.

## Sinov dalillari va chegaralari

- Root testlar: 185/185.
- Production build: muvaffaqiyatli.
- Brauzer integratsiyasi: haqiqiy PDF.js, Mammoth, canvas; telefon o‘lchamidagi JPEG/PNG/WebP va haqiqiy HEIC tanlash → tayyorlash → rozilik → yuborish → server JPEG validatsiyasi o‘tdi. PNG 5 MiBdan katta. HEIC fixture sun’iy 320×240 rangli tasvir, shaxsiy rasm emas.
- Shu brauzer sinovida CSP majburiy, `unsafe-eval` ruxsati berilmagan. Mikrofon/worklet/playback/mute/cleanup sinovi ham o‘tdi.
- Brauzer API javoblari va ovoz WebSocketi mock. Ushbu qo‘shimcha tekshiruvda yangi haqiqiy AI provayder so‘rovi yoki jismoniy iPhone/Mini App sinovi bajarilgani da’vo qilinmaydi.
- `npm audit`: 0 ma’lum zaiflik.

`heic-to@1.6.7` aniq versiya bilan mahkamlangan. CSP build va uning o‘zgartirilmagan LGPL-3.0 LICENSE fayli buildda `dist/vendor`ga ko‘chiriladi; loyiha manbasi ochiq. [Kutubxona va manba kodi](https://github.com/hoppergee/heic-to), [Safari 17 HEIC qo‘llovi](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/).

Owner telefonida qolayotgan blokning aniq matni/bosqichi hali olinmagan. Qayta chiqarilgan xatolar tuzatildi; boshqa shartlar, masalan joriy provayder limiti yoki maxfiy materialga oid cheklov, alohida sabab bo‘lishi mumkin.
