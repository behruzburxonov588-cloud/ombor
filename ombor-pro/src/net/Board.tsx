import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, errText } from '../lib/api'
import { money, qty } from '../lib/format'
import { useFresh } from '../lib/fresh'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { usePeriod } from '../components/PeriodBar'
import { BranchFace, useGo } from './Switch'
import { KINDS, type Board, type BoardShop, type Branch } from './types'

export const netOf = (s: BoardShop) => s.cost == null ? null : s.revenue - s.cost - (s.expenses ?? 0) - (s.loss ?? 0)
const add = (l: BoardShop[], f: (s: BoardShop) => number | null) => l.reduce((a, s) => a + (f(s) ?? 0), 0)
type Metric = 'rev' | 'net' | 'exp'
const METRIC: Record<Metric, [string, (s: BoardShop) => number | null]> = { rev: ['Savdo', (s) => s.revenue], net: ['Sof foyda', netOf], exp: ['Xarajat', (s) => s.expenses] }

/** Kichik chiziq: oxirgi 14 kunlik savdo */
export function Spark({ v, label }: { v: number[]; label: string }) {
  const hi = Math.max(...v, 1), n = Math.max(1, v.length - 1), p = v.map((x, i) => `${(i / n * 100).toFixed(1)},${(30 - x / hi * 26).toFixed(1)}`)
  return <svg className="spk" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={label}><path className="a" d={`M0,32 L${p.join(' L')} L100,32 Z`} /><polyline points={p.join(' ')} pathLength={1} /></svg>
}

/** Barcha filiallar bitta ekranda: faqat bazadagi haqiqiy raqamlar */
export function Overview({ onEdit }: { onEdit?: (id: string) => void }) {
  const { shop, can } = useShop(), go = useGo(), nav = useNavigate(), per = usePeriod('today')
  const [d, setD] = useState<Board | null>(null), [info, setInfo] = useState<Branch[]>([]), [err, setErr] = useState(''), [m, setM] = useState<Metric>('rev'), [men, setMen] = useState<number | null>(null)
  const a = per.from.getTime(), b = per.to.getTime()
  const load = useCallback(async (quiet = false) => { try { const [x, y] = await Promise.all([api.net.board(shop.id, new Date(a), new Date(b)), api.net.branches(shop.id)]); setD(x); setInfo(y.rows); setErr('') } catch (e) { if (!quiet) setErr(errText(e)) } }, [shop.id, a, b])
  useEffect(() => { void load() }, [load]); useFresh(() => load(true))
  useEffect(() => { if (can('staff')) api.net.staff(shop.id).then((l) => setMen(l.filter((x) => x.branches.some((y) => y.active)).length)).catch(() => {}) }, [shop.id])
  const l = d?.shops ?? [], money_ok = l.length > 0 && l.every((s) => s.profit_ok), some = l.some((s) => s.profit_ok), live = info.filter((x) => !x.archived_at)
  const rows = useMemo(() => l.map((s) => ({ s, v: METRIC[m][1](s) })).filter((x): x is { s: BoardShop; v: number } => x.v != null).sort((x, y) => y.v - x.v), [d, m]), top = Math.max(1, ...rows.map((r) => Math.abs(r.v)))
  const differ = rows.length > 1 && rows[0].v !== rows[rows.length - 1].v
  const need: [string, string, string, string, string][] = l.flatMap((s) => [
    ...(s.web_open ? [[s.id, 'bag', `${s.web_open} ta onlayn buyurtma ochiq`, s.name, '/savdo/onlayn'] as [string, string, string, string, string]] : []),
    ...(s.low ? [[s.id, 'alert', `${s.low} ta tovar kam qolgan yoki tugagan`, s.name, '/mahsulotlar/qoldiq?f=low'] as [string, string, string, string, string]] : [])])
  return <>
    {per.bar}
    {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={() => void load()}>Qayta yuklash</button></div>}
    {!d ? !err && <div className="stats">{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 104 }} />)}</div> : <>
      <div className="stats">
        <Stat icon="chart" label={per.per === 'today' ? 'Bugungi savdo' : 'Savdo'} value={money(add(l, (s) => s.revenue))} sub={`${add(l, (s) => s.checks)} ta chek`} />
        {some && <Stat icon="up" tone="teal" label="Sof foyda" value={money(add(l, netOf))} sub={money_ok ? "tannarx va xarajatdan keyin" : 'ruxsat bor filiallar bo\'yicha'} />}
        {some && <Stat icon="wallet" tone="gold" label="Xarajatlar" value={money(add(l, (s) => s.expenses))} sub="so'm" />}
        <Stat icon="handcoin" tone={add(l, (s) => s.debts) ? 'red' : 'teal'} label="Mijozlar qarzi" value={money(add(l, (s) => s.debts))} sub="hozirgi holat" />
      </div>
      <dl className="br-facts card num">
        <div><dt>Filiallar</dt><dd>{live.length || l.length} <small>{live.some((x) => x.closed) ? `${live.filter((x) => !x.closed).length} tasi ochiq` : 'hammasi ochiq'}</small></dd></div>
        {some && <div><dt>Ombor qiymati</dt><dd>{money(add(l, (s) => s.stock_value))} <small>so'm</small></dd></div>}
        {some && d.transit > 0 && <div><dt>Yo'ldagi tovar</dt><dd>{money(d.transit)} <small>so'm</small></dd></div>}
        <div><dt>Naqd / karta</dt><dd>{money(add(l, (s) => s.cash))} <small>/ {money(add(l, (s) => s.card))}</small></dd></div>
        {men != null && <div><dt>Faol xodimlar</dt><dd>{men} <small>ta</small></dd></div>}
        <div><dt>Bugungi onlayn buyurtma</dt><dd>{add(l, (s) => s.web_today)} <small>ta</small></dd></div>
      </dl>
      <section className="card pad">
        <div className="hm-h"><h2>Filiallar solishtirilishi</h2>{some && <div className="seg2">{(Object.keys(METRIC) as Metric[]).map((k) => <button key={k} aria-pressed={m === k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{METRIC[k][0]}</button>)}</div>}</div>
        {!rows.some((r) => r.v) ? <div className="ch-none">Bu davrda ma'lumot yo'q</div> : <ul className="br-cmp" key={m}>{rows.map(({ s, v }, i) => <li key={s.id}><span><b>{s.name}</b>{differ && m !== 'exp' && i === 0 && <em className="tag ok">Eng yaxshi</em>}{differ && m !== 'exp' && i === rows.length - 1 && <em className="tag warn">Eng past</em>}{differ && m === 'exp' && i === 0 && <em className="tag warn">Eng ko'p xarajat</em>}</span><i className={v < 0 ? 'neg' : ''}><u style={{ width: Math.abs(v) / top * 100 + '%' }} /></i><b className="num">{money(v)}</b></li>)}</ul>}
      </section>
      <div className="br-cards">{l.map((s) => { const x = info.find((y) => y.id === s.id); return (
        <article key={s.id} className={'card br-c' + (x?.closed ? ' off' : '')}>
          <button type="button" className="br-ch" onClick={() => go(s.id, '/')} aria-label={s.name + ' filialini ochish'}><BranchFace h={{ name: s.name, photo_url: x?.photo_url, logo: x?.logo }} size={48} /><span><b>{s.name}</b><small>{x?.address || (s.main ? 'Asosiy filial' : KINDS[x?.kind ?? 'dokon'])}</small></span><span className={'tag ' + (x?.closed ? 'bad' : 'ok')}>{x?.closed ? 'Yopiq' : 'Ochiq'}</span></button>
          <div className="br-t num"><span><small>Bugungi savdo</small><b>{money(s.t_revenue)}</b><small>{s.t_checks} ta chek</small></span>{s.t_net != null && <span><small>Bugungi foyda</small><b className={s.t_net < 0 ? 'neg' : 'pos'}>{money(s.t_net)}</b><small>xarajatdan keyin</small></span>}</div>
          <Spark v={s.trend.map((t) => t.v)} label={`${s.name}: oxirgi 14 kun savdosi`} /><small className="br-sl">Oxirgi 14 kun</small>
          <dl className="num">{s.profit_ok && <div><dt>Ombor</dt><dd>{money(s.stock_value)}</dd></div>}<div><dt>Qarz</dt><dd>{money(s.debts)}</dd></div><div><dt>Xodim</dt><dd>{s.staff}</dd></div><div><dt>Kassa</dt><dd>{s.shift_open ? 'Smena ochiq' : 'Smena yopiq'}</dd></div></dl>
          <footer>{x?.manager && <span><Icon name="user" size={16} />{x.manager}</span>}<button type="button" className="btn sec" onClick={() => go(s.id, '/hisobot')}>Hisobot</button>{onEdit && x?.owner && <button type="button" className="btn sec" onClick={() => onEdit(s.id)}>Boshqarish</button>}</footer>
        </article>) })}</div>
      {need.length > 0 && <section className="card"><div className="sec-h"><h2>E'tibor kerak</h2></div>{need.map(([id, ic, t, n, to]) => <button key={id + ic} type="button" className="hm-r br-need" onClick={() => go(id, to)}><Icon name={ic} /><span className="hm-n"><b>{t}</b><small>{n}</small></span><Icon name="chev" size={18} /></button>)}</section>}
      {onEdit == null && <button type="button" className="btn sec" onClick={() => nav('/filiallar?b=qoldiq')} style={{ alignSelf: 'flex-start' }}><Icon name="box" size={18} />Tovar qaysi filialda bor</button>}
    </>}
  </>
}
export const stockTone = (x: { stock: number; min: number }) => x.stock <= 0 ? 'bad' : x.stock <= x.min ? 'warn' : 'ok'
export const stockText = (n: number, u: string) => n <= 0 ? "yo'q" : qty(n, u)
