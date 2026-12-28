# Nima qilindi

Oxirgi yangilanish: 2026-12-28. Sinovlar: `TEST_RESULTS.md`. O'rnatish: `FILIALLAR_QOLLANMA.md`.

## Filialli versiya (2026-12-28)

Holati: kod tayyor va shu kompyuterda sinalgan. Jonli baza va jonli saytlarga **hali qo'yilmagan**.

- **Filiallar.** Qo'shish, tahrirlash, vaqtincha yopish, arxivlash, xarita, ko'rsatkichlar, qoldiqlar. Tarixi bor filial o'chmaydi. Mavjud do'kon o'zi "Asosiy filial" bo'ladi, eski yozuvlar ko'chirilmaydi.
- **Filial almashtirish.** Tepadagi nom orqali. Tanlov har foydalanuvchida eslab qolinadi. "Barcha filiallar" da faqat ko'rish mumkin, sotish uchun filial so'raladi.
- **O'tkazma.** Qoralama, jo'natildi, yo'lda, qabul qilindi, qisman, bekor. Shikastlangan va yetishmagan tovar alohida yoziladi. Chop etiladigan hujjat va PDF bor. Savdo yoki foydaga qo'shilmaydi.
- **Xodimlar.** Boshqaruvchi, kassir, omborchi, hisobchi, kuryer. Har biriga ruxsatlar va bir nechta filial. Ruxsatni baza tekshiradi, faqat ekran emas.
- **Smena.** Pul farq qilsa, sababini yozmasdan yopilmaydi. Hisoboti chop etiladi.
- **Mijozlar va qarzlar.** Mijozlar sahifasi hamma tarifda. Qarz har filialda alohida va umumiy ko'rinadi. "Yangi qarz", "Yangi mijoz" va "To'lov olish" alohida. Qarz to'lovi savdo hisoblanmaydi.
- **Hisobot.** Filial bo'yicha va umumiy, Excel va PDF.
- **Tovar oynasi.** "Asosiy" va "Qo'shimcha" qismlar, foyda darrov ko'rinadi, tovarni boshqa filiallarga ham qo'shish.
- **Bildirishnomalar.** Kam qolgan, muddati yaqin (30, 7, 1 kun) va o'tgan, qarz, o'tkazma. Yoqilsa, muddati o'tgan tovar sotilmaydi.
- **Internetsiz savdo.** Naqd va karta savdosi navbatda turadi, internet kelganda bir marta yoziladi. Yozilmasa, sababi bilan navbatda qoladi.
- **Zaxira.** Kuniga bir marta avtomatik (egasi saytga kirganda), oxirgi 7 kun. Baza bilan solishtirish va shu kunga qaytarish.
- **Printer.** Sozlama har filial uchun alohida saqlanadi. Ombor Pro Print dasturi o'zgarmagan.
- **Onlayn do'kon.** Har filialning o'z do'koni, qoldig'i va obunasi. Yoqilsa, mijoz filialni tanlaydi. Narx va sinov muddati o'zgarmagan.
- **Admin.** Umumiy holat, tushum, filial va xodim chegaralari, yordam savollariga javob, tizim tarixi.

Baza: `supabase/v4.sql` (faqat qo'shadi) va `supabase/v4-yopish.sql` (kelish narxini ruxsatsiz xodimdan yopadi, yangi saytdan keyin ishga tushiriladi).

### Qolgan cheklovlar

- Jonli bazada, haqiqiy telefonda va haqiqiy printerda sinalmagan.
- Internetsiz ishlash faqat kassa sahifasi ochiq turganda. Internet yo'q paytda saytni qaytadan ochib bo'lmaydi.
- Avtomatik nusxa egasi saytga kirmagan kuni olinmaydi. Nusxa asosiy baza bilan bir joyda turadi, shuning uchun oyda bir marta faylga ham yuklab oling.
- Xarita OpenStreetMap'da. Yandex xaritasi ulanmagan, unga egasi oladigan kalit kerak.
- Har filialning onlayn do'koni alohida obuna: umumiy chegirma yoki bitta umumiy savat yo'q.
- Bir vaqtda ikki filial oxirgi tovarni internetsiz sotsa, ikkinchi savdo yozilmaydi va kassirga sababi chiqadi. Uni qo'lda hal qilish kerak.
- Eskiz SMS, Telegram bot, AI kaliti, Click va Payme hali ulanmagan.

## Onlayn do'kon (yangi bo'lim)

Menyu › Onlayn do'kon. Ixtiyoriy, 7 kun bepul, keyin oyiga 20 $. Yo'riqnoma: `ONLAYN_DOKON.md`.

- **Mijoz do'koni** `/shop/<nomi>`: ochilish animatsiyasi, katalog, savat, rasmiylashtirish, buyurtma holati, profil, xarita. Alohida yuklanadi, egasining paneli kodi unda yo'q.
- **Egasi**: tovarlarni internetga qo'yish, ko'rinish, havola va QR-kod, yetkazish qoidalari, mijozlar, statistika, obuna.
- **Kassa › Onlayn**: yangi buyurtma ovozi va xabari, bosqichlar, yig'ish varaqasi, chek. Tovar band bo'ladi va bir marta sotuvga yoziladi.
- **Admin › Onlayn**: narx, sinov muddati, do'konlar, uzaytirish, to'xtatish, jurnal.
- **Chat**: mijoz savol va to'lov chekini yuboradi, egasi Kassa › Onlayn › Suhbatlar da javob beradi va pul tushganini o'zi tasdiqlaydi.
- **Yangi ko'rinish**: do'kon rangidagi katta yuqori qism, e'lonlar qatori, kichik kategoriya rasmlari, katta rasmli tovar kartasi, oq pastki menyu.
- **Telegram bot**: Bugungi savdo, Kam qolganlar va Qarzdorlar tugmalari. Hali haqiqiy botga ulanmagan.
- **SMS**: `supabase/functions/send-sms`, kalitlar egasidan kutiladi.

## Yangi imkoniyatlar

- **Qisman qaytarish.** Kassa › Cheklar › Ochish › Qaytarish. Qaysi tovar va nechta qaytgani tanlanadi. Pul avval mijoz qarzidan ayiriladi, keyin naqd, oxirida karta. Oxirida mijozga qancha pul berish kerakligi yoziladi.
- **Chek qidirish.** Raqam, mijoz ismi yoki chek pastidagi kodni skaner qilib.
- **Nusxadan tiklash.** Menyu › Zaxira nusxa. Fayl ichida nima borligi ko'rsatiladi, tasdiq so'raladi, hozirgi holat avval alohida faylga yuklanadi.
- **Arxiv.** Tovar o'chmaydi, arxivga o'tadi va istalgan payt qaytadi.
- **Bo'lim joyini eslaydi.** Qarz va Mahsulotlardagi qidiruv, filtr va sahifa joyi saqlanadi.

## Tuzatilgan muhim xatolar

- Sotib bo'lingan kirimni bekor qilish qoldiqni manfiy qilardi. Endi to'xtatadi va sababini aytadi.
- Takror yuborilgan kirim, xarajat, chiqim yoki sanash ikki marta yozilmaydi.
- Kirim o'rtasida xato chiqsa, yarmi saqlanib qolmaydi.
- Foyda va Hisobotlar bir xil hisoblaydi: foyda − xarajat − chiqim. Qarzga sotilgani "qo'lingizdagi pul"ga qo'shilmaydi.
- Manfiy son, nol narx va jamidan ko'p to'lov saqlanmaydi.
- Sotuvchi narx va qoldiqni to'g'ridan-to'g'ri o'zgartira olmaydi. Bu qoida bazaning o'zida turadi.

## Baza o'zgarishlari

`ombor-pro/supabase/v3.sql` va undan yig'ilgan `yangi-baza.sql`. Yangi jadvallar: `ops`, `sale_returns`. Yangi ustunlar: `sale_items.returned`, `returned_sum`. Onlayn do'kon: `onlayn.sql` (`web_` bilan boshlanadigan jadvallar va `products.reserved`), u ham `yangi-baza.sql` ichida. Hech bir haqiqiy bazaga hali qo'yilmagan. `v3.sql` ikki marta qo'yilsa ham ma'lumotga zarar qilmasligi sinaldi.

## Cheklovlar

- Onlayn do'kon cheklovlari `ONLAYN_DOKON.md` oxirida.
- Supabase va Cloudflare 2026-12-27 da ulandi. Jonli saytda filialli versiyadan oldingi yig'ma turibdi.
- Internet uzilishi, ikki kassirning bir vaqtda sotishi va 1000 tadan ko'p tovar haqiqiy bazada sinalmagan.
- Juda katta do'kon nusxasini tiklash Supabase vaqt chegarasiga urilishi mumkin.
- Namuna nusxasi haqiqiy bazaga, bazaniki namunaga tiklanmaydi.
- Bo'lib to'lashga sotilgan chek faqat to'liq qaytariladi.
- Sotuvchi kirim narxini ekranda ko'rmaydi. Texnik yo'l bilan ham ko'rolmasligi uchun `v4-yopish.sql` ishga tushirilishi kerak.
- Boshqa bazaga tiklanganda eski cheklardagi sotuvchi ismi saqlanmasligi mumkin.
- Haqiqiy printerda yangi sinov qilinmadi, faqat dastur sinaldi.
