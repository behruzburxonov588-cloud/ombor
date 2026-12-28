import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from './Icon'
import { onPrint, type PrintNote } from '../lib/print'

// Chop etish holati: kichik xabar, xato bo'lsa oyna. Sotuvga hech qanday ta'siri yo'q.
export function PrintHost() {
  const [n, setN] = useState<PrintNote | null>(null)
  const nav = useNavigate()
  const timer = useRef(0)
  useEffect(() => onPrint((x) => {
    window.clearTimeout(timer.current); setN(x)
    if (x.t === 'sent') timer.current = window.setTimeout(() => setN(null), x.warn ? 9000 : 2600)
    else if (x.t !== 'busy' && x.auto) timer.current = window.setTimeout(() => setN(null), 12000)
  }), [])
  if (!n) return null
  const close = () => setN(null), setup = () => { close(); nav('/menyu/printerlar') }
  if (n.t === 'busy') return <div className="pr-pill busy" role="status"><i className="spin" />{n.n > 1 ? `Chop etilmoqda: ${n.n} ta` : 'Chop etilmoqda'}</div>
  if (n.t === 'sent') return <div className={'pr-pill ' + (n.warn ? 'warn' : 'ok')} role="status"><Icon name={n.warn ? 'alert' : 'check'} size={20} /><span>{n.warn ?? 'Chop etishga yuborildi'}</span>{n.warn && <button onClick={close} aria-label="Yopish"><Icon name="x" size={16} /></button>}</div>
  // Sotuvdan keyin o'zi chiqadigan chek: kassirni to'xtatmaymiz
  if (n.auto) return <div className="pr-pill warn" role="alert"><Icon name="alert" size={20} /><span>Sotuv saqlandi, chek chiqmadi. {n.text}</span>
    {n.t === 'setup' ? <button onClick={setup}>Sozlash</button> : <button onClick={() => { close(); n.retry() }}>Qayta</button>}<button onClick={close} aria-label="Yopish"><Icon name="x" size={16} /></button></div>
  const phone = !/Windows/i.test(navigator.userAgent)
  return (
    <div className="modal-wrap pr-wrap" onClick={close}>
      <div className="modal pr-dlg" role="alertdialog" aria-label="Chop etish" onClick={(e) => e.stopPropagation()}>
        <span className={'pr-dic ' + (n.t === 'setup' ? 'warn' : 'bad')}><Icon name="printer" size={28} /></span>
        <h2>{n.text}</h2>
        <p>{n.t === 'setup' ? (phone ? "To'g'ridan-to'g'ri chop etish Windows kompyuterda, printer ulangan joyda ishlaydi." : "Printerni bir marta sozlaysiz, keyin har safar bitta bosishda o'zi chiqadi.")
          : n.t === 'unknown' ? "Qog'oz chiqqan bo'lsa, oynani yoping. Chiqmagan bo'lsa, qayta chiqaring." : "Hech narsa yo'qolmadi: ma'lumotlar saqlangan. Tuzatib, qayta chiqaring."}</p>
        {n.t !== 'setup' && <button className="btn big wide" onClick={() => { close(); n.retry() }}><Icon name="printer" />{n.t === 'unknown' ? 'Chiqmadi, qayta chiqarish' : 'Qayta chiqarish'}</button>}
        {!(n.t === 'setup' && phone) && <button className={'btn big wide' + (n.t === 'setup' ? '' : ' sec')} onClick={setup}><Icon name="gear" />Printerni sozlash</button>}
        <div className="pr-alt"><button className="btn ghost" onClick={() => { close(); n.browser() }}>Brauzer oynasi orqali</button><button className="btn ghost" onClick={close}>Yopish</button></div>
      </div>
    </div>
  )
}
