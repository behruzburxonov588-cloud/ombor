import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductsHeader } from '../components/ProductsTabs'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import { money, qty, unitLabel } from '../lib/format'
import { useKind } from '../lib/kind'
import { FIELDS, TEMPLATE, autoMap, headRow, parseRows, type FieldId, type RowState } from '../lib/import'
import { downloadXlsx, readTable, type Cell } from '../lib/xlsx'
import { useShop } from '../session'

const STEPS = ['Faylni tanlang', 'Ustunlarni moslang', 'Tekshiring', 'Tayyor']
const SHOW = 200, PART = 500

// Excel'dan tovar kiritish: fayl → ustunlar → tekshirish → saqlash
export function Import() {
  const { shop, role } = useShop()
  const kind = useKind()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [ps, setPs] = useState<Product[]>([])
  const [file, setFile] = useState('')
  const [rows, setRows] = useState<Cell[][]>([])
  const [head, setHead] = useState(0)
  const [auto, setAuto] = useState<FieldId[]>([])
  const [map, setMap] = useState<FieldId[]>([])
  const [mode, setMode] = useState<'add' | 'set'>('add')
  const [f, setF] = useState<'all' | RowState>('all')
  const [busy, setBusy] = useState('')
  const [over, setOver] = useState(false)
  const [res, setRes] = useState({ added: 0, updated: 0, bad: [] as Cell[][] })
  useEffect(() => { api.products(shop.id).then(setPs).catch(() => {}) }, [shop.id])
  const list = useMemo(() => (step === 2 ? parseRows(rows, head + 1, map, ps, kind, mode) : []), [step, rows, head, map, ps, kind, mode])
  const cnt = { new: list.filter((r) => r.st === 'new').length, upd: list.filter((r) => r.st === 'upd').length, err: list.filter((r) => r.st === 'err').length }
  const shown = list.filter((r) => f === 'all' || r.st === f)
  const cols = rows[head] ?? []
  const missing = (['name', 'sell'] as const).filter((x) => !map.includes(x))

  if (role !== 'owner') return <div className="banner err"><Icon name="alert" />Excel'dan tovarni faqat do'kon egasi kiritadi.</div>

  async function take(x: File | undefined) {
    if (!x) return
    setBusy('Fayl o\'qilmoqda…')
    try {
      const t = await readTable(x)
      if (t.length < 2) throw new Error("Faylda tovar qatorlari yo'q")
      const h = headRow(t), w = Math.max(...t.slice(0, 50).map((r) => r.length))
      t[h] = Array.from({ length: w }, (_, i) => t[h][i] ?? '')
      const m = autoMap(t[h])
      setPs(await api.products(shop.id)); setRows(t); setHead(h); setAuto(m); setMap(m); setFile(x.name); setF('all'); setStep(1)
    } catch (e) { toast(errText(e), 'err') } finally { setBusy('') }
  }
  const pick = (i: number, v: FieldId) => setMap(map.map((x, k) => (k === i ? v : v !== '-' && x === v ? '-' : x)))

  async function save() {
    const good = list.filter((r) => r.st !== 'err').map((r) => r.row), bad = list.filter((r) => r.st === 'err')
    const back: Cell[][] = bad.map((r) => [...Array.from({ length: cols.length }, (_, i) => r.src[i] ?? ''), r.why ?? ''])
    let added = 0, updated = 0
    try {
      for (let i = 0; i < good.length; i += PART) {
        setBusy(`Saqlanmoqda… ${Math.min(i + PART, good.length)} / ${good.length}`)
        const r = await api.importProducts(shop.id, good.slice(i, i + PART), mode); added += r.added; updated += r.updated
      }
      setRes({ added, updated, bad: back }); setStep(3)
    } catch (e) {
      // Bir qismi saqlangan bo'lsa, qayta bosilganda qoldiq ikki marta qo'shilmasligi kerak
      if (added + updated) { setRes({ added, updated, bad: [...back, ...good.slice(added + updated).map((g) => [g.name, g.barcode ?? '', '', g.unit, g.buy, g.sell, g.stock ?? '', 'Saqlanmadi'])] }); setStep(3) }
      toast(errText(e), 'err')
    } finally { setBusy('') }
  }

  return (
    <>
      <ProductsHeader sub="Excel yoki Google Sheets jadvalidan ko'p tovarni bir yo'la kiriting" />
      <ol className="stepper" aria-label="Qadamlar">
        {STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'on' : ''}><button onClick={() => setStep(i)} disabled={i >= step || step === 3 || !!busy}><span className="num">{i < step ? <Icon name="check" size={16} stroke={3} /> : i + 1}</span>{s}</button></li>)}
      </ol>

      {step === 0 && <div className="cols">
        <div className="col-main">
          <label className={'drop' + (over ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]) }}>
            <input type="file" accept=".xlsx,.csv,.txt" disabled={!!busy} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} hidden />
            <span className="dr-ic"><Icon name="file" size={34} /></span>
            <b>{busy || 'Excel faylni shu yerga tashlang'}</b>
            <span>yoki <u>qurilmadan tanlang</u> · .xlsx, .csv</span>
          </label>
        </div>
        <aside className="col-side">
          <section className="card pad tips">
            <h2>Fayl qanday bo'lishi kerak</h2>
            <ul>
              <li><Icon name="check" size={18} />Tepada ustun nomlari bo'lsin</li>
              <li><Icon name="check" size={18} />Har qatorda bitta tovar</li>
              <li><Icon name="check" size={18} />Kamida nomi va sotuv narxi bo'lishi shart</li>
              <li><Icon name="check" size={18} />Tovar bazada bo'lsa, narxi va qoldig'i yangilanadi</li>
            </ul>
            <button className="btn sec wide" onClick={() => downloadXlsx('ombor-namuna.xlsx', TEMPLATE(kind))}><Icon name="download" size={18} />Tayyor namunani yuklab olish</button>
          </section>
        </aside>
      </div>}

      {step === 1 && <section className="card" style={{ overflow: 'hidden' }}>
        <div className="imp-file"><span className="if-ic"><Icon name="file" size={22} /></span><div style={{ minWidth: 0 }}><b style={{ overflowWrap: 'anywhere' }}>{file}</b><small className="num">{rows.length - head - 1} qator · {cols.length} ustun</small></div><button className="btn ghost sp" onClick={() => setStep(0)}>Boshqa fayl</button></div>
        {missing.length > 0
          ? <div className="banner err" style={{ margin: '0 20px' }}><Icon name="alert" />{missing.map((m) => FIELDS.find((x) => x.value === m)!.label).join(' va ')} qaysi ustunda ekanini ko'rsating.</div>
          : <div className="banner" style={{ margin: '0 20px', background: 'var(--teal-l)', color: 'var(--teal-d)' }}><Icon name="check" />{auto.filter((x) => x !== '-').length} ta ustun o'zi topildi. To'g'riligini tekshiring.</div>}
        <div className="map-list">
          {cols.map((c, i) => {
            const found = auto[i] !== '-' && map[i] === auto[i]
            return (
              <div className={'map-r' + (map[i] === '-' ? ' skip' : '')} key={i}>
                <div className="mr-src"><small>Faylda</small><b>{String(c) || `${i + 1}-ustun`}</b><span className="num">{rows.slice(head + 1, head + 4).map((r) => String(r[i] ?? '')).filter(Boolean).join(' · ') || '—'}</span></div>
                <span className="mr-arr" aria-hidden>→</span>
                <div className="mr-to"><Picker value={map[i]} onChange={(v) => pick(i, v as FieldId)} title={`"${String(c) || i + 1}" ustuni nima?`} options={FIELDS} ariaLabel={`${String(c) || i + 1} ustuni`} /></div>
                <span className="mr-st">{map[i] === '-' ? <span className="tag info">O'tkaziladi</span> : found ? <span className="tag ok">O'zi topildi</span> : <span className="tag ok">Tanlandi</span>}</span>
              </div>
            )
          })}
        </div>
        <div className="imp-foot"><button className="btn big" disabled={missing.length > 0} onClick={() => setStep(2)}>Davom etish</button></div>
      </section>}

      {step === 2 && <>
        <div className="imp-sum">
          <button className={'is new' + (f === 'new' ? ' on' : '')} onClick={() => setF(f === 'new' ? 'all' : 'new')}><b className="num">{cnt.new}</b><span>yangi tovar qo'shiladi</span></button>
          <button className={'is upd' + (f === 'upd' ? ' on' : '')} onClick={() => setF(f === 'upd' ? 'all' : 'upd')}><b className="num">{cnt.upd}</b><span>tovar yangilanadi</span></button>
          <button className={'is err' + (f === 'err' ? ' on' : '')} onClick={() => setF(f === 'err' ? 'all' : 'err')}><b className="num">{cnt.err}</b><span>qatorda xato bor</span></button>
        </div>
        {cnt.upd > 0 && map.includes('stock') && <section className="card pad row" style={{ alignItems: 'center', gap: 12 }}>
          <b style={{ flex: '1 1 220px' }}>Bazada bor tovarning qoldig'i nima bo'lsin?</b>
          <div className="tabs"><button className={mode === 'add' ? 'on' : ''} onClick={() => setMode('add')}>Ustiga qo'shilsin</button><button className={mode === 'set' ? 'on' : ''} onClick={() => setMode('set')}>Fayldagisi yozilsin</button></div>
        </section>}
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="scroll-x"><table className="tbl stack">
            <thead><tr><th>Holat</th><th>Nomi</th><th>Shtrix-kod</th><th style={{ textAlign: 'right' }}>Kelish</th><th style={{ textAlign: 'right' }}>Sotuv</th><th style={{ textAlign: 'right' }}>Qoldiq</th></tr></thead>
            <tbody>{shown.slice(0, SHOW).map((r) => (
              <tr key={r.n} className={r.st === 'err' ? 'row-err' : ''}>
                <td className="c-top">{r.st === 'new' ? <span className="tag ok">Yangi</span> : r.st === 'upd' ? <span className="tag info">Yangilanadi</span> : <span className="tag bad">Xato</span>}</td>
                <td className="c-main"><b>{r.row.name || `${r.n}-qator`}</b>{r.note && <div className="muted num" style={{ fontSize: 12.5 }}>{r.note}</div>}{r.why && <div style={{ fontSize: 12.5, color: 'var(--red)', fontWeight: 600 }}>{r.why}</div>}</td>
                <td className="num muted c-hide">{r.row.barcode || '—'}</td>
                <td className="num" data-l="kelish" style={{ textAlign: 'right' }}>{r.row.buy ? money(r.row.buy) : '—'}</td>
                <td className="num" data-l="sotuv" style={{ textAlign: 'right', fontWeight: 700, color: r.row.sell ? undefined : 'var(--red)' }}>{r.row.sell ? money(r.row.sell) : "bo'sh"}</td>
                <td className="num" data-l="qoldiq" style={{ textAlign: 'right' }}>{r.row.stock == null ? '—' : `${qty(r.row.stock)} ${unitLabel(r.row.unit)}`}</td>
              </tr>
            ))}</tbody>
          </table></div>
          {shown.length > SHOW && <div className="pad muted">Yana {shown.length - SHOW} ta qator bor, ular ham saqlanadi.</div>}
          <div className="imp-foot">
            <span className="muted" style={{ fontSize: 14 }}>{cnt.err ? "Xato qatorlar o'tkazib yuboriladi. Ularni keyin alohida fayl qilib olasiz." : "Hamma qator to'g'ri."}</span>
            <button className="btn ok big" disabled={!!busy || !(cnt.new + cnt.upd)} onClick={save}><Icon name="check" size={20} />{busy || `${cnt.new + cnt.upd} ta tovarni saqlash`}</button>
          </div>
        </section>
      </>}

      {step === 3 && <section className="card pad imp-done">
        <div className="done-ic"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg></div>
        <h2 style={{ fontSize: 24 }}>{res.added + res.updated} ta tovar saqlandi</h2>
        <div className="muted num">{res.added} yangi · {res.updated} yangilandi{res.bad.length ? ` · ${res.bad.length} qator o'tkazildi` : ''}</div>
        <div className="row" style={{ justifyContent: 'center' }}><Link className="btn" to="/mahsulotlar">Mahsulotlarga o'tish</Link>
          {res.bad.length > 0 && <button className="btn sec" onClick={() => downloadXlsx('xato-qatorlar.xlsx', [[...cols.map(String), 'Xato'], ...res.bad])}><Icon name="download" size={18} />O'tkazilgan qatorlarni yuklab olish</button>}
          <button className="btn ghost" onClick={() => { setRows([]); setStep(0) }}>Yana fayl kiritish</button></div>
      </section>}
    </>
  )
}
