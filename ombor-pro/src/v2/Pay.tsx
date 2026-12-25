import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { dateOf, money, timeOf } from '../lib/format'
import { PAY_PERIODS, planSum } from '../lib/pay'
import { shrinkPhoto } from '../lib/photo'
import { planOf, trialDay, TRIAL_DAYS, VERSIONS } from '../lib/plan'
import type { PayInfo, ShopRequest } from '../lib/types'
import { useShop } from '../session'

export const priceOf = (i: PayInfo, n: number) => [i.p1, i.p2, i.p3][n - 1]
const isLink = (s?: string): s is string => !!s && /^https:\/\//i.test(s)

// Sinov davri: 1-hafta 1-versiya, 2-hafta 2-versiya, 3-hafta 3-versiya — o'zi o'tadi
export function TrialCard() {
  const { shop } = useShop()
  const day = trialDay(shop)
  if (!day || !shop.trial_from) return null
  const cur = Math.min(3, Math.floor((day - 1) / 7) + 1)
  const at = (n: number) => dateOf(new Date(Date.parse(shop.trial_from! + 'T12:00:00') + n * 86400000).toISOString())
  return (
    <section className="card trial">
      <div className="tr-h">
        <div><h2>Sinov davri</h2><div className="sub">Har hafta keyingi versiya o'zi yoqiladi, hammasini sinab ko'rasiz</div></div>
        <span className="tr-left num"><b>{TRIAL_DAYS - day + 1}</b> kun qoldi</span>
      </div>
      <ol className="tr-steps">
        {VERSIONS.map((w, i) => (
          <li key={w.n} className={w.n < cur ? 'done' : w.n === cur ? 'on' : ''}>
            <div className="ts-bar"><i style={{ width: w.n < cur ? '100%' : w.n === cur ? ((day - 1) % 7 + 1) / 7 * 100 + '%' : '0%' }} /></div>
            <div className="ts-t">
              <span className="ts-n">{w.n < cur ? <Icon name="check" size={14} stroke={3} /> : w.n}</span>
              <div><b>{w.name}</b><small>{w.desc}</small></div>
            </div>
            <span className="ts-d num">{at(i * 7)} – {at(i * 7 + 6)}{w.n === cur && <em>hozir</em>}</span>
          </li>
        ))}
      </ol>
      <div className="tr-f"><Icon name="alert" size={16} />Sinov {at(TRIAL_DAYS - 1)} kuni tugaydi. Undan keyin o'zingizga kerakli versiyani tanlab, to'lovni qilasiz.</div>
    </section>
  )
}

export function PlanCards({ info, pending, onBuy }: { info: PayInfo; pending?: ShopRequest; onBuy: (n: number) => void }) {
  const { shop } = useShop()
  const cur = planOf(shop), trial = trialDay(shop) != null
  return (
    <div className="plans">
      {VERSIONS.map((v) => {
        const usd = priceOf(info, v.n), mine = !trial && cur === v.n
        return (
          <div key={v.n} className={'plan-c' + (v.n === 2 ? ' best' : '') + (mine ? ' cur' : '')}>
            <div className="pc-h"><b>{v.short}</b>{mine && <span className="tag ok">Hozirgi</span>}</div>
            <div className="pc-p num"><b>{usd} $</b><span>/ oy</span></div>
            {info.rate > 0 && <div className="pc-s num">≈ {money(planSum(usd, 1, info.rate))} so'm</div>}
            <ul>{v.items.map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}</ul>
            {v.n > 1 && <div className="pc-inc">{VERSIONS[v.n - 2].short} versiyadagi hammasi ham bor</div>}
            <button className={'btn wide' + (v.n === 2 ? '' : ' sec')} disabled={!!pending} onClick={() => onBuy(v.n)}>{pending ? "Oldingi so'rov kutilmoqda" : mine ? 'Muddatni uzaytirish' : `${v.short} versiyani olish`}</button>
          </div>
        )
      })}
    </div>
  )
}

// To'lov: muddat → kartaga o'tkazish → chek rasmini yuklash → admin tekshiradi
export function PayModal({ plan, info, onClose, onSent }: { plan: number; info: PayInfo; onClose: () => void; onSent: () => void }) {
  const { shop } = useShop()
  const toast = useToast()
  const v = VERSIONS[plan - 1], usd = priceOf(info, plan)
  const [months, setMonths] = useState(1)
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentAt, setSentAt] = useState('')
  const [err, setErr] = useState('')
  const url = useRef('')
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current) }, [])
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [busy, onClose])
  const som = planSum(usd, months, info.rate)
  async function pick(f: File | undefined) {
    if (!f) return
    setErr('')
    try {
      const blob = await shrinkPhoto(f, 1600)
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = URL.createObjectURL(blob); setShot({ blob, url: url.current })
    } catch { setErr("Bu rasmni o'qib bo'lmadi. Chekning skrinshotini (JPG yoki PNG) tanlang") }
  }
  async function send() {
    if (!shot) return
    setBusy(true); setErr('')
    try { await api.requestPay(shop.id, plan, months, shot.blob); setSentAt(new Date().toISOString()); onSent() } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  const copy = () => navigator.clipboard?.writeText((info.card ?? '').replace(/\s/g, '')).then(() => toast('Karta raqami nusxalandi')).catch(() => toast("Nusxa olib bo'lmadi, raqamni qo'lda yozing", 'err'))
  const apps = [['Click', info.click], ['Payme', info.payme]].filter((x): x is [string, string] => isLink(x[1]))
  return (
    <div className="modal-wrap" onClick={() => !busy && onClose()}>
      <div className="modal pay-m" role="dialog" aria-label="To'lov" onClick={(e) => e.stopPropagation()}>
        <div className="pm-h"><div><small>{shop.name}</small><h2>{v.short} versiya</h2></div><button className="qb" style={{ border: 0 }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button></div>
        {!sentAt ? <>
          <div className="pm-sec">
            <div className="pm-lbl"><span className="pm-n">1</span>Necha oyga</div>
            <div className="pm-per">{PAY_PERIODS.map((x) => (
              <button key={x.m} className={months === x.m ? 'on' : ''} onClick={() => setMonths(x.m)}><b className="num">{x.m} oy</b>{x.off ? <small>−{x.off}%</small> : <small>&nbsp;</small>}</button>
            ))}</div>
            <div className="pm-sum num"><span>To'lanadi</span><b>{money(som)} so'm</b><em>{usd} $ / oy · kurs {money(info.rate)}</em></div>
          </div>
          <div className="pm-sec">
            <div className="pm-lbl"><span className="pm-n">2</span>Shu kartaga o'tkazing</div>
            <div className="pm-card">
              <div><small>Karta raqami</small><b className="num">{info.card}</b>{info.holder && <span>{info.holder}</span>}</div>
              <button className="btn sec" onClick={copy}><Icon name="copy" size={16} />Nusxa</button>
            </div>
            {apps.length > 0 && <><div className="pm-or"><span>yoki ilova orqali</span></div>
              <div className="pm-apps">{apps.map(([n, l]) => <a key={n} className="btn sec" href={l} target="_blank" rel="noreferrer">{n}</a>)}</div></>}
          </div>
          <div className="pm-sec">
            <div className="pm-lbl"><span className="pm-n">3</span>To'lov chekini yuklang</div>
            <label className={shot ? 'pm-shot' : 'pm-drop'} style={{ cursor: 'pointer' }}>
              <input type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
              {shot ? <><img src={shot.url} alt="Tanlangan chek" className="pay-thumb" /><div><b>Chek tanlandi</b><small>Boshqasini tanlash uchun bosing</small></div></>
                : <><Icon name="upload" size={22} /><b>Chek rasmini tanlang</b><span>Bank ilovasidagi o'tkazma skrinshoti</span></>}
            </label>
            {err && <div className="banner err"><Icon name="alert" />{err}</div>}
          </div>
          <button className="btn ok big wide" disabled={!shot || busy} onClick={send}><Icon name="send" size={18} />{busy ? 'Yuborilmoqda…' : 'Chekni adminga yuborish'}</button>
        </> : <div className="pm-sent">
          <span className="pm-ic"><Icon name="clock" size={28} /></span>
          <h2>Chek yuborildi</h2>
          <p>Admin chekni ko'rib chiqadi. Tasdiqlagach {v.short} versiya o'zi yoqiladi. Holatini shu bo'limda ko'rib turasiz.</p>
          <ol className="pm-tl">
            <li className="done"><i /><b>Chek yuborildi</b><small className="num">{timeOf(sentAt)}</small></li>
            <li className="on"><i /><b>Admin tekshiradi</b><small>kutilmoqda</small></li>
            <li><i /><b>{v.short} versiya yoqiladi</b><small>{months} oyga</small></li>
          </ol>
          <button className="btn wide" onClick={onClose}>Yopish</button>
        </div>}
      </div>
    </div>
  )
}
