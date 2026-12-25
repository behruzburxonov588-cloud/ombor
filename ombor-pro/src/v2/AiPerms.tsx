import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { AI_ACTS } from '../lib/ai'
import { timeOf } from '../lib/format'
import type { AiCfg, AiLog, AiMode } from '../lib/types'
import { useShop } from '../session'

const MODES: Record<AiMode, string> = { off: "O'chiq", ask: "So'rab qiladi", auto: "O'zi qiladi" }

// AI ruxsatlari: har bir ish uchun o'chiq / so'rab / o'zi. O'zgarish darhol saqlanadi
export function AiPermsSec() {
  const { shop, reload } = useShop()
  const toast = useToast()
  const [cfg, setCfg] = useState<AiCfg>(shop.settings?.ai ?? {})
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<AiLog[] | null>(null)
  useEffect(() => { api.aiLogs(shop.id).then(setLog).catch(() => setLog([])) }, [shop.id])
  const on = !cfg.off
  async function put(next: AiCfg) {
    const old = cfg; setCfg(next); setBusy(true)
    try { await api.saveSettings(shop.id, { ai: next }); await reload() } catch (e) { setCfg(old); toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return (
    <>
      <section className="card pad aip-top">
        <span className="ais-ic big"><Icon name="spark" size={22} /></span>
        <div style={{ flex: 1, minWidth: 0 }}><h2>AI yordamchi</h2><div className="sub">{on ? 'Savollarga javob beradi va siz ruxsat bergan ishlarni bajaradi' : "O'chirilgan: tugmasi hech kimga ko'rinmaydi"}</div></div>
        <label className="sw"><input type="checkbox" aria-label="AI yordamchini yoqish" checked={on} disabled={busy} onChange={(e) => put({ ...cfg, off: !e.target.checked })} /><i /></label>
      </section>

      {on && <section className="card" style={{ overflow: 'hidden' }}>
        <div className="aip-h"><div><h2>AI nima qila oladi</h2><div className="sub">"So'rab qiladi" tanlansa, AI tayyorlab ko'rsatadi, siz bitta tugma bosasiz</div></div></div>
        <div className="aip-legend"><span /><span>Ruxsat</span><span>Sotuvchiga ham</span></div>
        {AI_ACTS.map((a) => {
          const m = cfg.mode?.[a.k] ?? a.def, s = cfg.seller?.[a.k] ?? a.seller
          return (
            <div className="aip-r" key={a.k}>
              <div className="aip-t"><span className="aip-ic"><Icon name={a.ic} size={17} /></span><span><b>{a.t}</b><small>{a.s}</small></span></div>
              <div className="aip-seg" role="radiogroup" aria-label={a.t}>
                {a.modes.map((k) => <button key={k} role="radio" aria-checked={m === k} disabled={busy} className={(m === k ? 'on ' : '') + k} onClick={() => m !== k && put({ ...cfg, mode: { ...cfg.mode, [a.k]: k } })}>{MODES[k]}</button>)}
              </div>
              <label className="aip-sw"><span className="aip-sl">Sotuvchi</span><span className="sw"><input type="checkbox" aria-label={a.t + ': sotuvchiga ham'} checked={s && m !== 'off'} disabled={busy || m === 'off'} onChange={(e) => put({ ...cfg, seller: { ...cfg.seller, [a.k]: e.target.checked } })} /><i /></span></label>
            </div>
          )
        })}
      </section>}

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
        <div className="aip-h"><div><h2>AI bugun nima qildi</h2><div className="sub">Xato bo'lsa, tegishli bo'limda to'g'rilaysiz</div></div></div>
        {log && !log.length && <div className="empty" style={{ padding: 24 }}>Bugun hali hech narsa qilmagan</div>}
        {(log ?? []).map((l) => (
          <div className="aip-log" key={l.id}>
            <span className="num al-t">{timeOf(l.created_at)}</span>
            <div style={{ flex: 1, minWidth: 0 }}><b>{l.what}</b><small>{l.who}</small></div>
            <span className="tag ok">Saqlangan</span>
          </div>
        ))}
      </section>
    </>
  )
}
