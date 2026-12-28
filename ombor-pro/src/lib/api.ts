import type { Installment, UsdSync, AiReply,
  AdminCode, AdminShop, ReceiptDoc, CartLine, Contact, ContactKind, Device, HistoryRow, Member, Membership, PayMethod,
  Product, ProfitReport, ReceiveRow, Sale, Shop, StockLog, Expense, ShopRequest, ProductStat, TodayStats, User, CustomerStat, StaffStat, HeatCell,
  Pays, SoldResult, Shift, CashMove, CountRow, CountDoc, ImportRow, PayInfo, TgChat, AiLog, ShopSettings,
  ReturnDone, ExchangeDone, DebtBook, DebtDone, LedgerRow, DayRow, StockMove, ActivityRow,
} from './types'
import type { OwnerWeb } from '../shop/types'
import type { NetApi } from '../net/types'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'
import { createSupabaseApi } from './api-supabase'
import { createLocalApi } from './api-local'

/** id: bitta sotuv urinishi raqami. Qayta yuborilsa ikkinchi chek ochilmaydi */
export interface SellExtra { pays?: Pays; bonus?: number; due?: string | null; note?: string | null; id?: string }

export interface Api {
  mode: 'supabase' | 'demo'
  /** Onlayn do'kon moduli */
  web: OwnerWeb
  /** Filiallar, o'tkazma, xodim ruxsati, ogohlantirish */
  net: NetApi
  // kirish
  currentUser(): Promise<User | null>
  signIn(phone: string, password: string): Promise<User>
  signUp(name: string, phone: string, password: string): Promise<User>
  signOut(): Promise<void>
  updateMe(name: string): Promise<void>
  changePassword(phone: string, old: string, next: string): Promise<void>
  onAuthChange(cb: () => void): () => void
  // do'kon
  myMembership(): Promise<Membership | null>
  /** Shu odam a'zo bo'lgan hamma do'kon va filiallar */
  myShops(): Promise<Membership[]>
  useShop(shopId: string): void
  createShop(name: string, type: string, code: string, ownerName: string, phone: string): Promise<void>
  updateShop(shopId: string, patch: Partial<Shop>): Promise<void>
  saveSettings(shopId: string, patch: Partial<ShopSettings>): Promise<void>
  setUsdRate(shopId: string, rate: number): Promise<number>
  // AI yordamchi (Gemini, 2-versiya)
  aiUsedToday(shopId: string): Promise<number>
  aiChat(shopId: string, messages: { role: 'user' | 'model'; text: string }[], media?: { mime: string; data: string } | null): Promise<AiReply>
  syncUsd(shopId: string): Promise<UsdSync>
  setUsdMode(shopId: string, auto: boolean, markup: number): Promise<UsdSync>
  registerDevice(shopId: string, key: string, name: string): Promise<'ok' | 'limit'>
  devices(shopId: string): Promise<Device[]>
  removeDevice(id: string): Promise<void>
  members(shopId: string): Promise<Member[]>
  // mahsulotlar
  products(shopId: string): Promise<Product[]>
  saveProduct(shopId: string, p: Partial<Product> & ({ name: string } | { id: string })): Promise<Product>
  archiveProduct(shopId: string, id: string): Promise<void>
  /** Ro'yxatdan olingan tovarlar: tarixi saqlanadi, qaytarish mumkin */
  archived(shopId: string): Promise<Product[]>
  unarchive(shopId: string, id: string): Promise<void>
  uploadPhoto(shopId: string, file: Blob): Promise<string>
  // op: shu ishning takrorlanmas raqami, pastdagi once() o'zi qo'yadi
  receive(shopId: string, rows: ReceiveRow[], supplierId: string | null, paid: number, op?: string): Promise<void>
  receiptsList(shopId: string): Promise<ReceiptDoc[]>
  receiptUpdateItem(itemId: string, qty: number, buy: number): Promise<void>
  receiptCancel(receiptId: string): Promise<void>
  // savdo
  sell(shopId: string, lines: CartLine[], method: PayMethod, contactId: string | null, given: number | null, extra?: SellExtra): Promise<SoldResult>
  sales(shopId: string, day: string): Promise<Sale[]>
  /** Chek raqami yoki mijoz ismi bo'yicha, eng yangisi oldin */
  findSales(shopId: string, q: string): Promise<Sale[]>
  todayStats(shopId: string): Promise<TodayStats>
  /** refund: mijozga naqd qaytariladigan qarz to'lovi */
  returnSale(saleId: string): Promise<{ refund: number }>
  /** Chekdagi ayrim tovarlarni qaytarish */
  returnItems(saleId: string, items: { id: string; qty: number }[], op?: string): Promise<ReturnDone>
  /** Tovarni qaytarib, o'rniga boshqasini berish: bitta amal. bad: qaytgani buzilgan, sotuvga qo'yilmaydi */
  exchange(saleId: string, back: { id: string; qty: number }[], lines: CartLine[], method: 'cash' | 'card' | 'debt', due: string | null, bad: boolean, op?: string): Promise<ExchangeDone>
  productHistory(shopId: string, productId: string): Promise<StockLog[]>
  productStats(shopId: string, days: number): Promise<ProductStat[]>
  // foyda va xarajatlar
  profitReport(shopId: string, from: Date, to: Date): Promise<ProfitReport>
  expenses(shopId: string, from: Date, to: Date): Promise<Expense[]>
  addExpense(shopId: string, amount: number, category: string, note: string | null, fromCash: boolean, op?: string): Promise<void>
  deleteExpense(shopId: string, id: string): Promise<void>
  // smena
  shiftCurrent(shopId: string): Promise<Shift | null>
  shiftOpen(shopId: string, start: number): Promise<void>
  shiftMove(shopId: string, amount: number, note: string | null, op?: string): Promise<void>
  shiftMoves(shiftId: string): Promise<CashMove[]>
  shiftClose(shopId: string, counted: number, note: string | null): Promise<Shift>
  shiftList(shopId: string): Promise<Shift[]>
  // sanash va Excel
  applyCount(shopId: string, rows: CountRow[], op?: string): Promise<{ items: number; minus: number; plus: number }>
  countList(shopId: string): Promise<CountDoc[]>
  importProducts(shopId: string, rows: ImportRow[], mode: 'add' | 'set', op?: string): Promise<{ added: number; updated: number }>
  // qarzlar
  contacts(shopId: string, kind: ContactKind): Promise<Contact[]>
  saveContact(shopId: string, c: { id?: string; kind: ContactKind; name: string; phone: string | null; address?: string | null; note?: string | null; photo_url?: string | null }): Promise<Contact>
  payDebt(shopId: string, contactId: string, amount: number, method: 'cash' | 'card', note?: string | null, id?: string): Promise<DebtDone>
  cancelPayment(shopId: string, paymentId: string, reason: string): Promise<void>
  addDebt(shopId: string, contactId: string, amount: number, due: string | null, note: string | null, id?: string): Promise<DebtDone>
  setDue(shopId: string, creditId: string, due: string | null): Promise<void>
  debtBook(shopId: string, kind: ContactKind): Promise<DebtBook>
  debtLedger(shopId: string, contactId: string): Promise<LedgerRow[]>
  // chiqim, hisobot, faoliyat, zaxira
  stockOut(shopId: string, rows: { product_id: string; qty: number }[], reason: string, note: string | null, op?: string): Promise<{ items: number; total: number }>
  stockOuts(shopId: string): Promise<StockMove[]>
  dayReport(shopId: string, from: Date, to: Date): Promise<DayRow[]>
  activity(shopId: string, before?: string): Promise<ActivityRow[]>
  backup(shopId: string): Promise<Record<string, unknown>>
  /** Do'kon ma'lumotini nusxadagi holatga qaytaradi */
  restore(shopId: string, data: Record<string, unknown>): Promise<Record<string, number>>
  sellInstallment(shopId: string, lines: CartLine[], contactId: string, down: number, downMethod: 'cash' | 'card', months: number, first: string, id?: string): Promise<{ id: string; number: number; total: number; monthly: number; rest: number }>
  installments(shopId: string, contactId?: string): Promise<Installment[]>
  history(shopId: string, contact: Contact): Promise<HistoryRow[]>
  // 2-versiya hisobotlari (faqat o'qish)
  v2Customers(shopId: string): Promise<CustomerStat[]>
  v2Staff(shopId: string, from: Date, to: Date): Promise<StaffStat[]>
  v2Heat(shopId: string, from: Date, to: Date): Promise<HeatCell[]>
  requestMore(shopId: string, kind: 'device' | 'extend' | 'plan' | 'ai', amount: number, note: string | null): Promise<void>
  myRequests(shopId: string): Promise<ShopRequest[]>
  // tarif to'lovi
  payInfo(): Promise<PayInfo>
  requestPay(shopId: string, plan: number, months: number, photo: Blob): Promise<void>
  payPhoto(path: string): Promise<string>
  // Telegram
  tgChats(shopId: string): Promise<TgChat[]>
  tgNewCode(shopId: string): Promise<string>
  tgRemove(shopId: string, chatId: number): Promise<void>
  tgTest(shopId: string): Promise<number>
  // AI nima qilgani
  aiLog(shopId: string, what: string, who: string): Promise<void>
  aiLogs(shopId: string): Promise<AiLog[]>
  // filiallar (3-versiya)
  // admin
  adminSetSettings(p: PayInfo): Promise<void>
  adminRequests(): Promise<ShopRequest[]>
  adminDecide(id: string, ok: boolean, reason?: string): Promise<void>
  adminSetAi(shopId: string, until: string | null): Promise<void>
  adminUpdateShop(shopId: string, patch: { plan?: number; device_limit?: number; paid_until?: string; note?: string }): Promise<void>
  adminCodes(): Promise<AdminCode[]>
  adminDeleteCode(code: string): Promise<void>
  isAdmin(): Promise<boolean>
  adminShops(): Promise<AdminShop[]>
  adminMakeCode(months: number): Promise<string>
  adminExtend(shopId: string, months: number): Promise<void>
  adminBlock(shopId: string, blocked: boolean): Promise<void>
  adminAddDeviceSlot(shopId: string, count: number): Promise<void>
}

const base: Api = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createSupabaseApi(SUPABASE_URL, SUPABASE_ANON_KEY)
  : createLocalApi()

// Pul yoki qoldiqni o'zgartiradigan ishlar: tugma ikki marta tez bosilsa ham bir marta bajariladi
const ONCE = ['returnItems', 'exchange', 'restore', 'stockOut', 'addExpense', 'receive', 'importProducts', 'applyCount', 'shiftOpen', 'shiftMove', 'shiftClose', 'returnSale', 'receiptCancel', 'saveProduct', 'saveContact', 'payDebt', 'addDebt', 'cancelPayment', 'sell', 'sellInstallment'] as const
// Internet uzilib, natija noma'lum qolsa, o'sha ish qayta bosilganda eski raqami bilan ketadi: baza uni ikkinchi marta yozmaydi.
// Son: shu ishning raqami nechanchi o'rinda turishi
const OP: Record<string, number> = { receive: 4, addExpense: 5, stockOut: 4, shiftMove: 3, applyCount: 2, importProducts: 3, returnItems: 2, exchange: 6 }
export const lost = (e: unknown) => /Failed to fetch|NetworkError|Load failed|timeout|network|aborted/i.test((e as { message?: string })?.message ?? '')
// Tovarning faqat raqami olinadi: savdodan keyin qoldig'i o'zgarsa ham, bu o'sha ish ekani taniladi
const keyOf = (k: string, x: unknown[]) => k + JSON.stringify(x, (n, v) => n === 'product' && v?.id ? v.id : v)
function once(a: Api): Api {
  const run = new Map<string, Promise<unknown>>(), ops = new Map<string, string>(), out = { ...a } as unknown as Record<string, unknown>
  for (const k of ONCE) {
    const f = (a[k] as (...x: unknown[]) => Promise<unknown>).bind(a)
    out[k] = (...x: unknown[]) => {
      const key = keyOf(k, x), was = run.get(key)
      if (was) return was
      if (OP[k]) { const op = ops.get(key) ?? crypto.randomUUID(); ops.set(key, op); x = [...x]; while (x.length < OP[k]) x.push(undefined); x[OP[k]] = op }
      const p = f(...x); run.set(key, p)
      p.then(() => { ops.delete(key); setTimeout(() => run.delete(key), 500) }, (e) => { if (!lost(e)) ops.delete(key); run.delete(key) })
      return p
    }
  }
  // Onlayn do'konda ham: tugma ikki marta tez bosilsa, bitta so'rov ketadi
  const w = { ...a.web } as unknown as Record<string, unknown>
  for (const k of ['start', 'publish', 'itemSave', 'step', 'done', 'subRequest', 'adminAct'] as const) {
    const f = a.web[k] as (...x: unknown[]) => Promise<unknown>
    w[k] = (...x: unknown[]) => { const key = k + JSON.stringify(x), was = run.get(key); if (was) return was; const p = f(...x), end = () => { run.delete(key) }; run.set(key, p); p.then(end, end); return p }
  }
  out.web = w
  // Filiallarda: ish raqami ham qo'yiladi, internet uzilib qayta bosilsa baza ikkinchi marta yozmaydi
  const NOP: Record<string, number> = { branchAdd: 2, moveReceive: 3 }, g = { ...a.net } as unknown as Record<string, unknown>
  for (const k of ['branchAdd', 'branchSave', 'branchState', 'copyCatalog', 'priceIn', 'moveSave', 'moveRoad', 'moveReceive', 'moveCancel', 'staffSave', 'staffOff', 'customerArchive', 'supportSend', 'adminSupport', 'adminLimits'] as const) {
    const f = a.net[k] as (...x: unknown[]) => Promise<unknown>
    g[k] = (...x: unknown[]) => {
      const key = 'net' + k + JSON.stringify(x), was = run.get(key); if (was) return was
      if (NOP[k]) { const op = ops.get(key) ?? crypto.randomUUID(); ops.set(key, op); x = [...x]; x[NOP[k]] = op }
      const p = f(...x); run.set(key, p)
      p.then(() => { ops.delete(key); run.delete(key) }, (e) => { if (!lost(e)) ops.delete(key); run.delete(key) }); return p
    }
  }
  out.net = g
  return out as unknown as Api
}
export const api: Api = once(base)

export const errText = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? String(e)
  if (/Invalid login credentials/i.test(m)) return "Telefon raqam yoki parol noto'g'ri"
  if (/already registered|already exists/i.test(m)) return "Bu raqam bilan avval ro'yxatdan o'tilgan. Kirish bo'limidan kiring"
  if (/Password should be/i.test(m)) return "Parol kamida 6 belgidan iborat bo'lsin"
  if (lost(e)) return "Internet bilan aloqa yo'q. Qayta urinib ko'ring"
  return m
}
