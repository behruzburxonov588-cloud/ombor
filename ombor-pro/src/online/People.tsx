import { useEffect, useState } from 'react'
import { api, errText } from '../lib/api'
import type { WebCustomer } from '../shop/types'
import { dateOf, formatPhone, initials, matchPerson, money } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'
import { Switch } from './bits'
import { useFresh } from '../lib/fresh'
import { Link } from 'react-router-dom'

/** Mijoz rasmi yopiq papkada: vaqtinchalik havola bilan ochiladi */
export function Face({ path, name, size = 44 }: { path: string | null | undefined; name: string; size?: number }) {
  const [u, setU] = useState<string | null>(null)
  useEffect(() => { let on = true; setU(null); if (path) api.web.photo(path).then((x) => on && setU(x)).catch(() => {}); return () => { on = false } }, [path])
  return <span className="avatar on-fc" style={{ width: size, height: size }}>{u ? <img src={u} alt="" /> : initials(name)}</span>
}
export function People() {
  const { shop } = useShop(), toast = useToast(), [l, setL] = useState<WebCustomer[] | null>(null), [q, setQ] = useState(''), [at, setAt] = useState<WebCustomer | null>(null)
  const load = () => api.web.customers(shop.id).then(setL).catch((e) => { setL((x) => x ?? []); toast(errText(e), 'err') })
  useEffect(() => { load() }, [shop.id])
  useFresh(() => { api.web.customers(shop.id).then(setL).catch(() => {}) })
  if (!l) return <div className="skel" style={{ height: 260 }} />
  if (!l.length) return <Empty icon="users" title="Hali mijoz yo'q" text="Do'koningizda ro'yxatdan o'tgan mijozlar shu yerda ko'rinadi." />
  const nm = (c: WebCustomer) => [c.first_name, c.last_name].filter(Boolean).join(' '), s = l.filter((c) => matchPerson({ name: nm(c), phone: c.phone }, q))
  return <div className="on-c">{l.length > 5 && <div className="search"><Icon name="search" /><input className="fld" aria-label="Mijoz qidirish" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
    <section className="card">{s.map((c) => <button className="hm-r on-cu" key={c.user_id} onClick={() => setAt(c)}><Face path={c.photo} name={nm(c)} /><span className="hm-n"><b>{nm(c)}{c.blocked && <span className="tag bad">Cheklangan</span>}</b><small className="num">{formatPhone(c.phone)} · {c.done} ta olgan{c.no_show ? `, ${c.no_show} ta olmagan` : ''}</small></span><b className="num">{money(c.spent)}</b></button>)}{!s.length && <Empty icon="search" title="Topilmadi" />}</section>
    {at && <One c={at} name={nm(at)} onClose={() => setAt(null)} onSaved={() => { setAt(null); load() }} />}</div>
}
export function One({ c, name, onClose, onSaved }: { c: WebCustomer; name: string; onClose: () => void; onSaved: () => void }) {
  const { shop } = useShop(), toast = useToast(), [note, setNote] = useState(c.note ?? ''), [b, setB] = useState(c.blocked), [why, setWhy] = useState(c.block_reason ?? ''), [busy, setBusy] = useState(false)
  async function save() { if (b && !why.trim()) return toast("Cheklash sababini yozing: mijoz uni ko'radi", 'err'); setBusy(true); try { await api.web.customerSet(shop.id, c.user_id, note, b, why); toast('Saqlandi'); onSaved() } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  return <Sheet title={name} sub={formatPhone(c.phone)} onClose={onClose} onSubmit={save} foot={<><a className="btn sec" href={'tel:' + c.phone}><Icon name="phone" size={18} />Qo'ng'iroq</a><Link className="btn sec" to={'/savdo/onlayn?chat=' + c.user_id}><Icon name="chat" size={18} />Yozish</Link><button className="btn" disabled={busy}>Saqlash</button></>}>
    <div className="on-cus"><Face path={c.photo} name={name} size={88} /><dl className="num"><div><dt>Telefon</dt><dd>{c.verified === false ? 'SMS bilan tasdiqlanmagan' : 'SMS bilan tasdiqlangan'}</dd></div><div><dt>Buyurtmalari</dt><dd>{c.orders}</dd></div><div><dt>Olgan</dt><dd>{c.done}</dd></div><div><dt>Bekor bo'lgan</dt><dd>{c.canceled}</dd></div><div><dt>Kelib olmagan</dt><dd>{c.no_show}</dd></div><div><dt>Birinchi kirgan</dt><dd>{dateOf(c.created_at)}</dd></div></dl></div>
    <label className="lb">Ichki izoh (mijoz ko'rmaydi)<textarea className="fld" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
    <Switch on={b} set={setB} t="Buyurtma berishini cheklash" s="Faqat sizning do'koningizda. Boshqa do'konlar buni bilmaydi" />{b && <label className="lb">Sababi (mijoz ko'radi)<input className="fld" maxLength={200} placeholder="Masalan: 3 marta buyurtmani olmadi" value={why} onChange={(e) => setWhy(e.target.value)} /></label>}</Sheet>
}
