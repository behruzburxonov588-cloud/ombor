import { useState } from 'react'
import { Icon } from '../components/Icon'
import { formatPhone, money } from '../lib/format'
import { REQS, type ReqDemo } from './demo'
import { ReceiptShot } from './Pay'

const REASONS = ["Summa to'liq emas", 'Chek eski yoki boshqa', "Chek o'qilmaydi", "Pul kartaga tushmadi"]
const ST: Record<ReqDemo['status'], [string, string]> = { check: ['Tekshirish kerak', 'warn'], ok: ['Tasdiqlangan', 'ok'], bad: ['Rad etilgan', 'bad'] }
const t = (iso: string) => { const [d, h] = iso.split('T'); const [, m, dd] = d.split('-'); return `${+dd}.${m} ${h}` }

// Admin: do'konlar yuborgan to'lov cheklarini ko'rib, tasdiqlaydi yoki rad etadi
export function AdminPay() {
  const [list, setList] = useState(REQS)
  const [sel, setSel] = useState(REQS[0].id)
  const [zoom, setZoom] = useState(false)
  const [why, setWhy] = useState<string | null>(null)
  const r = list.find((x) => x.id === sel)!
  const set = (status: ReqDemo['status'], note?: string) => setList(list.map((x) => x.id === sel ? { ...x, status, note } : x))
  const sumOk = r.paid >= r.sum
  return (
    <>
      <div className="head"><div><h1>To'lovlar</h1><div className="sub">Do'konlar yuborgan cheklarni tekshiring. Tasdiqlasangiz, xizmat o'zi yoqiladi.</div></div>
        <span className="tag warn sp" style={{ fontSize: 13, padding: '6px 10px' }}>{list.filter((x) => x.status === 'check').length} ta chek kutmoqda</span></div>
      <div className="ap">
        <section className="card ap-list">
          {list.map((x) => (
            <button key={x.id} className={'ap-i' + (x.id === sel ? ' on' : '')} onClick={() => { setSel(x.id); setWhy(null) }}>
              <ReceiptShot sum={x.paid} small />
              <div className="ap-t"><b>{x.shop}</b><span>{x.what}</span><small className="num">{t(x.at)} · {x.via}</small></div>
              <span className={'tag ' + ST[x.status][1]}>{ST[x.status][0]}</span>
            </button>
          ))}
        </section>
        <section className="card ap-d">
          <div className="ap-shot">
            <button className="ap-zoom" onClick={() => setZoom(true)} aria-label="Chekni kattalashtirish"><ReceiptShot sum={r.paid} /><span><Icon name="zoom" size={16} />Kattalashtirish</span></button>
          </div>
          <div className="ap-info">
            <div className="ap-who"><b>{r.shop}</b><span>{r.owner} · <span className="num">{formatPhone(r.phone)}</span></span></div>
            <div className="ap-what"><small>So'raldi</small><b>{r.what}</b><span className="num">{r.price}</span></div>
            <div className="ap-chk">
              <div className={sumOk ? 'ok' : 'bad'}><Icon name={sumOk ? 'check' : 'alert'} size={16} /><span>Summa</span><b className="num">{money(r.paid)} / {money(r.sum)}</b></div>
              <div className="ok"><Icon name="check" size={16} /><span>Karta</span><b className="num">8600 •••• 9012 — sizniki</b></div>
              <div className="ok"><Icon name="check" size={16} /><span>Sana</span><b className="num">{t(r.at)} — yangi</b></div>
              <div className="ok"><Icon name="check" size={16} /><span>Tranzaksiya</span><b>avval ishlatilmagan</b></div>
            </div>
            {r.status === 'check' ? <>
              {why !== null && <div className="ap-why">
                <b>Rad etish sababi</b>
                <div className="fx-chips">{REASONS.map((x) => <button key={x} className={why === x ? 'on' : ''} onClick={() => setWhy(x)}>{x}</button>)}</div>
              </div>}
              <div className="ap-acts">
                {why === null ? <>
                  <button className="btn ok big" style={{ flex: 1 }} onClick={() => set('ok')}><Icon name="check" size={20} />Tasdiqlash va yoqish</button>
                  <button className="btn sec big" onClick={() => setWhy('')}>Rad etish</button>
                </> : <>
                  <button className="btn danger big" style={{ flex: 1 }} disabled={!why} onClick={() => { set('bad', why!); setWhy(null) }}>Rad etish va xabar yuborish</button>
                  <button className="btn sec big" onClick={() => setWhy(null)}>Orqaga</button>
                </>}
              </div>
            </> : <div className={'banner' + (r.status === 'bad' ? ' err' : '')} style={r.status === 'ok' ? { background: 'var(--teal-l)', color: 'var(--teal-d)', borderColor: '#C3E7DC' } : {}}>
              <Icon name={r.status === 'ok' ? 'check' : 'x'} />{r.status === 'ok' ? `Tasdiqlangan. ${r.what} yoqildi, do'konga xabar ketdi.` : `Rad etilgan: ${r.note}. Do'kon egasiga xabar ketdi.`}
            </div>}
          </div>
        </section>
      </div>
      {zoom && <div className="modal-wrap ap-zw" onClick={() => setZoom(false)}><div onClick={(e) => e.stopPropagation()}><ReceiptShot sum={r.paid} /></div></div>}
    </>
  )
}
