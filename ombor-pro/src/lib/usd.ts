import type { Product } from './types'

// Dollar narxlar: tovar narxi $ da saqlanadi (attrs.usd_sell / usd_buy), so'mdagi narx kurs bo'yicha hisoblanadi
export const usdSell = (p: Pick<Product, 'attrs'>) => Number(p.attrs?.usd_sell) || 0
export const usdBuy = (p: Pick<Product, 'attrs'>) => Number(p.attrs?.usd_buy) || 0
export const sellSom = (usd: number, rate: number) => Math.ceil((usd * rate) / 1000) * 1000
export const buySom = (usd: number, rate: number) => Math.round(usd * rate)
export const fmtUsd = (n: number) => '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export const parseUsd = (s: string) => { const n = Number(String(s).replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0 }
// Dollar bilan ishlaydigan do'konlar (boshqalarda ham Sozlamalarda kurs kiritilsa yoqiladi)
export const USD_TYPES = ['tel', 'maishiy', 'mebel', 'avto', 'boshqa', 'qurilish', 'zargarlik']
