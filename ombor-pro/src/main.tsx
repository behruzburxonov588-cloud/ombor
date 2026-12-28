// Mijozlar do'koni (/shop/...) alohida yuklanadi: do'kon panelining kodi mijozga bormaydi
import { onShopSite } from './config'
import { watchUpdate, watchVersion } from './lib/net'

watchUpdate(); watchVersion()
// Do'kon manzilida sotuvchi paneli umuman ochilmaydi. Qisqa havola: /bexruz
const inShop = () => /^\/shop(\/|$)/.test(location.pathname)
if (onShopSite() && !inShop() && location.pathname !== '/') history.replaceState(null, '', '/shop' + location.pathname + location.search + location.hash)
const open = () => (onShopSite() || inShop() ? import('./shop/main') : import('./owner'))
// Birinchi yuklashda internet uzilsa, oq sahifa qolmaydi: aloqa qaytishi bilan o'zi ochiladi
open().catch(() => {
  document.getElementById('root')!.innerHTML = '<div style="min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;text-align:center;font:16px/1.5 system-ui,sans-serif"><b style="font-size:20px">Internet sekin yoki uzilgan</b><span>Aloqa qaytishi bilan sahifa o\'zi ochiladi.</span><button onclick="location.reload()" style="padding:12px 22px;border:0;border-radius:12px;background:#4F46E5;color:#fff;font:600 16px system-ui">Qayta ochish</button></div>'
  addEventListener('online', () => location.reload())
})
