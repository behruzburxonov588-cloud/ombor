import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { dateOf, formatPhone, money, parseMoney, timeOf } from '../lib/format'
import { VERSIONS } from '../lib/plan'
import type { PayInfo, ShopRequest } from '../lib/types'

const REASONS = ["Summa to'liq emas", 'Chek eski yoki boshqa', "Chek o'qilmaydi", 'Pul kartaga tushmadi']
const ST: Record<ShopRequest['status'], [string, string]> = { pending: ['Tekshirish kerak', 'warn'], approved: ['Tasdiqlangan', 'ok'], rejected: ['Rad etilgan', 'bad'] }
const what = (r: ShopRequest) => r.kind === 'web' ? `Onlayn do'kon · ${r.amount} oy` : `${VERSIONS[(r.plan ?? 1) - 1].short} versiya · ${r.amount} oy`

// Admin: do'konlar yuborgan to'lov cheklarini ko'rib, tasdiqlaydi yoki rad etadi
export function AdminPay({ list, onChanged }: { list: ShopRequest[]; onChanged: () => void }) {
  const toast = useToast()
  const [sel, setSel] = useState('')
  const [img, setImg] = useState<{ id: string; url: string; bad?: boolean } | null>(null)
  const [zoom, setZoom] = useState(false)
  const [why, setWhy] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const r = list.find((x) => x.id === sel) ?? list.find((x) => x.status === 'pending') ?? list[0]
  useEffect(() => {
    if (!r?.photo) return
    let on = true
    api.payPhoto(r.photo).then((url) => on && setImg({ id: r.id, url })).catch(() => on && setImg({ id: r.id, url: '', bad: true }))
    return () => { on = false }
  }, [r?.id, r?.photo])
  async function decide(ok: boolean) {
    if (!r) return
    setBusy(true)
    try { await api.adminDecide(r.id, ok, ok ? undefined : why ?? ''); toast(ok ? `Tasdiqlandi: ${what(r)}` : 'Rad etildi'); setWhy(null); setSel(r.id); onChanged() } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  const shot = img && r && img.id === r.id ? img : null
  const wait = list.filter((x) => x.status === 'pending').length
  return (
    <>
      <div className="head"><div><h1>To'lovlar</h1><div className="sub">Do'konlar yuborgan cheklarni tekshiring. Tasdiqlasangiz, versiya va muddat o'zi yoqiladi.</div></div>
        {wait > 0 && <span className="tag warn sp" style={{ fontSize: 13, padding: '6px 10px' }}>{wait} ta chek kutmoqda</span>}</div>
      {!r ? <div className="card empty">Hali chek kelmagan</div> : <div className="ap">
        <section className="card ap-list">
          {list.map((x) => (
            <button key={x.id} className={'ap-i' + (x.id === r.id ? ' on' : '')} onClick={() => { setSel(x.id); setWhy(null) }}>
              <div className="ap-t"><b>{x.shop_name ?? "Do'kon"}</b><span>{what(x)}</span><small className="num">{dateOf(x.created_at)} {timeOf(x.created_at)} · {money(x.sum ?? 0)} so'm</small></div>
              <span className={'tag ' + ST[x.status][1]}>{ST[x.status][0]}</span>
            </button>
          ))}
        </section>
        <section className="card ap-d">
          <div className="ap-shot">
            {shot?.url ? <button className="ap-zoom" onClick={() => setZoom(true)}><img src={shot.url} alt="To'lov cheki" className="ap-img" /><span><Icon name="zoom" size={16} />Kattalashtirish</span></button>
              : <span className="muted">{shot?.bad ? "Rasm ochilmadi" : r.photo ? 'Yuklanmoqda…' : "Rasm yo'q"}</span>}
          </div>
          <div className="ap-info">
            <div className="ap-who"><b>{r.shop_name ?? "Do'kon"}</b><span className="num">{formatPhone(r.owner_phone ?? null)}</span></div>
            <div className="ap-what"><small>So'raldi</small><b>{what(r)}</b></div>
            <div className="ap-what"><small>Kartaga tushishi kerak</small><b className="num">{money(r.sum ?? 0)} so'm</b></div>
            {r.status === 'pending' ? <>
              <div className="banner"><Icon name="alert" />Tasdiqlashdan oldin pul kartangizga tushganini bank ilovasida tekshiring. Rasmning o'zi isbot emas.</div>
              {why !== null && <div className="ap-why">
                <b>Rad etish sababi (do'kon egasi ko'radi)</b>
                <div className="fx-chips">{REASONS.map((x) => <button key={x} className={why === x ? 'on' : ''} onClick={() => setWhy(x)}>{x}</button>)}</div>
              </div>}
              <div className="ap-acts">
                {why === null ? <>
                  <button className="btn ok big" style={{ flex: 1 }} disabled={busy} onClick={() => decide(true)}><Icon name="check" size={20} />Tasdiqlash va yoqish</button>
                  <button className="btn sec big" disabled={busy} onClick={() => setWhy('')}>Rad etish</button>
                </> : <>
                  <button className="btn danger big" style={{ flex: 1 }} disabled={!why || busy} onClick={() => decide(false)}>Rad etish</button>
                  <button className="btn sec big" onClick={() => setWhy(null)}>Orqaga</button>
                </>}
              </div>
            </> : <div className={'banner' + (r.status === 'rejected' ? ' err' : '')} style={r.status === 'approved' ? { background: 'var(--teal-l)', color: 'var(--teal-d)', borderColor: 'transparent' } : {}}>
              <Icon name={r.status === 'approved' ? 'check' : 'x'} />{r.status === 'approved' ? `Tasdiqlangan. ${what(r)} yoqildi.` : `Rad etilgan${r.reason ? ': ' + r.reason : ''}.`}
            </div>}
          </div>
        </section>
      </div>}
      {zoom && shot?.url && <div className="modal-wrap ap-zw" onClick={() => setZoom(false)}><img src={shot.url} alt="To'lov cheki" /></div>}
    </>
  )
}

const F: [Exclude<keyof PayInfo, 'p1' | 'p2' | 'p3' | 'rate'>, string, string, string][] = [
  ['card', 'Karta raqami', "Do'kon egalari shu kartaga pul o'tkazadi", '0000 0000 0000 0000'],
  ['holder', 'Karta egasi', "O'tkazmada chiqadigan ism", 'Ism F. · Uzcard'],
  ['phone', 'Aloqa telefoni', "Savol bo'lsa shu raqamga qo'ng'iroq qilishadi", '+998'],
  ['bot', 'Telegram bot nomi', "@ belgisisiz ham bo'ladi", 'OmborProBot'],
  ['click', "Click havolasi", "Bo'sh bo'lsa, tugma ko'rinmaydi", 'https://'],
  ['payme', "Payme havolasi", "Bo'sh bo'lsa, tugma ko'rinmaydi", 'https://'],
]
// Admin: tarif narxlari, karta va aloqa ma'lumotlari
export function AdminPaySettings() {
  const toast = useToast()
  const [f, setF] = useState<PayInfo | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api.payInfo().then(setF).catch((e) => toast(errText(e), 'err')) }, [])
  if (!f) return <div className="card empty">Yuklanmoqda…</div>
  const numF = (k: 'p1' | 'p2' | 'p3' | 'rate', l: string, s: string) => (
    <div className="s2-row"><div className="s2-l"><b>{l}</b><small>{s}</small></div><input className="fld num" inputMode="numeric" aria-label={l} value={f[k] ? money(f[k]) : ''} onChange={(e) => setF({ ...f, [k]: parseMoney(e.target.value) })} /></div>
  )
  async function save() {
    if (!f) return
    if (!f.p1 || !f.p2 || !f.p3) return toast('Uchala narxni kiriting', 'err')
    for (const k of ['click', 'payme'] as const) if (f[k]?.trim() && !/^https:\/\/\S+$/i.test(f[k]!.trim())) return toast("Havola https:// bilan boshlansin", 'err')
    const digits = (f.card ?? '').replace(/\D/g, '')
    if (digits && digits.length !== 16) return toast("Karta raqami 16 ta raqam bo'lsin", 'err')
    const out: PayInfo = { ...f, card: digits.replace(/(\d{4})(?=\d)/g, '$1 '), bot: (f.bot ?? '').trim().replace(/^(https:\/\/t\.me\/|@)/i, '') }
    for (const k of ['holder', 'phone', 'click', 'payme'] as const) out[k] = f[k]?.trim() ?? ''
    setBusy(true)
    try { await api.adminSetSettings(out); setF(out); toast('Saqlandi') } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return (
    <>
      <div className="head"><div><h1>Narx va karta</h1><div className="sub">Bu ma'lumotlar do'kon egalariga to'lov oynasida ko'rinadi</div></div></div>
      <section className="card s2-card">
        {VERSIONS.map((v) => <div key={v.n}>{numF(('p' + v.n) as 'p1', `${v.short} versiya`, '1 oylik narxi, dollarda')}</div>)}
        {numF('rate', 'Dollar kursi', "Narx so'mga shu kurs bilan aylanadi. Bo'sh qoldirsangiz, Markaziy bank kursi olinadi")}
      </section>
      <section className="card s2-card">
        {F.map(([k, l, s, ph]) => <div className="s2-row" key={k}><div className="s2-l"><b>{l}</b><small>{s}</small></div><input className="fld num" aria-label={l} value={f[k] ?? ''} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>)}
      </section>
      <button className="btn big" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
    </>
  )
}
