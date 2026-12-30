// Saqlashdan oldingi tekshiruv: namuna rejimida ham, bazada ham bir xil qoida
import type { Product, ReceiveRow } from './types'
import { money } from './format'

const bad = (n: unknown) => n != null && !(Number.isFinite(n) && (n as number) >= 0)

export function checkProduct(p: Partial<Product>) {
  if (p.name != null && !p.name.trim()) throw new Error('Nomini kiriting')
  if (bad(p.sell_price)) throw new Error("Sotuv narxi noto'g'ri")
  if (bad(p.buy_price)) throw new Error("Kirim narxi noto'g'ri")
  if (bad(p.wholesale_price)) throw new Error("Ko'p olganga yozilgan narx noto'g'ri")
  if (bad(p.stock)) throw new Error("Qoldiq manfiy bo'lmaydi")
  if (bad(p.min_stock)) throw new Error("Minimal qoldiq manfiy bo'lmaydi")
}

/** Kirim qatorlari va to'langan pul. Jami summani qaytaradi */
export function checkReceive(rows: ReceiveRow[], supplierId: string | null, paid: number) {
  if (!rows.length) throw new Error('Tovar tanlanmagan')
  for (const r of rows) {
    if (!r.product_id && !r.name.trim()) throw new Error("Tovar nomi yozilmagan")
    if (!Number.isFinite(r.qty) || r.qty <= 0) throw new Error(`Soni noto'g'ri: ${r.name}`)
    if (bad(r.buy) || bad(r.sell)) throw new Error(`Narxi noto'g'ri: ${r.name}`)
  }
  const total = Math.round(rows.reduce((a, r) => a + r.qty * r.buy, 0))
  if (bad(paid)) throw new Error("To'langan summa noto'g'ri")
  if (supplierId && paid > total) throw new Error(`To'langan pul kirim summasidan ko'p (${money(total)} so'm). Eski qarzni Qarzlar bo'limidan to'lang`)
  return total
}
