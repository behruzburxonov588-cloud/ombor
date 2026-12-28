import type { Sale, Shop } from '../lib/types'
import { dateOf, money, qty, timeOf } from '../lib/format'
import { PAY_NAME, paysOf } from '../lib/pay'
import { lineSum } from '../lib/cart'
import { barcodeSvg } from '../lib/barcode'
import { bodyWidth, printReceipt, RECEIPT_CSS, receiptStyle } from '../lib/print'
import { getProfile } from '../lib/printer'
import type { Debtor } from '../lib/debt'

export interface ReceiptPlan { down: number; downMethod?: 'cash' | 'card'; months: number; monthly: number; first: string }
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const r = (a: string, b: string, cls = '') => `<div class="r ${cls}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`

export const row = r
export function receiptHtml(sale: Sale, shop: Shop, plan?: ReceiptPlan) {
  // Qisman qaytgan chekda faqat mijozda qolgan tovarlar, qaytgani pastda alohida turadi
  const items = sale.items.filter((i) => i.qty > 0), backs = (sale.returns ?? []).flatMap((x) => x.items)
  const count = items.length, pays = paysOf(sale), list = items.reduce((a, i) => a + Math.max(lineSum(i), i.total), 0)
  const bonus = sale.bonus_used ?? 0, off = sale.discount ?? 0
  const given = sale.pay_method === 'cash' && sale.given != null && sale.given > sale.total ? sale.given : null
  return [
    `<div class="rc-head">${shop.settings?.logo ? `<img class="rc-logo" alt="" src="${esc(shop.settings.logo)}">` : ''}<div class="rc-shop">${esc(shop.name)}</div>`,
    shop.address ? `<div class="rc-opt">${esc(shop.address)}</div>` : '',
    shop.phone ? `<div class="rc-ext">Tel: ${esc(shop.phone)}</div>` : '',
    `</div>`,
    `<div class="rc-meta">`, r(sale.number ? `Chek № ${sale.number}` : 'Internetsiz savdo', `${dateOf(sale.created_at)}  ${timeOf(sale.created_at)}`),
    sale.seller_name ? r('Kassir', sale.seller_name, 'rc-opt') : '', `</div>`,
    sale.returned_at ? r('CHEK QAYTARILGAN', dateOf(sale.returned_at), 'b') : '',
    `<div class="rc-items">`,
    ...items.map((i, n) => `<div class="rc-item"><div class="rc-nm">${n + 1}. ${esc(i.name)}</div>` + r(`${qty(i.qty, i.unit)} × ${money(i.price)}`, money(Math.max(lineSum(i), i.total))) + `</div>`),
    `</div>`,
    ...backs.map((i) => r(`Qaytdi: ${i.name}, ${qty(i.qty, i.unit)}`, '−' + money(i.total))),
    r(`Tovarlar: ${count} ta`, '', 'rc-opt'),
    off || bonus ? r('Summa', money(list)) : '', off ? r('Chegirma', '−' + money(off), 'b') : '', bonus ? r('Bonusdan', '−' + money(bonus), 'b') : '',
    `<div class="rc-total"><span>JAMI</span><span>${money(sale.total)} so'm</span></div>`,
    r("To'lov turi", plan ? "Muddatli to'lov" : PAY_NAME[sale.pay_method]),
    sale.pay_method === 'mix' ? [pays.cash ? r('Naqd', money(pays.cash)) : '', pays.card ? r('Karta', money(pays.card)) : ''].join('') : '',
    given != null ? r('Mijoz berdi', money(given), 'rc-ext') + r('Qaytim', money(given - sale.total), 'b') : '',
    pays.debt > 0 && sale.pay_method === 'mix' ? r("To'landi", money(pays.cash + pays.card)) : '',
    sale.contact_name ? r('Mijoz', sale.contact_name) : '',
    plan ? r("Boshlang'ich to'lov", money(plan.down)) + r('Qoldi', money(sale.total - plan.down), 'b') + r('Oyiga', `${money(plan.monthly)} × ${plan.months} oy`, 'b') + r("Birinchi to'lov", plan.first.split('-').reverse().join('.'))
      : pays.debt > 0 ? r('Qarzga yozildi', money(pays.debt) + " so'm", 'b') + (sale.due_on ? r('Qaytarish kuni', sale.due_on.split('-').reverse().join('.'), 'b') : '') : '',
    sale.debt_after != null && pays.debt > 0 && sale.debt_after !== pays.debt ? r('Jami qarzi', money(sale.debt_after) + " so'm", 'b') : '',
    sale.bonus_earned ? r('Yangi bonus', '+' + money(sale.bonus_earned)) : '',
    `<div class="rc-foot">${esc(shop.receipt_footer || 'Xaridingiz uchun rahmat!')}</div>`,
    sale.number ? `<div class="rc-bc">${barcodeSvg('CHK' + sale.number, 34)}</div>` : '',
    `<div class="rc-by">Ombor Pro</div>`,
  ].join('')
}

/** Qarz to'lovi cheki */
export function payReceiptHtml(x: { name: string; before: number; amount: number; method: string; at: string; who?: string | null; note?: string | null; supplier?: boolean }, shop: Shop) {
  return [`<div class="rc-head"><div class="rc-shop">${esc(shop.name)}</div>`, shop.phone ? `<div class="rc-ext">Tel: ${esc(shop.phone)}</div>` : '', `<div>${x.supplier ? "TO'LOV" : "QARZ TO'LOVI"}</div></div>`,
    '<div class="rc-meta">', r('Sana', `${dateOf(x.at)}  ${timeOf(x.at)}`), r(x.supplier ? 'Kimga' : 'Mijoz', x.name, 'b'), x.who ? r('Qabul qildi', x.who, 'rc-opt') : '', '</div>',
    r('Oldingi qarz', money(x.before)), `<div class="rc-total"><span>TO'LANDI</span><span>${money(x.amount)} so'm</span></div>`,
    r("To'lov turi", x.method === 'card' ? 'Karta' : 'Naqd'), r('Qolgan qarz', money(Math.max(0, x.before - x.amount)) + " so'm", 'b'), x.note ? r('Izoh', x.note, 'rc-ext') : '',
    `<div class="rc-foot">${x.before - x.amount <= 0 ? "Qarz to'liq yopildi. Rahmat!" : 'Rahmat!'}</div><div class="rc-by">Ombor Pro</div>`].join('')
}
export const printPay = (x: Parameters<typeof payReceiptHtml>[0], shop: Shop, auto = false) => printReceipt(payReceiptHtml(x, shop), "To'lov cheki: " + x.name, { auto })

/** Mijozning hozirgi qarzi yozilgan varaq */
export function debtHtml(d: Debtor, shop: Shop, supplier = false) {
  const now = new Date().toISOString(), day = (s: string) => s.split('-').reverse().join('.')
  return [`<div class="rc-head"><div class="rc-shop">${esc(shop.name)}</div>`, shop.phone ? `<div class="rc-ext">Tel: ${esc(shop.phone)}</div>` : '', '<div>QARZ HISOBI</div></div>',
    '<div class="rc-meta">', r('Sana', `${dateOf(now)}  ${timeOf(now)}`), r(supplier ? 'Yetkazib beruvchi' : 'Mijoz', d.c.name, 'b'), '</div>',
    ...d.open.map((o) => r((o.number ? `Chek № ${o.number}, ` : '') + dateOf(o.at), money(o.left)) + (o.due_on ? r('  qaytarish kuni', day(o.due_on), 'rc-opt') : '')),
    ...d.plans.filter((p) => !p.closed_at).map((p) => r("Bo'lib to'lash", money(p.total - p.down - p.paid))),
    `<div class="rc-total"><span>JAMI QARZ</span><span>${money(Math.max(0, d.c.balance))} so'm</span></div>`,
    d.late > 0 ? r("Muddati o'tgan", money(d.late), 'b') : '', d.last ? r("Oxirgi to'lov", `${dateOf(d.last.at)}, ${money(d.last.amount)}`, 'rc-ext') : '',
    '<div class="rc-by">Ombor Pro</div>'].join('')
}
export const printDebt = (d: Debtor, shop: Shop, supplier = false) => printReceipt(debtHtml(d, shop, supplier), 'Qarz hisobi: ' + d.c.name)

/** Bitta bosish = printerdan bitta chek */
export const printSale = (sale: Sale, shop: Shop, plan?: ReceiptPlan, auto = false) => printReceipt(receiptHtml(sale, shop, plan), sale.number ? 'Chek #' + sale.number : 'Internetsiz chek', { auto })

/** Ekranda qog'ozdagi bilan bir xil ko'rinish */
export function ReceiptView({ html }: { html: string }) {
  const p = getProfile('chek'), w = p.paper === 58 ? 58 : 80
  return <div className="rc-paper"><style>{RECEIPT_CSS}</style><div className="rc" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.14)', maxWidth: '100%', width: bodyWidth(w) + 'mm' }}><div dangerouslySetInnerHTML={{ __html: `<div class="rc" style="${receiptStyle(w, p)};max-width:100%">${html}</div>` }} /></div></div>
}
