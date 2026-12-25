import type { AiMode, Role, Shop } from './types'

// AI bajaradigan ishlar. Kirim har doim odam tekshirgandan keyin saqlanadi, shuning uchun unda "o'zi qiladi" yo'q.
export interface AiAct { k: 'recv' | 'new' | 'price' | 'exp' | 'debt' | 'order'; t: string; s: string; ic: string; seller: boolean; def: AiMode; modes: AiMode[] }
const ALL: AiMode[] = ['off', 'ask', 'auto']
export const AI_ACTS: AiAct[] = [
  { k: 'recv', t: "Kirim qo'shish", s: "Ovoz, yozuv yoki yuk xati rasmidan tovar qo'shadi", ic: 'box', seller: true, def: 'ask', modes: ['off', 'ask'] },
  { k: 'new', t: 'Yangi tovar ochish', s: "Kirimda bazada yo'q tovar kelsa, kartochkasini ochadi", ic: 'plus', seller: true, def: 'ask', modes: ['off', 'ask'] },
  { k: 'price', t: "Narx o'zgartirish", s: '"Coca-Cola narxini 14 500 qil"', ic: 'tag', seller: false, def: 'ask', modes: ALL },
  { k: 'exp', t: 'Xarajat yozish', s: '"Bugun 300 ming ijara to\'ladim"', ic: 'wallet', seller: false, def: 'ask', modes: ALL },
  { k: 'debt', t: "Qarz to'lovini yozish", s: '"Aziza 200 ming qarzini berdi"', ic: 'book', seller: false, def: 'ask', modes: ALL },
  { k: 'order', t: "Buyurtma ro'yxati tuzish", s: 'Tugayotgan tovarlar uchun, nusxa olib yuborasiz', ic: 'list', seller: false, def: 'auto', modes: ['off', 'auto'] },
]
/** Shu odam uchun ish qanday bajariladi */
export function aiMode(shop: Pick<Shop, 'settings'>, role: Role, k: AiAct['k']): AiMode {
  const a = AI_ACTS.find((x) => x.k === k)!, c = shop.settings?.ai
  if (c?.off || (role !== 'owner' && !(c?.seller?.[k] ?? a.seller))) return 'off'
  const m = c?.mode?.[k] ?? a.def
  return a.modes.includes(m) ? m : a.def
}
export const EXP_CATS = ['Ijara', 'Ish haqi', 'Svet, gaz, suv', 'Transport', 'Soliq', 'Paket va mayda', 'Tamir', 'Boshqa']
