// Supabase › Project Settings › API sahifasidagi qiymatlar.
// "anon public" kalit ochiq kalit: u saytning JS kodida baribir ko'rinadi, xavfsizlikni
// bazadagi RLS qoidalari ta'minlaydi. service_role kalitni HECH QACHON bu yerga yozmang.
// Bo'sh qolsa, ilova "namuna rejimi"da ishlaydi (ma'lumotlar faqat shu brauzerda saqlanadi).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
/** Mijozlar do'koni alohida manzilda turadi. Bo'sh bo'lsa, do'kon shu saytning /shop/ bo'limida ochiladi */
export const SHOP_URL = (import.meta.env.VITE_SHOP_URL ?? '').replace(/\/$/, '')
/** Sotuvchi paneli manzili: do'kon ilgari shu yerda turgan */
export const PANEL_URL = (import.meta.env.VITE_PANEL_URL ?? '').replace(/\/$/, '')
export const onShopSite = () => !!SHOP_URL && location.origin === SHOP_URL
