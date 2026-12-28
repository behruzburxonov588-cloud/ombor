# Ombor Pro

Do'konlar uchun savdo, ombor, tarozi va qarzlar daftari. Uch versiya: Asosiy, Biznes, Tarmoq (filiallar).

- **Sayt:** React + Vite (`ombor-pro/`)
- **Baza va kirish:** Supabase (`ombor-pro/supabase/yangi-baza.sql`, server funksiyalari `ombor-pro/supabase/functions/`)
- **Joylash:** Cloudflare Workers — har bir `main` push'dan keyin avtomatik

## Birinchi marta sozlash

1. Supabase › SQL Editor › `ombor-pro/supabase/yangi-baza.sql` ni to'liq qo'yib **Run**.
   Bu fayl faqat **yangi, bo'sh** baza uchun. Ishlab turgan bazani yangilash: `FILIALLAR_QOLLANMA.md`. `schema.sql` va `v2.sql` eski, ishlatilmaydi.
2. Supabase › Authentication › Sign In / Providers › Email › **Confirm email** ni o'chiring
   (kirish telefon raqam + parol bilan, SMS kerak emas).
3. O'zingizni admin qilish: saytda ro'yxatdan o'ting, keyin SQL Editor'da:
   ```sql
   insert into admins(user_id) select id from auth.users where email = '998XXXXXXXXX@ombor.pro';
   ```
4. Supabase URL va anon kalit `ombor-pro/.env.production` faylida. Yangi loyiha ochilganda almashtiring.
5. Funksiyalarni joylang: `ai-chat`, `usd-rate`, `telegram`, onlayn do'kon uchun `send-sms` (sozlash: `ONLAYN_DOKON.md`). Telegram uchun bitta sir: `TG_BOT_TOKEN` (BotFather bergan kalit), qolganini funksiya o'zi hosil qiladi va botni o'zi ulaydi.
6. Telegram hisobot jadvali: `ombor-pro/supabase/telegram-jadval.sql` dagi `LOYIHA` ni almashtirib, **Run**.
7. Narx, karta raqami va bot nomi saytning o'zida kiritiladi: `/admin` › **Narx va karta**.

## Kompyuterda ishga tushirish

```bash
cd ombor-pro
npm install
npm run dev
```

Supabase kalitlari bo'lmasa, ilova **namuna rejimida** ishlaydi (ma'lumotlar brauzerda).

## Oynasiz chop etish (Xprinter)

Brauzerning o'zi oynasiz chop eta olmaydi, shuning uchun kassa kompyuteriga kichik dastur o'rnatiladi.

1. Printerni USB bilan ulang va yoqing. Drayver shart emas: dastur Xprinter'ga to'g'ridan-to'g'ri yozadi.
2. Saytda **Menyu › Printerlar** ni oching, **Dasturni yuklab olish** ni bosing, faylni ishga tushiring va **Ha** deng.
3. Saytga qaytib **Ulash** ni bosing, ekrandagi oynada **Ha** deng.
4. Chek va etiketka printerini alohida sozlang: printer, qog'oz o'lchami, sinov.

Ikkala ish uchun bitta printer ham bo'ladi. Dastur faqat shu kompyuter ichida ishlaydi (127.0.0.1:17801),
faqat siz ruxsat bergan saytni qabul qiladi, PDF kabi soxta printerlarni ko'rsatmaydi.
Dastur raqamli imzosiz, shuning uchun Windows birinchi ochilishda ogohlantirishi mumkin.

- Kodi: `ombor-pro/print-agent/OmborPrint.cs`, drayversiz USB: `Usb.cs`
- Yig'ish: `ombor-pro\print-agent\build.cmd` (Windows ichidagi kompilyator, qo'shimcha dastur kerak emas)
- Sinash: `node ombor-pro/print-agent/sinov.mjs`

## Eski versiya

Oldingi Node + Neon versiyasi `eski-versiya` branch'ida saqlangan.
