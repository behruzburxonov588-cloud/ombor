import { useState } from 'react'
import { ProductsHeader } from '../components/ProductsTabs'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { money } from '../lib/format'

const FIELDS = [
  { value: 'name', label: 'Nomi' }, { value: 'barcode', label: 'Shtrix-kod' }, { value: 'category', label: 'Bo\'lim' }, { value: 'unit', label: "O'lchov" },
  { value: 'buy', label: 'Kelish narxi' }, { value: 'sell', label: 'Sotuv narxi' }, { value: 'stock', label: 'Qoldiq' }, { value: 'min', label: 'Eng kam qoldiq' }, { value: '-', label: "Kerak emas (o'tkazib yuborish)" },
]
const COLS = [
  { h: 'Tovar nomi', ex: ['Coca-Cola 1,5 l', 'Guruch Lazer 1 kg', 'Shakar 1 kg'], to: 'name', auto: true },
  { h: 'Shtrix kod', ex: ['5449000000439', '4780012345678', '4780098765432'], to: 'barcode', auto: true },
  { h: 'Guruh', ex: ['Ichimliklar', 'Yorma', 'Shirinlik'], to: 'category', auto: true },
  { h: 'Ulgov', ex: ['dona', 'kg', 'kg'], to: 'unit', auto: false },
  { h: 'Tannarx', ex: ['10 500', '17 000', '12 800'], to: 'buy', auto: true },
  { h: 'Narxi', ex: ['13 000', '21 000', '15 000'], to: 'sell', auto: true },
  { h: 'Soni', ex: ['48', '120', '75'], to: 'stock', auto: true },
  { h: 'Izoh', ex: ['', 'aksiya', ''], to: '-', auto: false },
]
type St = 'new' | 'upd' | 'err'
const ROWS: { n: string; bc: string; buy: number; sell: number; st: number; s: St; why?: string; old?: string }[] = [
  { n: 'Coca-Cola 1,5 l', bc: '5449000000439', buy: 10500, sell: 13000, st: 48, s: 'upd', old: 'narx 12 000 → 13 000' },
  { n: 'Guruch Lazer 1 kg', bc: '4780012345678', buy: 17000, sell: 21000, st: 120, s: 'new' },
  { n: 'Shakar 1 kg', bc: '4780098765432', buy: 12800, sell: 15000, st: 75, s: 'upd', old: 'qoldiq 12 → 87' },
  { n: 'Pista yog\'i 1 l', bc: '4780055512340', buy: 19000, sell: 0, st: 30, s: 'err', why: "Sotuv narxi yo'q" },
  { n: 'Makaron Makfa 400 g', bc: '4600000012345', buy: 8200, sell: 10500, st: 60, s: 'new' },
  { n: 'Choy Ahmad 100 g', bc: '5010357000123', buy: 21000, sell: 26000, st: 24, s: 'new' },
  { n: 'Tuxum 10 talik', bc: '', buy: 14500, sell: 13000, st: 40, s: 'err', why: 'Sotuv narxi kelish narxidan past' },
  { n: 'Sut Nestle 1 l', bc: '4600680001234', buy: 11000, sell: 13500, st: 36, s: 'new' },
]
const STEPS = ['Faylni tanlang', 'Ustunlarni moslang', 'Tekshiring', 'Tayyor']

// Excel'dan tovar kiritish: fayl → ustunlar → tekshirish → saqlash
export function Import() {
  const [step, setStep] = useState(0)
  const [map, setMap] = useState<Record<number, string>>(Object.fromEntries(COLS.map((c, i) => [i, c.to])))
  const [f, setF] = useState<'all' | St>('all')
  const cnt = { new: 128, upd: 34, err: 2 }
  const shown = ROWS.filter((r) => f === 'all' || r.s === f)
  return (
    <>
      <ProductsHeader sub="Excel yoki Google Sheets jadvalidan ko'p tovarni bir yo'la kiriting" />
      <ol className="stepper" aria-label="Qadamlar">
        {STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'on' : ''}><button onClick={() => i <= 2 && setStep(i)} disabled={i > 2}><span className="num">{i < step ? <Icon name="check" size={16} stroke={3} /> : i + 1}</span>{s}</button></li>)}
      </ol>

      {step === 0 && <div className="cols">
        <div className="col-main">
          <label className="drop">
            <input type="file" accept=".xlsx,.xls,.csv" onChange={() => setStep(1)} hidden />
            <span className="dr-ic"><Icon name="file" size={34} /></span>
            <b>Excel faylni shu yerga tashlang</b>
            <span>yoki <u>kompyuterdan tanlang</u> · .xlsx, .xls, .csv</span>
            <button type="button" className="btn soft" onClick={(e) => { e.preventDefault(); setStep(1) }}><Icon name="upload" size={18} />Namuna fayl bilan ko'rish</button>
          </label>
        </div>
        <aside className="col-side">
          <section className="card pad tips">
            <h2>Fayl qanday bo'lishi kerak</h2>
            <ul>
              <li><Icon name="check" size={18} />Birinchi qatorda ustun nomlari bo'lsin</li>
              <li><Icon name="check" size={18} />Har qatorda bitta tovar</li>
              <li><Icon name="check" size={18} />Kamida nomi va sotuv narxi bo'lishi shart</li>
              <li><Icon name="check" size={18} />Shtrix-kodi bor tovar bazada bo'lsa, narxi va qoldig'i yangilanadi</li>
            </ul>
            <button className="btn sec wide"><Icon name="download" size={18} />Tayyor namunani yuklab olish</button>
          </section>
        </aside>
      </div>}

      {step === 1 && <section className="card" style={{ overflow: 'hidden' }}>
        <div className="imp-file"><span className="if-ic"><Icon name="file" size={22} /></span><div><b>tovarlar_dekabr.xlsx</b><small className="num">164 qator · 8 ustun</small></div><button className="btn ghost sp" onClick={() => setStep(0)}>Boshqa fayl</button></div>
        <div className="banner" style={{ margin: '0 20px', background: 'var(--teal-l)', color: 'var(--teal-d)' }}><Icon name="check" />6 ta ustun o'zi topildi. Qolgan 2 tasini tekshiring.</div>
        <div className="map-list">
          {COLS.map((c, i) => (
            <div className={'map-r' + (map[i] === '-' ? ' skip' : '') + (!c.auto ? ' ask' : '')} key={i}>
              <div className="mr-src"><small>Faylda</small><b>{c.h}</b><span className="num">{c.ex.filter(Boolean).join(' · ') || '—'}</span></div>
              <span className="mr-arr" aria-hidden>→</span>
              <div className="mr-to"><Picker value={map[i]} onChange={(v) => setMap({ ...map, [i]: v })} title={`"${c.h}" ustuni nima?`} options={FIELDS} ariaLabel={`${c.h} ustuni`} /></div>
              <span className="mr-st">{c.auto ? <span className="tag ok">O'zi topildi</span> : map[i] === '-' ? <span className="tag info">O'tkaziladi</span> : <span className="tag warn">Tekshiring</span>}</span>
            </div>
          ))}
        </div>
        <div className="imp-foot"><button className="btn big" onClick={() => setStep(2)}>Davom etish</button></div>
      </section>}

      {step === 2 && <>
        <div className="imp-sum">
          <button className={'is new' + (f === 'new' ? ' on' : '')} onClick={() => setF(f === 'new' ? 'all' : 'new')}><b className="num">{cnt.new}</b><span>yangi tovar qo'shiladi</span></button>
          <button className={'is upd' + (f === 'upd' ? ' on' : '')} onClick={() => setF(f === 'upd' ? 'all' : 'upd')}><b className="num">{cnt.upd}</b><span>tovar yangilanadi</span></button>
          <button className={'is err' + (f === 'err' ? ' on' : '')} onClick={() => setF(f === 'err' ? 'all' : 'err')}><b className="num">{cnt.err}</b><span>qatorda xato bor</span></button>
        </div>
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="scroll-x"><table className="tbl stack">
            <thead><tr><th>Holat</th><th>Nomi</th><th>Shtrix-kod</th><th style={{ textAlign: 'right' }}>Kelish</th><th style={{ textAlign: 'right' }}>Sotuv</th><th style={{ textAlign: 'right' }}>Qoldiq</th></tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={r.n} className={r.s === 'err' ? 'row-err' : ''}>
                <td className="c-top">{r.s === 'new' ? <span className="tag ok">Yangi</span> : r.s === 'upd' ? <span className="tag info">Yangilanadi</span> : <span className="tag bad">Xato</span>}</td>
                <td className="c-main"><b>{r.n}</b>{r.old && <div className="muted num" style={{ fontSize: 12.5 }}>{r.old}</div>}{r.why && <div style={{ fontSize: 12.5, color: 'var(--red)', fontWeight: 600 }}>{r.why}</div>}</td>
                <td className="num muted c-hide">{r.bc || '—'}</td>
                <td className="num" data-l="kelish" style={{ textAlign: 'right' }}>{money(r.buy)}</td>
                <td className="num" data-l="sotuv" style={{ textAlign: 'right', fontWeight: 700, color: r.s === 'err' && !r.sell ? 'var(--red)' : undefined }}>{r.sell ? money(r.sell) : 'bo\'sh'}</td>
                <td className="num" data-l="qoldiq" style={{ textAlign: 'right' }}>{r.st}</td>
              </tr>
            ))}</tbody>
          </table></div>
          <div className="imp-foot">
            <span className="muted" style={{ fontSize: 14 }}>Xato qatorlar o'tkazib yuboriladi. Ularni keyin qo'lda kiritasiz.</span>
            <button className="btn ok big" onClick={() => setStep(3)}><Icon name="check" size={20} />{cnt.new + cnt.upd} ta tovarni saqlash</button>
          </div>
        </section>
      </>}

      {step === 3 && <section className="card pad imp-done">
        <div className="done-ic"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg></div>
        <h2 style={{ fontSize: 24 }}>162 ta tovar saqlandi</h2>
        <div className="muted num">128 yangi · 34 yangilandi · 2 qator o'tkazildi</div>
        <div className="row" style={{ justifyContent: 'center' }}><a className="btn" href="/mahsulotlar">Mahsulotlarga o'tish</a><button className="btn sec"><Icon name="download" size={18} />Xato qatorlarni yuklab olish</button></div>
      </section>}
    </>
  )
}
