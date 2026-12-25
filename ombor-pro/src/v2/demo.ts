// Namuna rejimi uchun mijozlar.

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
