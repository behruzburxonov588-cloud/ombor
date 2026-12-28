# Ombor Pro: bosh reja

Boshlangan kun: 2026-12-26. Branch: `toliq-versiya`.
Boshlang'ich holat nusxasi: `Ombor-Pro-2026-12-26.zip` (o'zgartirilmaydi).

Belgilar: `[ ]` boshlanmagan, `[~]` qilinmoqda, `[x]` tayyor. "Sinov" ustuni faqat sinov haqiqatan o'tkazilgandan keyin to'ldiriladi.

## Qoidalar

- Ishlayotgan sayt va eski bazaga tegilmaydi. Baza kodi faqat `supabase/v3.sql` va undan yig'iladigan `yangi-baza.sql` ichida o'zgaradi.
- Pul tarixi hech qachon jimgina o'chirilmaydi: bekor qilish alohida yozuv bo'lib qoladi.
- Printer chiqarmagan narsa "chiqdi" deb ko'rsatilmaydi.

## P0: pul va ma'lumot to'g'riligi

| # | Muammo | Fayllar | Yechim | Qabul sharti | Holat | Sinov |
|---|---|---|---|---|---|---|
| 0.1 | Kirim yarim yo'lda xato bersa, bir qism tovar qo'shilib qoladi (namuna rejimi) | `api-local.ts` | Hamma yozuvchi amal "hammasi yoki hech biri" | Xatodan keyin qoldiq o'zgarmaydi | [x] | t12: xatoli kirimdan keyin hech narsa o'zgarmadi |
| 0.2 | Kilo hisobida mayda kasr xatosi yig'iladi | `api-local.ts` | Har amaldan keyin 3 xonagacha yaxlitlash | 0,1 + 0,2 = 0,3 | [x] | t11 va baza (td): 0,3 |
| 0.3 | Kirimni bekor qilish yoki kamaytirish qoldiqni manfiy qiladi | `api-local.ts`, `v3.sql` | Sotilgan tovar bo'lsa, tushunarli xabar bilan to'xtaydi | Qoldiq 0 dan past tushmaydi | [x] | baza (ta, td): rad etildi, qoldiq joyida |
| 0.4 | Kirimda manfiy son o'tadi, 0 esa 1 bo'lib qoladi; to'langan pul jamidan oshishi mumkin | `Receive.tsx`, ikkala API, `v3.sql` | Tekshirish formada ham, bazada ham | Noto'g'ri son saqlanmaydi | [x] | t11 va baza (td) |
| 0.5 | Internet uzilib qayta bosilsa, kirim, xarajat va chiqim ikki marta yoziladi | ikkala API, `v3.sql`, `Receive.tsx`, `Office.tsx`, `Stock.tsx` | Har amalga takrorlanmas raqam | Qayta yuborish bitta yozuv qoldiradi | [x] | baza (td): takror yuborilgani bitta. Haqiqiy internet uzilishida sinalmagan |
| 0.6 | Kirim saqlanmasa, qayta urinishda yetkazib beruvchi ikki marta yaratiladi | `Receive.tsx` | Yaratilgan yetkazib beruvchi eslab qolinadi | Bitta yetkazib beruvchi | [x] | faqat kod ko'rib chiqildi |
| 0.7 | 1000 tadan ko'p tovar yoki mijoz bo'lsa, qolgani ko'rinmaydi | `api-supabase.ts` | Sahifalab to'liq o'qish | Hammasi yuklanadi | [x] | faqat kod ko'rib chiqildi: haqiqiy baza ulanmagan |
| 0.8 | Foyda sahifasi va Hisobotlardagi "sof foyda" har xil, chiqim hisobga olinmaydi | `Profit.tsx`, ikkala API, `v3.sql` | Bitta formula: foyda − xarajat − chiqim | Ikkala sahifada bir xil raqam | [x] | t9, t11 va baza (td): raqamlar bir xil |
| 0.9 | Ikki kassir bir vaqtda sotsa, baza bir-birini kutib qolishi mumkin | `v3.sql` | Tovarlar doim bir xil tartibda band qilinadi | Baza sinovidan o'tadi | [x] | faqat kod: ikki kassir bir vaqtda sinalmagan, haqiqiy baza kerak |
| 0.10 | Brauzer xotirasi to'lsa, ma'lumot yarim saqlanadi (namuna rejimi) | `api-local.ts` | Orqaga qaytarish va o'zbekcha xabar | Eski holat saqlanadi | [x] | t12: xotira to'ldirib sinaldi |

## P1: yetishmayotgan muhim ishlar

| # | Muammo | Fayllar | Yechim | Qabul sharti | Holat | Sinov |
|---|---|---|---|---|---|---|
| 1.1 | Chekdan bitta tovarni qaytarib bo'lmaydi, faqat butun chek | `Receipts.tsx`, ikkala API, `v3.sql` | Qisman qaytarish oynasi | Qoldiq, qarz, kassa va foyda faqat qaytgan qismga o'zgaradi | [x] | t9, t11 va baza (td) |
| 1.2 | Zaxira nusxadan tiklab bo'lmaydi | `Office.tsx`, ikkala API, `v3.sql` | Fayldan tiklash, oldin tekshirish va ogohlantirish bilan | Nusxa → tiklash → o'sha ma'lumot | [x] | t9 va baza (td): nusxa bilan aynan bir xil |
| 1.3 | Olib tashlangan tovarni ko'rib yoki qaytarib bo'lmaydi | `Products.tsx`, ikkala API | "Arxiv" ro'yxati va "Qaytarish" | Tovar tarixi bilan qaytadi | [x] | t9 |
| 1.4 | Cheklarni raqam yoki mijoz bo'yicha topib bo'lmaydi | `Receipts.tsx`, ikkala API | Qidiruv, chekdagi shtrix-kodni skaner qilish | Eski chek topiladi | [x] | t9: raqam, ism va skaner |
| 1.5 | Tovar formasi manfiy qoldiq va noto'g'ri narxni qabul qiladi | `Products.tsx`, ikkala API | Tekshirish va xabar | Noto'g'ri qiymat saqlanmaydi | [x] | t9 |

## P2: qulaylik

| # | Muammo | Fayllar | Yechim | Qabul sharti | Holat | Sinov |
|---|---|---|---|---|---|---|
| 2.1 | Bo'limga qaytganda ro'yxat boshidan ochiladi | `Layout.tsx` | Har bo'limning joyi eslab qolinadi | O'sha joydan davom etadi | [x] | t9: qidiruv va joy saqlandi |
| 2.2 | Kunni tez almashtirsa, eski kunning javobi chiqib qolishi mumkin | `Receipts.tsx`, `Profit.tsx` | Eskirgan javob tashlab yuboriladi | Doim tanlangan kun | [x] | t12: Cheklar sinaldi, Foyda bir xil usulda |
| 2.3 | Tovar foydasi bugungi kirim narxidan hisoblanadi (namuna rejimi) | `api-local.ts` | Sotilgan paytdagi narx | Narx o'zgarsa, eski foyda o'zgarmaydi | [x] | t12 |
| 2.4 | Bir xil telefonli mijoz ikki marta yoziladi | ikkala API | Mavjud mijoz nomi bilan ogohlantirish | Takror yozilmaydi | [x] | t10 |

## P3: ko'rinish

| # | Muammo | Fayllar | Yechim | Qabul sharti | Holat | Sinov |
|---|---|---|---|---|---|---|
| 3.1 | Telefonda "orqaga" tugmasi sarlavhadan ajralib qoladi | `ui.css` | Tugma va sarlavha bir qatorda | 320–430px da bir qator | [x] | rv: 320, 360, 390 |
| 3.2 | Telefonda ayrim tugmalar kichik | `ui.css` | Bosish joyi kattaroq | Kamida 40px, asosiylari 44px | [x] | rv: bosish joylari o'lchandi (grafik ustunlaridan tashqari) |
| 3.3 | Pastki menyu o'lchamlari talabga to'liq mosmi | `ui.css` | 68–76px baland, 44px dan katta tugma | O'lchab tekshirilgan | [x] | 72px baland, tugmasi 60px |
| 3.4 | Animatsiya vaqtlari va "harakatni kamaytirish" | `ui.css`, `motion.ts` | Belgilangan oraliqqa keltirish | O'lchab tekshirilgan | [x] | kodda tekshirildi, "harakatni kamaytirish" umumiy qoidasi bor |

## Ish davomida topilib tuzatilgani

| # | Muammo | Fayllar | Holat | Sinov |
|---|---|---|---|---|
| 5.1 | Kassa ochilishi bilan skaner qilinsa, "bunday tovar yo'q" chiqardi | `Sale.tsx` | [x] | t9 |
| 5.2 | Etiketkada shtrix-kod berilsa, tovarning eski qoldig'i ustidan yozilishi mumkin edi | `Labels.tsx` | [x] | kod |
| 5.3 | Brauzerning kulrang tasdiqlash oynalari | `Ask.tsx` va 11 sahifa | [x] | t9: bittasi ham chiqmadi |
| 5.4 | Foyda sahifasi qarzga sotilgan pulni ham "qo'lingizda" deb ko'rsatardi | `Profit.tsx` | [x] | t9 |
| 5.5 | 320px da Mahsulotlar sahifasi yon tomonga chiqardi | `ui.css` | [x] | rv |

## P4: keyinroq (hozir qilinmaydi)

- Supabase va Cloudflare'ga ulash: egasi aytganda.
- Boshqa turdagi printerlar: qurilma qo'lda bo'lganda.
