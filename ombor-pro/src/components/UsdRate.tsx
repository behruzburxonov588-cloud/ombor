import { useEffect, useState } from 'react'
import { api, errText } from '../lib/api'
import { money, parseMoney } from '../lib/format'
import type { UsdSync } from '../lib/types'
import { useShop } from '../session'
import { useToast } from './Toast'
import { Icon } from './Icon'

const MARKUPS = [0, 50, 100, 150, 200]
const ago = (iso?: string | null) => {
  if (!iso) return ''
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return m < 2 ? 'hozirgina' : m < 60 ? `${m} daqiqa oldin` : m < 1440 ? `${Math.round(m / 60)} soat oldin` : `${Math.round(m / 1440)} kun oldin`
}
const WD = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh']

// Dollar kursi: odatda Markaziy bank kursi bo'yicha o'zi yangilanadi (xohlasa ustama qo'shiladi).
// Kurs o'zgarsa, dollardagi tovarlarning so'mdagi narxi o'zi qayta hisoblanadi.
export function UsdRate({ compact = false, onClose }: { compact?: boolean; onClose?: () => void }) {
  const { shop, role, reload } = useShop()
  const toast = useToast()
  const owner = role === 'owner'
  const [info, setInfo] = useState<UsdSync | null>(null)
  // Avtomatik kurs bazada hali yoqilmagan bo'lsa, faqat qo'lda kiritish ko'rsatiladi
  const [autoOk, setAutoOk] = useState(true)
  const [auto, setAuto] = useState(shop.usd_auto !== false)
  const [mk, setMk] = useState(shop.usd_markup ?? 0)
  const cur = shop.usd_rate ?? 0
  const [v, setV] = useState(cur ? money(cur) : '')
  const [busy, setBusy] = useState(false)
  const rate = parseMoney(v)
  useEffect(() => { api.syncUsd(shop.id).then((x) => { setInfo(x); setAuto(x.auto); setMk(x.markup); if (x.changed) reload() }).catch(() => { setAutoOk(false); setAuto(false) }) }, [shop.id])
  useEffect(() => { setV(cur ? money(cur) : '') }, [cur])

  async function applyAuto(m: number) {
    setAuto(true); setMk(m)
    if (!owner) return
    setBusy(true)
    try { const x = await api.setUsdMode(shop.id, true, m); setInfo(x); await reload(); toast(x.changed ? `Kurs ${money(x.rate)} so'm. ${x.changed} ta tovar narxi yangilandi` : 'Saqlandi') }
    catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function saveManual() {
    if (rate < 1000) return toast("Kursni to'liq yozing, masalan 12 850", 'err')
    setBusy(true)
    try { const n = await api.setUsdRate(shop.id, rate); await api.setUsdMode(shop.id, false, mk).catch(() => {}); await reload(); toast(n ? `Kurs saqlandi. ${n} ta tovar narxi yangilandi` : 'Kurs saqlandi') }
    catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }

  const cbu = info?.cbu ?? null
  const isAuto = autoOk && shop.usd_auto !== false

  if (compact) return (
    <div className="fx-mini">
      <span className="fx-cur">$</span>
      <div><small>Dollar kursi{isAuto ? ' · Markaziy bank' : ''}</small><b className="num">1 $ = {cur ? money(cur) : '—'} so'm</b></div>
    </div>
  )

  // Oxirgi 7 kunlik o'zgarish chizig'i
  const hist = info?.hist ?? []
  const lo = Math.min(...hist.map((h) => h.v)), hi = Math.max(...hist.map((h) => h.v))
  const pts = hist.map((h, i) => [i / Math.max(1, hist.length - 1) * 100, hi > lo ? 34 - (h.v - lo) / (hi - lo) * 28 : 20] as const)
  const delta = hist.length > 1 ? hist[hist.length - 1].v - hist[0].v : 0

  return (
    <section className="fx" aria-label="Dollar kursi">
      <div className="fx-board">
        <div className="fb-top">
          <span className="fb-pair">USD <Icon name="chev" size={14} /> so'm</span>
          {isAuto ? <span className="fb-live"><i />O'zi yangilanadi</span> : <span className="fb-live off">Qo'lda</span>}
        </div>
        <div className="fb-main">
          <small>1 dollar</small>
          <b className="num" key={cur}>{cur ? money(cur) : '—'}<em>so'm</em></b>
        </div>
        {hist.length > 1 && <div className="fb-chart">
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
            <defs><linearGradient id="fxg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7CE3B0" stopOpacity=".45" /><stop offset="1" stopColor="#7CE3B0" stopOpacity="0" /></linearGradient></defs>
            <path d={`M0,40 L${pts.map((p) => p.join(',')).join(' L')} L100,40 Z`} fill="url(#fxg)" />
            <path d={`M${pts.map((p) => p.join(',')).join(' L')}`} fill="none" stroke="#7CE3B0" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          <div className="fb-days">{hist.map((h, i) => <span key={h.d} className={i === hist.length - 1 ? 'on' : ''}>{i === hist.length - 1 ? 'Bugun' : WD[new Date(h.d).getDay()]}</span>)}</div>
        </div>}
        {cbu != null && <div className="fb-foot num">
          <span><small>Markaziy bank</small><b>{cbu ? money(Math.round(cbu)) : '—'}</b></span>
          <span><small>Ustama</small><b>{isAuto ? (mk ? '+' + money(mk) : "yo'q") : '—'}</b></span>
          <span><small>7 kunda</small><b className={delta > 0 ? 'up' : delta < 0 ? 'down' : ''}>{delta > 0 ? '▲ +' : delta < 0 ? '▼ −' : ''}{money(Math.abs(Math.round(delta)))}</b></span>
        </div>}
        <div className="fb-upd">{isAuto ? <>Har 3 soatda tekshiriladi · oxirgisi {ago(shop.usd_updated_at) || 'hozirgina'}</> : <>Kurs o'zgarganda o'zingiz yangilaysiz</>}</div>
      </div>

      <div className="fx-set">
        <div>
          <div className="fx-hd"><h2>Kurs qanday olinsin</h2>{onClose && <button className="qb" style={{ border: 0 }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button>}</div>
          <p className="fx-sub">Dollardagi narxlar shu kurs bilan so'mga aylanadi va kurs o'zgarsa o'zi yangilanadi.</p>
        </div>
        {owner ? <>
          {autoOk && <div className="fx-tog" role="radiogroup" aria-label="Kurs qanday olinsin">
            <button role="radio" aria-checked={auto} className={auto ? 'on' : ''} onClick={() => applyAuto(mk)} disabled={busy}><Icon name="clock" size={17} />Avtomatik</button>
            <button role="radio" aria-checked={!auto} className={!auto ? 'on' : ''} onClick={() => setAuto(false)}><Icon name="edit" size={17} />Qo'lda</button>
            <i className={'fx-knob' + (auto ? '' : ' r')} aria-hidden />
          </div>}
          {auto ? (
            <div className="fx-blk">
              <div className="fx-lbl"><b>Bozor ustamasi</b><span>Do'koningizda dollar Markaziy bankdan qimmatroq olinsa, farqini qo'shing</span></div>
              <div className="fx-step">
                <button aria-label="50 so'm kamaytirish" disabled={busy || mk <= 0} onClick={() => applyAuto(Math.max(0, mk - 50))}><Icon name="minus" size={18} /></button>
                <span className="num"><b>{mk ? '+' + money(mk) : '0'}</b><small>so'm</small></span>
                <button aria-label="50 so'm ko'paytirish" disabled={busy || mk >= 2000} onClick={() => applyAuto(mk + 50)}><Icon name="plus" size={18} /></button>
              </div>
              <div className="fx-chips">{MARKUPS.map((m) => <button key={m} className={'num' + (mk === m ? ' on' : '')} disabled={busy} onClick={() => applyAuto(m)}>{m ? '+' + m : "Yo'q"}</button>)}</div>
              {cbu ? <div className="fx-eq num">{money(Math.round(cbu))} <span>+</span> {money(mk)} <span>=</span> <b>{money(Math.round(cbu + mk))} so'm</b></div> : null}
            </div>
          ) : (
            <div className="fx-blk">
              <div className="fx-lbl"><b>Kursni yozing</b><span>Masalan, bozordagi yoki o'zingiz olgan kurs</span></div>
              <div className="fx-man">
                <span className="fx-in"><span>1 $ =</span><input className="num" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} placeholder="12 850" aria-label="Dollar kursi, so'mda" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), saveManual())} /><span>so'm</span></span>
                <button type="button" className="btn" disabled={busy || rate < 1000 || (rate === cur && !isAuto)} onClick={saveManual}><Icon name="check" size={18} />{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
              </div>
              {cbu ? <button className="fx-link num" onClick={() => setV(money(Math.round(cbu)))}>Markaziy bank kursini qo'yish: {money(Math.round(cbu))}</button> : null}
            </div>
          )}
        </> : <div className="fx-blk"><div className="fx-lbl"><b>Kursni do'kon egasi sozlaydi</b><span>{isAuto ? "Kurs Markaziy bank bo'yicha o'zi yangilanib turadi" : "Kurs qo'lda kiritilgan"}</span></div></div>}

      </div>
    </section>
  )
}
