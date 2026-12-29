# Onlayn do'kon: yo'riqnoma

Ombor Pro ichidagi ixtiyoriy pullik bo'lim. Yoqilmasa, Ombor Pro'da hech narsa o'zgarmaydi. Muddati tugasa, faqat onlayn do'kon yopiladi.

## Do'kon egasi uchun

1. **Menyu › Onlayn do'kon** ni oching, nomini yozing, **7 kun bepul sinab ko'rish** ni bosing. Sinov faqat shu tugma bilan boshlanadi va har do'konga bir marta beriladi.
2. **Mahsulotlar**: internetga chiqadigan tovarlarni belgilang, **Internetga qo'yish** ni bosing. Har biriga onlayn narx, chegirma, tavsif va qo'shimcha rasm qo'ysa bo'ladi. Xuddi shu oyna Ombor'dagi tovar ichida ham bor (**Onlayn**).
3. **Ko'rinish**: logotip, rang, banner, manzil, ish vaqti.
4. **Yetkazish va to'lov**: olib ketish, yetkazish, hudud va narxi, eng kam buyurtma, tasdiqlash qoidasi. **Kartaga o'tkazma** ni yoqsangiz, karta raqami va egasining ismini yozing.
5. **Umumiy**: havolani nusxalang, Telegram yoki WhatsApp'da ulashing, QR-kodni yuklab oling.

Buyurtma **Kassa › Onlayn** ga ovoz bilan tushadi. Tovar darrov band bo'ladi va kassada sotilmaydi. Yo'li: Tasdiqlash → Tayyorlashni boshlash → Tayyor → Kuryerga topshirish (yetkazishda) → Topshirildi. Oxirgi bosqichda savdo kassaga bir marta yoziladi va ombordan chiqadi. Rad etilsa yoki bekor bo'lsa, tovar yana sotuvga qaytadi.

### Chat va kartaga o'tkazma

1. Mijoz buyurtmada **Kartaga o'tkazma** ni tanlaydi, karta raqamini ko'radi, pulni o'tkazadi va chek rasmini chatga yuboradi.
2. Sizga ovoz bilan xabar keladi. **Kassa › Onlayn › Suhbatlar** da chekni ochasiz.
3. Pul kartangizga tushganini **bank ilovangizda tekshiring**, keyin **Pul tushdi** ni bosing. Tushmagan bo'lsa **Tushmadi** ni bosib, sababini yozasiz, mijoz chekni qayta yuboradi.

Sayt bankni ko'rmaydi: chek rasmi pul tushganini isbotlamaydi, tasdiqni faqat siz berasiz. Mijoz chatda tovar haqida ham so'rashi mumkin, tayyor javoblarni o'zingiz yozib qo'yasiz.

## Platforma egasi uchun

**/admin › Onlayn**: oylik narx (boshida 20 $), bepul sinov kuni (boshida 7), do'konlar, muddat, jurnal. Do'konni uzaytirish, to'xtatish va qayta yoqish mumkin. To'lov cheklari **To'lovlar** bo'limida tasdiqlanadi. Pul hech qachon o'zi yechilmaydi.

## Internetga chiqarishda

### 1. Baza
- Yangi bo'sh baza: `ombor-pro/supabase/yangi-baza.sql`. Onlayn do'kon shu fayl ichida bor.
- Ishlab turgan baza: avval zaxira nusxa oling, keyin `v3.sql`, keyin `onlayn.sql`. Ikkalasi ham mavjud ma'lumotni o'chirmaydi va qayta ishga tushirsa bo'ladi.
- Muddat eslatmasi va javobsiz buyurtmani yopish `telegram-jadval.sql` dagi jadval orqali ishlaydi.

### 2. SMS (buyurtma uchun shart)
Mijoz raqami SMS kod bilan tasdiqlanadi. SMS ulanmaguncha haqiqiy sayt buyurtma qabul qilmaydi. Soxta kod qilinmagan.

1. eskiz.uz da shartnoma tuzing va SMS matnini tasdiqlating.
2. `send-sms` funksiyasini joylang: `supabase functions deploy send-sms`.
3. Supabase › Authentication › Providers › **Phone** ni yoqing.
4. Supabase › Authentication › Hooks › **Send SMS** ga shu funksiya manzilini qo'ying, chiqqan sirni nusxalang.
5. Sirlar: `SEND_SMS_HOOK_SECRET`, `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, kerak bo'lsa `ESKIZ_FROM` va `SMS_TEXT` (`{kod}` o'rniga kod qo'yiladi). Ularni saytga yoki GitHub'ga yozmang.
6. O'z raqamingizga bitta kod yuborib tekshiring.

Eskiz o'rniga Twilio, MessageBird, Vonage yoki TextLocal kerak bo'lsa, Supabase'ning Phone sozlamasida tanlanadi, funksiya kerak bo'lmaydi.

### 3. Havola
Do'kon havolasi sayt turgan domendan olinadi: `https://<domeningiz>/shop/<nomi>`. Domen hech qayerga yozib qo'yilmagan.

### 4. Xarita
Hozir OpenStreetMap'ning bepul xaritasi ishlaydi. U kam yuk uchun mo'ljallangan. Mijoz ko'paysa, xarita xizmatidan kalit olib, manzilini `VITE_MAP_TILES` ga yozing.

### 5. Click va Payme (ixtiyoriy)
Hozir ulanmagan, saytda ham shunday yozilgan. Savdogar shartnomasidan keyin server funksiyasi yoziladi: u to'lov tizimining imzosini tekshiradi va service_role kaliti bilan bazadagi tayyor funksiyani chaqiradi:
- buyurtma uchun: `web_order_paid(p_order, p_provider, p_ref, p_amount)`
- oylik to'lov uchun: `web_sub_paid(p_shop, p_months, p_provider, p_ref, p_amount)`

Ikkalasi summani solishtiradi va bitta to'lovni ikki marta yozmaydi. Brauzerdan chaqirib bo'lmaydi.

## Cheklovlar

- Haqiqiy Supabase, haqiqiy SMS, haqiqiy to'lov va haqiqiy printerda sinalmagan. Baza kodi kompyuter ichidagi sinov bazasida, SMS funksiyasi soxta server bilan sinalgan.
- Eskiz manzili va maydonlari ochiq kutubxonalardan olingan. Rasmiy hujjati bilan solishtirib oling.
- Namuna rejimida hamma narsa bitta brauzer ichida. Havola boshqa telefonda ochilmaydi, raqam "tasdiqlanmagan" deb turadi.
- Buyurtma ichidagi tovar sonini keyin o'zgartirib bo'lmaydi: bekor qilib, yangisi olinadi.
- Tovarga rasm qo'yilmagan bo'lsa, umumiy rasm chiqadi. Sotuvga o'z rasmingizni qo'ygan yaxshi.
- Yangi buyurtma har 10 soniyada tekshiriladi, shuning uchun bir necha soniya kechikishi mumkin. Ovoz chiqishi uchun Ombor Pro ochiq turishi kerak.
- Kuryerlar uchun alohida ilova yo'q.
- Chatda xabarni o'chirish: telefonda xabarni bosib turing, kompyuterda yonidagi uch nuqtani bosing. O'zingiz yozganingiz ikkala tomonda ham o'chadi, mijoz yozgani faqat sizda yashirinadi. Butun suhbat tepadagi uch nuqta orqali o'chiriladi va mijozda qoladi; u yana yozsa, qaytib chiqadi. To'lov cheki pul hujjati: hammada o'chmaydi, tekshirmaguningizcha yashirib ham bo'lmaydi. Kim o'chirgani faoliyat tarixida yoziladi.
- Chat har 3–10 soniyada yangilanadi. Mijoz saytni yopib qo'ygan bo'lsa, javobingizni keyingi kirganda ko'radi.
