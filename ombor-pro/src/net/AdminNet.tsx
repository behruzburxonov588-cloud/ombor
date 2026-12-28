// Dastur egasining boshqaruv sahifasi: faqat bazadagi haqiqiy sonlar. Do'kon egalari bu yerga kira olmaydi (baza tekshiradi)
import { useState } from 'react'
import { BarChart } from '../components/Chart'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { dateOf, formatPhone, money, timeOf } from '../lib/format'
import type { AdminBoard, Limits, SupportRow } from './types'

const OY = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const oy = (m: string) => `${OY[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`
const LN: Record<string, string> = { b1: '1-versiyada filial', b2: '2-versiyada filial', b3: '3-versiyada filial', s1: '1-versiyada xodim', s2: '2-versiyada xodim', s3: '3-versiyada xodim', branches: 'filial', staff: 'xodim' }
const noteOf = (n: string | null) => { if (!n?.startsWith('{')) return n ?? ''; try { const e = Object.entries(JSON.parse(n)); return e.length ? e.map(([k, v]) => `${LN[k] ?? k}: ${v}`).join(', ') : 'chegara olib tashlandi' } catch { return n } }

export function BoardTab({ b, go }: { b: AdminBoard | null; go: (t: 'shops' | 'help' | 'pay' | 'web') => void }) {
  if (!b) return <div className="skel" style={{ height: 320 }} />
  const last = b.revenue.at(-1), now = new Date().toISOString().slice(0, 7), cur = last?.m === now ? last : null, sum = (x?: { web: number | null; tarif: number | null } | null) => (x?.web ?? 0) + (x?.tarif ?? 0)
  return <>
    <div className="head"><h1>Umumiy holat</h1></div>
    {b.support > 0 && <button className="hm-al warn" onClick={() => go('help')}><Icon name="chat" /><span><b>{b.support} ta savol javob kutyapti</b></span><Icon name="chev" size={18} /></button>}
    <div className="stats">
      <Stat icon="box" label="Bizneslar" value={b.businesses} sub={`${b.active} tasi faol`} /><Stat icon="split" label="Filiallar" value={b.branches} sub="bosh do'kondan tashqari" />
      <Stat icon="clock" label="Sinovda" value={b.trial} sub="21 kunlik sinov" /><Stat icon="alert" tone={b.soon ? 'gold' : 'teal'} label="7 kunda tugaydi" value={b.soon} sub={`${b.expired} tasi tugagan`} />
      <Stat icon="globe" label="Pullik onlayn do'kon" value={b.web} sub={`${b.web_trial} tasi bepul sinovda`} /><Stat icon="cash" tone="teal" label="Shu oy tushumi" value={money(sum(cur))} sub={cur ? `onlayn ${money(cur.web ?? 0)}, tarif ${money(cur.tarif ?? 0)}` : "tasdiqlangan to'lov yo'q"} />
    </div>
    <section className="card pad"><h2>Platforma tushumi</h2><p className="muted" style={{ margin: '4px 0 12px' }}>Siz tasdiqlagan to'lovlar, so'mda</p>
      {b.revenue.length ? <BarChart name="Platforma tushumi" data={b.revenue.map((r) => ({ key: r.m, label: OY[Number(r.m.slice(5)) - 1].slice(0, 3), full: oy(r.m), value: sum(r), sub: `Onlayn do'kon ${money(r.web ?? 0)}, tarif ${money(r.tarif ?? 0)}` }))} /> : <Empty icon="cash" title="Hali tasdiqlangan to'lov yo'q" />}</section>
    <LimitForm title="Versiya bo'yicha chegara" sub="Bo'sh qolsa, hozirgi qoida ishlaydi. Ochilgan filial va xodimlar o'chmaydi, faqat yangisi cheklanadi." keys={['b1', 'b2', 'b3', 's1', 's2', 's3']} now={b.limits} shop={null} />
    <section className="card"><div className="sec-h"><h2>Tizim tarixi</h2><span className="muted">oxirgi {b.log.length} ta</span></div>{b.log.length ? b.log.map((x) => <div className="hm-r" key={x.id}><span className="hm-n"><b>{x.what}{x.shop ? `: ${x.shop}` : ''}</b><small className="num">{dateOf(x.at)} {timeOf(x.at)}, {x.who}{x.note ? `. ${noteOf(x.note)}` : ''}</small></span></div>) : <Empty icon="clock" title="Yozuv yo'q" />}</section>
  </>
}

const SHORT: Record<string, string> = { b1: 'Filial, 1-versiya', b2: 'Filial, 2-versiya', b3: 'Filial, 3-versiya', s1: 'Xodim, 1-versiya', s2: 'Xodim, 2-versiya', s3: 'Xodim, 3-versiya', branches: "Eng ko'p filial", staff: "Eng ko'p xodim" }
export function LimitForm({ title, sub, keys, now, shop }: { title: string; sub: string; keys: (keyof Limits)[]; now: Limits; shop: string | null }) {
  const toast = useToast(), start = () => Object.fromEntries(keys.map((k) => [k, now[k] == null ? '' : String(now[k])])), [f, setF] = useState<Record<string, string>>(start), [was, setWas] = useState(() => JSON.stringify(start())), [busy, setBusy] = useState(false)
  async function save(e: React.FormEvent) { e.preventDefault(); setBusy(true); try { await api.net.adminLimits(shop, Object.fromEntries(keys.map((k) => [k, f[k] === '' ? null : Number(f[k])]))); setWas(JSON.stringify(f)); toast('Chegara saqlandi') } catch (x) { toast(errText(x), 'err') } finally { setBusy(false) } }
  return <form className="card pad lm-f" onSubmit={save}><div><h2>{title}</h2><p className="muted">{sub}</p></div><div className="lm-g">{keys.map((k) => <label className="lb" key={k}>{SHORT[k]}<input className="fld num" inputMode="numeric" placeholder="Qoida bo'yicha" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>)}</div><button className="btn" disabled={busy || JSON.stringify(f) === was}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></form>
}

export function HelpTab({ list, onDone }: { list: SupportRow[] | null; onDone: (l: SupportRow[]) => void }) {
  return <><div className="head"><h1>Yordam so'rovlari</h1><span className="muted">Javobingiz do'konning Yordam sahifasida chiqadi</span></div>
    {!list ? <div className="skel" style={{ height: 200 }} /> : !list.length ? <section className="card"><Empty icon="chat" title="Savol yo'q" /></section> : <div className="sp-a">{list.map((x) => <HelpCard key={x.id} x={x} onDone={onDone} />)}</div>}</>
}
function HelpCard({ x, onDone }: { x: SupportRow; onDone: (l: SupportRow[]) => void }) {
  const toast = useToast(), [t, setT] = useState(''), [busy, setBusy] = useState(false)
  async function send(e: React.FormEvent) { e.preventDefault(); if (busy) return; setBusy(true); try { onDone(await api.net.adminSupport(x.id, t.trim())); toast('Javob yuborildi') } catch (y) { toast(errText(y), 'err') } finally { setBusy(false) } }
  return <article className="card pad sp-c"><header><b>{x.shop}</b><small className="num">{x.who}{x.phone ? `, ${formatPhone(x.phone)}` : ''}, {dateOf(x.created_at)} {timeOf(x.created_at)}</small></header><p>{x.body}</p>
    {x.answer ? <div className="sp-l"><article><div><b>Javobingiz</b><p>{x.answer}</p></div></article></div> : <form onSubmit={send}><textarea className="fld" rows={2} maxLength={2000} aria-label="Javob" placeholder="Javobingiz" value={t} onChange={(e) => setT(e.target.value)} /><button className="btn" disabled={busy || !t.trim()}>Javob berish</button></form>}</article>
}
