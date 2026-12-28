import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { ask } from '../components/Ask'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { Qr } from '../components/Qr'
import { api, errText } from '../lib/api'
import { dateOf, initials, money, qty } from '../lib/format'
import type { Product, TgCfg, TgChat, TodayStats } from '../lib/types'
import { useShop } from '../session'

type Key = Exclude<keyof TgCfg, 'time'>
const OPTS: { k: Key; t: string; s: string; time?: boolean }[] = [
  { k: 'daily', t: 'Kunlik hisobot', s: "Har kuni kechqurun: savdo, foyda, eng ko'p sotilgan", time: true },
  { k: 'shift', t: 'Smena yopilganda', s: 'Kim yopdi, kassada qancha chiqdi, kamomad bormi' },
  { k: 'low', t: 'Tovar tugayotganda', s: "Qoldig'i eng kam chegaradan tushsa" },
  { k: 'off', t: 'Katta chegirma berilsa', s: '10% dan ortiq chegirma bilan sotilganda' },
  { k: 'back', t: 'Chek qaytarilsa', s: 'Qaysi chek, kim qaytardi, summasi' },
  { k: 'web', t: 'Onlayn buyurtmalar', s: "Yangi buyurtma, mijoz xabari, to'lov cheki va do'kon muddati" },
  { k: 'week', t: 'Haftalik xulosa', s: "Har dushanba ertalab: o'tgan hafta bilan solishtirish" },
]

// Telegram: egaga hisobot va ogohlantirishlar boradi
export function TelegramSec() {
  const { shop, reload } = useShop()
  const toast = useToast()
  const [cfg, setCfg] = useState<TgCfg>(shop.settings?.tg ?? {})
  const [chats, setChats] = useState<TgChat[] | null>(null)
  const [bot, setBot] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [st, setSt] = useState<TodayStats | null>(null)
  const [low, setLow] = useState<Product[]>([])
  const load = useCallback(() => api.tgChats(shop.id).then(setChats).catch(() => setChats([])), [shop.id])
  useEffect(() => {
    void load(); api.payInfo().then((i) => setBot(i.bot ?? '')).catch(() => {})
    api.todayStats(shop.id).then(setSt).catch(() => {}); api.products(shop.id).then((p) => setLow(p.filter((x) => x.min_stock > 0 && x.stock <= x.min_stock).slice(0, 3))).catch(() => {})
  }, [shop.id, load])
  // Bitta tugma: bir martalik havola yaratiladi va bot shu havola bilan ochiladi. Do'konni bot havoladan taniydi, odam hech narsa yozmaydi.
  // Oyna bosilgan zahoti ochiladi: keyinroq ochilsa, brauzer uni to'sib qo'yadi
  const link = `https://t.me/${encodeURIComponent(bot)}?start=${code}`
  async function join() {
    const w = window.open('', '_blank'); if (w) w.opener = null
    setBusy(true)
    try {
      const c = await api.tgNewCode(shop.id), url = `https://t.me/${encodeURIComponent(bot)}?start=${c}`
      setCode(c); if (w) w.location.href = url; else location.href = url
    } catch (e) { w?.close(); toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function share() {
    const text = `${shop.name}: hisobotlarni Telegram'da ko'rish. Havolani ochib, Start tugmasini bosing`
    if (navigator.share) { try { await navigator.share({ text, url: link }) } catch { /* bekor qilindi */ } return }
    navigator.clipboard.writeText(link).then(() => toast('Havola nusxalandi'), () => toast("Nusxa olib bo'lmadi", 'err'))
  }
  // Bot ochilishini kutamiz: ulanganda ro'yxat o'zi yangilanadi
  useEffect(() => {
    if (!code) return
    const n = chats?.length ?? 0
    const t = setInterval(() => { api.tgChats(shop.id).then((c) => { setChats(c); if (c.length > n) { setCode(''); toast('Telegram ulandi') } }).catch(() => {}) }, 4000)
    return () => clearInterval(t)
  }, [code, shop.id])
  const act = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); if (ok) toast(ok) } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  async function put(next: TgCfg) {
    const old = cfg; setCfg(next); setBusy(true)
    try { await api.saveSettings(shop.id, { tg: next }); await reload() } catch (e) { setCfg(old); toast(errText(e), 'err') } finally { setBusy(false) }
  }
  const time = cfg.time ?? '21:00', linked = !!chats?.length
  return (
    <>
      <section className="card pad tg-link">
        <span className="tg-ic"><Icon name="send" size={24} /></span>
        <div style={{ flex: 1 }}><h2>{linked ? 'Telegram ulangan' : 'Telegramni ulang'}</h2><div className="sub">{linked ? 'Xabarlar shu odamlarga boradi' : "Do'kondan uzoqda bo'lsangiz ham hammasini telefoningizda ko'rasiz"}</div></div>
        {linked && <div className="tg-who">{chats!.map((c) => (
          <span className="tw" key={c.chat_id}><span className="cu-av">{initials(c.name || 'T')}</span><span><b>{c.name || 'Telegram'}</b><small className="num">{dateOf(c.created_at)} dan</small></span>
            <button className="qb" style={{ border: 0 }} aria-label={`${c.name || 'Telegram'}: uzish`} disabled={busy} onClick={async () => await ask({ title: `${c.name || 'Bu odam'} uzilsinmi?`, text: 'Unga endi xabar bormaydi.', ok: 'Uzish', danger: true }) && act(async () => { await api.tgRemove(shop.id, c.chat_id); await load() }, 'Uzildi')}><Icon name="x" size={14} /></button></span>
        ))}</div>}
        {!bot ? <div className="banner" style={{ width: '100%' }}><Icon name="clock" />Telegram bot hali yoqilmagan. Admin botni ulagach, shu yerda ulash tugmasi chiqadi.</div>
          : code ? <div className={'tg-join' + (linked ? ' oth' : '')} role="status">
            <div className="tg-qr"><Qr url={link} label="Botni ochadigan QR kod" /><small>{linked ? 'U telefon kamerasini shu yerga tutsin' : 'Telegram telefoningizda bo\'lsa, kamerani shu yerga tuting'}</small></div>
            <div className="tg-go">
              <b>{linked ? "Yangi odam botni ochib, Start ni bosadi" : 'Telegram ochildi. U yerda Start tugmasini bosing'}</b>
              <span className="tg-wait"><i />Kutilyapti, ulangach shu yerda o'zi ko'rinadi</span>
              {linked ? <button className="btn" onClick={() => void share()}><Icon name="send" size={18} />Havolani yuborish</button>
                : <a className="btn sec" href={link} target="_blank" rel="noreferrer"><Icon name="send" size={18} />Telegramni qayta ochish</a>}
              <small className="muted">{linked ? "Havola bitta odam uchun, 30 daqiqa ishlaydi. Faqat ishongan odamingizga bering: u hisobotlaringizni ko'radi." : 'Havola 30 daqiqa ishlaydi.'}</small>
              <button className="btn soft" onClick={() => setCode('')}>Bekor qilish</button>
            </div>
          </div> : <button className={'btn' + (linked ? ' soft' : ' wide')} disabled={busy} onClick={() => linked ? void act(async () => setCode(await api.tgNewCode(shop.id))) : void join()}><Icon name={linked ? 'plus' : 'send'} size={18} />{linked ? "Yana odam qo'shish" : 'Telegramni ulash'}</button>}
      </section>

      <div className="tg-grid">
        <section className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Nima haqida xabar kelsin</h2></div>
          {OPTS.map((o) => (
            <label className="tg-opt" key={o.k}>
              <span style={{ flex: 1 }}><b>{o.t}</b><small>{o.s}</small></span>
              {o.time && cfg[o.k] !== false && <span style={{ width: 112 }} onClick={(e) => e.preventDefault()}><Picker value={time} onChange={(t) => put({ ...cfg, time: t })} title="Hisobot qachon kelsin" ariaLabel="Hisobot vaqti" options={['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map((t) => ({ value: t, label: t }))} /></span>}
              <span className="sw"><input type="checkbox" disabled={busy} checked={cfg[o.k] !== false} onChange={(e) => put({ ...cfg, [o.k]: e.target.checked })} /><i /></span>
            </label>
          ))}
          {linked && <div style={{ padding: '14px 20px', borderTop: '1px solid var(--line)' }}><button className="btn sec" disabled={busy} onClick={() => act(() => api.tgTest(shop.id), 'Sinov xabari yuborildi, bir daqiqada keladi')}><Icon name="send" size={18} />Sinov xabarini yuborish</button></div>}
        </section>

        <div className="tg-phone" aria-label="Xabar ko'rinishi">
          <div className="tp-top"><span className="tp-av"><Icon name="box" size={18} /></span><div><b>Ombor Pro</b><small>xabar shunday ko'rinadi</small></div></div>
          <div className="tp-chat">
            <div className="tp-msg">
              <b>📊 {shop.name} · {dateOf(new Date().toISOString())}</b>
              <p>💰 Savdo: <b>{money(st?.total ?? 0)} so'm</b> ({st?.count ?? 0} chek)</p>
              {low.length > 0 && <p>⚠️ Tugayapti: {low.map((p) => `${p.name} (${qty(p.stock, p.unit)})`).join(', ')}</p>}
              <p>Foyda, xarajat, naqd, karta va eng ko'p sotilganlar ham shu xabarda bo'ladi.</p>
              <span className="tp-t">{time}</span>
            </div>
          </div>
          <div className="tp-keys"><span>📊 Bugungi savdo</span><span>📦 Kam qolganlar</span><span>📒 Qarzdorlar</span></div>
          <p className="tp-hint">Botdagi shu tugmalarni bossangiz, javob darhol keladi</p>
        </div>
      </div>
    </>
  )
}
