import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, errText } from '../lib/api'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'
import { Switch } from '../online/bits'
import { dateOf, money, qty } from '../lib/format'
import { loadDebts } from '../lib/debt'
import { useFresh } from '../lib/fresh'
import { useShop } from '../session'
import { useGo } from './Switch'
import type { Alert, AlertCfg, AlertKind } from './types'

type Row = Alert & { shop: string; branch: string }
const KIND: Record<AlertKind, [string, string, string]> = {
  exp: ['calendar', "Muddati yaqin va o'tgan", '30, 7 va 1 kun qolganda, muddati o\'tganda'], out: ['box', 'Tugagan tovarlar', "Omborda qolmagan"], low: ['alert', 'Kam qolgan tovarlar', 'Belgilangan sondan kam'],
  qarz: ['handcoin', "Muddati o'tgan qarzlar", 'Mijoz vaqtida qaytarmagan'], web: ['bag', 'Yangi onlayn buyurtmalar', 'Javob kutayotgan'], way: ['truck', "Yo'ldagi tovar", 'Boshqa filialdan kelayotgan'],
  kassa: ['register', 'Kassadagi farq', "Smena yopilganda pul to'g'ri kelmagan"], tarif: ['clock', 'Tarif muddati', '7 kun qolganda'],
}
const ORDER = Object.keys(KIND) as AlertKind[]
export const expText = (d: number) => d < 0 ? `Muddati ${-d} kun oldin o'tgan` : d === 0 ? 'Muddati bugun tugaydi' : d === 1 ? 'Muddatiga 1 kun qoldi' : `Muddatiga ${d} kun qoldi`
const tone = (a: Alert) => a.k === 'out' || a.k === 'qarz' || (a.k === 'exp' && (a.d ?? 9) < 0) || (a.k === 'tarif' && (a.d ?? 9) < 0) ? 'bad' : a.k === 'web' || a.k === 'way' ? 'info' : 'warn'
function say(a: Alert): [string, string] {
  switch (a.k) {
    case 'out': return [a.t, 'Tugagan']
    case 'low': return [a.t, `${qty(a.n ?? 0, a.u)} qoldi, kamida ${qty(a.min ?? 0, a.u)} kerak`]
    case 'exp': return [a.t, `${expText(a.d ?? 0)}, ${qty(a.n ?? 0, a.u)}`]
    case 'way': return [`${a.t} jo'natgan tovar`, `№${a.n ?? ''} hujjat, qabul qilishingizni kutyapti`]
    case 'kassa': return [`${(a.n ?? 0) > 0 ? 'Ortiqcha' : 'Kam'} ${money(Math.abs(a.n ?? 0))} so'm`, `${a.t ?? 'Kassir'}, ${a.at ? dateOf(a.at) : ''}`]
    case 'web': return [`Buyurtma #${a.n}`, a.t]
    case 'qarz': return [a.t, `${money(a.n ?? 0)} so'm`]
    case 'tarif': return ['Ombor Pro tarifi', (a.d ?? 0) < 0 ? 'Muddati tugagan' : a.d === 0 ? 'Bugun tugaydi' : `${a.d} kun qoldi`]
  }
}
const goTo = (a: Alert) => ({ out: '/mahsulotlar/qoldiq?f=low', low: '/mahsulotlar/qoldiq?f=low', exp: '/mahsulotlar/qoldiq?f=exp', way: '/otkazma?id=' + a.id, kassa: '/savdo/smena', web: '/savdo/onlayn?id=' + a.id, qarz: '/qarzlar?id=' + a.id, tarif: '/sozlamalar?b=Tarif%20va%20qurilmalar' })[a.k]
const key = (a: Row) => [a.shop, a.k, a.id ?? a.t, a.k === 'exp' ? (a.d! < 0 ? 'x' : a.d! <= 1 ? 1 : a.d! <= 7 ? 7 : 30) : a.k === 'tarif' ? a.d : ''].join('|')

/** Ogohlantirishlar markazi: qo'ng'iroqcha, soni va ro'yxati. Ko'rilganlari qayta sanalmaydi */
export function Bell() {
  const { shop, all, branches, can, role, reload, root } = useShop(), nav = useNavigate(), go = useGo(), toast = useToast()
  const SEEN = 'ombor-koshilgan-xabar-' + root
  const [rows, setRows] = useState<Row[] | null>(null), [open, setOpen] = useState(false), [cfg, setCfg] = useState(false), [seen, setSeen] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) ?? '[]')) } catch { return new Set() } }), turn = useRef(0)
  const list = all ? branches : branches.filter((b) => b.shop.id === shop.id), ids = list.map((b) => b.shop.id).join(',')
  const load = useCallback(async () => {
    const my = ++turn.current
    const l = await Promise.all((list.length ? list : [{ shop }]).map(async ({ shop: h }) => {
      const [a, d] = await Promise.all([api.net.alerts(h.id).catch(() => null), can('debt') ? loadDebts(h.id, 'customer').catch(() => null) : null]); if (!a) return []
      const c = h.settings?.alerts ?? {}, debts: Alert[] = (d?.list ?? []).filter((x) => x.late > 0).map((x) => ({ k: 'qarz', id: x.c.id, t: x.c.name, n: x.late }))
      return [...a, ...debts].filter((x) => c[x.k as keyof AlertCfg] !== false).map((x) => ({ ...x, shop: h.id, branch: h.name }))
    }))
    if (my === turn.current) setRows(l.flat().sort((x, y) => ORDER.indexOf(x.k) - ORDER.indexOf(y.k)))
  }, [ids, shop.id, shop.settings])
  useEffect(() => { setRows(null); const t = window.setTimeout(load, 700); return () => { clearTimeout(t); turn.current++ } }, [load]); useFresh(load, 120000)
  const fresh = (rows ?? []).filter((a) => !seen.has(key(a))).length
  function show() { setOpen(true); void load() }
  function close() { setOpen(false); setCfg(false); const n = new Set((rows ?? []).map(key)); setSeen(n); try { localStorage.setItem(SEEN, JSON.stringify([...n])) } catch { /* */ } }
  function pick(a: Row) { close(); if (a.shop !== shop.id || all) go(a.shop, goTo(a)); else nav(goTo(a)) }
  const set = async (x: Partial<AlertCfg>) => { try { await api.saveSettings(shop.id, { alerts: { ...(shop.settings?.alerts ?? {}), ...x } }); await reload(); void load() } catch (e) { toast(errText(e), 'err') } }
  const c = shop.settings?.alerts ?? {}
  return <>
    <button type="button" className={'bell' + (fresh ? ' has' : '')} aria-label={fresh ? `Ogohlantirishlar, ${fresh} ta yangi` : 'Ogohlantirishlar'} onClick={show}><Icon name="bell" size={20} />{fresh > 0 && <i className="num" key={fresh}>{fresh > 99 ? '99+' : fresh}</i>}<span className="lbl">Ogohlantirishlar</span></button>
    {open && <Sheet title={cfg ? 'Nimalar eslatilsin' : 'Ogohlantirishlar'} sub={cfg ? (all ? undefined : shop.name) : all ? 'Barcha filiallar' : shop.name} onClose={close} foot={role === 'owner' && !all ? <button type="button" className="btn sec" onClick={() => setCfg(!cfg)}><Icon name={cfg ? 'back' : 'gear'} size={18} />{cfg ? "Ro'yxatga qaytish" : 'Sozlash'}</button> : undefined}>
      {cfg ? <div className="on-np">{ORDER.map((k) => <Switch key={k} on={c[k] !== false} set={(v) => void set({ [k]: v })} t={KIND[k][1]} s={KIND[k][2]} />)}
        <Switch on={!!c.block} set={(v) => void set({ block: v })} t="Muddati o'tgan tovar sotilmasin" s="Kassada sotib bo'lmaydi, avval chiqim qilinadi" />
        <label className="s2-row"><span className="s2-l"><b>Necha kun oldin eslatilsin</b><small>Yaroqlilik muddati uchun</small></span><span className="seg-chips">{[7, 14, 30, 60].map((d) => <button type="button" key={d} className={'chip num' + ((c.days ?? 30) === d ? ' on' : '')} onClick={() => void set({ days: d })}>{d}</button>)}</span></label></div>
        : !rows ? <div className="skel" style={{ height: 180 }} /> : !rows.length ? <Empty icon="check" title="Hammasi joyida" text="Kam qolgan tovar, kechikkan qarz yoki yangi buyurtma bo'lsa, shu yerda chiqadi." />
          : <div className="al">{ORDER.map((k) => { const l = rows.filter((a) => a.k === k); return l.length ? <Group key={k} k={k} l={l} many={all} pick={pick} /> : null })}</div>}
    </Sheet>}
  </>
}
function Group({ k, l, many, pick }: { k: AlertKind; l: Row[]; many: boolean; pick: (a: Row) => void }) {
  const [n, setN] = useState(5)
  return <section><h3><Icon name={KIND[k][0]} size={18} />{KIND[k][1]}<span className="num">{l.length}</span></h3>
    {l.slice(0, n).map((a, i) => { const [t, s] = say(a); return <button type="button" key={i} className={'al-r ' + tone(a)} onClick={() => pick(a)}><span><b>{t}</b><small className="num">{s}{many ? `, ${a.branch}` : ''}</small></span><Icon name="chev" size={16} /></button> })}
    {l.length > n && <button type="button" className="al-more" onClick={() => setN(n + 20)}>Yana {l.length - n} ta</button>}</section>
}
