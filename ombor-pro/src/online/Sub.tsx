import { useEffect, useRef, useState } from 'react'
import { api, errText } from '../lib/api'
import type { PayInfo } from '../lib/types'
import type { WebAdmin } from '../shop/types'
import { dateOf, money } from '../lib/format'
import { PAY_PERIODS, planSum } from '../lib/pay'
import { shrinkPhoto } from '../lib/photo'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { ask } from '../components/Ask'
import { useToast } from '../components/Toast'
import { SUB, leftText, subEnd, subLive as live } from '../shop/shared'
import type { P } from './Online'

const ST = { pending: ['Tekshirilmoqda', 'warn'], approved: ['Tasdiqlangan', 'ok'], rejected: ['Rad etilgan', 'bad'] } as const
export function Sub({ a, setA, reload }: P & { reload: () => void }) {
  const { shop } = useShop(), toast = useToast(), [pay, setPay] = useState(false), s = a.store!, end = subEnd(s), on = live(a), som = planSum(a.price, 1, a.rate), [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 60000); return () => clearInterval(t) }, [])
  async function stop() {
    if (!s.canceled_at && !await ask({ title: "Obunani davom ettirmaysizmi?", text: `Do'kon ${dateOf(end!)} gacha ishlaydi, keyin yangi buyurtma olmaydi. Ma'lumotlar saqlanadi, istagan payt qaytasiz.`, ok: "Ha, davom ettirmayman", danger: true })) return
    try { setA(await api.web.subCancel(shop.id, !s.canceled_at)); toast(s.canceled_at ? 'Obuna davom etadi' : "Obuna to'xtatildi") } catch (e) { toast(errText(e), 'err') }
  }
  return <div className="on-c"><section className={'card pad on-sb' + (on ? '' : ' bad')}><div><span className={'tag ' + (on ? 'ok' : 'bad')}>{SUB[a.state]}</span><b className="num">{on ? leftText(end) : a.state === 'suspended' ? "Vaqtincha to'xtatilgan" : 'Yangi buyurtma olinmayapti'}</b><p>{a.state === 'suspended' ? s.suspend_note : on ? `${dateOf(end!)} gacha ishlaydi.${s.canceled_at ? ' Keyin to\'xtaydi.' : ''}` : "Mijozlar «Do'kon hozircha onlayn buyurtma olmayapti» sahifasini ko'radi. Qabul qilingan buyurtmalarni oxiriga yetkazasiz, ma'lumotlar o'chmaydi."}</p></div>
      <div className="on-pr num"><b>{a.price} $</b><span>oyiga</span>{som > 0 && <small>≈ {money(som)} so'm</small>}<button className="btn big" disabled={a.pending} onClick={() => setPay(true)}>{a.pending ? 'Chek tekshirilmoqda' : on ? 'Muddatni uzaytirish' : "To'lab, qayta yoqish"}</button></div></section>
    <section className="card s2-card on-dt num"><div><span>Sinov boshlangan</span><b>{s.trial_from ? dateOf(s.trial_from) : '—'}</b></div><div><span>Sinov tugashi</span><b>{s.trial_until ? dateOf(s.trial_until) : '—'}</b></div><div><span>To'langan muddat</span><b>{s.paid_until ? dateOf(s.paid_until) + ' gacha' : "hali to'lanmagan"}</b></div><div><span>Keyingi to'lov</span><b>{s.canceled_at ? "yo'q, to'xtatilgan" : end ? `${dateOf(end)}, ${a.price} $` : '—'}</b></div></section>
    <section className="card"><div className="sec-h"><h2>To'lovlar tarixi</h2></div>{a.payments.length ? a.payments.map((p) => <div className="hm-r" key={p.id}><span className="hm-n"><b className="num">{money(p.sum)} so'm, {p.months} oy</b><small>{dateOf(p.at)}{p.status === 'rejected' && p.reason ? `. ${p.reason}` : ''}</small></span><span className={'tag ' + ST[p.status][1]}>{ST[p.status][0]}</span></div>) : <p className="muted on-p">Hali to'lov yo'q. Pul hech qachon o'zi yechilmaydi: har safar o'zingiz to'laysiz.</p>}</section>
    {on && <button className="btn sec on-stop" onClick={stop}>{s.canceled_at ? 'Obunani davom ettirish' : "Muddat tugagach to'xtatish"}</button>}
    {pay && <Pay a={a} onClose={() => setPay(false)} onSent={() => { setPay(false); toast('Chek yuborildi. Admin tekshirgach, muddat uzayadi'); reload() }} />}</div>
}
function Pay({ a, onClose, onSent }: { a: WebAdmin; onClose: () => void; onSent: () => void }) {
  const { shop } = useShop(), toast = useToast(), [m, setM] = useState(1), [info, setInfo] = useState<PayInfo | null>(null), [shot, setShot] = useState<{ b: Blob; u: string } | null>(null), [busy, setBusy] = useState(false), url = useRef('')
  useEffect(() => { api.payInfo().then(setInfo).catch((e) => toast(errText(e), 'err')); return () => { if (url.current) URL.revokeObjectURL(url.current) } }, [toast])
  const som = planSum(a.price, m, a.rate), apps = ([['Click', info?.click], ['Payme', info?.payme]] as const).filter((x) => /^https:\/\//i.test(x[1] ?? ''))
  async function pick(f?: File) { if (!f) return; try { const b = await shrinkPhoto(f, 1600); if (url.current) URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(b); setShot({ b, u: url.current }) } catch { toast("Bu rasmni o'qib bo'lmadi. Chekning JPG yoki PNG rasmini tanlang", 'err') } }
  async function send() { if (!shot || busy) return; setBusy(true); try { await api.web.subRequest(shop.id, m, shot.b); onSent() } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  return <Sheet title="Onlayn do'kon uchun to'lov" sub={`${a.price} $ / oy`} onClose={onClose} foot={<button className="btn ok big wide" disabled={!shot || busy || !(som > 0)} onClick={send}><Icon name="send" size={18} />{busy ? 'Yuborilmoqda…' : 'Chekni adminga yuborish'}</button>}>
    <div className="pm-per">{PAY_PERIODS.map((x) => <button key={x.m} className={m === x.m ? 'on' : ''} aria-pressed={m === x.m} onClick={() => setM(x.m)}><b className="num">{x.m} oy</b><small>{x.off ? `−${x.off}%` : '\u00a0'}</small></button>)}</div>
    {som > 0 ? <div className="pm-sum num"><span>To'lanadi</span><b>{money(som)} so'm</b><em>kurs {money(a.rate)}</em></div> : <div className="banner err"><Icon name="alert" />Dollar kursi hali belgilanmagan. Admin bilan bog'laning.</div>}
    {info?.card ? <div className="pm-card"><div><small>Karta raqami</small><b className="num">{info.card}</b>{info.holder && <span>{info.holder}</span>}</div><button className="btn sec" onClick={() => navigator.clipboard.writeText(info.card!.replace(/\s/g, '')).then(() => toast('Karta raqami nusxalandi')).catch(() => toast("Nusxa olib bo'lmadi", 'err'))}><Icon name="copy" size={16} />Nusxa</button></div> : info && <p className="muted">Admin karta raqamini hali yozmagan. {info.phone ? `Bog'lanish: ${info.phone}` : ''}</p>}
    {apps.length > 0 && <div className="pm-apps">{apps.map(([n, l]) => <a key={n} className="btn sec" href={l} target="_blank" rel="noreferrer">{n}</a>)}</div>}
    <label className={shot ? 'pm-shot' : 'pm-drop'} style={{ cursor: 'pointer' }}><input type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />{shot ? <><img src={shot.u} alt="Tanlangan chek" className="pay-thumb" /><div><b>Chek tanlandi</b><small>Boshqasini tanlash uchun bosing</small></div></> : <><Icon name="upload" size={22} /><b>To'lov chekining rasmini tanlang</b><span>Bank ilovasidagi o'tkazma skrinshoti</span></>}</label></Sheet>
}
