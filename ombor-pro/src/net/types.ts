import type { Member, PayMethod } from '../lib/types'

// ===== Ruxsatlar (serverdagi job_can bilan bir xil) =====
export const PERMS = [
  ['sell', 'Sotish', 'Kassada savdo qilish'], ['discount', 'Chegirma berish', 'Narxni tushirib sotish'], ['return', 'Tovar qaytarish', 'Chekni qaytarish va almashtirish'],
  ['debt', "Qarz va to'lov", "Qarz yozish, to'lov olish"], ['stock', 'Ombor', "Kirim, chiqim, sanash, tovar qo'shish"], ['price', 'Narx va qoldiq', "Narx va qoldiqni o'zgartirish"],
  ['transfer', "Filialga tovar jo'natish", "Tovar jo'natish va qabul qilish"], ['buy', 'Kelish narxini ko\'rish', 'Tovar qanchaga kelgani'], ['profit', "Foydani ko'rish", 'Foyda, kelish narxi va xarajat'],
  ['report', 'Hisobotlar', "Savdo hisobotini ko'rish"], ['staff', 'Xodimlar', "Xodim qo'shish va ruxsat berish"], ['settings', 'Filial sozlamasi', "Filial ma'lumotini o'zgartirish"],
] as const
export type Perm = typeof PERMS[number][0]
export type Job = 'boshqaruvchi' | 'kassir' | 'omborchi' | 'hisobchi' | 'kuryer'
export const JOBS: [Job, string, string][] = [
  ['boshqaruvchi', 'Filial boshqaruvchisi', "Filialdagi hamma ish, xodim va sozlamadan tashqari"], ['kassir', 'Kassir', "Sotadi, qaytaradi, qarz to'lovini oladi"],
  ['omborchi', 'Omborchi', "Kirim, chiqim va o'tkazma"], ['hisobchi', 'Hisobchi', "Hisobot va foydani ko'radi"], ['kuryer', 'Kuryer', 'Faqat onlayn buyurtmalar'],
]
const JOB: Record<Job, Perm[]> = {
  boshqaruvchi: ['buy', 'profit', 'sell', 'discount', 'return', 'debt', 'stock', 'price', 'transfer', 'report'], kassir: ['sell', 'discount', 'return', 'debt'],
  omborchi: ['buy', 'stock', 'transfer'], hisobchi: ['buy', 'profit', 'debt', 'report'], kuryer: [],
}
const OLD: Perm[] = ['buy', 'sell', 'discount', 'return', 'debt', 'stock', 'report'] // lavozim berilmagan eski sotuvchi
export const jobCan = (job: Job | null | undefined, k: Perm) => (job ? JOB[job] : OLD).includes(k)
export const jobName = (role: string, job?: string | null) => role === 'owner' ? 'Biznes egasi' : JOBS.find((j) => j[0] === job)?.[1] ?? 'Sotuvchi'
export const canDo = (m: Pick<Member, 'role' | 'job' | 'perms'> | null | undefined, k: Perm) => !!m && (m.role === 'owner' || (m.perms?.[k] ?? jobCan(m.job, k)))
export const DENY: Record<Perm, string> = {
  sell: 'Sizga sotish ruxsati berilmagan', discount: 'Sizga chegirma berish ruxsati berilmagan', return: 'Sizga tovar qaytarish ruxsati berilmagan', debt: 'Sizga qarz bilan ishlash ruxsati berilmagan',
  stock: 'Sizga ombor bilan ishlash ruxsati berilmagan', price: "Narx va qoldiqni o'zgartirish ruxsati berilmagan", transfer: "Sizga filiallararo o'tkazma ruxsati berilmagan", buy: "Kelish narxini ko'rish ruxsati berilmagan",
  profit: "Sizga foydani ko'rish ruxsati berilmagan", report: "Sizga hisobot ko'rish ruxsati berilmagan", staff: 'Sizga xodimlarni boshqarish ruxsati berilmagan', settings: "Filial ma'lumotini faqat ega o'zgartiradi",
}

// ===== Filiallar =====
export type BranchKind = 'dokon' | 'ombor' | 'nuqta' | 'markaz'
export const KINDS: Record<BranchKind, string> = { dokon: "Do'kon", ombor: 'Ombor', nuqta: 'Savdo nuqtasi', markaz: 'Markaziy ombor' }
export interface Branch {
  id: string; main: boolean; name: string; kind: BranchKind; photo_url: string | null; logo: string | null; phone: string | null; address: string | null; lat: number | null; lng: number | null
  hours: string | null; opened_on: string | null; closed: boolean; close_note: string | null; archived_at: string | null; manager_id: string | null; manager: string | null
  /** mine: shu odam a'zo; owner: egasi. Boshqasining faqat nomi ko'rinadi */
  mine: boolean; owner: boolean
}
export type BranchData = Partial<Pick<Branch, 'name' | 'kind' | 'photo_url' | 'logo' | 'phone' | 'address' | 'lat' | 'lng' | 'hours' | 'opened_on' | 'manager_id'>> & { copy?: boolean }
/** null = ko'rish ruxsati yo'q */
export interface BoardShop {
  id: string; name: string; main: boolean; profit_ok: boolean; revenue: number; checks: number; cash: number; card: number; debt: number; off: number; cost: number | null; expenses: number | null; loss: number | null
  t_revenue: number; t_checks: number; t_net: number | null; stock_value: number; low: number; debts: number; staff: number; web_today: number; web_open: number; shift_open: boolean; trend: { day: string; v: number }[]
}
export interface Board { shops: BoardShop[]; transit: number }
export interface StockNet { key: string; name: string; unit: string; photo: string | null; barcode: string | null; total: number; way: number; rows: { shop: string; id: string; stock: number; reserved: number; min: number; sell: number; exp: string | null }[] }

// ===== O'tkazma =====
export type MoveStatus = 'draft' | 'sent' | 'road' | 'done' | 'part' | 'canceled'
export const MOVE: Record<MoveStatus, [string, string]> = { draft: ['Qoralama', 'info'], sent: ['Yuborildi', 'warn'], road: ["Yo'lda", 'warn'], done: ['Qabul qilindi', 'ok'], part: ['Qisman qabul qilindi', 'warn'], canceled: ['Bekor qilindi', 'bad'] }
export interface MoveItem { id?: string; product_id: string | null; name: string; unit: string; barcode: string | null; qty: number; got: number; damaged: number; missing: number; back: number }
export interface Move {
  id: string; number: number | null; from_shop: string; to_shop: string; from_name: string; to_name: string; status: MoveStatus; closed: boolean; note: string | null; total: number | null
  created_at: string; created_name: string | null; sent_at: string | null; sent_name: string | null; road_at: string | null; received_at: string | null; received_name: string | null; canceled_at: string | null; canceled_name: string | null; cancel_note: string | null
  can_send: boolean; can_receive: boolean; items: MoveItem[]
}
/** Hali yetib bormagani */
export const onWay = (i: MoveItem) => Math.round((i.qty - i.got - i.damaged - i.missing - i.back) * 1000) / 1000
export interface GotRow { id: string; got: number; damaged: number; missing: number }

// ===== Xodim, mijoz =====
export interface StaffMan { user_id: string; name: string | null; phone: string | null; role: 'owner' | 'seller'; branches: { shop: string; name: string; role: 'owner' | 'seller'; job: Job | null; perms: Partial<Record<Perm, boolean>>; active: boolean }[] }
export interface CustRow { id: string; name: string; phone: string | null; photo_url: string | null; address: string | null; note: string | null; visits: number; spent: number; last_at: string | null; last: number; since: string; debt: number; bonus: number }
export interface CustCard {
  fav: { name: string; unit: string; qty: number; total: number; times: number }[]
  sales: { id: string; number: number; total: number; pay_method: PayMethod; pay_debt: number; created_at: string; returned_at: string | null; goods: string | null }[]
  pays: { id: string; amount: number; method: string; kind: 'pay' | 'refund' | 'cancel'; note: string | null; created_at: string }[]
  branches: { shop: string; name: string; id: string; debt: number; spent: number; visits: number; last_at: string | null }[]
}
export interface CustFound { name: string; phone: string | null; address: string | null; note: string | null; photo_url: string | null; shop: string; debt: number }

// ===== Ogohlantirish =====
export type AlertKind = 'out' | 'low' | 'exp' | 'way' | 'kassa' | 'web' | 'tarif' | 'qarz'
export interface Alert { k: AlertKind; id?: string; t: string; n?: number; u?: string; d?: number; min?: number; at?: string }
/** Yozilmagani yoqilgan hisoblanadi; block: muddati o'tgan tovar sotilmaydi */
export interface AlertCfg { out?: boolean; low?: boolean; exp?: boolean; way?: boolean; kassa?: boolean; web?: boolean; tarif?: boolean; qarz?: boolean; days?: number; block?: boolean }

// ===== Zaxira, yordam, admin =====
export interface BackupRow { day: string; size: number; info: { products?: number; sales?: number; contacts?: number }; at: string }
export interface BackupCheck { t: string; baza: number; nusxa: number; ok: boolean }
export interface SupportRow { id: string; body: string; answer: string | null; answered_at: string | null; created_at: string; who?: string | null; phone?: string | null; shop?: string }
export type Limits = Partial<Record<'b1' | 'b2' | 'b3' | 's1' | 's2' | 's3' | 'branches' | 'staff', number | null>>
export interface AdminBoard {
  businesses: number; active: number; branches: number; trial: number; soon: number; expired: number; web: number; web_trial: number; support: number; limits: Limits; own: Record<string, Limits>
  revenue: { m: string; web: number | null; tarif: number | null }[]; log: { id: string; shop: string | null; what: string; note: string | null; at: string; who: string }[]
}

export interface NetApi {
  branches(shopId: string): Promise<{ limit: number; rows: Branch[] }>
  branchAdd(shopId: string, d: BranchData & { name: string }, op?: string): Promise<string>
  branchSave(shopId: string, d: BranchData): Promise<void>
  branchState(shopId: string, to: 'close' | 'open' | 'archive' | 'restore', note?: string | null): Promise<void>
  board(shopId: string, from: Date, to: Date): Promise<Board>
  stock(shopId: string): Promise<StockNet[]>
  copyCatalog(from: string, to: string, ids?: string[] | null): Promise<number>
  priceIn(shopId: string, productId: string, sell: number, whole: number | null, shops: string[]): Promise<number>
  moves(shopId: string): Promise<Move[]>
  moveSave(id: string, from: string, to: string, items: { product_id: string; qty: number }[], note: string | null, send: boolean): Promise<Move>
  moveRoad(id: string): Promise<Move>
  moveReceive(id: string, rows: GotRow[], note: string | null, op?: string): Promise<Move>
  moveCancel(id: string, note: string): Promise<Move>
  staff(shopId: string): Promise<StaffMan[]>
  staffSave(shopId: string, x: { phone: string; user?: string | null; job: Job; perms: Partial<Record<Perm, boolean>>; shops: string[] }): Promise<void>
  staffOff(shopId: string, userId: string): Promise<void>
  customers(shopId: string, archived?: boolean): Promise<CustRow[]>
  customer(shopId: string, id: string): Promise<CustCard>
  customerFind(shopId: string, phone: string): Promise<CustFound | null>
  customerArchive(shopId: string, id: string, on: boolean): Promise<void>
  alerts(shopId: string): Promise<Alert[]>
  backupAuto(shopId: string): Promise<boolean>
  backups(shopId: string): Promise<BackupRow[]>
  backupGet(shopId: string, day: string): Promise<Record<string, unknown>>
  backupCheck(shopId: string, data: Record<string, unknown>): Promise<BackupCheck[]>
  saleTime(saleId: string, at: string): Promise<void>
  supportSend(shopId: string, text: string): Promise<void>
  supportMine(shopId: string): Promise<SupportRow[]>
  adminSupport(id?: string, answer?: string): Promise<SupportRow[]>
  adminBoard(): Promise<AdminBoard>
  adminLimits(shopId: string | null, l: Limits): Promise<void>
}
