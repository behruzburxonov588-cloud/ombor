import { dateOf, timeOf } from '../lib/format'

const OY = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const near = (d: number) => dateOf(new Date(Date.now() - d * 86400000).toISOString())
/** "Bugun", "Kecha", "28-dekabr", o'tgan yilniki "28-dekabr 2025" */
export const dayName = (iso: string) => { const d = dateOf(iso), [k, m, y] = d.split('.').map(Number); return d === near(0) ? 'Bugun' : d === near(1) ? 'Kecha' : `${k}-${OY[m - 1].toLowerCase()}${y === Number(near(0).split('.')[2]) ? '' : ' ' + y}` }
/** "Bugun, 18:32", "Kecha, 11:20" yoki "28-dekabr, 11:12" */
export const dayText = (iso: string) => `${dayName(iso)}, ${timeOf(iso)}`
export const monthName = (iso: string) => { const [, m, y] = dateOf(iso).split('.').map(Number); return OY[m - 1] + (y === Number(near(0).split('.')[2]) ? '' : ' ' + y) }
