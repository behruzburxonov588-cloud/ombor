import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import { dateOf, money, parseNum, qty, timeOf, unitLabel } from '../lib/format'
import { useFresh } from '../lib/fresh'
import { downloadPdf } from '../lib/pdf'
import { printReceipt } from '../lib/print'
import { esc, rr } from '../lib/rc'
import { beep, useScanner } from '../lib/scanner'
import { useShop } from '../session'
import { ask } from '../components/Ask'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Picker } from '../components/Picker'
import { Sheet } from '../components/Sheet'
import { Thumb } from '../components/Thumb'
import { useToast } from '../components/Toast'
import { canDo, MOVE, onWay, type GotRow, type Move, type MoveItem } from './types'

const when = (s: string | null) => (s ? `${dateOf(s)} ${timeOf(s)}` : '')
const num = (m: Move) => (m.number ? `№${m.number}` : 'Yangi')
const whole = (u: string) => u === 'dona' || u === 'juft'
const clean = (s: string) => s.replace(/[^\d.,]/g, '')
type F = 'in' | 'out' | 'draft' | 'done'

/** Hujjat: kim, qachon, nima. Chek printeriga bitta bosishda chiqadi */
function printMove(m: Move) {
  const it = m.items.map((i) => `<div>${esc(i.name)}</div>` + rr(`${qty(i.qty, i.unit)} jo'natildi`, i.got || i.damaged || i.missing ? `${qty(i.got, i.unit)} olindi` : '') + (i.damaged ? rr('Buzilgan', qty(i.damaged, i.unit)) : '') + (i.missing ? rr('Kelmagan', qty(i.missing, i.unit)) : '')).join('')
  printReceipt([`<div class="rc-head"><div class="rc-shop">O'tkazma ${num(m)}</div><div>${esc(MOVE[m.status][0])}</div></div>`, '<div class="rc-meta">', rr('Qayerdan', m.from_name), rr('Qayerga', m.to_name), m.sent_at ? rr("Jo'natildi", when(m.sent_at)) + rr("Jo'natgan", m.sent_name ?? '') : rr('Yozildi', when(m.created_at)), m.received_at ? rr('Qabul qilindi', when(m.received_at)) + rr('Qabul qilgan', m.received_name ?? '') : '', '</div>',
    '<div class="rc-items">', it, '</div>', m.note ? rr('Izoh', m.note) : '', '<div style="margin-top:6mm">', rr('Topshirdi', '____________'), '</div><div style="margin-top:5mm">', rr('Qabul qildi', '____________'), '</div>'].join(''), `O'tkazma ${num(m)}`)
}
const pdfMove = (m: Move) => downloadPdf(`otkazma-${m.number ?? 'yangi'}.pdf`, { title: `O'tkazma ${num(m)}`, sub: `Qayerdan: ${m.from_name}. Qayerga: ${m.to_name}. ${MOVE[m.status][0]}`,
  stats: [["Jo'natildi", m.sent_at ? when(m.sent_at) : '-'], ["Jo'natgan", m.sent_name ?? '-'], ['Qabul qilindi', m.received_at ? when(m.received_at) : '-'], ['Qabul qilgan', m.received_name ?? '-'], ...(m.total != null ? [['Jami, kelish narxida', money(m.total) + " so'm"] as [string, string]] : []), ...(m.note ? [['Izoh', m.note] as [string, string]] : [])],
  tables: [{ title: 'Tovarlar', head: ['Tovar', "Jo'natildi", 'Olindi', 'Buzilgan', 'Kelmagan'], w: [5, 2, 2, 2, 2], rows: m.items.map((i) => [i.name, qty(i.qty, i.unit), qty(i.got, i.unit), qty(i.damaged, i.unit), qty(i.missing, i.unit)]) }] })

export function Moves() {
  const { shop, all, branches } = useShop(), toast = useToast(), [sp, setSp] = useSearchParams()
  const mine = useMemo(() => branches.filter((b) => canDo(b, 'transfer')), [branches]), ids = (all ? mine : mine.filter((b) => b.shop.id === shop.id)).map((b) => b.shop.id).join(',')
  const [list, setList] = useState<Move[] | null>(null), [err, setErr] = useState(''), [f, setF] = useState<F | null>(null), [draft, setDraft] = useState<Move | null>(null)
  const load = useCallback(async () => {
    try { const l = (await Promise.all(ids.split(',').filter(Boolean).map((id) => api.net.moves(id)))).flat(), m = new Map(l.map((x) => [x.id, x])); setList([...m.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))); setErr('') } catch (e) { setErr(errText(e)) }
  }, [ids])
  useEffect(() => { void load() }, [load]); useFresh(load, 30000)
  const own = (id: string) => ids.includes(id)
  const FS: [F, string, (m: Move) => boolean][] = [['in', 'Kelayotgan', (m) => !m.closed && m.status !== 'draft' && own(m.to_shop)], ['out', "Jo'natilgan", (m) => !m.closed && m.status !== 'draft' && own(m.from_shop)], ['draft', 'Qoralama', (m) => m.status === 'draft'], ['done', 'Yakunlangan', (m) => m.closed]]
  const cur = f ?? FS.find(([, , fn]) => (list ?? []).some(fn))?.[0] ?? 'in', shown = (list ?? []).filter(FS.find((x) => x[0] === cur)![2])
  const open = list?.find((m) => m.id === sp.get('id')), make = sp.get('yangi')
  const put = (m: Move) => { setList((l) => { const n = (l ?? []).filter((x) => x.id !== m.id); return [m, ...n].sort((a, b) => b.created_at.localeCompare(a.created_at)) }); window.dispatchEvent(new Event('ombor-sold')) }
  const show = (id: string | null) => setSp(id ? { id } : {}, { replace: true })
  return (
    <>
      <PageHead title="Filialga tovar jo'natish" back="/menyu" sub="Tovar yo'lda bo'lsa ham hisobdan chiqib ketmaydi">{mine.length > 0 && branches.length > 1 && <button className="btn" onClick={() => setSp({ yangi: '1' })}><Icon name="plus" size={18} />Tovar jo'natish</button>}</PageHead>
      {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={() => void load()}>Qayta yuklash</button></div>}
      <div className="seg-chips">{FS.map(([k, l, fn]) => <button key={k} className={'chip' + (cur === k ? ' on' : '')} aria-pressed={cur === k} onClick={() => setF(k)}>{l} <span className="num">{(list ?? []).filter(fn).length}</span></button>)}</div>
      {!list ? !err && <div className="skel" style={{ height: 220 }} /> : !shown.length ? <div className="card"><Empty icon="truck" title={cur === 'in' ? "Kelayotgan tovar yo'q" : cur === 'out' ? "Yo'lda tovar yo'q" : cur === 'draft' ? "Qoralama yo'q" : "Yakunlangan o'tkazma yo'q"} text={branches.length < 2 ? "O'tkazma uchun kamida ikkita filial kerak." : cur === 'in' ? "Boshqa filial tovar jo'natsa, shu yerda chiqadi va siz qabul qilasiz." : undefined} /></div>
        : <div className="card mv-l">{shown.map((m) => <button key={m.id} type="button" className="mv-r" onClick={() => show(m.id)}>
          <Way m={m} small /><span className="mv-n"><b>{m.from_name} <Icon name="chev" size={14} /> {m.to_name}</b><small className="num">{num(m)}, {when(m.sent_at ?? m.created_at)}, {m.items.length} xil tovar{m.total ? `, ${money(m.total)} so'm` : ''}</small></span><span className={'tag ' + MOVE[m.status][1]}>{MOVE[m.status][0]}</span></button>)}</div>}
      {open && <Detail key={open.id} m={open} onClose={() => show(null)} onDone={put} onEdit={() => { setDraft(open); setSp({ yangi: '1' }) }} />}
      {make && list && <Make old={draft} to={make !== '1' ? make : null} from={sp.get('dan')} item={sp.get('tovar')} onClose={() => { setDraft(null); show(null) }} onDone={(m, sent) => { setDraft(null); put(m); setF(sent ? 'out' : 'draft'); show(m.id); toast(sent ? `Jo'natildi: ${m.to_name}` : 'Qoralama saqlandi') }} />}
    </>
  )
}

const STEP = (m: Move) => m.status === 'draft' ? 0 : m.status === 'sent' ? 1 : m.status === 'road' ? 2 : 3
/** Yo'l chizig'i: tovar qayergacha yetgan */
function Way({ m, small }: { m: Move; small?: boolean }) {
  const s = STEP(m), bad = m.status === 'canceled', L: [string, string | null, string | null][] = [['Yozildi', m.created_at, m.created_name], ["Jo'natildi", m.sent_at, m.sent_name], ["Yo'lda", m.road_at, null], bad ? ['Bekor qilindi', m.canceled_at, m.canceled_name] : [m.status === 'part' ? 'Qisman olindi' : 'Qabul qilindi', m.received_at, m.received_name]]
  if (small) return <span className={'mv-w' + (bad ? ' bad' : '')} aria-hidden>{[1, 2, 3].map((i) => <i key={i} className={s >= i ? 'on' : ''} />)}</span>
  return <ol className={'mv-s' + (bad ? ' bad' : '')} style={{ '--p': s / 3 } as React.CSSProperties}>{L.map(([t, at, who], i) => <li key={t} className={(i <= s && (i !== 2 || at || s < 3)) ? 'on' : ''}><i>{i < s || (i === 3 && s === 3) ? <Icon name={bad && i === 3 ? 'x' : 'check'} size={14} /> : i + 1}</i><b>{t}</b>{at && <small className="num">{when(at)}{who ? <><br />{who}</> : ''}</small>}</li>)}</ol>
}

function Detail({ m, onClose, onDone, onEdit }: { m: Move; onClose: () => void; onDone: (m: Move) => void; onEdit: () => void }) {
  const toast = useToast(), [mode, setMode] = useState<'view' | 'get' | 'cancel'>('view'), [busy, setBusy] = useState(false), [why, setWhy] = useState(''), op = useRef(crypto.randomUUID()), lock = useRef(false)
  const start = () => Object.fromEntries(m.items.map((i) => [i.id!, { got: String(onWay(i)), damaged: '', missing: '' }]))
  const [rows, setRows] = useState<Record<string, { got: string; damaged: string; missing: string }>>(start), [note, setNote] = useState('')
  async function run(f: () => Promise<Move>, ok: string) { if (lock.current) return; lock.current = true; setBusy(true); try { onDone(await f()); toast(ok); setMode('view') } catch (e) { toast(errText(e), 'err') } finally { lock.current = false; setBusy(false) } }
  const left = m.items.filter((i) => onWay(i) > 0), v = (i: MoveItem) => { const r = rows[i.id!] ?? { got: '0', damaged: '', missing: '' }; return { got: parseNum(r.got || '0'), damaged: parseNum(r.damaged || '0'), missing: parseNum(r.missing || '0') } }
  const bad = (i: MoveItem) => { const x = v(i); return [x.got, x.damaged, x.missing].some((n) => !(n >= 0)) || Math.round((x.got + x.damaged + x.missing) * 1000) / 1000 > onWay(i) }, sum = (i: MoveItem) => { const x = v(i); return Math.round((onWay(i) - x.got - x.damaged - x.missing) * 1000) / 1000 }
  const any = left.some((i) => { const x = v(i); return x.got + x.damaged + x.missing > 0 }), later = left.filter((i) => !bad(i) && sum(i) > 0)
  async function receive() {
    if (left.some(bad) || !any) return
    const l: GotRow[] = left.map((i) => ({ id: i.id!, ...v(i) })).filter((x) => x.got + x.damaged + x.missing > 0), lost = l.some((x) => x.damaged || x.missing)
    if (lost && !note.trim()) return toast("Buzilgan yoki kelmagan tovar bor. Izoh yozing", 'err')
    await run(() => api.net.moveReceive(m.id, l, note.trim() || null, op.current), later.length ? "Qisman qabul qilindi" : 'Tovar qabul qilindi'); op.current = crypto.randomUUID(); setRows(start())
  }
  const set = (id: string, k: 'got' | 'damaged' | 'missing', x: string) => setRows((r) => { const o = r[id] ?? { got: '', damaged: '', missing: '' }, n = { ...o, [k]: clean(x) }, i = m.items.find((y) => y.id === id)!
    // Buzilgan yoki kelmagani yozilsa, butun kelgani o'zi kamayadi
    if (k !== 'got') { const rest = onWay(i) - (parseNum(n.damaged || '0') || 0) - (parseNum(n.missing || '0') || 0); n.got = String(Math.max(0, Math.round(rest * 1000) / 1000)) }
    return { ...r, [id]: n } })
  const foot = mode === 'get' ? <><button className="btn sec" onClick={() => setMode('view')}>Orqaga</button><button className="btn ok" disabled={busy || !any || left.some(bad)} onClick={receive}>{busy ? 'Saqlanmoqda…' : later.length ? 'Qisman qabul qilish' : 'Hammasini qabul qilish'}</button></>
    : mode === 'cancel' ? <><button className="btn sec" onClick={() => setMode('view')}>Orqaga</button><button className="btn danger" disabled={busy || !why.trim()} onClick={() => run(() => api.net.moveCancel(m.id, why), m.status === 'part' ? "Qolgani qaytarildi" : "O'tkazma bekor qilindi")}>{m.status === 'part' ? 'Qolganini qaytarish' : 'Bekor qilish'}</button></>
      : m.status === 'draft' && m.can_send ? <><button className="btn sec" onClick={onEdit}><Icon name="edit" size={18} />Tahrirlash</button><button className="btn" disabled={busy} onClick={() => run(() => api.net.moveSave(m.id, m.from_shop, m.to_shop, m.items.map((i) => ({ product_id: i.product_id!, qty: i.qty })), m.note, true), "Jo'natildi")}><Icon name="truck" size={18} />Jo'natish</button></>
        : <>{m.can_receive && <button className="btn ok" onClick={() => { setRows(start()); setMode('get') }}><Icon name="check" size={18} />Qabul qilish</button>}{m.status === 'sent' && m.can_send && !m.can_receive && <button className="btn" disabled={busy} onClick={() => run(() => api.net.moveRoad(m.id), "Yo'lga chiqdi")}><Icon name="truck" size={18} />Yo'lga chiqdi</button>}<button className="btn sec" onClick={() => printMove(m)}><Icon name="printer" size={18} />Chiqarish</button></>
  return (
    <Sheet wide title={`O'tkazma ${num(m)}`} sub={`${m.from_name}dan ${m.to_name}ga`} onClose={onClose} foot={foot}>
      {mode === 'view' && <Way m={m} />}
      {mode === 'get' && <p className="muted sh-t">Kelgan tovarni sanang. Hammasi joyida bo'lsa, hech narsani o'zgartirmay tasdiqlang. Kam yozilgani yo'lda qoladi.</p>}
      {mode === 'cancel' ? <label className="lb">Sababi<input className="fld" autoFocus maxLength={200} value={why} placeholder="Masalan: mashina qaytib keldi" onChange={(e) => setWhy(e.target.value)} /><small className="muted">Yo'ldagi tovar {m.from_name} qoldig'iga qaytadi.</small></label>
        : <div className="mv-i">{(mode === 'get' ? left : m.items).map((i) => mode === 'get' ? <div key={i.id} className={'mv-g' + (bad(i) ? ' bad' : '')}><div><b>{i.name}</b><small className="num">{bad(i) ? `Ko'p yozildi: faqat ${qty(onWay(i), i.unit)} jo'natilgan` : sum(i) > 0 ? `${qty(sum(i), i.unit)} yo'lda qoladi` : `${qty(onWay(i), i.unit)} jo'natilgan`}</small></div>
          {(['got', 'damaged', 'missing'] as const).map((k) => <label key={k}>{{ got: 'Keldi', damaged: 'Buzilgan', missing: 'Kelmagan' }[k]}<input className="fld num" inputMode={whole(i.unit) ? 'numeric' : 'decimal'} placeholder="0" value={rows[i.id!]?.[k] ?? ''} onFocus={(e) => e.target.select()} onChange={(e) => set(i.id!, k, e.target.value)} /></label>)}</div>
          : <div key={i.id} className="mv-v"><span><b>{i.name}</b><small className="num">{[i.got > 0 && `${qty(i.got, i.unit)} olindi`, i.damaged > 0 && `${qty(i.damaged, i.unit)} buzilgan`, i.missing > 0 && `${qty(i.missing, i.unit)} kelmagan`, i.back > 0 && `${qty(i.back, i.unit)} qaytarildi`, m.status !== 'draft' && !m.closed && onWay(i) > 0 && `${qty(onWay(i), i.unit)} yo'lda`].filter(Boolean).join(', ')}</small></span><b className="num">{qty(i.qty, i.unit)}</b></div>)}</div>}
      {mode === 'get' && <label className="lb">Izoh<input className="fld" maxLength={300} value={note} placeholder="Buzilgan yoki kelmagan bo'lsa, sababini yozing" onChange={(e) => setNote(e.target.value)} /></label>}
      {mode === 'view' && <>{m.total != null && m.total > 0 && <div className="mv-t num"><span>Jami, kelish narxida</span><b>{money(m.total)} so'm</b></div>}
        {m.note && <p className="dbt-note">{m.note}</p>}{m.cancel_note && <div className="banner err"><Icon name="alert" />{m.cancel_note}</div>}
        <div className="br-st"><button className="btn ghost" onClick={() => void pdfMove(m)}><Icon name="download" size={18} />PDF yuklash</button>{!m.closed && m.can_send && <button className="btn ghost danger-t" onClick={async () => { if (m.status !== 'draft') return setMode('cancel'); if (await ask({ title: "Qoralama o'chirilsinmi?", text: "Tovar hali jo'natilmagan, qoldiqqa ta'sir qilmaydi.", ok: 'Bekor qilish', danger: true })) await run(() => api.net.moveCancel(m.id, ''), 'Qoralama bekor qilindi') }}><Icon name="undo" size={18} />{m.status === 'part' ? 'Qolganini qaytarib olish' : 'Bekor qilish'}</button>}</div></>}
    </Sheet>
  )
}

function Make({ old, to: want, from: want0, item, onClose, onDone }: { old: Move | null; to: string | null; from: string | null; item: string | null; onClose: () => void; onDone: (m: Move, sent: boolean) => void }) {
  const { shop, branches } = useShop(), toast = useToast(), mine = branches.filter((b) => canDo(b, 'transfer') && !b.shop.closed)
  const [id] = useState(() => old?.id ?? crypto.randomUUID()), lock = useRef(false)
  const [from, setFrom] = useState(old?.from_shop ?? (mine.some((b) => b.shop.id === want0) ? want0! : mine.find((b) => b.shop.id === shop.id && b.shop.id !== want)?.shop.id ?? mine.find((b) => b.shop.id !== want)?.shop.id ?? ''))
  const [to, setTo] = useState(old?.to_shop ?? (want && want !== from ? want : '')), [ps, setPs] = useState<Product[] | null>(null)
  const [rows, setRows] = useState<{ id: string; q: string }[]>(old?.items.filter((i) => i.product_id).map((i) => ({ id: i.product_id!, q: String(i.qty) })) ?? (item ? [{ id: item, q: '1' }] : [])), [q, setQ] = useState(''), [note, setNote] = useState(old?.note ?? ''), [busy, setBusy] = useState(false)
  // Hamma filial tanlanadi: qabul qiluvchida o'tkazma ruxsati bo'lmasa ham, tovar jo'natiladi
  const [dest, setDest] = useState<{ value: string; label: string }[]>([])
  useEffect(() => { api.net.branches(shop.id).then((d) => setDest(d.rows.filter((b) => !b.archived_at).map((b) => ({ value: b.id, label: b.name })))).catch((e) => toast(errText(e), 'err')) }, [shop.id, toast])
  useEffect(() => { let on = true; setPs(null); if (from) api.products(from).then((l) => on && setPs(l)).catch((e) => toast(errText(e), 'err')); return () => { on = false } }, [from, toast])
  useEffect(() => { const o = dest.filter((x) => x.value !== from); if (o.length && !o.some((x) => x.value === to)) setTo(o.length === 1 ? o[0].value : '') }, [dest, from])
  const free = (p: Product) => Math.max(0, Math.round((p.stock - (p.reserved ?? 0)) * 1000) / 1000), name = (p: Product) => p.name + (p.size ? ' ' + p.size : '') + (p.color ? ', ' + p.color : '')
  const add = (p: Product) => { if (free(p) <= 0) { beep(false); return toast(`${name(p)} qolmagan`, 'err') } beep(); setRows((r) => r.some((x) => x.id === p.id) ? r.map((x) => x.id === p.id ? { ...x, q: String(Math.min(free(p), (parseNum(x.q) || 0) + 1)) } : x) : [{ id: p.id, q: '1' }, ...r]); setQ('') }
  const scan = (code: string) => { const p = ps?.find((x) => x.barcode === code); if (p) add(p); else { beep(false); toast('Bu kod topilmadi: ' + code, 'err') } }
  useScanner(scan)
  const s = q.trim().toLowerCase(), found = s ? (ps ?? []).filter((p) => (name(p).toLowerCase().includes(s) || p.barcode === s) && !rows.some((r) => r.id === p.id)).sort((a, b) => Number(free(b) > 0) - Number(free(a) > 0)).slice(0, 8) : []
  const items = rows.map((r) => ({ r, p: ps?.find((p) => p.id === r.id), n: parseNum(r.q) })).filter((x): x is { r: { id: string; q: string }; p: Product; n: number } => !!x.p)
  const wrong = (x: { p: Product; n: number }) => !(x.n > 0) || x.n > free(x.p) || (whole(x.p.unit) && x.n !== Math.trunc(x.n)), bad = !to || !items.length || items.some(wrong)
  async function save(send: boolean) {
    if (lock.current || !to || !items.length || (send && bad)) return
    lock.current = true; setBusy(true)
    try { onDone(await api.net.moveSave(id, from, to, items.map((x) => ({ product_id: x.p.id, qty: x.n })), note.trim() || null, send), send) } catch (e) { toast(errText(e), 'err'); lock.current = false; setBusy(false) }
  }
  return (
    <Sheet wide title={old ? `O'tkazma ${num(old)}` : "Tovar jo'natish"} onClose={onClose} foot={<><button className="btn sec" disabled={busy || !to || !items.length || items.some((x) => !(x.n > 0))} onClick={() => void save(false)}>Qoralama saqlash</button><button className="btn" disabled={busy || bad} onClick={() => void save(true)}><Icon name="truck" size={18} />{busy ? 'Saqlanmoqda…' : `Jo'natish${items.length ? ` (${items.length})` : ''}`}</button></>}>
      <div className="mv-ft"><div className="lb">Qayerdan<Picker value={from} title="Qaysi filialdan" onChange={(v) => { setFrom(v); setRows([]) }} options={mine.map((b) => ({ value: b.shop.id, label: b.shop.name }))} /></div><Icon name="chev" size={20} /><div className="lb">Qayerga<Picker value={to} title="Qaysi filialga" placeholder="Filialni tanlang" onChange={setTo} options={dest.filter((x) => x.value !== from)} /></div></div>
      <span className="search"><Icon name="search" /><input className="fld" autoComplete="off" placeholder="Tovar nomi, yoki skanerlang" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tovar qidirish" onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); const p = ps?.find((x) => x.barcode === q.trim()) ?? (found.length === 1 ? found[0] : undefined); if (p) add(p) }} /></span>
      {s && <div className="mv-f">{found.map((p) => <button key={p.id} type="button" disabled={free(p) <= 0} onClick={() => add(p)}><Thumb p={p} size={36} /><b>{name(p)}</b><span className="num">{free(p) > 0 ? `${qty(free(p), p.unit)} bor` : 'qolmagan'}</span></button>)}{!found.length && <p className="muted">{ps ? 'Bunday tovar topilmadi' : 'Yuklanmoqda…'}</p>}</div>}
      {!items.length ? !s && <Empty icon="box" title="Tovar qo'shing" text="Nomini yozing yoki skaner bilan o'qiting. Har o'qitganda bittaga oshadi." /> : <div className="mv-i">{items.map((x) => { const { r, p, n } = x, set = (v: string) => setRows((l) => l.map((y) => y.id === r.id ? { ...y, q: v } : y)), step = (d: number) => set(String(Math.max(0, Math.min(free(p), Math.round(((n || 0) + d) * 1000) / 1000)))); return <div key={p.id} className={'mv-a' + (wrong(x) ? ' bad' : '')}>
        <Thumb p={p} size={42} /><span><b>{name(p)}</b><small className="num">{n > free(p) ? `Faqat ${qty(free(p), p.unit)} bor` : `${qty(free(p), p.unit)} bor, ${qty(Math.max(0, Math.round((free(p) - (n || 0)) * 1000) / 1000), p.unit)} qoladi`}</small></span>
        <span className="mv-q"><button type="button" className="qb" aria-label="Kamaytirish" onClick={() => step(-1)}><Icon name="minus" size={16} /></button><input className="fld num" inputMode={whole(p.unit) ? 'numeric' : 'decimal'} value={r.q} aria-label={`${name(p)}: ${unitLabel(p.unit)}`} onFocus={(e) => e.target.select()} onChange={(e) => set(clean(e.target.value))} /><button type="button" className="qb" aria-label="Ko'paytirish" onClick={() => step(1)}><Icon name="plus" size={16} /></button></span>
        <button type="button" className="qb" aria-label={`${name(p)}: olib tashlash`} onClick={() => setRows((l) => l.filter((y) => y.id !== r.id))}><Icon name="x" size={16} /></button></div> })}</div>}
      {items.length > 0 && <label className="lb">Izoh<input className="fld" maxLength={300} value={note} placeholder="Haydovchi ismi, mashina raqami" onChange={(e) => setNote(e.target.value)} /></label>}
    </Sheet>
  )
}
