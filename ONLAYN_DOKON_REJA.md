# Onlayn do'kon moduli: texnik reja

Boshlangan kun: 2026-12-26. Belgilar: `[ ]` boshlanmagan, `[x]` tayyor va sinalgan.

## Asosiy qarorlar

- **Ixtiyoriy.** Yoqilmagan do'konda hech narsa o'zgarmaydi. Obuna tugasa faqat onlayn do'kon yopiladi, Ombor Pro ishlayveradi.
- **Mijoz sahifasi alohida dastur** (`/shop/<nom>`). Egasining paneli kodi unda yuklanmaydi, kirishi ham alohida saqlanadi.
- **Mijoz jadvallarni to'g'ridan-to'g'ri o'qiy olmaydi.** Hammasi baza funksiyalari orqali, ular kirim narxi, foyda, yetkazib beruvchi va aniq qoldiqni qaytarmaydi.
- **Tovar bitta.** `web_products` faqat onlayn sozlamani saqlaydi, nomi, narxi va qoldig'i ombordan olinadi.
- **Band qilish.** `products.reserved`. Kassa ham, ko'chirish ham band tovarni sota olmaydi.
- **Topshirilganda** oddiy `create_sale` ishlaydi va savdo raqami buyurtma raqami bilan bir xil bo'ladi: ikki marta yozilmaydi, hisobotlarga o'zi tushadi.
- **SMS** Supabase'ning o'z telefon tasdig'i orqali. Provayder ulanmaguncha server buyurtma qabul qilmaydi. Namuna rejimida soxta kod yo'q: mijoz "raqam tasdiqlanmagan" deb belgilanadi.
- **Xabar** har 10 soniyada so'raladi (ishonchli so'rov), Telegram ulangan bo'lsa u yerga ham boradi.
- **To'lov** hozircha qo'lda tasdiqlanadi. Click/Payme uchun `web_order_paid` va `web_sub_paid` funksiyalari tayyor turadi, ularni faqat server chaqira oladi.

## Bosqichlar

| # | Ish | Fayllar | Holat |
|---|---|---|---|
| 1 | Baza: jadval, himoya, buyurtma, band qilish, obuna, statistika | `supabase/onlayn.sql` | [x] |
| 2 | Namuna rejimida xuddi shu mantiq | `src/shop/web-local.ts` | [x] |
| 3 | Mijozlar do'koni | `src/shop/*` | [x] |
| 4 | Menyu › Onlayn do'kon | `src/online/*` | [x] |
| 5 | Kassa › Onlayn buyurtmalar, xabar, chek | `src/online/Orders.tsx` | [x] |
| 6 | Admin: obuna, narx, jurnal | `src/online/AdminWeb.tsx` | [x] |
| 7 | 20 bosqichli sinov, ikki do'kon, parallel buyurtma | sinov fayllari | [x] |
| 8 | Hujjatlar va ZIP | | [x] |
| 9 | Chat, kartaga o'tkazma va chek tasdig'i | `src/shop/{Thread,Chat}.tsx`, `src/online/Chats.tsx`, `onlayn.sql` | [x] |
| 10 | Do'konning yangi ko'rinishi | `src/shop/{Home,bits}.tsx`, `store.css` | [x] |
