// 2-versiya dizayni uchun namuna ma'lumotlar.
// Backend ulanganda shu funksiyalar o'rniga api chaqiriladi.

export interface Customer {
  id: string; name: string; phone: string; visits: number; spent: number; bonus: number
  last: number /* necha kun oldin */; born?: string; debt: number; since: string
}

const N = ['Aziza Rahimova', 'Javohir Tursunov', 'Dilnoza Karimova', 'Sherzod Qodirov', 'Madina Yusupova', 'Bekzod Ergashev', 'Nodira Salimova', 'Otabek Nazarov', 'Gulnora Hamidova', 'Rustam Aliyev', 'Kamola Ismoilova', 'Sardor Mirzayev', 'Feruza Abdullayeva', 'Ulugbek Raximov', 'Shahnoza Tojiboyeva', 'Jasur Xolmatov']
const PH = ['903112245', '934567890', '977001122', '901234567', '998887766', '935556677', '946667788', '903334455', '971112233', '915552211', '880001122', '909998877', '997776655', '933332211', '950004433', '901110099']

export const CUSTOMERS: Customer[] = N.map((name, i) => {
  const visits = [42, 3, 27, 18, 1, 9, 35, 2, 14, 6, 22, 1, 11, 4, 31, 7][i]
  const avg = [186, 1450, 240, 320, 95, 410, 150, 2100, 275, 190, 330, 520, 260, 870, 140, 380][i] * 1000
  const last = [1, 2, 4, 0, 0, 48, 3, 1, 12, 64, 6, 0, 37, 9, 2, 21][i]
  return { id: 'c' + i, name, phone: '+998' + PH[i], visits, spent: visits * avg, bonus: Math.round(visits * avg * 0.02 / 100) * 100 * (i % 4 === 3 ? 0.3 : 1),
    last, born: ['12-12', '', '08-12', '', '', '19-03', '', '', '07-12', '', '', '', '', '', '23-05', ''][i] || undefined,
    debt: i === 0 ? 450000 : i === 5 ? 1200000 : 0, since: ['2026-03-04', '2026-11-28', '2026-04-17', '2026-05-02', '2026-12-05', '2026-06-21', '2026-03-11', '2026-12-03', '2026-07-30', '2026-08-15', '2026-05-26', '2026-12-05', '2026-06-08', '2026-10-19', '2026-03-29', '2026-09-03'][i] }
})

export const level = (c: { spent: number }) => c.spent >= 5000000 ? { id: 'gold', name: 'Oltin', pct: 3 } : c.spent >= 1500000 ? { id: 'silver', name: 'Kumush', pct: 2 } : { id: 'base', name: 'Oddiy', pct: 1 }

export interface Shift { id: string; who: string; open: string; close: string | null; start: number; cash: number; card: number; debt: number; back: number; off: number; out: number; counted: number | null; checks: number }
export const SHIFTS: Shift[] = [
  { id: 's1', who: 'Sardor Aliyev', open: '2026-12-04T08:56', close: '2026-12-04T21:12', start: 200000, cash: 6840000, card: 4120000, debt: 650000, back: 1, off: 182000, out: 350000, counted: 6690000, checks: 41 },
  { id: 's2', who: 'Malika Soliyeva', open: '2026-12-03T09:02', close: '2026-12-03T21:05', start: 200000, cash: 5210000, card: 3380000, debt: 0, back: 0, off: 96000, out: 0, counted: 5410000, checks: 33 },
  { id: 's3', who: 'Sardor Aliyev', open: '2026-12-02T08:59', close: '2026-12-02T20:48', start: 200000, cash: 7020000, card: 2970000, debt: 1200000, back: 2, off: 240000, out: 500000, counted: 6735000, checks: 46 },
  { id: 's4', who: 'Malika Soliyeva', open: '2026-12-01T09:10', close: '2026-12-01T21:00', start: 200000, cash: 4480000, card: 2650000, debt: 300000, back: 0, off: 54000, out: 120000, counted: 4560000, checks: 29 },
]

export interface StaffRow { name: string; role: string; sales: number; checks: number; off: number; offN: number; back: number; hours: number; items: number }
export const STAFF: StaffRow[] = [
  { name: 'Sardor Aliyev', role: 'Sotuvchi', sales: 48600000, checks: 312, off: 980000, offN: 41, back: 3, hours: 168, items: 744 },
  { name: 'Malika Soliyeva', role: 'Sotuvchi', sales: 41250000, checks: 287, off: 410000, offN: 18, back: 1, hours: 160, items: 652 },
  { name: 'Jamshid Qosimov', role: 'Sotuvchi', sales: 19800000, checks: 121, off: 1640000, offN: 37, back: 5, hours: 96, items: 288 },
  { name: 'Ega', role: 'Do\'kon egasi', sales: 8400000, checks: 44, off: 120000, offN: 4, back: 0, hours: 0, items: 97 },
]
// Soat bo'yicha xaridorlar (hafta kunlari × 9..21)
export const HEAT: number[][] = [0, 1, 2, 3, 4, 5, 6].map((d) => Array.from({ length: 13 }, (_, h) => {
  const hh = h + 9
  const base = hh >= 17 && hh <= 19 ? 9 : hh >= 12 && hh <= 14 ? 6 : hh === 9 || hh === 21 ? 1 : 4
  const wk = d >= 5 ? 1.5 : 1
  return Math.round(base * wk + ((d * 7 + h * 3) % 4))
}))

export interface ReqDemo { id: string; shop: string; owner: string; phone: string; what: string; price: string; sum: number; paid: number; at: string; status: 'check' | 'ok' | 'bad'; via: string; note?: string }
export const REQS: ReqDemo[] = [
  { id: 'r1', shop: 'Mobile City', owner: 'Sardor Aliyev', phone: '+998905551122', what: "2-versiyaga o'tish", price: '25 $ / oy', sum: 321250, paid: 321250, at: '2026-12-05T15:12', status: 'check', via: 'Karta → karta' },
  { id: 'r2', shop: 'Baraka Market', owner: 'Ilhom Saidov', phone: '+998935002211', what: '+2 ta qurilma', price: '4 $ / oy', sum: 51400, paid: 50000, at: '2026-12-05T11:40', status: 'check', via: 'Click' },
  { id: 'r3', shop: 'Zamon Qurilish', owner: 'Akmal Xudoyberdiyev', phone: '+998977774433', what: '3 oyga uzaytirish', price: '45 $', sum: 578250, paid: 578250, at: '2026-12-04T19:05', status: 'ok', via: 'Payme' },
  { id: 'r4', shop: 'Lola Kiyim', owner: 'Lola Nurmatova', phone: '+998901239876', what: '+1 ta qurilma', price: '2 $ / oy', sum: 25700, paid: 25700, at: '2026-12-03T10:22', status: 'bad', via: 'Karta → karta', note: "Chekdagi sana eski" },
]
