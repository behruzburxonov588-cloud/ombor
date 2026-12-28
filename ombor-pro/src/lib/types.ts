import type { AlertCfg, BranchKind, Job, Perm } from '../net/types'

export type Role = 'owner' | 'seller'
export type PayMethod = 'cash' | 'card' | 'debt' | 'mix'
/** Chek qanday to'langani: naqd, karta, qarzga */
export interface Pays { cash: number; card: number; debt: number }
export type ContactKind = 'customer' | 'supplier'

export interface User { id: string; phone: string; name: string }

export interface Shop {
  id: string
  name: string
  shop_type: string
  phone: string | null
  address: string | null
  device_limit: number
  paid_until: string
  blocked: boolean
  receipt_footer: string | null
  plan?: number
  admin_note?: string | null
  usd_rate?: number   // 1 $ necha so'm (0 = dollar ishlatilmaydi)
  ai_until?: string | null // AI yordamchi shu sanagacha ishlaydi (sinov yoki to'langan)
  usd_auto?: boolean  // Markaziy bank kursi bo'yicha o'zi yangilanadi
  usd_markup?: number // Markaziy bank kursiga qo'shiladigan ustama (so'm)
  usd_updated_at?: string | null
  trial_from?: string | null // sinov boshlangan kun (21 kun, har hafta keyingi versiya)
  parent_id?: string | null  // filial bo'lsa, bosh do'kon
  kind?: BranchKind
  photo_url?: string | null
  lat?: number | null
  lng?: number | null
  hours?: string | null
  opened_on?: string | null
  manager_id?: string | null
  /** Vaqtincha yopiq: savdo qilinmaydi */
  closed?: boolean
  close_note?: string | null
  archived_at?: string | null
  settings?: ShopSettings
}

export interface BonusCfg { on: boolean; base: number; silver: number; gold: number }
export type AiMode = 'off' | 'ask' | 'auto'
export interface AiCfg { off?: boolean; mode?: Record<string, AiMode>; seller?: Record<string, boolean> }
export interface TgCfg { daily?: boolean; shift?: boolean; low?: boolean; off?: boolean; back?: boolean; week?: boolean; web?: boolean; time?: string }
export interface ShopSettings { bonus?: BonusCfg; ai?: AiCfg; tg?: TgCfg; logo?: string | null; cats?: { id: string; name: string }[]; alerts?: AlertCfg; web?: { branches?: boolean; main?: string } }

/** Markaziy bank kursi bilan moslash natijasi */
/** AI javobi: matn, eshitilgan gap (ovoz) va kirim qoralamasi */
export interface AiRecvItem { name: string; qty: number; unit: string; buy?: number | null; sell?: number | null }
/** AI taklif qilgan ish: ruxsatga qarab so'rab yoki o'zi bajariladi */
export interface AiAction { kind: 'price' | 'exp' | 'debt' | 'order'; name?: string | null; amount?: number | null; note?: string | null; method?: 'cash' | 'card' | null }
export interface AiReply { text: string; left: number; heard?: string | null; receive?: { supplier?: string | null; items: AiRecvItem[] } | null; action?: AiAction | null }

export interface UsdSync { cbu: number | null; date: string | null; rate: number; auto: boolean; markup: number; changed: number; fresh?: boolean; hist?: { d: string; v: number }[] }

export interface Membership { shop: Shop; role: Role; job?: Job | null; perms?: Partial<Record<Perm, boolean>> }

export interface Product {
  id: string
  name: string
  barcode: string | null
  category: string | null
  unit: string
  is_weighed: boolean
  buy_price: number
  sell_price: number
  stock: number
  reserved?: number                // onlayn buyurtmalar uchun band qilingani
  min_stock: number
  photo_url: string | null
  size: string | null
  color: string | null
  attrs?: Record<string, string>   // do'kon turiga qarab: kafolat, proba, artikul, seriya...
  expires_on?: string | null       // yaroqlilik muddati (YYYY-MM-DD)
  wholesale_price?: number         // ulgurji narx (0 = yo'q)
  supplier_id?: string | null      // odatda kimdan olinadi
}

export interface Contact { id: string; kind: ContactKind; name: string; phone: string | null; balance: number; bonus?: number; address?: string | null; note?: string | null; photo_url?: string | null; archived?: boolean }

/** sum: chegirma va bonusdan keyingi qator summasi (bo'lmasa qty × price) */
export interface CartLine { product: Product; qty: number; price: number; sum?: number; off?: Off }
/** Qatorga yoki chekka chegirma: foiz yoki summa */
export interface Off { pct?: number; sum?: number }
export interface SoldResult { id: string; number: number; total: number; earned: number; balance: number | null }

// ===== Qarz daftari =====
/** Ochiq qarz qatori: chek, kirim yoki qo'lda qo'shilgan qarz */
export interface DebtCredit { id: string; contact_id: string; at: string; amount: number; due_on: string | null; number: number | null; note: string | null; inst: boolean }
export interface DebtBook { credits: DebtCredit[]; last: { contact_id: string; at: string; amount: number }[]; paid_today: number }
export type LedgerKind = 'sale' | 'return' | 'receipt' | 'receipt_cancel' | 'pay' | 'refund' | 'cancel' | 'add'
export interface LedgerRow { id: string; kind: LedgerKind; at: string; delta: number; amount: number; total: number | null; paid: number | null; method: string | null; number: number | null; due_on: string | null; note: string | null; canceled: boolean; who: string | null; items: SaleItem[] | null }
export interface DebtDone { id: string; before: number; after: number }

// ===== Hisobot, chiqim, faoliyat =====
/** null = sotuvchiga ko'rinmaydi */
export interface DayRow { day: string; revenue: number; profit: number | null; checks: number; cash: number; card: number; debt: number; off: number; debt_in: number; debt_out: number; expenses: number | null; loss: number | null }
export interface StockMove { id: string; product_id: string; name: string; unit: string; qty: number; price: number | null; note: string | null; created_at: string }
export interface ActivityRow { id: string; who: string | null; kind: string; text: string; amount: number | null; created_at: string }

/** qty va total: hozir mijozda qolgani; returned va returned_sum: keyin qaytarilgani */
export interface SaleItem { id?: string; name: string; unit: string; qty: number; price: number; total: number; returned?: number; returned_sum?: number }
/** Chekdan ayrim tovarlar qaytarilgani: pul qayerdan qaytgani bilan yozilib qoladi. refund = oldin to'langan qarzdan naqd qaytgani */
export interface SaleReturn { id: string; at: string; amount: number; cash: number; card: number; debt: number; refund: number; items: { name: string; unit: string; qty: number; total: number }[] }
/** Almashtirish natijasi. pay: mijoz qo'shgan farq; cash/card: mijozga qaytadigan; debt: qarzidan ayirilgan */
export interface ExchangeDone { sale: string; number: number; total: number; back: number; pay: number; cash: number; card: number; debt: number }
export interface ReturnDone { amount: number; cash: number; card: number; debt: number; refund: number; full: boolean }
export interface Sale {
  id: string
  number: number
  pay_method: PayMethod
  total: number
  given: number | null
  created_at: string
  contact_name: string | null
  seller_name: string | null
  items: SaleItem[]
  returned_at?: string | null
  pays?: Pays
  discount?: number
  bonus_used?: number
  bonus_earned?: number
  /** Qarzga sotilganda: qaytarish kuni, izoh va shu chekdan keyingi jami qarz */
  due_on?: string | null
  note?: string | null
  debt_after?: number
  contact_id?: string | null
  returns?: SaleReturn[]
}

export interface ReceiveRow {
  product_id: string | null
  category?: string | null
  attrs?: Record<string, string>
  expires_on?: string | null
  name: string
  unit: string
  qty: number
  buy: number
  sell: number
  size?: string
  color?: string
  barcode?: string
  photo_url?: string | null
}

export interface Member { user_id: string; role: Role; full_name: string | null; phone: string | null; active: boolean; job?: Job | null; perms?: Partial<Record<Perm, boolean>> }
export interface Device { id: string; name: string | null; device_key: string; last_seen: string; paid_extra: boolean }
export interface HistoryRow { at: string; text: string; amount: number }
// 2-versiya hisobotlari
export interface CustomerStat { id: string; name: string; phone: string | null; visits: number; spent: number; last: number; since: string; debt: number; bonus: number }
export interface StaffStat { name: string; role: string; sales: number; checks: number; items: number; off: number; back: number }
export interface HeatCell { dow: number; hour: number; count: number }

export interface AdminShop extends Shop {
  owner_phone: string | null; owner_name?: string | null; device_count: number
  parent_name?: string | null
  members?: number; products?: number; last_seen?: string | null
  today_total?: number; today_count?: number; month_total?: number; created_at?: string
}
export interface AdminCode { code: string; months: number; created_at: string; used_at: string | null; shop_name: string | null }
export interface ReceiptLine { id: string; product_id: string; name: string; unit: string; qty: number; buy_price: number }
export interface ReceiptDoc { id: string; created_at: string; supplier_name: string | null; total: number; paid: number; canceled_at: string | null; items: ReceiptLine[] }

export interface TodayStats { total: number; count: number }

export interface ProfitItem { name: string; unit: string; qty: number; revenue: number; cost: number; profit: number }
export interface ProfitReport { revenue: number; cost: number; profit: number; expenses: number; loss: number; net: number; debt: number; count: number; items: ProfitItem[] }
export interface StockLog { id: string; kind: 'kirim' | 'sotuv' | 'tuzatish' | 'yangi' | 'qaytdi' | 'kochdi' | 'chiqim'; delta: number; stock_after: number; price: number | null; note: string | null; created_at: string }
export interface Expense { id: string; amount: number; category: string; note: string | null; created_at: string; from_cash?: boolean }
export interface ShopRequest { id: string; shop_id: string; shop_name?: string; owner_phone?: string | null; kind: 'device' | 'extend' | 'plan' | 'ai' | 'pay' | 'web'; plan?: number | null; sum?: number | null; photo?: string | null; reason?: string | null; decided_at?: string | null; amount: number; note: string | null; status: 'pending' | 'approved' | 'rejected'; created_at: string }
export interface ProductStat { id: string; name: string; unit: string; stock: number; min_stock: number; sell_price: number; buy_price: number | null; photo_url: string | null; sold: number; revenue: number; profit: number | null; last_sold: string | null; last_sold_ever: string | null }

/** Muddatli to'lov jadvali: boshlang'ich to'lovdan keyin qolgani oyma-oy */
export interface Installment {
  id: string; contact_id: string; contact_name?: string | null; sale_id: string | null; sale_number?: number | null
  total: number; down: number; months: number; monthly: number; start_date: string; paid: number; created_at: string; closed_at: string | null
}

// ===== Smena =====
export interface ShiftStats {
  checks: number; cash: number; card: number; debt: number; off: number; back: number; back_n: number
  out: number; debt_in: number; debt_out: number; put: number; took: number; expected: number
}
export interface Shift {
  id: string; opened_name: string | null; opened_at: string; start_cash: number
  closed_name: string | null; closed_at: string | null; counted: number | null; expected: number | null; note: string | null; stats: ShiftStats
}
export interface CashMove { id: string; amount: number; note: string | null; created_at: string }

// ===== Sanash va Excel =====
export interface CountRow { product_id: string; counted: number; seen: number }
export interface CountDoc { id: string; who: string | null; items: number; minus: number; plus: number; created_at: string }
export interface ImportRow { product_id: string | null; name: string; barcode: string | null; category: string | null; unit: string; buy: number; sell: number; stock: number | null; min: number | null }

// ===== Tarif to'lovi (narx, karta va bot nomini admin kiritadi) =====
export interface PayInfo { p1: number; p2: number; p3: number; rate: number; card?: string; holder?: string; bot?: string; click?: string; payme?: string; phone?: string; web_price?: number; web_trial?: number }

// ===== Telegram, AI, filiallar =====
export interface TgChat { chat_id: number; name: string | null; created_at: string }
export interface AiLog { id: string; what: string; who: string | null; created_at: string }
export interface Transfer { id: string; from_shop: string; to_shop: string; items: { name: string; unit: string; qty: number }[]; total: number; created_at: string }
export interface NetShop { id: string; name: string; address: string | null; main: boolean; revenue: number; cost: number; checks: number; cash: number; card: number; debt: number; off: number; expenses: number; stock_value: number; low: number; debts: number }
export interface NetReport { shops: NetShop[]; days: { day: string; revenue: number; profit: number; checks: number }[]; top: { name: string; unit: string; qty: number; revenue: number; profit: number }[] }
