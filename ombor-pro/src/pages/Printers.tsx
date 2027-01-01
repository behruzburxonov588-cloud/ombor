import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { PageHead } from '../components/PageHead'
import { useToast } from '../components/Toast'
import { AGENT_FILE, AGENT_VERSION, isOld, isWindows, pairAgent, refreshAgent, useAgent, type AgentPrinter } from '../lib/agent'
import { LABEL_CSS, LABEL_SIZES, labelHtml, labelPrefs, printLabels, saveLabelPrefs, TEST_LABEL, type LabelPrefs } from '../lib/label'
import { onPrint, printLog, printReceipt, RECEIPT_CSS, receiptStyle, testReceiptHtml } from '../lib/print'
import { autoPrint, getProfile, MODES, presetFor, saveProfile, setAutoPrint, trouble, viaLabel, type Paper, type PrintKind, type PrintMode, type Profile } from '../lib/printer'
import { dateOf, timeOf } from '../lib/format'
import { useShop } from '../session'

type Tone = 'ok' | 'bad' | 'warn' | 'info'
/** Holat va muammo matni (bo'lsa). Faqat dastur haqiqatan aytgan holat ko'rsatiladi */
export function statusOf(link: string, printers: AgentPrinter[], name: string): [Tone, string, string?] {
  if (!name) return ['warn', 'Hali sozlanmagan']
  if (link === 'unknown') return ['info', 'Tekshirilmoqda']
  if (link === 'off') return ['bad', 'Dastur ishlamayapti']
  if (link !== 'on') return ['warn', 'Dasturni ulash kerak']
  const p = printers.find((x) => x.name === name)
  if (!p) return ['bad', 'Printer ulanmagan', 'Printer ulanmagan']
  if (p.state === 'printing') return ['info', 'Chop etilmoqda']
  if (p.state === 'ready') return ['ok', 'Tayyor']
  return ['bad', trouble(p.message).title, p.message]
}
const Status = ({ s }: { s: [Tone, string, string?] }) => <span className={'pst ' + s[0]}><i />{s[1]}</span>
const KIND: Record<PrintKind, { t: string; sub: string; ic: string }> = { chek: { t: 'Chek printeri', sub: "Kassa va to'lov cheklari", ic: 'receipt' }, etiketka: { t: 'Etiketka printeri', sub: 'Narx va shtrix-kod yorliqlari', ic: 'tag' } }

/** Qog'ozga aynan nima chiqishi: shu kompyuterdagi sozlama bilan */
function Sheet({ kind, p, l, shop, width }: { kind: PrintKind; p: Profile; l: LabelPrefs; shop: string; width: number }) {
  const own = kind === 'chek' && p.paper !== 'etk', mm = own ? (p.paper === 80 ? 72 : 48) : l.w
  return <><style>{own ? RECEIPT_CSS : LABEL_CSS}</style><div style={{ zoom: width / (mm * 96 / 25.4) }} dangerouslySetInnerHTML={{ __html: own ? `<div class="rc" style="${receiptStyle(p.paper as 58 | 80, p)}">${testReceiptHtml(shop, p)}</div>` : labelHtml(TEST_LABEL, shop, l) }} /></>
}

export function Printers() {
  const { shop, branches } = useShop(), [sp] = useSearchParams(), want = sp.get('b')
  useEffect(() => { if (want) document.getElementById('prn-' + want)?.scrollIntoView({ block: 'center' }) }, [want])
  const [wiz, setWiz] = useState<PrintKind | null>(null)
  const [, bump] = useState(0), again = () => bump((n) => n + 1)
  useEffect(() => {
    void refreshAgent()
    const t = window.setInterval(() => { if (!document.hidden) void refreshAgent() }, 4000), off = onPrint(again)
    return () => { window.clearInterval(t); off() }
  }, [])
  const log = printLog()
  return (
    <>
      <PageHead title="Printerlar" sub={branches.length > 1 ? `${shop.name}: shu kompyuterdagi sozlama` : 'Chek va etiketka bitta bosishda chiqadi'} back="/menyu" />
      {isWindows ? <>
        <AgentCard />
        <div className="prn-grid">{(['chek', 'etiketka'] as const).map((k) => <PrinterCard key={k} kind={k} want={want === k} onSetup={() => setWiz(k)} onChange={again} />)}</div>
      </> : <section className="card pn-tel"><span className="prn-ic"><Icon name="device" size={26} /></span><div><h2>Printer kompyuterda sozlanadi</h2><p>Printer USB orqali Windows kompyuterga ulanadi. Shu sahifani o'sha kompyuterda oching. Telefondan sotilgan chekni kompyuterda «Cheklar» bo'limidan chiqarasiz.</p></div></section>}
      {log.length > 0 && <section className="card pn-log">
        <h2>Oxirgi chop etilganlar</h2>
        <ul className="prn-log">{log.slice(0, 8).map((x) => <li key={x.at + x.title} className={x.state === 'sent' ? '' : 'no'}><span className="pn-li"><Icon name={x.state === 'sent' ? (x.kind === 'chek' ? 'receipt' : 'tag') : 'alert'} size={18} /></span><div><b>{x.title}</b><small>{x.state === 'sent' ? 'Printerga yuborilgan' : x.state === 'unknown' ? 'Chiqqani aniq emas' : 'Chiqmadi: ' + trouble(x.text).title.toLowerCase()}</small></div><time className="num">{dateOf(x.at).slice(0, 5)} {timeOf(x.at)}</time></li>)}</ul>
      </section>}
      <Link to="/yordam#printer" className="btn ghost" style={{ alignSelf: 'flex-start' }}><Icon name="book" size={18} />Printerni ulash qo'llanmasi</Link>
      {wiz && <Wizard kind={wiz} onClose={() => { setWiz(null); again() }} />}
    </>
  )
}

function PrinterCard({ kind, want, onSetup, onChange }: { kind: PrintKind; want: boolean; onSetup: () => void; onChange: () => void }) {
  const a = useAgent(), { shop } = useShop(), p = getProfile(kind), l = labelPrefs(), etk = kind === 'chek' && p.paper === 'etk', name = (etk ? viaLabel(p) : p).printer
  const s = statusOf(a.link, a.printers, name), bad = s[2] ? trouble(s[2]) : null, K = KIND[kind]
  const [out, setOut] = useState<{ t: 'busy' | 'sent' | 'bad'; text: string; id: number } | null>(null)
  useEffect(() => onPrint((n) => {
    if (n.quiet !== kind) return
    setOut({ id: n.id, t: n.t === 'busy' ? 'busy' : n.t === 'sent' ? 'sent' : 'bad', text: n.t === 'busy' ? 'Chop etilmoqda' : n.t === 'sent' ? n.warn ?? '' : n.text })
  }), [kind])
  const test = () => kind === 'chek' ? printReceipt(testReceiptHtml(shop.name, p), 'Sinov cheki', { quiet: kind }) : printLabels([{ item: TEST_LABEL, n: 1 }], shop.name, l, undefined, 'etiketka')
  const noPaper = /og'oz tugagan/.test(s[2] ?? ''), busy = out?.t === 'busy' || s[0] === 'info' && !!name && a.link === 'on'
  return (
    <section className={'card prn' + (want ? ' want' : '')} id={'prn-' + kind}>
      <div className={'pm ' + kind + (busy ? ' busy' : '') + (name ? '' : ' none')} aria-hidden>
        <div className="pm-o">{name && !noPaper && <div className="pm-p" key={out?.id ?? 0}><Sheet kind={kind} p={p} l={l} shop={shop.name} width={kind === 'chek' ? 168 : 158} /></div>}</div>
        <div className="pm-b"><i className={'pm-l ' + s[0]} /><span>{name ? name.replace(/ \(USB.*$/, '') : ''}</span></div>
      </div>
      <div className="pn-i">
        <div className="prn-h"><div><h2>{K.t}</h2><small>{K.sub}</small></div><Status s={s} /></div>
        {bad ? <div className="pn-fix"><b>{bad.title === 'Printer ulanmagan' ? 'Kompyuter printerni ko\'rmayapti' : 'Shunday tuzating'}</b><ol>{bad.steps.map((x) => <li key={x}>{x}</li>)}</ol><small><i className="spin" />Tuzatilishi bilan shu yerda o'zi yashil bo'ladi</small></div>
          : name ? <dl>
            <div><dt>Printer</dt><dd>{name}</dd></div>
            <div><dt>Qog'oz</dt><dd className="num">{kind === 'etiketka' || etk ? `${etk ? 'Etiketka ' : ''}${l.w} × ${l.h} mm` : `${p.paper} mm`}</dd></div>
          </dl> : <p className="muted pn-e">Printerni ulang, qolganini sayt o'zi topadi. Bir daqiqada tayyor bo'ladi.</p>}
        {kind === 'chek' && !!name && <label className="pn-sw"><span>Har sotuvdan keyin chek o'zi chiqsin</span><span className="sw"><input type="checkbox" checked={autoPrint()} onChange={(e) => { setAutoPrint(e.target.checked); onChange() }} /><i /></span></label>}
        {out && !(out.t === 'bad' && bad) && <p className={'pn-out ' + out.t} role="status">{out.t === 'busy' ? <><i className="spin" />Chop etilmoqda</> : out.t === 'sent' ? <><Icon name={out.text ? 'alert' : 'check'} size={18} />{out.text || "Printerga yuborildi. Qog'oz chiqqan bo'lsa, hammasi joyida."}</> : <><Icon name="alert" size={18} />{trouble(out.text).title}. {trouble(out.text).steps[0]}.</>}</p>}
        <div className="prn-a">
          {name ? <><button className="btn" disabled={busy} onClick={test}><Icon name="printer" size={18} />{kind === 'chek' ? 'Sinov cheki' : 'Sinov etiketkasi'}</button><button className="btn sec" onClick={onSetup}><Icon name="gear" size={18} />Sozlash</button></>
            : <button className="btn" onClick={onSetup}><Icon name="plus" size={18} />Printerni ulash</button>}
        </div>
      </div>
    </section>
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
  const box = (slim ? 'prn-agent slim' : 'card prn-agent'), old = a.link === 'on' && isOld(a.version)
  if (a.perm === 'ask' && a.link !== 'on') return <section className={box + ' ask'}><span className="pn-ai"><Icon name="lock" size={22} /></span><div><b>Brauzer ruxsat so'rayapti</b><small>Ekran tepasida chiqqan oynada «Ruxsat berish» (Allow) ni bosing. Bu faqat shu kompyuterdagi printer uchun.</small></div></section>
  if (a.perm === 'no') return <section className={box + ' bad'}><span className="pn-ai"><Icon name="lock" size={22} /></span><div><b>Brauzer printerga ulanishni to'sib qo'ygan</b><small>Sayt manzili yonidagi belgini bosing, «Mahalliy tarmoq» (Local network) ruxsatini yoqing va sahifani yangilang.</small></div><button className="btn sec" onClick={() => location.reload()}>Sahifani yangilash</button></section>
  if (a.link === 'on' && a.paused) return <section className={box + ' warn'}><span className="pn-ai"><Icon name="printer" size={22} /></span><div><b>Chop etish to'xtatib qo'yilgan</b><small>{trouble("dasturi to'xtatib").steps.join('. ')}.</small></div></section>
  if (a.link === 'on') return slim ? <div className="prn-on"><Icon name="check" size={20} />Ombor Pro Print dasturi ulangan</div>
    : <section className="card prn-agent on"><span className="pn-ai"><Icon name="check" size={22} /></span><div><b>Kompyuter printerga tayyor</b><small>{old ? `Dasturning yangi versiyasi chiqdi (${AGENT_VERSION}, sizda ${a.version}). Yuklab oling, oching va «Ha» ni bosing, sozlamalar joyida qoladi.` : 'Ombor Pro Print dasturi ishlayapti, Windows bilan birga o\'zi yonadi.'}</small></div>{old && <a className="btn sec" href={AGENT_FILE} download><Icon name="download" size={18} />Yangilash</a>}</section>
  if (a.link === 'unknown') return <section className={box}><span className="spin" /><div><b>Printer dasturi tekshirilmoqda</b></div></section>
  if (a.link === 'unpaired') return <section className={box + ' ask'}><span className="pn-ai"><Icon name="link" size={22} /></span><div><b>Dastur topildi, endi ulang</b><small>«Ulash» ni bosing. Ekranda oyna chiqadi, unda «Ha» ni bosing.</small></div><button className="btn" disabled={busy} onClick={pair}>{busy ? 'Oynada «Ha» ni bosing…' : 'Ulash'}</button></section>
  return (
    <section className={box + ' get'}>
      <div className="pn-gt"><b>Avval kichik dasturni o'rnating</b><small>Brauzer printerga o'zi ulana olmaydi, shu dastur chekni oynasiz chiqaradi. Oldin o'rnatgan bo'lsangiz, kompyuterda «Ombor Pro Print» ni oching.</small></div>
      <ol className="pn-st"><li>Dasturni yuklab oling</li><li>Ochib, «Ha» ni bosing</li><li>Shu sahifaga qayting, o'zi topadi</li></ol>
      <div className="prn-a"><a className="btn" href={AGENT_FILE} download><Icon name="download" size={18} />Dasturni yuklab olish</a><button className="btn sec" onClick={() => void refreshAgent()}>Tekshirish</button></div>
    </section>
  )
}

const STEPS = ['Ulash', 'Printer', "Qog'oz", 'Sinov']
function Wizard({ kind, onClose }: { kind: PrintKind; onClose: () => void }) {
  const { shop, branches } = useShop(), a = useAgent(), toast = useToast()
  const [p, setP] = useState<Profile>(() => getProfile(kind))
  const [l, setL] = useState<LabelPrefs>(labelPrefs)
  const [step, setStep] = useState(() => (getProfile(kind).printer ? 2 : a.link === 'on' ? 1 : 0))
  const [note, setNote] = useState<[Tone, string] | null>(null), [why, setWhy] = useState('')
  const fits = (x: AgentPrinter) => !!x.lang && (x.lang === 'escpos') === (kind === 'chek')
  const real = a.printers.filter((x) => !x.virtual || a.test).sort((x, y) => Number(fits(y)) - Number(fits(x))), dev = a.printers.find((x) => x.name === p.printer)
  const set = (x: Partial<Profile>) => setP((o) => ({ ...o, ...x }))
  useEffect(() => onPrint((n) => { if (!n.quiet) return; if ('text' in n) setWhy(n.text); setNote(n.t === 'busy' ? ['info', 'Chop etilmoqda'] : n.t === 'sent' ? (n.warn ? ['warn', n.warn] : ['ok', 'Printerga yuborildi']) : ['bad', trouble(n.text).title]) }), [])
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  const etk = kind === 'chek' && p.paper === 'etk'
  const ready = step === 0 ? a.link === 'on' : step === 1 ? !!p.printer && !!dev : true
  function pick(x: AgentPrinter) { set(presetFor(kind, x)) }
  function test() {
    if (kind === 'chek') void printReceipt(testReceiptHtml(shop.name, p), 'Sinov cheki', { profile: p, quiet: kind })
    else void printLabels([{ item: TEST_LABEL, n: 1 }], shop.name, l, p, 'etiketka')
  }
  function save() { saveProfile(kind, p); if (kind === 'etiketka') saveLabelPrefs(l); toast('Printer sozlandi'); onClose() }
  // Klaviatura shart emas: har bosishda yarim millimetr
  const num = (k: 'gap' | 'dx' | 'dy' | 'margin', t: string, min: number, max: number) => { const go = (d: number) => set({ [k]: Math.max(min, Math.min(max, Math.round((p[k] + d) * 2) / 2)) }); return (
    <div className="lb" role="group" aria-label={t}>{t}<div className="pn-num"><button type="button" aria-label="Kamaytirish" disabled={p[k] <= min} onClick={() => go(-0.5)}><Icon name="minus" size={18} /></button><b className="num" aria-live="polite">{String(p[k]).replace('.', ',')}</b><button type="button" aria-label="Oshirish" disabled={p[k] >= max} onClick={() => go(0.5)}><Icon name="plus" size={18} /></button></div></div>) }

  let body: ReactNode
  if (step === 0) body = <>
    <h3>Printerni kompyuterga ulang</h3>
    <ol className="hw-steps"><li>USB simini kompyuterga, tok simini rozetkaga ulang va printerni yoqing.</li><li>Ichiga {kind === 'chek' ? 'chek' : 'etiketka'} qog'ozini solib, qopqog'ini yoping.</li></ol>
    <AgentCard slim />
  </>
  else if (step === 1) body = !real.length ? <>
    <h3>Printer hali ko'rinmayapti</h3>
    <div className="pn-find"><span className="prn-ic"><Icon name="printer" size={26} /></span><i /><i /><i /></div>
    <ol className="hw-steps">{trouble('Printer ulanmagan').steps.map((x) => <li key={x}>{x}</li>)}</ol>
    <p className="muted" style={{ margin: 0 }}>Topilishi bilan shu yerda o'zi chiqadi.</p>
  </> : <>
    <h3>{kind === 'chek' ? 'Chek' : 'Etiketka'} qaysi printerdan chiqsin?</h3>
    <div className="prn-list" role="radiogroup" aria-label="Printerlar">{real.map((x) => (
      <button key={x.name} role="radio" aria-checked={p.printer === x.name} className={p.printer === x.name ? 'on' : ''} onClick={() => pick(x)}>
        <Icon name="printer" size={22} /><span><b>{x.name}</b><small>{fits(x) ? (kind === 'chek' ? 'Chek uchun mos' : 'Etiketka uchun mos') : x.lang ? (kind === 'chek' ? 'Bu etiketka printeri' : 'Bu chek printeri') : x.driver}</small></span><Status s={statusOf('on', a.printers, x.name)} /></button>))}</div>
    {!!p.printer && !dev?.direct && <details className="pn-more"><summary>Qo'shimcha</summary><div className="lb">Buyruq tili<Picker title="Buyruq tili" value={p.mode} onChange={(v) => set({ mode: v as PrintMode })} options={MODES.filter((m) => m.kinds.includes(kind)).map((m) => ({ value: m.value, label: m.label, hint: m.hint }))} /></div>
      {p.mode !== 'driver' && <div className="banner"><Icon name="alert" />Faqat printer hujjatida {MODES.find((m) => m.value === p.mode)!.label} yozilgan bo'lsa tanlang. Aks holda qog'ozga belgilar chiqib ketadi.</div>}</details>}
  </>
  else if (step === 2) body = <div className="prn-paper">
    <div className="prn-form">
      <h3>Qog'oz va ko'rinish</h3>
      {kind === 'chek' ? <>
        <div className="lb">Qog'oz eni<div className="row" style={{ gap: 6 }}>{([80, 58, 'etk'] as Paper[]).map((w) => <button key={w} type="button" className={'chip' + (p.paper === w ? ' on' : '')} onClick={() => set({ paper: w })}>{w === 'etk' ? 'Etiketka qog\'ozi' : `${w} mm`}</button>)}</div>{etk && <small className="muted">Chek etiketka printeridan chiqadi, sig'masa keyingi yorliqda davom etadi.</small>}</div>
        {!etk && <>
          <div className="lb">Harflar<div className="row" style={{ gap: 6 }}>{[[90, 'Kichik'], [100, "O'rtacha"], [112, 'Katta'], [125, 'Juda katta']].map(([v, t]) => <button key={v} type="button" className={'chip' + (p.font === v ? ' on' : '')} onClick={() => set({ font: v as number })}>{t}</button>)}</div></div>
          <label className="sw-row"><span className="sw"><input type="checkbox" checked={p.cut} onChange={(e) => set({ cut: e.target.checked })} /><i /></span><span><b>Qog'ozni o'zi kessin</b><small>{p.mode === 'driver' ? "Windows drayverida bu drayver sozlamasidan yoqiladi." : "Printerda pichoq bo'lsa."}</small></span></label>
        </>}
      </> : <>
        <div className="lb">Etiketka o'lchami, mm<div className="row" style={{ gap: 6 }}>{LABEL_SIZES.map((s) => <button key={s.w + 'x' + s.h} type="button" className={'chip num' + (l.w === s.w && l.h === s.h ? ' on' : '')} onClick={() => setL({ ...l, ...s })}>{s.w} × {s.h}</button>)}</div></div>
        <div className="grid2">{(['w', 'h'] as const).map((k) => <label key={k} className="lb">{k === 'w' ? 'Eni, mm' : "Bo'yi, mm"}<input className="fld num" type="number" min={15} max={110} value={l[k]} onChange={(e) => { const v = Number(e.target.value); if (v > 0 && v <= 110) setL({ ...l, [k]: v }) }} /></label>)}
        </div>
        <div className="lb">Shtrix-kod balandligi<div className="row" style={{ gap: 6 }}>{[[75, 'Past'], [100, "O'rtacha"], [140, 'Baland']].map(([v, t]) => <button key={v} type="button" className={'chip' + (l.barH === v ? ' on' : '')} onClick={() => setL({ ...l, barH: v as number })}>{t}</button>)}</div></div>
      </>}
      {!etk && <div className="lb">Qoraligi<div className="prn-dark">{[1, 2, 3, 4, 5].map((d) => <button key={d} type="button" aria-label={`Qoralik ${d}`} aria-pressed={p.density === d} className={p.density === d ? 'on' : ''} onClick={() => set({ density: d })}><i style={{ opacity: d * 0.2 }} /></button>)}</div></div>}
      {!etk && <details className="pn-more"><summary>Nozik sozlash</summary><div className="grid2">{kind === 'chek' ? num('margin', "Yon bo'sh joy, mm", 0, 8) : <>{num('gap', "Yorliqlar orasi, mm", 0, 20)}{num('dx', "O'ngga surish, mm", -20, 20)}{num('dy', 'Pastga surish, mm', -20, 20)}</>}
        <div className="lb">Nuqta zichligi<Picker title="Nuqta zichligi" value={String(p.dpi)} onChange={(v) => set({ dpi: v === '300' ? 300 : 203 })} options={[{ value: '203', label: '203 DPI' }, { value: '300', label: '300 DPI' }]} /></div></div></details>}
    </div>
    <div className="prn-prev"><Sheet kind={kind} p={p} l={l} shop={shop.name} width={kind === 'chek' && !etk ? (p.paper === 80 ? 250 : 176) : 250} /></div>
  </div>
  else body = <>
    <h3>Sinab ko'ramiz</h3>
    <p className="muted" style={{ margin: 0 }}>Bosing, printerdan bitta sinov {kind === 'chek' ? 'cheki' : 'etiketkasi'} chiqadi. Chiqsa, «Saqlash» ni bosing.</p>
    <button className="btn big sec" disabled={note?.[0] === 'info'} onClick={test}><Icon name="printer" />Sinov {kind === 'chek' ? 'cheki' : 'etiketkasi'}ni chiqarish</button>
    {note && <Status s={note} />}
    {note?.[0] === 'bad' && <div className="pn-fix"><b>Shunday tuzating</b><ol>{trouble(why).steps.map((x) => <li key={x}>{x}</li>)}</ol></div>}
    {note?.[0] === 'ok' && <ul className="pn-ask"><li><b>Yozuv chetga surilganmi?</b> Orqaga qaytib {kind === 'chek' ? "qog'oz enini tekshiring" : "«Nozik sozlash» da suring"}.</li><li><b>Och chiqdimi?</b> Orqaga qaytib qoraligini oshiring.</li></ul>}
    {branches.length > 1 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>Bu sozlama shu kompyuterda, {shop.name} uchun saqlanadi.</p>}
  </>

  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal prn-wiz" role="dialog" aria-label={KIND[kind].t + 'ni sozlash'} onClick={(e) => e.stopPropagation()}>
        <div className="prn-wh"><h2>{KIND[kind].t}</h2><button className="qb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={16} /></button></div>
        <ol className="wz">{STEPS.map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}><button disabled={i > step} onClick={() => setStep(i)}><i>{i < step ? <Icon name="check" size={14} /> : i + 1}</i><span>{s}</span></button></li>)}</ol>
        <div className="wz-b" key={step}>{body}</div>
        <div className="wz-f">{step > 0 && <button className="btn sec" onClick={() => setStep(step - 1)}>Orqaga</button>}
          {step < 3 ? <button className="btn" disabled={!ready} onClick={() => setStep(step + 1)}>Davom etish</button> : <button className="btn" onClick={save}><Icon name="check" size={18} />Saqlash</button>}</div>
      </div>
    </div>
  )
}
