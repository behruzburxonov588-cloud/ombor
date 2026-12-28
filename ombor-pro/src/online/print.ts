import type { Shop } from '../lib/types'
import type { WebOrder } from '../shop/types'
import { dateOf, formatPhone, money, qty, timeOf } from '../lib/format'
import { api } from '../lib/api'
import { printReceipt } from '../lib/print'
import { esc, printSale, row } from '../components/Receipt'
import { PAYS } from '../shop/shared'

const when = (iso: string) => `${dateOf(iso)}  ${timeOf(iso)}`
/** Yig'uvchi uchun: soni katta, narxsiz */
export const prepHtml = (o: WebOrder) => [`<div class="rc-head"><div class="rc-shop">YIG'ISH #${o.number}</div><div>${o.kind === 'delivery' ? 'Yetkazib berish' : 'Olib ketadi'}</div></div>`,
  '<div class="rc-meta">', row('Sana', when(o.created_at)), row('Mijoz', o.name, 'b'), o.slot ? row('Vaqti', o.slot, 'b') : '', '</div>',
  ...o.items.map((i) => `<div class="rc-item"><div class="r b"><span>[&nbsp;&nbsp;] ${esc(i.name)}</span><span>${esc(qty(i.qty, i.unit))}</span></div></div>`),
  o.comment ? `<div class="rc-foot" style="text-align:left"><b>Izoh:</b> ${esc(o.comment)}</div>` : '', `<div class="rc-by">Jami ${o.items.length} xil tovar</div>`].join('')
/** Kuryer va mijoz uchun, hali savdo cheki yo'q paytda */
export const slipHtml = (o: WebOrder, shop: Shop) => [`<div class="rc-head"><div class="rc-shop">${esc(shop.name)}</div>${shop.phone ? `<div class="rc-ext">Tel: ${esc(shop.phone)}</div>` : ''}<div>ONLAYN BUYURTMA #${o.number}</div></div>`,
  '<div class="rc-meta">', row('Sana', when(o.created_at)), row('Mijoz', o.name, 'b'), row('Telefon', formatPhone(o.phone)), o.kind === 'delivery' ? `<div><b>Manzil:</b> ${esc([o.zone, o.address].filter(Boolean).join(', '))}</div>` : row('Olish', "do'kondan"), o.slot ? row('Vaqti', o.slot) : '', '</div>',
  ...o.items.map((i, n) => `<div class="rc-item"><div class="rc-nm">${n + 1}. ${esc(i.name)}</div>${row(`${qty(i.qty, i.unit)} × ${money(i.price)}`, money(i.total))}</div>`),
  row('Tovarlar', money(o.items_total)), o.kind === 'delivery' ? row('Yetkazib berish', o.fee ? money(o.fee) : 'bepul') : '', `<div class="rc-total"><span>JAMI</span><span>${money(o.total)} so'm</span></div>`,
  row("To'lov", o.pay_status === 'paid' ? "to'langan" : o.dep_status === 'paid' ? `oldindan ${money(o.dep)}, qolgan ${money(o.total - o.dep)}` : o.pay === 'transfer' ? "o'tkazma, hali to'lanmagan" : `${PAYS[o.pay]}, olganda`, 'b'), o.comment ? `<div class="rc-foot" style="text-align:left"><b>Izoh:</b> ${esc(o.comment)}</div>` : '', '<div class="rc-by">Bu savdo cheki emas</div>'].join('')
export const printPrep = (o: WebOrder, auto = false) => printReceipt(prepHtml(o), `Yig'ish #${o.number}`, { auto })
/** Topshirilgan buyurtmada kassadagi haqiqiy chek chiqadi. Qayta chiqarish savdo yoki omborga tegmaydi */
export async function printOrder(o: WebOrder, shop: Shop, auto = false) {
  if (o.sale_id && o.done_at) {
    const day = new Date(Date.parse(o.done_at) + 5 * 3600000).toISOString().slice(0, 10), s = (await api.sales(shop.id, day)).find((x) => x.id === o.sale_id)
    if (s) return void printSale(s, shop, undefined, auto)
  }
  void printReceipt(slipHtml(o, shop), `Buyurtma #${o.number}`, { auto })
}
