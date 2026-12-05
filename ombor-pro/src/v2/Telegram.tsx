import { useState } from 'react'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { money } from '../lib/format'
import { useShop } from '../session'

const OPTS = [
  { k: 'daily', t: 'Kunlik hisobot', s: 'Har kuni kechqurun: savdo, foyda, eng ko\'p sotilgan', time: true },
  { k: 'shift', t: 'Smena yopilganda', s: 'Kim yopdi, kassada qancha chiqdi, kamomad bormi' },
  { k: 'low', t: 'Tovar tugayotganda', s: 'Qoldig\'i eng kam chegaradan tushsa' },
  { k: 'off', t: 'Katta chegirma berilsa', s: '10% dan ortiq chegirma bilan sotilganda' },
  { k: 'back', t: 'Chek qaytarilsa', s: 'Qaysi chek, kim qaytardi, summasi' },
  { k: 'week', t: 'Haftalik xulosa', s: 'Har dushanba ertalab: o\'tgan hafta bilan solishtirish' },
]

// Telegram: egaga hisobot va ogohlantirishlar boradi
export function TelegramSec() {
  const { shop } = useShop()
  const [on, setOn] = useState<Record<string, boolean>>({ daily: true, shift: true, low: true, off: true, back: false, week: true })
  const [time, setTime] = useState('21:00')
  const [linked, setLinked] = useState(true)
  return (
    <>
      <section className="card pad tg-link">
        <span className="tg-ic"><Icon name="send" size={24} /></span>
        {linked ? <>
          <div style={{ flex: 1 }}><h2>Telegram ulangan</h2><div className="sub">Xabarlar shu odamlarga boradi</div></div>
          <div className="tg-who">
            <span className="tw"><span className="cu-av">SA</span><span><b>Sardor Aliyev</b><small>Ega · @sardor_aliyev</small></span></span>
            <span className="tw"><span className="cu-av silver">NK</span><span><b>Nilufar Karimova</b><small>Hisobchi · @nilu_k</small></span></span>
          </div>
          <div className="row" style={{ width: '100%' }}><button className="btn soft"><Icon name="plus" size={18} />Yana odam qo'shish</button><button className="btn ghost" onClick={() => setLinked(false)}>Uzish</button></div>
        </> : <>
          <div style={{ flex: 1 }}><h2>Telegramni ulang</h2><div className="sub">Do'kondan uzoqda bo'lsangiz ham hammasini telefoningizda ko'rasiz</div></div>
          <ol className="tg-steps">
            <li><b>Botni oching</b><span>Telegram'da <u>@OmborProBot</u> ni toping yoki pastdagi tugmani bosing</span></li>
            <li><b>Start tugmasini bosing</b></li>
            <li><b>Shu kodni yuboring</b><span className="tg-code num">482 913</span></li>
          </ol>
          <button className="btn wide" onClick={() => setLinked(true)}><Icon name="send" size={18} />Telegram'da ochish</button>
        </>}
      </section>

      <div className="tg-grid">
        <section className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Nima haqida xabar kelsin</h2></div>
          {OPTS.map((o) => (
            <label className="tg-opt" key={o.k}>
              <span style={{ flex: 1 }}><b>{o.t}</b><small>{o.s}</small></span>
              {o.time && on[o.k] && <span style={{ width: 112 }} onClick={(e) => e.preventDefault()}><Picker value={time} onChange={setTime} title="Hisobot qachon kelsin" ariaLabel="Hisobot vaqti" options={['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map((t) => ({ value: t, label: t }))} /></span>}
              <span className="sw"><input type="checkbox" checked={!!on[o.k]} onChange={(e) => setOn({ ...on, [o.k]: e.target.checked })} /><i /></span>
            </label>
          ))}
          <div style={{ padding: '14px 20px', borderTop: '1px solid var(--line)' }}><button className="btn sec"><Icon name="send" size={18} />Sinov xabarini yuborish</button></div>
        </section>

        <div className="tg-phone" aria-label="Xabar ko'rinishi">
          <div className="tp-top"><span className="tp-av"><Icon name="box" size={18} /></span><div><b>Ombor Pro</b><small>bot</small></div></div>
          <div className="tp-chat">
            <div className="tp-msg">
              <b>📊 {shop.name} · 5-dekabr</b>
              <p>💰 Savdo: <b>{money(10510000)} so'm</b> (38 chek)<br />📈 Foyda: <b>{money(2184000)} so'm</b><br />🧾 Xarajat: {money(300000)} so'm</p>
              <p>💵 Naqd {money(6120000)}<br />💳 Karta {money(3940000)}<br />📒 Qarzga {money(450000)}</p>
              <p>🏆 Ko'p sotilgan: Coca-Cola 1,5 l (46 ta), Non (120 ta)</p>
              <p>⚠️ Tugayapti: Shakar 1 kg (3 ta), Sut 1 l (5 ta)</p>
              <p>🔁 Kechagidan <b>+12%</b> ko'p</p>
              <span className="tp-t">{time}</span>
            </div>
            <div className="tp-msg">
              <b>🔒 Smena yopildi</b>
              <p>Kassir: Sardor Aliyev<br />Kassada: {money(5916000)} so'm<br />Kamomad: <b>−15 000 so'm</b></p>
              <span className="tp-t">21:12</span>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
