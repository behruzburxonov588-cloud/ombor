import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { dateOf, timeOf } from '../lib/format'
import { useShop } from '../session'
import type { SupportRow } from './types'

/** Yordam so'rovi: savol dastur egasiga boradi, javobi shu yerda chiqadi */
export function Support() {
  const { shop } = useShop(), toast = useToast(), [l, setL] = useState<SupportRow[] | null>(null), [t, setT] = useState(''), [busy, setBusy] = useState(false)
  const load = () => api.net.supportMine(shop.id).then(setL).catch(() => setL([]))
  useEffect(() => { void load() }, [shop.id])
  async function send(e: React.FormEvent) { e.preventDefault(); if (busy) return; setBusy(true); try { await api.net.supportSend(shop.id, t.trim()); setT(''); toast('Savolingiz yuborildi'); await load() } catch (x) { toast(errText(x), 'err') } finally { setBusy(false) } }
  return <section className="card pad sp-c" id="savol">
    <div><h2>Savolingiz bormi?</h2><p className="muted">Yozing, javobi shu yerda chiqadi.</p></div>
    <form onSubmit={send}><textarea className="fld" rows={3} maxLength={2000} aria-label="Savolingiz" placeholder="Masalan: tovar rasmini qanday almashtiraman?" value={t} onChange={(e) => setT(e.target.value)} /><button className="btn" disabled={busy || t.trim().length < 3}><Icon name="send" size={18} />{busy ? 'Yuborilmoqda…' : 'Yuborish'}</button></form>
    {!!l?.length && <div className="sp-l">{l.map((x) => <article key={x.id}><p>{x.body}</p><small className="num">{dateOf(x.created_at)} {timeOf(x.created_at)}{!x.answer && ', javob kutilmoqda'}</small>{x.answer && <div><b>Javob</b><p>{x.answer}</p></div>}</article>)}</div>}
  </section>
}
