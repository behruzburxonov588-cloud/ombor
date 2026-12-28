import type { SupabaseClient } from '@supabase/supabase-js'
import type { NetApi } from './types'

/** Jonli baza: hamma ish serverdagi funksiyada, ruxsat ham o'sha yerda tekshiriladi */
export function remoteNet(sb: SupabaseClient): NetApi {
  const call = async <T,>(fn: string, a: Record<string, unknown> = {}): Promise<T> => { const r = await sb.rpc(fn, a); if (r.error) throw new Error(r.error.message); return r.data as T }
  const iso = (d: Date) => d.toISOString()
  return {
    branches: (s) => call('branch_list', { p_shop: s }),
    branchAdd: (s, d, op) => call('branch_add', { p_shop: s, p_data: d, p_id: op ?? null }),
    branchSave: (s, d) => call('branch_save', { p_shop: s, p_data: d }),
    branchState: (s, to, note) => call('branch_state', { p_shop: s, p_to: to, p_note: note ?? null }),
    board: (s, a, b) => call('net_board', { p_shop: s, p_from: iso(a), p_to: iso(b) }),
    stock: (s) => call('stock_net', { p_shop: s }),
    copyCatalog: (a, b, ids) => call('catalog_copy', { p_from: a, p_to: b, p_ids: ids ?? null }),
    priceIn: (s, p, sell, whole, shops) => call('price_net', { p_shop: s, p_product: p, p_sell: sell, p_whole: whole, p_shops: shops }),
    moves: (s) => call('transfer_list', { p_shop: s }),
    moveSave: (id, a, b, items, note, send) => call('transfer_save', { p_id: id, p_from: a, p_to: b, p_items: items, p_note: note, p_send: send }),
    moveRoad: (id) => call('transfer_road', { p_id: id }),
    moveReceive: (id, rows, note, op) => call('transfer_receive', { p_id: id, p_rows: rows, p_note: note, p_op: op ?? null }),
    moveCancel: (id, note) => call('transfer_cancel', { p_id: id, p_note: note }),
    staff: (s) => call('staff_list', { p_shop: s }),
    staffSave: (s, x) => call('staff_save', { p_shop: s, p_phone: x.phone, p_user: x.user ?? null, p_job: x.job, p_perms: x.perms, p_shops: x.shops }),
    staffOff: (s, u) => call('staff_off', { p_shop: s, p_user: u }),
    customers: (s, arch) => call('customer_list', { p_shop: s, p_arch: !!arch }),
    customer: (s, id) => call('customer_card', { p_shop: s, p_contact: id }),
    customerFind: (s, phone) => call('customer_find', { p_shop: s, p_phone: phone }),
    customerArchive: (s, id, on) => call('customer_archive', { p_shop: s, p_contact: id, p_on: on }),
    alerts: (s) => call('alerts', { p_shop: s }),
    backupAuto: (s) => call('backup_auto', { p_shop: s }),
    backups: (s) => call('backup_list', { p_shop: s }),
    backupGet: (s, day) => call('backup_get', { p_shop: s, p_day: day }),
    backupCheck: (s, data) => call('backup_check', { p_shop: s, p_data: data }),
    saleTime: (id, at) => call('sale_time', { p_sale: id, p_at: at }),
    supportSend: (s, t) => call('support_send', { p_shop: s, p_text: t }),
    supportMine: (s) => call('support_mine', { p_shop: s }),
    adminSupport: (id, answer) => call('admin_support', { p_id: id ?? null, p_answer: answer ?? null }),
    adminBoard: () => call('admin_board'),
    adminLimits: (s, l) => call('admin_limits', { p_shop: s, p_data: l }),
  }
}
