import { useState } from 'react'
import { Icon } from '../components/Icon'

type Mode = 'off' | 'ask' | 'auto'
const ACTS: { k: string; t: string; s: string; ic: string; seller: boolean; def: Mode }[] = [
  { k: 'recv', t: "Kirim qo'shish", s: "Ovoz, yozuv yoki yuk xati rasmidan tovar qo'shadi", ic: 'box', seller: true, def: 'ask' },
  { k: 'new', t: 'Yangi tovar ochish', s: "Bazada yo'q tovar kelsa, kartochkasini ochadi", ic: 'plus', seller: false, def: 'ask' },
  { k: 'price', t: "Narx o'zgartirish", s: '"Coca-Cola narxini 14 500 qil"', ic: 'tag', seller: false, def: 'ask' },
  { k: 'exp', t: 'Xarajat yozish', s: '"Bugun 300 ming ijara to\'ladim"', ic: 'wallet', seller: false, def: 'ask' },
  { k: 'debt', t: "Qarz to'lovini yozish", s: '"Aziza 200 ming qarzini berdi"', ic: 'book', seller: false, def: 'off' },
  { k: 'order', t: "Buyurtma ro'yxati tuzish", s: "Tugayotgan tovarlar uchun, ta'minotchiga yuboradi", ic: 'list', seller: false, def: 'auto' },
  { k: 'disc', t: "Chegirma qo'yish", s: '"Ketchupga 10% chegirma qil"', ic: 'tag', seller: false, def: 'off' },
]
const MODES: [Mode, string][] = [['off', "O'chiq"], ['ask', "So'rab qiladi"], ['auto', "O'zi qiladi"]]
const LOG = [
  { t: '16:12', who: 'Sardor Aliyev', what: "Kirim: Toshkent Ichimliklar · 5 tovar · 1 203 600 so'm", how: 'yuk xati rasmidan', undo: true },
  { t: '14:40', who: 'Malika Soliyeva', what: "Kirim: Non · 120 ta · 360 000 so'm", how: 'ovoz bilan', undo: false },
  { t: '11:05', who: 'Sardor Aliyev', what: "Xarajat: svet · 450 000 so'm", how: 'yozib', undo: false },
  { t: '09:20', who: 'AI', what: "Buyurtma ro'yxati: 6 tovar → Baraka Savdo", how: "o'zi, ertalabki tekshiruvda", undo: false },
]

// AI ruxsatlari: har bir ish uchun o'chiq / so'rab / o'zi
export function AiPermsSec() {
  const [m, setM] = useState<Record<string, Mode>>(Object.fromEntries(ACTS.map((a) => [a.k, a.def])))
  const [sel, setSel] = useState<Record<string, boolean>>(Object.fromEntries(ACTS.map((a) => [a.k, a.seller])))
  const [on, setOn] = useState(true)
  return (
    <>
      <section className="card pad aip-top">
        <span className="ais-ic big"><Icon name="spark" size={22} /></span>
        <div style={{ flex: 1, minWidth: 0 }}><h2>AI yordamchi</h2><div className="sub">Savollarga javob beradi va siz ruxsat bergan ishlarni bajaradi</div></div>
        <label className="sw" aria-label="AI yordamchini yoqish"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /><i /></label>
      </section>

      <section className="card" style={{ overflow: 'hidden', opacity: on ? 1 : .5 }}>
        <div className="aip-h">
          <div><h2>AI nima qila oladi</h2><div className="sub">"So'rab qiladi" tanlansa, AI tayyorlab ko'rsatadi, siz bitta tugma bosasiz</div></div>
        </div>
        <div className="aip-legend"><span /><span>Ruxsat</span><span>Sotuvchiga ham</span></div>
        {ACTS.map((a) => (
          <div className="aip-r" key={a.k}>
            <div className="aip-t"><span className="aip-ic"><Icon name={a.ic} size={17} /></span><span><b>{a.t}</b><small>{a.s}</small></span></div>
            <div className="aip-seg" role="radiogroup" aria-label={a.t}>
              {MODES.map(([k, l]) => <button key={k} role="radio" aria-checked={m[a.k] === k} className={(m[a.k] === k ? 'on ' : '') + k} onClick={() => setM({ ...m, [a.k]: k })}>{l}</button>)}
            </div>
            <label className="aip-sw"><span className="aip-sl">Sotuvchi</span><span className="sw"><input type="checkbox" aria-label={a.t + ': sotuvchiga ham'} checked={sel[a.k] && m[a.k] !== 'off'} disabled={m[a.k] === 'off'} onChange={(e) => setSel({ ...sel, [a.k]: e.target.checked })} /><i /></span></label>
          </div>
        ))}
      </section>

      <div className="aip-two">
        <section className="card pad aip-box">
          <h3><Icon name="check" size={18} />Har doim mumkin</h3>
          <ul>
            <li>Savdo, foyda, qoldiq, qarzlar haqida savollarga javob</li>
            <li>Maslahatlar: nima tugayapti, nima sotilmayapti</li>
            <li>Foydani faqat ega ko'radi, sotuvchiga aytilmaydi</li>
          </ul>
        </section>
        <section className="card pad aip-box no">
          <h3><Icon name="lock" size={18} />AI hech qachon qilmaydi</h3>
          <ul>
            <li>Sotuvni o'chirish yoki chekni qaytarish</li>
            <li>Tovarni butunlay o'chirish</li>
            <li>Xodimlar, tarif va to'lovlarni o'zgartirish</li>
          </ul>
        </section>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="aip-h"><div><h2>AI bugun nima qildi</h2><div className="sub">Xato bo'lsa, 10 daqiqa ichida bekor qilasiz</div></div></div>
        {LOG.map((l, i) => (
          <div className="aip-log" key={i}>
            <span className="num al-t">{l.t}</span>
            <div style={{ flex: 1, minWidth: 0 }}><b>{l.what}</b><small>{l.who} · {l.how}</small></div>
            {l.undo ? <button className="btn sec" style={{ minHeight: 36 }}><Icon name="x" size={15} />Bekor qilish <em className="num" style={{ fontStyle: 'normal', color: 'var(--muted)' }}>8:41</em></button> : <span className="tag ok">Saqlangan</span>}
          </div>
        ))}
      </section>
    </>
  )
}
