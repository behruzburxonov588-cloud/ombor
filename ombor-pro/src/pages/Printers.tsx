import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { PageHead } from '../components/PageHead'
import { useToast } from '../components/Toast'
import { AGENT_FILE, pairAgent, refreshAgent, useAgent, type AgentPrinter } from '../lib/agent'
import { LABEL_CSS, LABEL_SIZES, labelHtml, labelPrefs, printLabels, saveLabelPrefs, TEST_LABEL, type LabelPrefs } from '../lib/label'
import { onPrint, printLog, printReceipt, RECEIPT_CSS, receiptStyle, testReceiptHtml } from '../lib/print'
import { autoPrint, getProfile, MODES, presetFor, saveProfile, setAutoPrint, type Paper, type PrintKind, type PrintMode, type Profile } from '../lib/printer'
import { dateOf, timeOf } from '../lib/format'
import { useShop } from '../session'

type Tone = 'ok' | 'bad' | 'warn' | 'info'
export function statusOf(link: string, printers: AgentPrinter[], name: string): [Tone, string] {
  if (!name) return ['warn', 'Sozlash kerak']
  if (link === 'off') return ['bad', 'Dastur ishlamayapti']
  if (link !== 'on') return ['warn', 'Sozlash kerak']
  const p = printers.find((x) => x.name === name)
  if (!p) return ['bad', 'Printer ulanmagan']
  if (p.state === 'printing') return ['info', 'Chop etilmoqda']
  if (p.state === 'ready') return ['ok', 'Printer ulangan']
  return ['bad', p.state === 'offline' ? 'Printer ulanmagan' : p.message]
}
const Status = ({ s }: { s: [Tone, string] }) => <span className={'pst ' + s[0]}><i />{s[1]}</span>
const KIND: Record<PrintKind, { t: string; sub: string; ic: string }> = { chek: { t: 'Chek printeri', sub: "Kassa va to'lov cheklari", ic: 'receipt' }, etiketka: { t: 'Etiketka printeri', sub: 'Narx va shtrix-kod yorliqlari', ic: 'tag' } }

export function Printers() {
  const a = useAgent(), { shop, branches } = useShop(), [sp] = useSearchParams(), want = sp.get('b')
  useEffect(() => { if (want) document.getElementById('prn-' + want)?.scrollIntoView({ block: 'center' }) }, [want])
  const [wiz, setWiz] = useState<PrintKind | null>(null)
  const [, bump] = useState(0)
  useEffect(() => {
    void refreshAgent()
    const t = window.setInterval(() => { if (!document.hidden) void refreshAgent() }, 4000), off = onPrint(() => bump((n) => n + 1))
    return () => { window.clearInterval(t); off() }
  }, [])
  const log = printLog()
  return (
    <>
      <PageHead title="Printerlar" sub={branches.length > 1 ? `${shop.name}: shu kompyuterdagi sozlama` : 'Bitta bosishda, hech qanday oynasiz chop etish'} back="/menyu" />
      <AgentCard />
      <div className="prn-grid">
        {(['chek', 'etiketka'] as const).map((k) => {
          const p = getProfile(k), viaLabel = k === 'chek' && p.paper === 'etk', name = viaLabel ? getProfile('etiketka').printer : p.printer, s = statusOf(a.link, a.printers, name), l = labelPrefs()
          return (
            <section className={'card prn' + (want === k ? ' want' : '')} id={'prn-' + k} key={k}>
              <div className="prn-h"><span className="prn-ic"><Icon name={KIND[k].ic} size={24} /></span><div><h2>{KIND[k].t}</h2><small>{KIND[k].sub}</small></div></div>
              <Status s={s} />
              <dl>
                <div><dt>Printer</dt><dd>{name || 'Tanlanmagan'}</dd></div>
                <div><dt>Qog'oz</dt><dd className="num">{k === 'chek' ? (viaLabel ? `Etiketka ${l.w} × ${l.h} mm` : `${p.paper} mm`) : `${l.w} × ${l.h} mm`}</dd></div>
                {k === 'chek' && <div><dt>Sotuvdan keyin</dt><dd>{autoPrint() ? "O'zi chiqadi" : 'Bosganda chiqadi'}</dd></div>}
              </dl>
              <div className="prn-a">
                <button className="btn" onClick={() => setWiz(k)}><Icon name="gear" size={18} />{name ? 'Sozlamalar' : 'Sozlash'}</button>
                <button className="btn sec" disabled={!name} onClick={() => k === 'chek' ? printReceipt(testReceiptHtml(shop.name, p), 'Sinov cheki') : printLabels([{ item: TEST_LABEL, n: 1 }], shop.name, l)}><Icon name="printer" size={18} />Sinov</button>
              </div>
            </section>)
        })}
      </div>
      <section className="card pad">
        <h2>Oxirgi ishlar</h2>
        {!log.length ? <p className="muted" style={{ margin: '8px 0 0' }}>Hali hech narsa chop etilmagan.</p> : <ul className="prn-log">
          {log.slice(0, 12).map((x, i) => <li key={i}><span className={'pst dot ' + (x.state === 'sent' ? 'ok' : x.state === 'error' ? 'bad' : 'warn')}><i /></span><div><b>{x.title}</b><small>{x.text}</small></div><time className="num">{dateOf(x.at).slice(0, 5)} {timeOf(x.at)}</time></li>)}
        </ul>}
      </section>
      <Link to="/yordam#printer" className="btn ghost" style={{ alignSelf: 'flex-start' }}><Icon name="book" size={18} />Printerni ulash qo'llanmasi</Link>
      {wiz && <Wizard kind={wiz} onClose={() => { setWiz(null); bump((n) => n + 1) }} />}
    </>
  )
}

// Kompyuterdagi dastur: o'rnatish, ulash, holati
function AgentCard({ slim }: { slim?: boolean }) {
  const a = useAgent(), toast = useToast()
  const [busy, setBusy] = useState(false)
  async function pair() {
    setBusy(true)
    try { await pairAgent(); toast('Printer dasturi ulandi') } catch (e) { toast((e as Error).message, 'err') } finally { setBusy(false) }
  }
  const win = /Windows/i.test(navigator.userAgent)
  if (a.link === 'on') return slim ? <div className="prn-on"><Icon name="check" size={20} />Ombor Pro Print dasturi ulangan</div>
    : <section className="card prn-agent on"><Status s={a.paused ? ['warn', "To'xtatib qo'yilgan"] : ['ok', 'Dastur ishlayapti']} /><div><b>Ombor Pro Print {a.version}</b><small>{a.paused ? "Soat yonidagi belgisidan davom ettiring." : "Shu kompyuterda fonda ishlaydi va Windows bilan birga yonadi."}</small></div></section>
  if (a.link === 'unknown') return <section className="card prn-agent"><span className="spin" /><div><b>Dastur tekshirilmoqda…</b></div></section>
  return (
    <section className={slim ? 'prn-agent slim' : 'card prn-agent'}>
      <div><b>{a.link === 'unpaired' ? 'Dastur topildi, endi ulang' : win ? 'Avval kichik dasturni o\'rnating' : 'Printer Windows kompyuterga ulanadi'}</b>
        <small>{a.link === 'unpaired' ? "«Ulash»ni bosing. Ekranda ruxsat so'ragan oyna chiqadi, unda «Ha» ni bosing."
          : win ? "Brauzer printerga o'zi ulana olmaydi. Ombor Pro Print fonda ishlab, cheklarni oynasiz chiqaradi. Yuklab oling, oching va «Ha» ni bosing."
            : "Bu sahifani printer ulangan Windows kompyuterda oching."}</small></div>
      {a.link === 'unpaired' ? <button className="btn" disabled={busy} onClick={pair}>{busy ? 'Oynada «Ha» ni bosing…' : 'Ulash'}</button>
        : win && <><a className="btn" href={AGENT_FILE} download><Icon name="download" size={18} />Dasturni yuklab olish</a><button className="btn sec" onClick={() => void refreshAgent()}>O'rnatdim, tekshirish</button></>}
    </section>
  )
}

const STEPS = ['Ulanish', 'Topish', 'Printer', "Qog'oz", 'Sinov', 'Saqlash']
function Wizard({ kind, onClose }: { kind: PrintKind; onClose: () => void }) {
  const { shop, branches } = useShop(), a = useAgent(), toast = useToast()
  const [p, setP] = useState<Profile>(() => getProfile(kind))
  const [l, setL] = useState<LabelPrefs>(labelPrefs)
  const [auto, setAuto] = useState(autoPrint)
  const [step, setStep] = useState(() => (getProfile(kind).printer ? 3 : 0))
  const [note, setNote] = useState<[Tone, string] | null>(null)
  const real = a.printers.filter((x) => !x.virtual || a.test), dev = a.printers.find((x) => x.name === p.printer)
  const set = (x: Partial<Profile>) => setP((o) => ({ ...o, ...x }))
  useEffect(() => onPrint((n) => setNote(n.t === 'busy' ? ['info', 'Chop etilmoqda'] : n.t === 'sent' ? (n.warn ? ['warn', n.warn] : ['ok', 'Chop etishga yuborildi']) : ['bad', n.text])), [])
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  const viaLabel = kind === 'chek' && p.paper === 'etk'
  const ready = step === 0 ? a.link === 'on' : step === 1 ? real.length > 0 : step === 2 ? !!p.printer : true
  function pick(x: AgentPrinter) { set(presetFor(kind, x)) }
  function test() {
    if (kind === 'chek') void printReceipt(testReceiptHtml(shop.name, p), 'Sinov cheki', { profile: p })
    else void printLabels([{ item: TEST_LABEL, n: 1 }], shop.name, l, p)
  }
  function save() { saveProfile(kind, p); if (kind === 'etiketka') saveLabelPrefs(l); else setAutoPrint(auto); toast('Printer sozlandi'); onClose() }
  const num = (k: 'gap' | 'dx' | 'dy' | 'margin', t: string, min: number, max: number) => <label className="lb">{t}<input className="fld num" type="number" step="0.5" min={min} max={max} value={p[k]} onChange={(e) => set({ [k]: Math.max(min, Math.min(max, Number(e.target.value) || 0)) })} /></label>
  const zoom = kind === 'chek' ? 0.92 : Math.min(1.6, 270 / (l.w * 96 / 25.4))

  let body: ReactNode
  if (step === 0) body = <>
    <h3>Printerni kompyuterga ulang</h3>
    <ol className="hw-steps"><li>USB simini kompyuterga, tok simini rozetkaga ulang va printerni yoqing.</li><li>Ichiga {kind === 'chek' ? 'chek' : 'etiketka'} qog'ozini soling, qopqog'ini yoping.</li></ol>
    <AgentCard slim />
  </>
  else if (step === 1) body = <>
    <h3>Printerni qidiramiz</h3>
    {real.length ? <div className="prn-on"><Icon name="check" size={20} />{real.length} ta printer topildi</div> : <>
      <div className="banner err"><Icon name="alert" />Xprinter topilmadi. Printer USB orqali ulanganini tekshiring.</div>
      <ol className="hw-steps"><li>Printer tugmasi yoqilgan va chirog'i yonib turganini tekshiring.</li><li>USB simini chiqarib, kompyuterning boshqa teshigiga ulab ko'ring.</li><li>Topilishi bilan shu yerda o'zi chiqadi. USB printerga drayver shart emas.</li></ol></>}
  </>
  else if (step === 2) body = <>
    <h3>{KIND[kind].t} qaysi biri?</h3>
    <div className="prn-list" role="radiogroup" aria-label="Printerlar">{real.map((x) => (
      <button key={x.name} role="radio" aria-checked={p.printer === x.name} className={p.printer === x.name ? 'on' : ''} onClick={() => pick(x)}>
        <Icon name="printer" size={22} /><span><b>{x.name}</b><small>{x.driver} · {x.port}</small></span><Status s={statusOf('on', a.printers, x.name)} /></button>))}</div>
    <p className="muted" style={{ margin: 0, fontSize: 14 }}>PDF, XPS va Fax kabi haqiqiy bo'lmagan printerlar bu yerda ko'rsatilmaydi.</p>
    {dev?.direct ? <div className="prn-on"><Icon name="check" size={20} />Bu printer drayversiz ishlaydi, qolgani o'zi sozlandi</div> : <div className="lb">Buyruq tili<Picker title="Buyruq tili" value={p.mode} onChange={(v) => set({ mode: v as PrintMode })} options={MODES.filter((m) => m.kinds.includes(kind)).map((m) => ({ value: m.value, label: m.label, hint: m.hint }))} /></div>}
    {!dev?.direct && p.mode !== 'driver' && <div className="banner"><Icon name="alert" />Faqat printer hujjatida {MODES.find((m) => m.value === p.mode)!.label} yozilgan bo'lsa tanlang. Aks holda qog'ozga belgilar chiqib ketadi.</div>}
  </>
  else if (step === 3) body = <div className="prn-paper">
    <div className="prn-form">
      <h3>Qog'oz va ko'rinish</h3>
      {kind === 'chek' ? <>
        <div className="lb">Qog'oz eni<div className="row" style={{ gap: 6 }}>{([80, 58, 'etk'] as Paper[]).map((w) => <button key={w} type="button" className={'chip' + (p.paper === w ? ' on' : '')} onClick={() => set({ paper: w })}>{w === 'etk' ? 'Etiketka qog\'ozi' : `${w} mm`}</button>)}</div>{viaLabel && <small className="muted">Bitta printer bo'lsa: chek etiketka printeridan chiqadi, sig'masa keyingi yorliqda davom etadi.</small>}</div>
        {!viaLabel && <>
          <div className="lb">Harflar<div className="row" style={{ gap: 6 }}>{[[90, 'Kichik'], [100, "O'rtacha"], [112, 'Katta'], [125, 'Juda katta']].map(([v, t]) => <button key={v} type="button" className={'chip' + (p.font === v ? ' on' : '')} onClick={() => set({ font: v as number })}>{t}</button>)}</div></div>
          <div className="grid2">{num('margin', "Yon bo'sh joy, mm", 0, 8)}<div className="lb">Nuqta zichligi<Picker title="Nuqta zichligi" value={String(p.dpi)} onChange={(v) => set({ dpi: v === '300' ? 300 : 203 })} options={[{ value: '203', label: '203 DPI' }, { value: '300', label: '300 DPI' }]} /></div></div>
          <label className="sw-row"><span className="sw"><input type="checkbox" checked={p.cut} onChange={(e) => set({ cut: e.target.checked })} /><i /></span><span><b>Qog'ozni o'zi kessin</b><small>{p.mode === 'driver' ? "Windows drayverida bu drayver sozlamasidan yoqiladi." : "Printerda pichoq bo'lsa."}</small></span></label>
        </>}
        <label className="sw-row"><span className="sw"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /><i /></span><span><b>Har sotuvdan keyin o'zi chiqsin</b><small>O'chiq bo'lsa, chek faqat siz bosganda chiqadi.</small></span></label>
      </> : <>
        <div className="lb">Etiketka o'lchami, mm<div className="row" style={{ gap: 6 }}>{LABEL_SIZES.map((s) => <button key={s.w + 'x' + s.h} type="button" className={'chip num' + (l.w === s.w && l.h === s.h ? ' on' : '')} onClick={() => setL({ ...l, ...s })}>{s.w} × {s.h}</button>)}</div></div>
        <div className="grid2">{(['w', 'h'] as const).map((k) => <label key={k} className="lb">{k === 'w' ? 'Eni, mm' : "Bo'yi, mm"}<input className="fld num" type="number" min={15} max={110} value={l[k]} onChange={(e) => { const v = Number(e.target.value); if (v > 0 && v <= 110) setL({ ...l, [k]: v }) }} /></label>)}
          {num('gap', "Yorliqlar orasi, mm", 0, 20)}<div className="lb">Nuqta zichligi<Picker title="Nuqta zichligi" value={String(p.dpi)} onChange={(v) => set({ dpi: v === '300' ? 300 : 203 })} options={[{ value: '203', label: '203 DPI' }, { value: '300', label: '300 DPI' }]} /></div>
          {num('dx', "O'ngga surish, mm", -20, 20)}{num('dy', 'Pastga surish, mm', -20, 20)}</div>
        <div className="lb">Shtrix-kod balandligi<div className="row" style={{ gap: 6 }}>{[[75, 'Past'], [100, "O'rtacha"], [140, 'Baland']].map(([v, t]) => <button key={v} type="button" className={'chip' + (l.barH === v ? ' on' : '')} onClick={() => setL({ ...l, barH: v as number })}>{t}</button>)}</div></div>
      </>}
      {!viaLabel && <div className="lb">Qoraligi<div className="prn-dark">{[1, 2, 3, 4, 5].map((d) => <button key={d} type="button" aria-label={`Qoralik ${d}`} aria-pressed={p.density === d} className={p.density === d ? 'on' : ''} onClick={() => set({ density: d })}><i style={{ opacity: d * 0.2 }} /></button>)}</div></div>}
    </div>
    <div className="prn-prev">{kind === 'chek' && !viaLabel
      ? <><style>{RECEIPT_CSS}</style><div style={{ zoom }} dangerouslySetInnerHTML={{ __html: `<div class="rc" style="${receiptStyle(p.paper as 58 | 80, p)}">${testReceiptHtml(shop.name, p)}</div>` }} /></>
      : <><style>{LABEL_CSS}</style><div style={{ zoom }} dangerouslySetInnerHTML={{ __html: labelHtml(TEST_LABEL, shop.name, l) }} /></>}</div>
  </div>
  else if (step === 4) body = <>
    <h3>Sinab ko'ramiz</h3>
    <p className="muted" style={{ margin: 0 }}>Bosing. Printerdan bitta sinov {kind === 'chek' ? 'cheki' : 'etiketkasi'} chiqishi kerak, hech qanday oyna ochilmaydi.</p>
    <button className="btn big" onClick={test}><Icon name="printer" />Sinov {kind === 'chek' ? 'cheki' : 'etiketkasi'}ni chiqarish</button>
    {note && <Status s={note} />}
    <p className="muted" style={{ margin: 0, fontSize: 14 }}>Yozuv chetga surilgan bo'lsa, orqaga qaytib {kind === 'chek' ? "qog'oz enini" : "surish qiymatini"} to'g'rilang. Och chiqsa, qoraligini oshiring.</p>
  </>
  else body = <>
    <h3>Hammasi tayyor</h3>
    <dl className="prn-sum"><div><dt>Printer</dt><dd>{viaLabel ? getProfile('etiketka').printer || 'Etiketka printeri' : p.printer}</dd></div><div><dt>Buyruq tili</dt><dd>{MODES.find((m) => m.value === p.mode)!.label}</dd></div>
      <div><dt>Qog'oz</dt><dd className="num">{kind === 'etiketka' || viaLabel ? `${l.w} × ${l.h} mm` : `${p.paper} mm`}</dd></div>{dev && <div><dt>Holati</dt><dd><Status s={statusOf(a.link, a.printers, p.printer)} /></dd></div>}</dl>
    <p className="muted" style={{ margin: 0 }}>Bu sozlama shu kompyuterda{branches.length > 1 ? `, ${shop.name} uchun` : ''} saqlanadi. Boshqa kompyuterda{branches.length > 1 ? ' va filialda' : ''} alohida sozlanadi.</p>
  </>

  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal prn-wiz" role="dialog" aria-label={KIND[kind].t + 'ni sozlash'} onClick={(e) => e.stopPropagation()}>
        <div className="prn-wh"><h2>{KIND[kind].t}</h2><button className="qb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={16} /></button></div>
        <ol className="wz">{STEPS.map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}><button disabled={i > step} onClick={() => setStep(i)}><i>{i < step ? <Icon name="check" size={14} /> : i + 1}</i><span>{s}</span></button></li>)}</ol>
        <div className="wz-b" key={step}>{body}</div>
        <div className="wz-f">{step > 0 && <button className="btn sec" onClick={() => setStep(step - 1)}>Orqaga</button>}
          {step < 5 ? <button className="btn" disabled={!ready} onClick={() => setStep(step + 1)}>Davom etish</button> : <button className="btn" onClick={save}><Icon name="check" size={18} />Saqlash</button>}</div>
      </div>
    </div>
  )
}
