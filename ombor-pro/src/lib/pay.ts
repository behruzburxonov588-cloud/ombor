import type { PayMethod, Pays, Sale } from './types'

/** Chek qanday to'langan: naqd / karta / qarz ulushi */
export const paysOf = (s: Pick<Sale, 'pay_method' | 'total' | 'pays'>): Pays => s.pays ?? {
  cash: s.pay_method === 'cash' ? s.total : 0, card: s.pay_method === 'card' ? s.total : 0, debt: s.pay_method === 'debt' ? s.total : 0,
}
export const PAY_NAME: Record<PayMethod, string> = { cash: 'Naqd', card: 'Karta', debt: 'Qarzga', mix: 'Aralash' }

// Tarif narxi: ko'proq oyga olinsa chegirma (bazadagi pay_sum bilan bir xil)
export const PAY_PERIODS = [{ m: 1, off: 0 }, { m: 3, off: 5 }, { m: 6, off: 10 }, { m: 12, off: 15 }]
export const planSum = (usd: number, months: number, rate: number) =>
  Math.round(usd * months * (100 - (PAY_PERIODS.find((p) => p.m === months)?.off ?? 0)) / 100 * rate / 100) * 100
