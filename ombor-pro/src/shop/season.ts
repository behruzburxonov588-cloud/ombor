// Yil fasliga mos bezak. Sana Toshkent vaqtida olinadi, hammasi o'zi almashadi
export type SeasonId = 'yangiyil' | 'qish' | 'bahor' | 'yoz' | 'kuz'
export interface Season { id: SeasonId; look: string; title: string; text: string; /** "Yangi yilgacha 4 kun" kabi haqiqiy sanoq */ count: string | null }

/** Bugungi sana Toshkentda: 2026-12-27 */
export const today = (at = Date.now()) => new Date(at + 5 * 3600000).toISOString().slice(0, 10)
/** Shu sanagacha necha kun: 0 bo'lsa bugun, manfiy bo'lsa o'tgan */
export const daysTo = (d: string, at = Date.now()) => Math.round((Date.parse(d) - Date.parse(today(at))) / 86400000)

export function seasonOf(at = Date.now()): Season {
  const d = today(at), y = Number(d.slice(0, 4)), md = d.slice(5)
  if (md >= '12-10') { const n = daysTo(`${y + 1}-01-01`, at); return { id: 'yangiyil', look: 'archa', title: 'Yangi yil yaqin!', text: "Bayram dasturxoni uchun kerakli narsalarni oldindan oling", count: n === 1 ? 'Ertaga Yangi yil' : `Yangi yilgacha ${n} kun` } }
  if (md <= '01-10') return { id: 'yangiyil', look: 'archa', title: `Yangi ${y}-yil bilan!`, text: "Uyingizga baraka, dasturxoningizga to'kinlik tilaymiz", count: null }
  if (md <= '02-29' || md >= '12-01') return { id: 'qish', look: 'qor', title: 'Sovuqda uyda qoling', text: "Kerakli narsalarni shu yerdan tanlang", count: null }
  if (md <= '05-31') { const n = daysTo(`${y}-03-21`, at); return md >= '03-10' && n >= 0 ? { id: 'bahor', look: 'bahor', title: 'Navro\'z muborak!', text: "Bayram dasturxoni uchun hammasi shu yerda", count: n > 0 ? `Navro'zgacha ${n} kun` : "Bugun Navro'z" } : { id: 'bahor', look: 'bahor', title: 'Bahor keldi', text: "Yangi narsalarni ko'rib chiqing", count: null } }
  if (md <= '08-31') return { id: 'yoz', look: 'quyosh', title: 'Yozgi salqinlik', text: 'Salqin narsalarni shu yerdan tanlang', count: null }
  return { id: 'kuz', look: 'kuz', title: "Kuz to'kinligi", text: "Mavsumning eng yaxshilari shu yerda", count: null }
}

/** Reklama ranglari. bg: fon, ink: yozuv, acc: muhr va bezak */
export interface Look { id: string; label: string; bg: string; ink: string; acc: string }
export const LOOKS: Look[] = [
  { id: 'brend', label: "Do'kon rangi", bg: 'var(--brand)', ink: 'var(--on)', acc: 'color-mix(in srgb, var(--on) 22%, var(--brand))' },
  { id: 'olov', label: 'Chegirma', bg: '#D3212C', ink: '#FFFFFF', acc: '#FFD83D' },
  { id: 'archa', label: 'Yangi yil', bg: '#0F4433', ink: '#FFFFFF', acc: '#F2C14B' },
  { id: 'tun', label: 'Tungi', bg: '#1E2056', ink: '#FFFFFF', acc: '#8E9BFF' },
  { id: 'quyosh', label: 'Quyosh', bg: '#FFC629', ink: '#2B1C00', acc: '#FFFFFF' },
  { id: 'qor', label: 'Qor', bg: '#CBE4F4', ink: '#10304A', acc: '#FFFFFF' },
  { id: 'bahor', label: 'Bahor', bg: '#D6EFC3', ink: '#193B21', acc: '#FF8FB1' },
  { id: 'gul', label: 'Atirgul', bg: '#FFCEDB', ink: '#4E1029', acc: '#E23B6E' },
  { id: 'kuz', label: 'Kuz', bg: '#E8762B', ink: '#2A1000', acc: '#FFE0A8' },
]
export const lookOf = (id?: string | null) => LOOKS.find((l) => l.id === id) ?? LOOKS[0]
/** Reklama hali kuchdami va necha kun qolgan */
export const untilText = (d?: string | null) => { if (!d) return null; const n = daysTo(d); return n < 0 ? null : n === 0 ? 'Bugun oxirgi kun' : `${n} kun qoldi` }
export const running = (b: { until?: string | null }) => !b.until || daysTo(b.until) >= 0
