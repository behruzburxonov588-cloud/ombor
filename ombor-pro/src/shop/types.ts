// Onlayn do'kon turlari: mijoz sahifasi, do'kon egasi va admin bitta joydan oladi
export type WebStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'delivering' | 'done' | 'canceled' | 'rejected'
export type SubState = 'none' | 'trial' | 'active' | 'pending' | 'expired' | 'cancelled' | 'suspended'
export interface Zone { name: string; fee: number }
export interface WebConf {
  pickup: boolean; delivery: boolean; fee: number; free_from: number; min_order: number; max_km: number; zones: Zone[]; prep_min: number
  cash: boolean; card: boolean; /** Kartaga o'tkazma: mijoz do'kon kartasiga o'tkazib, chekini chatga yuboradi */ transfer: boolean; card_no: string; card_name: string; photo: 'off' | 'ask' | 'must'; login_first: boolean; cancel: 'new' | 'accepted' | 'never'
  max_pending: number; expire_hours: number; confirm: 'new' | 'always' | 'off'
  /** Oldindan to'lov kimdan so'raladi, necha foiz va qaysi summadan */ dep_for: 'off' | 'new' | 'all'; dep_pct: number; dep_from: number
  /** Fasl bezagi va egasi reklama qo'ymaganda chiqadigan tayyor reklama */ season: 'auto' | 'off'; ads_auto: boolean
}
export interface Banner { photo: string | null; title: string; text: string; cat?: string | null; product?: string | null
  /** Qayerda turadi: tepadagi katta, suriladigan kichik yoki tovarlar qatori bilan */ place?: 'katta' | 'kichik' | 'panel'
  look?: string | null; /** Oxirgi kuni, 2026-12-31. Shundan keyin o'zi yo'qoladi */ until?: string | null; items?: string[] }
export type Hours = Record<string, [string, string]>
export type Social = Partial<Record<'telegram' | 'instagram' | 'facebook' | 'youtube', string>>
interface StoreBase { slug: string; name: string; logo: string | null; banner: string | null; about: string | null; phone: string | null; address: string | null; lat: number | null; lng: number | null; color: string; welcome: string; hours: Hours; social: Social; banners: Banner[]; close_note: string | null }
export interface PublicStore extends StoreBase { id: string; state: 'open' | 'closed' | 'off'; cats: { id: string; name: string }[]; shop_type: string; conf: Omit<WebConf, 'max_pending' | 'expire_hours' | 'confirm' | 'card_no' | 'card_name'> }
export interface OwnStore extends StoreBase { shop_id: string; conf: WebConf; closed: boolean; trial_from: string | null; trial_until: string | null; paid_until: string | null; canceled_at: string | null; suspended: boolean; suspend_note: string | null; next_no: number; created_at: string }
export type StorePatch = Partial<Omit<StoreBase, 'lat' | 'lng'> & { lat: number | null; lng: number | null; closed: boolean; conf: Partial<WebConf> }>

/** Mijoz ko'radigan tovar: tannarx, yetkazib beruvchi va aniq qoldiq yo'q */
export interface ShopItem { id: string; name: string; /** Hajmsiz nomi va hajmi: "Kola" + "1,5 l" */ base?: string; size?: string | null; unit: string; cat: string | null; price: number; old: number | null; photo: string | null; photos: string[]; about: string | null; featured: boolean; max: number | null; has: boolean; left: number | null; at: string | null; pop: number }
export interface WebItem { product_id: string; on_sale: boolean; price: number | null; off_price: number | null; off_until: string | null; about: string | null; photos: string[]; featured: boolean; max_qty: number | null; published_at: string | null }

export interface CartRow { id: string; qty: number }
export type PayKind = 'cash' | 'card' | 'online' | 'transfer'
export type PayCheck = 'wait' | 'ok' | 'no'
export interface OrderForm { kind: 'pickup' | 'delivery'; pay: PayKind; zone?: string; address?: string; lat?: number | null; lng?: number | null; slot?: string; comment?: string; expect?: number; /** Mijoz ko'rgan oldindan to'lov */ expect_dep?: number; /** Buyurtma shartiga rozi bo'ldi */ agree?: boolean }
export interface QuoteRow { id: string; name: string; unit?: string; photo?: string | null; price?: number; list?: number; qty: number; total?: number; msg: string | null; left?: number | null }
export interface Quote { items: QuoteRow[]; items_total: number; off: number; fee: number; total: number; /** Oldindan to'lanadigan qismi, 0 bo'lsa so'ralmaydi */ dep: number; ok: boolean; note: string | null }
export interface PlaceResult { order?: WebOrder; again?: boolean; changed?: boolean; quote?: Quote }

export interface WebAddress { name: string; text: string; lat: number | null; lng: number | null; zone?: string }
export interface WebMe { user_id: string; first_name: string; last_name: string | null; phone: string; photo: string | null; address: string | null; lat: number | null; lng: number | null; addresses: WebAddress[]; blocked: boolean; block_reason: string | null; verified?: boolean }
export type MeForm = Pick<WebMe, 'first_name' | 'last_name' | 'photo' | 'address' | 'lat' | 'lng' | 'addresses'> & { /** Faqat SMS bilan tasdiqlanmagan mijozda yoziladi */ phone?: string }
export interface MeState { phone: string | null; me: WebMe | null }

export interface WebOrderItem { id: number | string; product_id: string; name: string; unit: string; photo: string | null; qty: number; price: number; list: number; total: number }
export interface WebEvent { status: WebStatus; at: string; note: string | null; who: string | null }
export interface OrderCustomer { photo: string | null; note: string | null; blocked: boolean; since: string; done: number; canceled: number; no_show: number; verified?: boolean }
export interface WebOrder {
  id: string; shop_id: string; number: number; status: WebStatus; name: string; phone: string; kind: 'pickup' | 'delivery'; address: string | null; lat: number | null; lng: number | null; zone: string | null; slot: string | null; comment: string | null
  pay: PayKind; /** Oxirgi yuborilgan chek holati */ pay_check?: PayCheck | null; /** O'tkazma kutilayotgan buyurtmada do'kon kartasi */ pay_to?: { no: string; name: string; sum: number } | null; /** Oldindan to'lov va uning holati */ dep: number; dep_status: 'none' | 'unpaid' | 'paid' | 'refunded' | 'kept'; agreed: string | null; pay_status: 'unpaid' | 'paid' | 'debt' | 'refunded'; items_total: number; off: number; fee: number; total: number; eta: string | null; reason: string | null; ended_by: string | null; created_at: string; done_at: string | null
  items: WebOrderItem[]; events: WebEvent[]
  // faqat do'kon tomonida
  user_id?: string | null; need_call?: boolean; no_show?: boolean; sale_id?: string | null; sale_no?: number | null; customer?: OrderCustomer | null
}
export interface PollMsg { n: number; user_id: string; name: string; body: string | null; photo: boolean; check: boolean; at: string }
export interface WebPoll { new: number; open: number; /** Javob kutayotgan suhbatlar */ chat: number; msg: PollMsg | null; last: { id: string; number: number; name: string; total: number; kind: 'pickup' | 'delivery'; at: string; items: number } | null }
export interface WebCustomer { user_id: string; first_name: string; last_name: string | null; phone: string | null; photo: string | null; address: string | null; note: string | null; blocked: boolean; block_reason: string | null; created_at: string; last_seen: string; orders: number; done: number; canceled: number; no_show: number; spent: number; verified?: boolean }
export interface WebStats { visitors: number; orders: number; buyers: number; done: number; canceled: number; revenue: number; delivery: number; returning: number; top: { name: string; unit: string; qty: number; sum: number }[]; days: { day: string; orders: number; revenue: number; visitors: number }[] }
export interface SubPayment { id: string; months: number; sum: number; status: 'pending' | 'approved' | 'rejected'; reason: string | null; at: string }
export interface WebAdmin { price: number; trial_days: number; rate: number; state: SubState; pending: boolean; store: OwnStore | null; payments: SubPayment[] }

/** Suhbatdagi bitta xabar. side: c mijoz, s do'kon, x tizim */
export interface ChatMsg { id: string; n: number; side: 'c' | 's' | 'x'; body: string | null; photo: string | null; check: PayCheck | null; at: string; order: { id: string; number: number; total: number; /** To'lanadigan summa: oldindan to'lov bo'lsa, faqat o'shasi */ sum?: number; status: WebStatus } | null; product: { id: string; name: string; photo: string | null; unit: string; price: number } | null; who?: string | null; /** Yozgan odam hammada o'chirgan: matni va rasmi yo'q */ gone?: boolean }
export interface ChatSend { body?: string; photo?: string; order?: string; product?: string; check?: boolean }
export interface ChatPage { msgs: ChatMsg[]; /** Narigi tomon qaysi xabargacha o'qigan */ seen: number; checks: Record<string, PayCheck>; /** Shu raqamgacha bo'lganlari bu tomonda o'chirilgan */ from?: number; /** O'chirilgan xabarlar: true izi qoladi, false butunlay ketadi */ cut?: Record<string, boolean> }
export interface ChatRow { user_id: string; /** Oxirgi xabar raqami */ n: number; name: string; phone: string | null; photo: string | null; blocked: boolean; at: string; last: { side: ChatMsg['side']; body: string | null; photo: boolean; check: PayCheck | null; seen: boolean } | null; new: number; wait: boolean }
export interface ChatOrder { id: string; number: number; total: number; status: WebStatus; pay: PayKind; pay_status: WebOrder['pay_status']; dep_status: WebOrder['dep_status']; due: number; at: string }
export interface ChatOpen extends ChatPage { user: { user_id: string; name: string; phone: string | null; photo: string | null; blocked: boolean; gone: boolean; seen: string | null; verified: boolean }; orders: ChatOrder[] }
export type PaySet = 'paid' | 'no' | 'unpaid' | 'refunded' | 'kept' | 'waive'

export interface AdminStore { shop_id: string; slug: string; name: string; shop: string; phone: string | null; state: SubState; closed: boolean; canceled: boolean; trial_from: string | null; trial_until: string | null; paid_until: string | null; suspend_note: string | null; orders: number; paid: number }
export interface AdminWebData { price: number; trial: number; shops: number; month: number; stores: AdminStore[]; payments: { id: string; shop: string; months: number; sum: number; status: string; at: string }[]; log: { id: number | string; shop: string | null; shop_id: string | null; what: string; note: string | null; at: string; who: string }[] }
export type AdminAct = 'extend' | 'suspend' | 'restore'
export interface AdminActData { months?: number; days?: number; paid?: boolean; sum?: number; note?: string }

/** Mijoz sahifasi ishlatadigan qism. Do'kon panelidagi hech narsa bu yerda yo'q */
export interface WebBranch { slug: string; name: string; address: string | null; lat: number | null; lng: number | null; closed: boolean; main: boolean }
export interface ShopApi {
  /** Ega yoqqan bo'lsa, shu biznesning onlayn do'konli filiallari */
  branches(slug: string): Promise<WebBranch[]>
  /** true: SMS yuborilmaydi, ma'lumot faqat shu brauzerda */
  demo: boolean
  store(slug: string): Promise<PublicStore | null>
  catalog(slug: string): Promise<{ need_login?: boolean; items: ShopItem[] }>
  visit(slug: string, key: string): Promise<void>
  quote(slug: string, items: CartRow[], d: OrderForm): Promise<Quote>
  /** SMS xizmati ulanganmi. Ulanmagan bo'lsa mijoz ism va raqami bilan kiradi, raqami "tasdiqlanmagan" bo'ladi */
  sms(): Promise<boolean>
  /** Kodsiz kirish: hisob shu brauzerga bog'lanadi */
  enter(): Promise<void>
  sendCode(phone: string): Promise<void>
  verify(phone: string, code: string): Promise<void>
  signOut(): Promise<void>
  /** Hisobni boshqa telefonda ochadigan kalit. fresh: eskisi bekor bo'ladi, boshqa qurilmalar chiqadi. null: bu hisobda kerak emas */
  myKey(fresh?: boolean): Promise<string | null>
  /** Shaxsiy havola bilan kirish. 'other': bu yerda boshqa hisob ochiq, avval so'rash kerak */
  useKey(key: string, sure?: boolean): Promise<'ok' | 'same' | 'other'>
  me(slug: string): Promise<MeState>
  saveMe(slug: string, d: MeForm): Promise<MeState>
  /** Profil va yozishma o'chadi, to'lov cheklari qoladi */
  deleteMe(slug: string): Promise<void>
  uploadPhoto(storeId: string, b: Blob): Promise<string>
  photo(path: string): Promise<string>
  removePhoto(path: string): Promise<void>
  place(slug: string, id: string, items: CartRow[], d: OrderForm): Promise<PlaceResult>
  orders(slug: string): Promise<WebOrder[]>
  cancel(orderId: string, reason: string): Promise<WebOrder>
  chat(slug: string, after?: number, before?: number): Promise<ChatPage>
  chatNew(slug: string): Promise<number>
  say(slug: string, id: string, d: ChatSend): Promise<ChatMsg>
  /** Xabarni o'chirish. all: do'konda ham o'chadi, faqat o'zi yozganlari uchun */
  chatCut(slug: string, ids: string[], all: boolean): Promise<void>
  /** Suhbatni o'zida tozalash, ekrandagi oxirgi xabargacha */
  chatClear(slug: string, to: number): Promise<void>
  chatUpload(storeId: string, b: Blob): Promise<string>
  chatPhoto(path: string): Promise<string>
}
/** Do'kon egasi, sotuvchi va admin qismi */
export interface OwnerWeb {
  admin(shopId: string): Promise<WebAdmin>
  start(shopId: string, name: string): Promise<WebAdmin>
  save(shopId: string, p: StorePatch): Promise<WebAdmin>
  items(shopId: string): Promise<WebItem[]>
  publish(shopId: string, ids: string[], on: boolean): Promise<number>
  itemSave(shopId: string, productId: string, d: Omit<WebItem, 'product_id' | 'published_at'>): Promise<void>
  poll(shopId: string): Promise<WebPoll | null>
  orders(shopId: string, open: boolean, before?: string): Promise<WebOrder[]>
  step(orderId: string, to: WebStatus, d?: { called?: boolean; eta_min?: number; reason?: string; no_show?: boolean }): Promise<WebOrder>
  done(orderId: string, method: 'cash' | 'card' | 'debt', due?: string | null): Promise<WebOrder>
  customers(shopId: string): Promise<WebCustomer[]>
  customerSet(shopId: string, userId: string, note: string, blocked: boolean, reason: string): Promise<void>
  photo(path: string): Promise<string>
  chats(shopId: string): Promise<ChatRow[]>
  chatOpen(shopId: string, userId: string, after?: number, before?: number): Promise<ChatOpen>
  chatSend(shopId: string, userId: string, id: string, d: ChatSend): Promise<ChatMsg>
  /** all: mijozda ham o'chadi, faqat do'kon yozganlari uchun */
  chatCut(shopId: string, userId: string, ids: string[], all: boolean): Promise<void>
  chatClear(shopId: string, userId: string, to: number): Promise<void>
  chatUpload(shopId: string, userId: string, b: Blob): Promise<string>
  chatPhoto(path: string): Promise<string>
  /** Pul tushganini faqat do'kon belgilaydi */
  paySet(orderId: string, to: PaySet, note?: string): Promise<WebOrder>
  stats(shopId: string, from: Date, to: Date): Promise<WebStats>
  subRequest(shopId: string, months: number, photo: Blob): Promise<void>
  subCancel(shopId: string, cancel: boolean): Promise<WebAdmin>
  adminList(): Promise<AdminWebData>
  adminAct(shopId: string, act: AdminAct, d: AdminActData): Promise<void>
  adminPrice(price: number, trial: number): Promise<void>
}
