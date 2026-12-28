// "/shop/namuna": har kim ko'rishi mumkin bo'lgan tayyor do'kon. Xotirada yashaydi: hech qayerga yozilmaydi
import { createLocalApi } from '../lib/api-local'
import { CONF } from './shared'
import type { ShopApi } from './types'

const P: [string, string, string, number, number, number, string?, number?][] = [
  // nomi, birligi, kategoriyasi, narxi, qoldiq, 30 kunda sotilgani, tavsifi, chegirmali narxi
  ['Pomidor', 'kg', 'meva', 14000, 64, 21, "Issiqxonadan, har kuni ertalab keladi. Salat va ovqat uchun."],
  ['Bodring', 'kg', 'meva', 11000, 40, 14, 'Yangi uzilgan, qarsildoq.'],
  ['Banan', 'kg', 'meva', 22000, 35, 17, 'Ekvador banani, pishgan.', 18500],
  ['Uzum', 'kg', 'meva', 26000, 8, 6, 'Shirin kishmish navi.'],
  ['Tarvuz', 'dona', 'meva', 24000, 12, 3, "O'rtacha og'irligi 6 kg."],
  ['Qatiq 1 l', 'dona', 'sut', 12000, 20, 19, 'Tabiiy sutdan, 3,2 foiz yog\'li.'],
  ['Sut 1 l', 'dona', 'sut', 13500, 30, 24, 'Pasterizatsiya qilingan.'],
  ['Pishloq 300 g', 'dona', 'sut', 39000, 14, 7, 'Yarim qattiq pishloq.', 34000],
  ["Saryog' 200 g", 'dona', 'sut', 28000, 18, 5],
  ['Tuxum 10 ta', 'dona', 'sut', 17000, 26, 22, 'Birinchi nav, 10 talik.'],
  ['Guruch Lazer', 'kg', 'bakaleya', 17500, 250, 28, 'Palov uchun, bir yil dam olgan.'],
  ['Shakar', 'kg', 'bakaleya', 13500, 500, 12],
  ['Makaron 400 g', 'dona', 'bakaleya', 9000, 70, 9],
  ["Ko'k choy 100 g", 'dona', 'bakaleya', 15000, 44, 11, 'Yirik bargli.'],
  ['Asal 500 g', 'dona', 'bakaleya', 65000, 9, 4, "Tog' asali, Bo'stonliqdan.", 58000],
  ['Issiq non', 'dona', 'non', 5000, 60, 30, 'Tandirda yopilgan, har soatda yangilanadi.'],
  ['Shokolad 90 g', 'dona', 'non', 16000, 38, 10],
  ['Pechenye 250 g', 'dona', 'non', 14500, 31, 6],
  ['Coca-Cola 1,5 l', 'dona', 'ichimlik', 14000, 48, 20],
  ['Suv 1,5 l', 'dona', 'ichimlik', 4000, 96, 25, 'Gazsiz.'],
  ['Olma sharbat 1 l', 'dona', 'ichimlik', 17000, 0, 8, "To'g'ridan-to'g'ri siqilgan."],
]
export function namunaApi(): ShopApi {
  const m = new Map<string, string>(), s = 'namuna', now = Date.now(), iso = (d: number) => new Date(now - d * 86400000).toISOString()
  const products = P.map(([name, unit, category, sell_price, stock], i) => ({ id: 'n' + i, shop_id: s, name, unit, category, sell_price, stock, buy_price: 0, min_stock: 0, barcode: null, is_weighed: unit === 'kg', photo_url: null, size: null, color: null }))
  const sales = P.flatMap(([name, unit, , price, , n], i) => Array.from({ length: n }, (_, k) => ({ id: `s${i}-${k}`, shop_id: s, number: 0, pay_method: 'cash', total: price, given: null, created_at: iso(1 + k % 25), contact_name: null, contact_id: null, seller_name: null, items: [{ product_id: 'n' + i, name, unit, qty: 1, price, total: price }] })))
  const hours = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, ['08:00', '23:00']]))
  m.set('ombor-pro-demo', JSON.stringify({
    users: [], session: null, members: [], contacts: [], payments: [], receipts: [], devices: [], nextNo: {}, products, sales,
    shops: [{ id: s, name: "Bog'dan", shop_type: 'oziq', phone: '+998712000000', address: 'Toshkent, Chilonzor 5', device_limit: 1, paid_until: '2099-01-01', blocked: false, receipt_footer: null, settings: {} }],
    web: { visits: [], log: [], customers: [], orders: [],
      items: P.map(([, , , , , , about, off], i) => ({ product_id: 'n' + i, shop_id: s, on_sale: true, price: null, off_price: off ?? null, off_until: null, about: about ?? null, photos: [], featured: [0, 5, 10, 14, 15].includes(i), max_qty: null, published_at: iso(P.length - i) })),
      stores: [{ shop_id: s, slug: s, name: "Bog'dan", logo: null, banner: null, about: "Mahalla do'koni: yangi mevalar, non va kundalik mahsulotlar.", phone: '+998712000000', address: 'Toshkent, Chilonzor 5', lat: 41.2756, lng: 69.2034, color: '#15803D', welcome: 'Xush kelibsiz!', hours, social: { telegram: 'https://t.me/' },
        conf: { ...CONF, delivery: true, fee: 12000, free_from: 150000, zones: [{ name: 'Chilonzor', fee: 10000 }, { name: 'Yunusobod', fee: 20000 }], transfer: true, card_no: '8600000000000000', card_name: 'Namuna karta' },
        banners: [{ photo: null, title: 'Banan arzonlashdi', text: "Har kuni ertalab yangi keladi", product: 'n2', look: 'quyosh', place: 'katta' }, { photo: '/tovar/non.jpg', title: 'Issiq non', text: 'Har soatda tandirdan', cat: 'non', look: 'gul', place: 'kichik' }, { photo: '/tovar/sharbat.jpg', title: 'Suv va sharbatlar', text: 'Bayram dasturxoniga', cat: 'ichimlik', look: 'qor', place: 'kichik' }, { photo: null, title: 'Bayram chegirmalari', text: '', look: 'archa', place: 'panel' }],
        closed: false, close_note: null, trial_from: iso(0), trial_until: null, paid_until: '2099-01-01T00:00:00Z', canceled_at: null, suspended: false, suspend_note: null, next_no: 1024, created_at: iso(30) }] },
  }))
  return createLocalApi({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) }, removeItem: (k) => { m.delete(k) } }).shopWeb
}
