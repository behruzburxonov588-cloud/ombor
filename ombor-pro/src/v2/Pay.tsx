import { useState } from 'react'
import { Icon } from '../components/Icon'
import { money } from '../lib/format'
import { useShop } from '../session'

// Narxlar admin tomonidan belgilanadi (hozir namuna)
export const PRICES = [{ n: 1, name: 'Asosiy', usd: 15 }, { n: 2, name: 'Biznes', usd: 25 }, { n: 3, name: 'Tarmoq', usd: 40 }]
const PERIODS = [{ m: 1, off: 0 }, { m: 3, off: 5 }, { m: 6, off: 10 }, { m: 12, off: 15 }]
const RATE = 12135
const CARD = '8600 1234 5678 9012'

// Sinov davri: 1-hafta 1-versiya, 2-hafta 2-versiya, 3-hafta 3-versiya — o'zi o'tadi
export function TrialCard({ day = 9 }: { day?: number }) {
  const weeks = [
    { n: 1, t: 'Asosiy', s: 'Kassa, tovar, qarz, foyda', from: '27-noy', to: '3-dek' },
    { n: 2, t: 'Biznes', s: "Chegirma, mijozlar, smena, AI", from: '4-dek', to: '10-dek' },
    { n: 3, t: 'Tarmoq', s: 'Filiallar, Click/Payme', from: '11-dek', to: '17-dek' },
  ]
  const cur = Math.min(3, Math.floor((day - 1) / 7) + 1)
  return (
    <section className="card trial">
      <div className="tr-h">
        <div><h2>Sinov davri</h2><div className="sub">Har hafta keyingi versiya o'zi yoqiladi, hammasini sinab ko'rasiz</div></div>
        <span className="tr-left num"><b>{21 - day + 1}</b> kun qoldi</span>
      </div>
      <ol className="tr-steps">
        {weeks.map((w) => (
          <li key={w.n} className={w.n < cur ? 'done' : w.n === cur ? 'on' : ''}>
            <div className="ts-bar"><i style={{ width: w.n < cur ? '100%' : w.n === cur ? ((day - 1) % 7 + 1) / 7 * 100 + '%' : '0%' }} /></div>
            <div className="ts-t">
              <span className="ts-n">{w.n < cur ? <Icon name="check" size={14} stroke={3} /> : w.n}</span>
              <div><b>{w.n}-versiya · {w.t}</b><small>{w.s}</small></div>
            </div>
            <span className="ts-d num">{w.from} – {w.to}{w.n === cur && <em>hozir</em>}</span>
          </li>
        ))}
      </ol>
      <div className="tr-f"><Icon name="alert" size={16} />Sinov 17-dekabrda tugaydi. Undan keyin o'zingizga kerakli versiyani tanlab, to'lovni qilasiz.</div>
    </section>
  )
}

export function PlanCards({ onBuy }: { onBuy: (n: number) => void }) {
  const { shop } = useShop()
  const FEAT = [
    ['Kassa, skaner, tarozi, chek', "Tovar qabul, kirim, tovar tarixi", 'Qarz daftari, muddatli to\'lov', 'Foyda va xarajatlar', '3 ta qurilma'],
    ["Chegirma va aralash to'lov", 'Mijozlar va bonus kartasi', 'Smena va kassa yopish', "Excel'dan kiritish, sanash", 'Telegram hisobot, AI yordamchi'],
    ['Bir nechta filial va ombor', "Filiallar o'rtasida ko'chirish", "Click / Payme to'lov", 'Kengaytirilgan hisobotlar', '10 ta qurilma'],
  ]
  return (
    <div className="plans">
      {PRICES.map((p, i) => (
        <div key={p.n} className={'plan-c' + (p.n === 2 ? ' best' : '') + ((shop.plan ?? 1) === p.n ? ' cur' : '')}>
          <div className="pc-h"><b>{p.name}</b>{p.n === 2 && <span className="tag info">Ko'p tanlanadi</span>}</div>
          <div className="pc-p num"><b>{p.usd} $</b><span>/ oy</span></div>
          <div className="pc-s num">≈ {money(p.usd * RATE)} so'm</div>
          <ul>{FEAT[i].map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}</ul>
          {i > 0 && <div className="pc-inc">{i === 1 ? 'Asosiy' : 'Biznes'} versiyadagi hammasi ham bor</div>}
          <button className={'btn wide' + (p.n === 2 ? '' : ' sec')} onClick={() => onBuy(p.n)}>{p.name} versiyani olish</button>
        </div>
      ))}
    </div>
  )
}

// To'lov: summa → kartaga o'tkazish → chekni yuklash → admin tekshiradi
export function PayModal({ plan, onClose }: { plan: number; onClose: () => void }) {
  const { shop } = useShop()
  const p = PRICES.find((x) => x.n === plan)!
  const [months, setMonths] = useState(1)
  const [step, setStep] = useState<'pay' | 'sent'>('pay')
  const [shot, setShot] = useState(false)
  const per = PERIODS.find((x) => x.m === months)!
  const usd = Math.round(p.usd * months * (100 - per.off) / 100)
  const som = Math.round(usd * RATE / 100) * 100
  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal pay-m" role="dialog" aria-label="To'lov" onClick={(e) => e.stopPropagation()}>
        <div className="pm-h"><div><small>{shop.name}</small><h2>{p.name} versiya</h2></div><button className="qb" style={{ border: 0 }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button></div>
        {step === 'pay' ? <>
          <div className="pm-sec">
            <div className="pm-lbl"><span className="pm-n">1</span>Necha oyga</div>
            <div className="pm-per">{PERIODS.map((x) => (
              <button key={x.m} className={months === x.m ? 'on' : ''} onClick={() => setMonths(x.m)}><b className="num">{x.m} oy</b>{x.off ? <small>−{x.off}%</small> : <small>&nbsp;</small>}</button>
            ))}</div>
            <div className="pm-sum num"><span>To'lanadi</span><b>{money(som)} so'm</b><em>{usd} $ · kurs {money(RATE)}</em></div>
          </div>
          <div className="pm-sec">
            <div className="pm-lbl"><span className="pm-n">2</span>Shu kartaga o'tkazing</div>
            <div className="pm-card">
              <div><small>Karta raqami</small><b className="num">{CARD}</b><span>Behruz B. · Uzcard</span></div>
              <button className="btn sec" onClick={() => navigator.clipboard?.writeText(CARD.replace(/\s/g, ''))}><Icon name="copy" size={16} />Nusxa</button>
            </div>
            <div className="pm-or"><span>yoki ilova orqali</span></div>
            <div className="pm-apps"><button className="btn sec">Click</button><button className="btn sec">Payme</button></div>
          </div>
          <div className="pm-sec">
            <div className="pm-lbl"><span className="pm-n">3</span>To'lov chekini yuklang</div>
            {!shot ? <label className="pm-drop">
              <input type="file" accept="image/*,.pdf" hidden onChange={() => setShot(true)} />
              <Icon name="upload" size={22} /><b>Chek rasmini tanlang</b><span>Bank ilovasidagi o'tkazma skrinshoti</span>
              <button type="button" className="btn soft" onClick={(e) => { e.preventDefault(); setShot(true) }}>Namuna chek bilan ko'rish</button>
            </label> : <div className="pm-shot">
              <ReceiptShot sum={som} small />
              <div><b>chek_0512.jpg</b><small className="num">{money(som)} so'm · bugun 15:12</small><span className="tag ok">Yuklandi</span></div>
              <button className="btn ghost" onClick={() => setShot(false)}>Almashtirish</button>
            </div>}
          </div>
          <button className="btn ok big wide" disabled={!shot} onClick={() => setStep('sent')}><Icon name="send" size={18} />Chekni adminga yuborish</button>
        </> : <div className="pm-sent">
          <span className="pm-ic"><Icon name="clock" size={28} /></span>
          <h2>Chek tekshirilmoqda</h2>
          <p>Admin chekni ko'rib chiqadi. Tasdiqlangach {p.name} versiya o'zi yoqiladi va sizga xabar keladi. Odatda 1 soat ichida.</p>
          <ol className="pm-tl">
            <li className="done"><i /><b>Chek yuborildi</b><small className="num">bugun 15:12</small></li>
            <li className="on"><i /><b>Admin tekshiryapti</b><small>kutilmoqda</small></li>
            <li><i /><b>{p.name} versiya yoqiladi</b><small>{months} oyga</small></li>
          </ol>
          <button className="btn wide" onClick={onClose}>Yopish</button>
        </div>}
      </div>
    </div>
  )
}

// Chek rasmi o'rnida namuna (haqiqiy chek emas)
export function ReceiptShot({ sum, small = false, card = '8600 **** **** 9012' }: { sum: number; small?: boolean; card?: string }) {
  return (
    <div className={'rshot' + (small ? ' sm' : '')} aria-label="Chek rasmi (namuna)">
      <div className="rs-top"><span className="rs-ok"><Icon name="check" size={small ? 12 : 22} stroke={3} /></span><b>O'tkazma bajarildi</b></div>
      <div className="rs-sum num">{money(sum)} <small>so'm</small></div>
      <div className="rs-rows">
        <span><em>Qabul qiluvchi</em><b>Behruz B.</b></span>
        <span><em>Karta</em><b className="num">{card}</b></span>
        <span><em>Sana</em><b className="num">05.12.2026 15:12</b></span>
        <span><em>Tranzaksiya</em><b className="num">№ 48213907</b></span>
      </div>
      <div className="rs-wm">NAMUNA</div>
    </div>
  )
}
