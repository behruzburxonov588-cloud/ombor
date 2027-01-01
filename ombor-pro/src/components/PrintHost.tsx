import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Icon } from './Icon'
import { isWindows } from '../lib/agent'
import { onPrint, type PrintNote } from '../lib/print'
import { trouble } from '../lib/printer'

type Fail = Extract<PrintNote, { retry: () => void }>
const failed = (n: PrintNote): n is Fail => 'retry' in n

// Chop etish holati: kichik xabar, xato bo'lsa oyna. Sotuvga hech qanday ta'siri yo'q.
export function PrintHost() {
  const [pill, setPill] = useState<PrintNote | null>(null)
  const [fails, setFails] = useState<Fail[]>([]) // xato oynasi boshqa chek chiqqanda yo'qolib qolmaydi
  const nav = useNavigate(), here = useLocation().pathname
  const timer = useRef(0), n = fails[0]
  useEffect(() => onPrint((x) => {
    if (x.quiet) return
    window.clearTimeout(timer.current)
    setFails((o) => { const rest = o.filter((f) => f.id !== x.id); return failed(x) && !x.auto ? [...rest, x] : rest.length === o.length ? o : rest })
    if (failed(x) && !x.auto) { setPill((o) => (o?.id === x.id ? null : o)); return }
    setPill(x)
    if (x.t === 'sent') timer.current = window.setTimeout(() => setPill(null), x.warn ? 9000 : 2600)
    else if (failed(x)) timer.current = window.setTimeout(() => setPill(null), 12000)
  }), [])
  const close = () => setFails((o) => o.slice(1)), setup = () => { setFails([]); setPill(null); if (here !== '/menyu/printerlar') nav('/menyu/printerlar') }
  useEffect(() => { if (!n) return; const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }; window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true) }, [n])
  return <>{pill && <Pill n={pill} close={() => setPill(null)} setup={setup} />}{n && <Dialog key={n.id} n={n} close={close} setup={setup} />}</>
}

function Pill({ n, close, setup }: { n: PrintNote; close: () => void; setup: () => void }) {
  if (n.t === 'busy') return <div className="pr-pill busy" role="status"><i className="spin" />{n.n > 1 ? `Chop etilmoqda: ${n.n} ta` : 'Chop etilmoqda'}</div>
  if (n.t === 'sent') return <div className={'pr-pill ' + (n.warn ? 'warn' : 'ok')} role="status"><Icon name={n.warn ? 'alert' : 'check'} size={20} /><span>{n.warn ?? 'Chop etishga yuborildi'}</span>{n.warn && <button onClick={close} aria-label="Yopish"><Icon name="x" size={16} /></button>}</div>
  // Sotuvdan keyin o'zi chiqadigan chek: kassirni to'xtatmaymiz
  return <div className="pr-pill warn" role="alert"><Icon name="alert" size={20} /><span>Sotuv saqlandi, chek chiqmadi: {trouble(n.text).title.toLowerCase()}.</span>
    {n.t === 'setup' ? <button onClick={setup}>Sozlash</button> : <button onClick={() => { close(); n.retry() }}>Qayta</button>}<button onClick={close} aria-label="Yopish"><Icon name="x" size={16} /></button></div>
}

function Dialog({ n, close, setup }: { n: Fail; close: () => void; setup: () => void }) {
  const main = useRef<HTMLButtonElement>(null), first = n.t === 'setup', lost = n.t === 'unknown', w = trouble(n.text)
  useEffect(() => main.current?.focus(), [])
  return (
    <div className="modal-wrap pr-wrap" onClick={close}>
      <div className="modal pr-dlg" role="alertdialog" aria-label="Chop etish" onClick={(e) => e.stopPropagation()}>
        <span className={'pr-dic ' + (first ? 'warn' : 'bad')}><Icon name="printer" size={28} /></span>
        <h2>{first ? n.text : lost ? "Chek chiqdimi, qog'ozni ko'ring" : w.title}</h2>
        {first ? <p>{isWindows ? "Printerni bir marta sozlaysiz, keyin har safar bitta bosishda o'zi chiqadi." : "To'g'ridan-to'g'ri chop etish Windows kompyuterda, printer ulangan joyda ishlaydi."}</p>
          : lost ? <p>Printer bilan aloqa uzildi. Chiqqan bo'lsa, oynani yoping. Chiqmagan bo'lsa, qayta chiqaring.</p>
            : <><ol className="pr-fix">{w.steps.map((s) => <li key={s}>{s}</li>)}</ol><p>Hech narsa yo'qolmadi, ma'lumotlar saqlangan.</p></>}
        {!first && <button ref={main} className="btn big wide" onClick={() => { close(); n.retry() }}><Icon name="printer" />{lost ? 'Chiqmadi, qayta chiqarish' : 'Qayta chiqarish'}</button>}
        {first && isWindows && <button ref={main} className="btn big wide" onClick={setup}><Icon name="gear" />Printerni sozlash</button>}
        <div className="pr-alt"><button className="btn ghost" onClick={() => { close(); n.browser() }}>Brauzer orqali</button>{!first && <button className="btn ghost" onClick={setup}>Printerlar</button>}<button className="btn ghost" onClick={close}>Yopish</button></div>
      </div>
    </div>
  )
}
