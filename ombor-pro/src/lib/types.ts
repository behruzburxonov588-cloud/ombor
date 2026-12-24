export type Role = 'owner' | 'seller'
export type PayMethod = 'cash' | 'card' | 'debt'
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
}

/** Markaziy bank kursi bilan moslash natijasi */
/** AI javobi: matn, eshitilgan gap (ovoz) va kirim qoralamasi */
export interface AiRecvItem { name: string; qty: number; unit: string; buy?: number | null; sell?: number | null }
export interface AiReply { text: string; left: number; heard?: string | null; receive?: { supplier?: string | null; items: AiRecvItem[] } | null }

export interface UsdSync { cbu: number | null; date: string | null; rate: number; auto: boolean; markup: number; changed: number; hist?: { d: string; v: number }[] }

export interface Membership { shop: Shop; role: Role }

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
  min_stock: number
  photo_url: string | null
  size: string | null
  color: string | null
  attrs?: Record<string, string>   // do'kon turiga qarab: kafolat, proba, artikul, seriya...
  expires_on?: string | null       // yaroqlilik muddati (YYYY-MM-DD)
}

export interface Contact { id: string; kind: ContactKind; name: string; phone: string | null; balance: number }

export interface CartLine { product: Product; qty: number; price: number }

export interface SaleItem { name: string; unit: string; qty: number; price: number; total: number }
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

export interface Member { user_id: string; role: Role; full_name: string | null; phone: string | null; active: boolean }
export interface Device { id: string; name: string | null; device_key: string; last_seen: string; paid_extra: boolean }
export interface HistoryRow { at: string; text: string; amount: number }
// 2-versiya hisobotlari
export interface CustomerStat { id: string; name: string; phone: string | null; visits: number; spent: number; last: number; since: string; debt: number }
export interface StaffStat { name: string; role: string; sales: number; checks: number; items: number }
export interface HeatCell { dow: number; hour: number; count: number }

export interface AdminShop extends Shop {
  owner_phone: string | null; owner_name?: string | null; device_count: number
  members?: number; products?: number; last_seen?: string | null
  today_total?: number; today_count?: number; month_total?: number; created_at?: string
}
export interface AdminCode { code: string; months: number; created_at: string; used_at: string | null; shop_name: string | null }
export interface ReceiptLine { id: string; product_id: string; name: string; unit: string; qty: number; buy_price: number }
export interface ReceiptDoc { id: string; created_at: string; supplier_name: string | null; total: number; paid: number; canceled_at: string | null; items: ReceiptLine[] }

export interface TodayStats { total: number; count: number }

export interface ProfitItem { name: string; unit: string; qty: number; revenue: number; cost: number; profit: number }
export interface ProfitReport { revenue: number; cost: number; profit: number; expenses: number; net: number; count: number; items: ProfitItem[] }
export interface StockLog { id: string; kind: 'kirim' | 'sotuv' | 'tuzatish' | 'yangi' | 'qaytdi'; delta: number; stock_after: number; price: number | null; note: string | null; created_at: string }
export interface Expense { id: string; amount: number; category: string; note: string | null; created_at: string }
export interface ShopRequest { id: string; shop_id: string; shop_name?: string; owner_phone?: string | null; kind: 'device' | 'extend' | 'plan' | 'ai'; amount: number; note: string | null; status: 'pending' | 'approved' | 'rejected'; created_at: string }
export interface ProductStat { id: string; name: string; unit: string; stock: number; min_stock: number; sell_price: number; buy_price: number | null; photo_url: string | null; sold: number; revenue: number; profit: number | null; last_sold: string | null; last_sold_ever: string | null }

/** Muddatli to'lov jadvali: boshlang'ich to'lovdan keyin qolgani oyma-oy */
export interface Installment {
  id: string; contact_id: string; contact_name?: string | null; sale_id: string | null; sale_number?: number | null
  total: number; down: number; months: number; monthly: number; start_date: string; paid: number; created_at: string; closed_at: string | null
}
