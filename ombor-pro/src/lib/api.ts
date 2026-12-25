import type { Installment, UsdSync, AiReply,
  AdminCode, AdminShop, ReceiptDoc, CartLine, Contact, ContactKind, Device, HistoryRow, Member, Membership, PayMethod,
  Product, ProfitReport, ReceiveRow, Sale, Shop, StockLog, Expense, ShopRequest, ProductStat, TodayStats, User, CustomerStat, StaffStat, HeatCell,
  Pays, SoldResult, Shift, CashMove, CountRow, CountDoc, ImportRow, PayInfo, TgChat, AiLog, Transfer, NetReport, ShopSettings,
  DebtBook, DebtDone, LedgerRow, DayRow, StockMove, ActivityRow,
} from './types'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'
import { createSupabaseApi } from './api-supabase'
import { createLocalApi } from './api-local'

/** id: bitta sotuv urinishi raqami. Qayta yuborilsa ikkinchi chek ochilmaydi */
export interface SellExtra { pays?: Pays; bonus?: number; due?: string | null; note?: string | null; id?: string }

export interface Api {
  mode: 'supabase' | 'demo'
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
  addSeller(shopId: string, phone: string): Promise<string>
  setMemberActive(shopId: string, userId: string, active: boolean): Promise<void>
  // mahsulotlar
  products(shopId: string): Promise<Product[]>
  saveProduct(shopId: string, p: Partial<Product> & ({ name: string } | { id: string })): Promise<Product>
  archiveProduct(shopId: string, id: string): Promise<void>
  uploadPhoto(shopId: string, file: Blob): Promise<string>
  receive(shopId: string, rows: ReceiveRow[], supplierId: string | null, paid: number): Promise<void>
  receiptsList(shopId: string): Promise<ReceiptDoc[]>
  receiptUpdateItem(itemId: string, qty: number, buy: number): Promise<void>
  receiptCancel(receiptId: string): Promise<void>
  // savdo
  sell(shopId: string, lines: CartLine[], method: PayMethod, contactId: string | null, given: number | null, extra?: SellExtra): Promise<SoldResult>
  sales(shopId: string, day: string): Promise<Sale[]>
  todayStats(shopId: string): Promise<TodayStats>
  /** refund: mijozga naqd qaytariladigan qarz to'lovi */
  returnSale(saleId: string): Promise<{ refund: number }>
  productHistory(shopId: string, productId: string): Promise<StockLog[]>
  productStats(shopId: string, days: number): Promise<ProductStat[]>
  // foyda va xarajatlar
  profitReport(shopId: string, from: Date, to: Date): Promise<ProfitReport>
  expenses(shopId: string, from: Date, to: Date): Promise<Expense[]>
  addExpense(shopId: string, amount: number, category: string, note: string | null, fromCash: boolean): Promise<void>
  deleteExpense(shopId: string, id: string): Promise<void>
  // smena
  shiftCurrent(shopId: string): Promise<Shift | null>
  shiftOpen(shopId: string, start: number): Promise<void>
  shiftMove(shopId: string, amount: number, note: string | null): Promise<void>
  shiftMoves(shiftId: string): Promise<CashMove[]>
  shiftClose(shopId: string, counted: number, note: string | null): Promise<Shift>
  shiftList(shopId: string): Promise<Shift[]>
  // sanash va Excel
  applyCount(shopId: string, rows: CountRow[]): Promise<{ items: number; minus: number; plus: number }>
  countList(shopId: string): Promise<CountDoc[]>
  importProducts(shopId: string, rows: ImportRow[], mode: 'add' | 'set'): Promise<{ added: number; updated: number }>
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
  stockOut(shopId: string, rows: { product_id: string; qty: number }[], reason: string, note: string | null): Promise<{ items: number; total: number }>
  stockOuts(shopId: string): Promise<StockMove[]>
  dayReport(shopId: string, from: Date, to: Date): Promise<DayRow[]>
  activity(shopId: string, before?: string): Promise<ActivityRow[]>
  backup(shopId: string): Promise<Record<string, unknown>>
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
  createBranch(shopId: string, name: string, address: string): Promise<string>
  transfer(from: string, to: string, items: { product_id: string; qty: number }[]): Promise<void>
  transfers(shopId: string): Promise<Transfer[]>
  networkReport(shopId: string, from: Date, to: Date): Promise<NetReport>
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
const ONCE = ['stockOut', 'addExpense', 'receive', 'importProducts', 'applyCount', 'transfer', 'shiftOpen', 'shiftMove', 'shiftClose', 'returnSale', 'receiptCancel', 'saveProduct', 'saveContact', 'payDebt', 'addDebt', 'cancelPayment', 'createBranch', 'sell', 'sellInstallment'] as const
function once(a: Api): Api {
  const run = new Map<string, Promise<unknown>>(), out = { ...a } as unknown as Record<string, unknown>
  for (const k of ONCE) {
    const f = (a[k] as (...x: unknown[]) => Promise<unknown>).bind(a)
    out[k] = (...x: unknown[]) => {
      const key = k + JSON.stringify(x), was = run.get(key)
      if (was) return was
      const p = f(...x); run.set(key, p)
      p.then(() => setTimeout(() => run.delete(key), 500), () => run.delete(key))
      return p
    }
  }
  return out as unknown as Api
}
export const api: Api = once(base)

export const errText = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? String(e)
  if (/Invalid login credentials/i.test(m)) return "Telefon raqam yoki parol noto'g'ri"
  if (/already registered|already exists/i.test(m)) return "Bu raqam bilan avval ro'yxatdan o'tilgan. Kirish bo'limidan kiring"
  if (/Password should be/i.test(m)) return "Parol kamida 6 belgidan iborat bo'lsin"
  if (/Failed to fetch|NetworkError/i.test(m)) return "Internet bilan aloqa yo'q. Qayta urinib ko'ring"
  return m
}
