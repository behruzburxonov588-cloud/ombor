# Filialli versiya: o'rnatish va ishlatish

## 1. Ishlab turgan saytga o'rnatish

Tartib muhim. Adashib qolsa, sayt tovarlarni ko'rsatmay qoladi.

1. **Nusxa oling.** Menyu › Zaxira nusxa › Yuklab olish. Faylni kompyuterda saqlang.
2. **Baza.** Supabase › SQL Editor: `ombor-pro/supabase/v4.sql` ni to'liq qo'yib **Run**. U faqat qo'shadi, eski yozuvlarga tegmaydi. Qayta ishga tushirsa ham bo'ladi.
3. **Sayt.** Yangi saytni joylang: avval egalar paneli, keyin mijozlar do'koni.
4. **Tekshiring.** Saytga kiring, bitta tovar soting va chekini bekor qiling. Qoldiq joyiga qaytsin.
5. **Kelish narxini yopish.** Hamma qurilmada sayt yangilangandan keyin: `ombor-pro/supabase/v4-yopish.sql` ni **Run**. Shundan keyin ruxsati yo'q xodim kelish narxini hech qanday yo'l bilan ko'rolmaydi.

3-qadamda muammo chiqsa, eski saytni qaytarish mumkin: v4.sql unga xalaqit bermaydi. 5-qadamdan keyin eski sayt ishlamaydi.

Yangi, bo'sh baza uchun bitta fayl yetadi: `ombor-pro/supabase/yangi-baza.sql`. Undan keyin `v4-yopish.sql`.

## 2. Birinchi filialni ochish

1. Menyu › Filiallar › **Filial qo'shish**.
2. Nomi, turi (do'kon yoki ombor), manzili va ish vaqtini yozing. Xaritada joyini belgilang.
3. Tovarlar ro'yxatini nusxalashni yoqsangiz, tovarlar qoldig'i 0 bo'lib o'tadi.
4. Tepadagi nomni bosib, yangi filialga o'ting.

## 3. Tovarni filialga jo'natish

1. Menyu › O'tkazma › **Tovar jo'natish**. Qaysi filialga va qaysi tovarlar ketayotganini tanlang.
2. **Jo'natish** ni bosing. Tovar birinchi filial qoldig'idan chiqadi.
3. Ikkinchi filialda **Qabul qilish**: kelgan, shikastlangan va yetishmagan sonini yozing.

## 4. Xodim qo'shish

1. Menyu › Xodimlar › **Xodim qo'shish**: ismi, telefoni, paroli.
2. Lavozimi va filiallarini belgilang.
3. Kerak bo'lsa, Ruxsatlar qismida nimani ko'rishini o'zgartiring.

## 5. Filialda printer

Kassa kompyuterida kerakli filialga o'ting, keyin Menyu › Printerlar › **Sozlash**. Sozlama shu kompyuter va shu filialga saqlanadi. Ulash tartibi: `PRINTER_SETUP_UZ.md`.

## 6. Onlayn do'konda filial tanlash

1. Kerakli filialga o'tib, Menyu › Onlayn do'kon ni yoqing. Har filialning do'koni alohida obuna.
2. Asosiy filialda Onlayn do'kon sahifasidagi **Mijoz filialni tanlasin** ni yoqing.
3. Birinchi taklif qilinadigan filialni belgilang.

## 7. Internet uzilsa

Kassa sahifasini yopmang. Naqd va karta savdosi navbatda turadi, internet kelganda o'zi yoziladi. Yozilmagan savdo sababi bilan Kassa tepasida chiqadi.
