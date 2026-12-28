// Onlayn do'kon Supabase bilan: hamma narsa supabase/onlayn.sql dagi funksiyalar orqali
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { OwnerWeb, ShopApi } from './types'
import { phoneDigits } from '../lib/format'
import { steady } from '../lib/net'

const caller = (sb: SupabaseClient) => async <T,>(fn: string, args: Record<string, unknown> = {}): Promise<T> => { const r = await sb.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data as T }
// Rasm havolasi 1 soat ishlaydi, shu vaqtda qayta so'ralmaydi
const signer = (sb: SupabaseClient, bucket: 'customer-photos' | 'chat-photos') => { const m = new Map<string, { u: string; t: number }>(); return async (path: string) => { const h = m.get(path); if (h && h.t > Date.now()) return h.u; const r = await sb.storage.from(bucket).createSignedUrl(path, 3600); if (r.error) throw new Error(r.error.message); m.set(path, { u: r.data.signedUrl, t: Date.now() + 3000000 }); return r.data.signedUrl } }

const put = async (sb: SupabaseClient, path: string, b: Blob) => { const r = await sb.storage.from('chat-photos').upload(path, b, { contentType: 'image/jpeg' }); if (r.error) throw new Error(r.error.message); return path }

export function ownerRemote(sb: SupabaseClient): OwnerWeb {
  const go = caller(sb)
  return {
    admin: (s) => go('web_admin', { p_shop: s }), start: (s, name) => go('web_start', { p_shop: s, p_name: name }), save: (s, p) => go('web_save', { p_shop: s, p_data: p }),
    items: (s) => go('web_items', { p_shop: s }), publish: (s, ids, on) => go('web_publish', { p_shop: s, p_ids: ids, p_on: on }), itemSave: (s, id, d) => go('web_item_save', { p_shop: s, p_product: id, p_data: d }),
    poll: (s) => go('web_poll', { p_shop: s }), orders: (s, open, before) => go('web_orders_list', { p_shop: s, p_open: open, p_before: before ?? null }),
    step: (id, to, d) => go('web_order_step', { p_order: id, p_to: to, p_data: d ?? {} }), done: (id, m, due) => go('web_order_done', { p_order: id, p_method: m, p_due: due || null }),
    customers: (s) => go('web_customers_list', { p_shop: s }), customerSet: (s, u, note, b, r) => go('web_customer_set', { p_shop: s, p_user: u, p_note: note, p_blocked: b, p_reason: r }), photo: signer(sb, 'customer-photos'),
    chats: (s) => go('web_chat_list', { p_shop: s }), chatOpen: (s, u, after, before) => go('web_chat_open', { p_shop: s, p_user: u, p_after: after ?? null, p_before: before ?? null }), chatSend: (s, u, id, d) => go('web_chat_send', { p_shop: s, p_user: u, p_id: id, p_data: d }),
    chatUpload: (s, u, b) => put(sb, `${s}/${u}/${crypto.randomUUID()}.jpg`, b), chatPhoto: signer(sb, 'chat-photos'), paySet: (id, to, note) => go('web_pay_set', { p_order: id, p_to: to, p_note: note ?? null }),
    stats: (s, from, to) => go('web_stats', { p_shop: s, p_from: from.toISOString(), p_to: to.toISOString() }),
    async subRequest(s, months, photo) { const path = `${s}/${crypto.randomUUID()}.jpg`, r = await sb.storage.from('pay-checks').upload(path, photo, { contentType: 'image/jpeg' }); if (r.error) throw new Error(r.error.message); await go('web_sub_request', { p_shop: s, p_months: months, p_photo: path }) },
    subCancel: (s, x) => go('web_sub_cancel', { p_shop: s, p_cancel: x }),
    adminList: () => go('web_admin_list'), adminAct: (s, a, d) => go('web_admin_act', { p_shop: s, p_act: a, p_data: d }), adminPrice: (p, t) => go('web_admin_price', { p_price: p, p_trial: t }),
  }
}

/** Mijozning kirishi do'kon panelidan alohida saqlanadi: bir brauzerda ikkalasi aralashmaydi */
export function shopRemote(url: string, key: string): ShopApi {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ombor-xaridor' }, global: { fetch: steady } }), go = caller(sb)
  const uid = async () => { const { data } = await sb.auth.getSession(); if (!data.session) throw new Error('Avval telefon raqamingizni yozing'); return data.session.user.id }
  const inn = async () => !!(await sb.auth.getSession()).data.session
  let sms: Promise<boolean> | null = null
  return {
    demo: false,
    sms: () => (sms ??= steady(url + '/auth/v1/settings', { headers: { apikey: key } }).then((r) => r.json()).then((s) => !!s?.external?.phone).catch(() => { sms = null; return false })),
    // Telefon raqami hisobga kalit emas: birovning raqamini yozgan odam uning buyurtmalariga kira olmaydi. Kirish shu brauzerda saqlanadi
    async enter() {
      if ((await sb.auth.getSession()).data.session) return
      const r = await sb.auth.signUp({ email: `x-${crypto.randomUUID()}@xaridor.ombor.pro`, password: crypto.randomUUID() + crypto.randomUUID().toUpperCase().slice(0, 20) })
      if (r.error) throw new Error(r.error.message); if (!r.data.session) throw new Error("Hozir kirib bo'lmadi. Do'konga qo'ng'iroq qiling")
    },
    branches: (slug) => go('web_branches', { p_slug: slug }),
    store: (slug) => go('web_store', { p_slug: slug }), catalog: (slug) => go('web_catalog', { p_slug: slug }), visit: (slug, k) => go('web_visit', { p_slug: slug, p_key: k }),
    quote: (slug, items, d) => go('web_quote', { p_slug: slug, p_items: items, p_data: d }),
    async sendCode(phone) { const r = await sb.auth.signInWithOtp({ phone: '+' + phoneDigits(phone) }); if (r.error) throw new Error(r.error.message) },
    async verify(phone, code) { const r = await sb.auth.verifyOtp({ phone: '+' + phoneDigits(phone), token: code.trim(), type: 'sms' }); if (r.error) throw new Error(r.error.message) },
    async signOut() { await sb.auth.signOut({ scope: 'local' }) },
    async me(slug) { const { data } = await sb.auth.getSession(); return data.session ? go('web_me', { p_slug: slug }) : { phone: null, me: null } },
    saveMe: (slug, d) => go('web_me_save', { p_slug: slug, p_data: d.phone ? { ...d, phone: '+' + phoneDigits(d.phone) } : d }), async deleteMe(slug) { const l = await go<string[] | null>('web_me_delete', { p_slug: slug }); if (l?.length) await sb.storage.from('chat-photos').remove(l).catch(() => {}) },
    async uploadPhoto(store, b) { const path = `${store}/${await uid()}/${crypto.randomUUID()}.jpg`, r = await sb.storage.from('customer-photos').upload(path, b, { contentType: 'image/jpeg' }); if (r.error) throw new Error(r.error.message); return path },
    photo: signer(sb, 'customer-photos'), async removePhoto(path) { await sb.storage.from('customer-photos').remove([path]) },
    place: (slug, id, items, d) => go('web_place', { p_slug: slug, p_id: id, p_items: items, p_data: d }), orders: async (slug) => (await inn()) ? go('web_my_orders', { p_slug: slug }) : [], cancel: (id, reason) => go('web_cancel', { p_order: id, p_reason: reason }),
    chat: (slug, after, before) => go('web_chat', { p_slug: slug, p_after: after ?? null, p_before: before ?? null }), chatNew: async (slug) => (await inn()) ? go('web_chat_new', { p_slug: slug }) : 0, say: (slug, id, d) => go('web_say', { p_slug: slug, p_id: id, p_data: d }),
    async chatUpload(store, b) { return put(sb, `${store}/${await uid()}/${crypto.randomUUID()}.jpg`, b) }, chatPhoto: signer(sb, 'chat-photos'),
  }
}
