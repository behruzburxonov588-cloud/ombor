import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money } from '../lib/format'
import { useShop } from '../session'
import { api, errText } from '../lib/api'
import { aiDaysLeft, AI_PRICE } from '../lib/plan'
import type { AiReply } from '../lib/types'
import { prepImage, VoiceRecorder, type Media } from './media'
import { AiReceive } from './AiReceive'

// AI yordamchi (Gemini): do'kon ma'lumotlarini ko'rib savolga javob beradi,
// maslahat beradi va gapirilgan gapdan kirim qoralamasini tuzadi.
// Hozir dizayn uchun javoblar tayyor namunadan olinadi.

type Msg = { me?: boolean; text?: string; body?: ReactNode; img?: boolean }

const QUICK = ['Bugun qancha foyda qildim?', 'Nima tugayapti, nima buyurtma qilay?', 'Qaysi tovar sotilmayapti?', "Shu oy o'tgan oydan yaxshimi?"]

function Answer({ q }: { q: string }) {
  if (q.startsWith('Bugun')) return <>
    <p>Bugun soat 15:30 gacha <b>38 ta chek</b> bo'ldi. Kechagi shu vaqtdan <b>12% ko'p</b>.</p>
    <div className="ai-stats num">
      <span><small>Savdo</small><b>{money(10510000)}</b></span>
      <span className="g"><small>Foyda</small><b>{money(2184000)}</b></span>
      <span><small>Xarajat</small><b>{money(300000)}</b></span>
    </div>
    <p>Eng ko'p foydani <b>Coca-Cola 1,5 l</b> keltirdi (46 ta, +{money(115000)} so'm). Kechqurun 17–19 da yana odam ko'payadi.</p>
  </>
  if (q.startsWith('Nima tugayapti')) return <>
    <p>3 ta tovar <b>2–3 kunda tugaydi</b>. Oxirgi 14 kunlik sotuvga qarab shuncha olishni maslahat beraman:</p>
    <div className="ai-list">
      {[['Shakar 1 kg', '3 ta qoldi', 'kuniga ~6 ta', '50 kg'], ['Sut 1 l', '5 ta qoldi', 'kuniga ~9 ta', '60 ta'], ['Non', '12 ta qoldi', 'kuniga ~110 ta', 'ertalab 120 ta']].map(([n, l, s, o]) => (
        <div key={n}><span><b>{n}</b><small>{l} · {s}</small></span><em className="num">{o}</em></div>
      ))}
    </div>
    <div className="ai-acts"><button className="btn ok"><Icon name="list" size={18} />Buyurtma ro'yxatini tuzish</button><button className="btn sec"><Icon name="send" size={18} />Ta'minotchiga yuborish</button></div>
  </>
  if (q.startsWith('Qaysi tovar')) return <>
    <p>Bu tovarlar <b>30 kundan ortiq</b> sotilmagan. Ularda {money(1240000)} so'm pul turib qolgan:</p>
    <div className="ai-list">
      {[["Pista yog'i 1 l", '45 kun', '19 ta'], ['Kungaboqar urug\'i 500 g', '38 kun', '24 ta'], ['Ketchup 700 g', '33 kun', '16 ta']].map(([n, d, l]) => (
        <div key={n}><span><b>{n}</b><small>{l} turibdi</small></span><em className="num bad">{d}</em></div>
      ))}
    </div>
    <p>Maslahat: kassa yoniga qo'ying yoki <b>10% chegirma</b> qiling. Shunda pul tezroq aylanadi.</p>
    <div className="ai-acts"><button className="btn soft"><Icon name="tag" size={18} />10% chegirma qo'yish</button></div>
  </>
  if (q.startsWith('20 ta')) return <>
    <p>Tushundim. Kirim tayyor, tekshirib saqlang:</p>
    <Draft src="voice" />
  </>
  if (q === 'NAKL') return <>
    <p>Yuk xatini o'qidim: <b>Toshkent Ichimliklar</b>, № 1184. 5 ta tovar, 3 tasi bazada bor, 2 tasi yangi. Sariq joylarni tekshiring:</p>
    <Draft src="photo" />
  </>
  return <>
    <p>Shu oyda 5 kunda <b>{money(48200000)} so'm</b> savdo bo'ldi. O'tgan oyning shu kunlaridan <b>8% ko'p</b>, foyda esa <b>3% ko'p</b>.</p>
    <div className="ai-spark" aria-hidden>{[42, 55, 48, 61, 58, 66, 72].map((h, i) => <i key={i} style={{ height: h + '%' }} />)}</div>
    <p>Xarajat ko'paygan: svet uchun 2 baravar ko'p to'lagansiz.</p>
  </>
}

export function AiButton() {
  const [open, setOpen] = useState(() => localStorage.getItem('ombor-ai-open') === '1')
  useEffect(() => { const f = () => setOpen(true); window.addEventListener('ombor-ai', f); return () => window.removeEventListener('ombor-ai', f) }, [])
  return <>
    {open && <AiPanel onClose={() => { setOpen(false); localStorage.removeItem('ombor-ai-open') }} />}
  </>
}

function AiPanel({ onClose }: { onClose: () => void }) {
  return api.mode === 'demo' && localStorage.getItem('ombor-ai-live') !== '1' ? <DemoPanel onClose={onClose} /> : <LivePanel onClose={onClose} />
}

// Oddiy formatlash: **qalin** va "- " ro'yxat
function Rich({ text }: { text: string }) {
  const bold = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((x, i) => x.startsWith('**') && x.endsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : x)
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = [] } }
  for (const raw of text.split('\n')) {
    const l = raw.trim()
    if (/^([-*•]|\d+[.)])\s+/.test(l)) { list.push(l.replace(/^([-*•]|\d+[.)])\s+/, '')); continue }
    flush()
    if (l) blocks.push(<p key={blocks.length}>{bold(l.replace(/^#+\s*/, ''))}</p>)
  }
  flush()
  return <>{blocks}</>
}

type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null }
type LMsg = { role: 'user' | 'model'; text: string; err?: boolean; img?: string; voice?: number; heard?: string | null; receive?: AiReply['receive']; done?: string }
const VOICE_Q = "Ovozli xabar. Eshitib, javob ber; yuk haqida bo'lsa kirim jadvalini tuz."
const PHOTO_Q = "Shu rasmdagi tovarlarni kirim qilib ber."
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function LivePanel({ onClose }: { onClose: () => void }) {
  const { user, shop, role } = useShop()
  const owner = role === 'owner'
  const left0 = aiDaysLeft(shop)
  const [locked, setLocked] = useState(left0 == null)
  const [showPay, setShowPay] = useState(false)
  const KEY = 'ombor-ai-chat-' + shop.id
  const [msgs, setMsgs] = useState<LMsg[]>(() => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]') } catch { return [] } })
  const [txt, setTxt] = useState('')
  const [busy, setBusy] = useState<'' | 'text' | 'voice' | 'photo'>('')
  const [left, setLeft] = useState<number | null>(null)
  const [photo, setPhoto] = useState<(Media & { preview: string }) | null>(null)
  const [recSec, setRecSec] = useState<number | null>(null)
  const [lvl, setLvl] = useState<number[]>(() => Array(22).fill(0.08))
  const [micErr, setMicErr] = useState('')
  const [srOn, setSrOn] = useState(false)
  const recRef = useRef<VoiceRecorder | null>(null)
  const srRef = useRef<SR | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }
  const SRC = W.SpeechRecognition ?? W.webkitSpeechRecognition
  const canRec = VoiceRecorder.supported()
  const recording = recSec != null
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [msgs.length, busy])
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-20).map(({ img, ...m }) => (img ? { ...m, img: '' } : m)))) } catch { /* */ } }, [msgs])
  useEffect(() => () => { recRef.current?.cancel(); srRef.current?.stop() }, [])
  useEffect(() => { const t = ta.current; if (t) { t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px' } }, [txt])
  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => {
      const r = recRef.current; if (!r) return
      const sec = Math.floor((Date.now() - r.started) / 1000); setRecSec(sec)
      if (sec >= 90) stopRec(true) // 1,5 daqiqadan oshmasin
    }, 250)
    return () => clearInterval(t)
  }, [recording])
  const START: [string, string, string][] = owner
    ? [['chart', 'Bugungi foyda', 'Bugun qancha savdo va foyda qildim?'], ['alert', 'Nima tugayapti', 'Nima tugayapti, nima buyurtma qilay?'], ['box', 'Turib qolgan tovar', 'Qaysi tovar sotilmayapti?'], ['calendar', 'Oyni solishtirish', "Shu oy o'tgan oydan yaxshimi?"]]
    : [['chart', 'Bugungi savdo', 'Bugun qancha sotdik?'], ['alert', 'Nima tugayapti', 'Nima tugayapti?'], ['star', "Ko'p sotilgan", "Qaysi tovar ko'p sotilyapti?"], ['book', 'Qarzdorlar', 'Kim qancha qarz?']]
  const NEXT = owner ? ['Kim qancha qarz?', 'Kechagidan farqi?', 'Nimaga chegirma qilay?', 'Eng foydali tovar?'] : ['Kechagidan farqi?', 'Nima tugayapti?']

  async function send(q: string, media?: Media | null, extra?: Partial<LMsg>, kind: 'text' | 'voice' | 'photo' = 'text') {
    q = q.trim(); if ((!q && !media) || busy) return
    const shown: LMsg = { role: 'user', text: q, ...extra }
    const next: LMsg[] = [...msgs, shown]
    setMsgs(next); setTxt(''); setPhoto(null); setBusy(kind)
    try {
      const hist = next.filter((m) => !m.err).slice(-10).map((m) => ({ role: m.role, text: m.voice ? (m.heard || VOICE_Q) : m.text || PHOTO_Q }))
      hist[hist.length - 1].text = q || (kind === 'voice' ? VOICE_Q : PHOTO_Q)
      const r = await api.aiChat(shop.id, hist, media)
      setMsgs((m) => {
        const c = [...m]
        if (r.heard && c.length && c[c.length - 1].voice) c[c.length - 1] = { ...c[c.length - 1], heard: r.heard }
        return [...c, { role: 'model', text: r.text, receive: r.receive ?? null }]
      })
      setLeft(r.left)
    } catch (e) {
      const t = errText(e)
      if (t.includes('AI_TUGADI')) { setMsgs((m) => m.slice(0, -1)); setLocked(true) }
      else setMsgs((m) => [...m, { role: 'model', text: t, err: true }])
    } finally { setBusy('') }
  }
  const ask = (q: string) => photo ? send(q, photo, { img: photo.preview }, 'photo') : send(q)

  async function startRec() {
    setMicErr('')
    if (!canRec) { // eski brauzer: matnga aylantirish
      if (!SRC) return setMicErr('Bu brauzerda mikrofon ishlamaydi')
      if (srRef.current) { srRef.current.stop(); return }
      const r = new SRC(); r.lang = 'uz-UZ'; r.interimResults = true; r.continuous = false
      r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setTxt(t) }
      r.onend = () => { srRef.current = null; setSrOn(false) }; r.onerror = () => { srRef.current = null; setSrOn(false) }
      srRef.current = r; setSrOn(true); r.start(); return
    }
    const r = new VoiceRecorder()
    r.onLevel = (v) => setLvl((a) => [...a.slice(1), Math.max(0.08, v)])
    try { await r.start(); recRef.current = r; setRecSec(0) }
    catch { setMicErr("Mikrofonga ruxsat bering: brauzer manzil qatoridagi qulf belgisini bosing") }
  }
  function stopRec(go: boolean) {
    const r = recRef.current; recRef.current = null; setRecSec(null); setLvl(Array(22).fill(0.08))
    if (!r) return
    if (!go) { r.cancel(); return }
    const a = r.stop()
    if (!a) { setMicErr("Juda qisqa. Tugmani bosib, gapirib bo'lgach yuborishni bosing"); return }
    send('', { mime: a.mime, data: a.data }, { voice: a.seconds || 1 }, 'voice')
  }
  async function pick(f: File | undefined) {
    if (!f) return
    try { setPhoto(await prepImage(f)) } catch (e) { setMicErr(errText(e)) }
    if (fileRef.current) fileRef.current.value = ''
  }
  const markDone = (i: number, t: string) => setMsgs((m) => m.map((x, j) => j === i ? { ...x, done: t } : x))
  const lastBot = msgs.length > 0 && msgs[msgs.length - 1].role === 'model' && !msgs[msgs.length - 1].err && !msgs[msgs.length - 1].receive
  const WAIT = { voice: 'Ovozingizni tinglayapman…', photo: "Rasmni o'qiyapman…", text: "Do'kon ma'lumotlarini ko'ryapman…", '': '' }
  return (
    <aside className="ai-panel ai2" role="dialog" aria-label="AI yordamchi">
      <div className="a2-h">
        <span className="a2-orb" aria-hidden><Icon name="spark" size={18} /></span>
        <div className="a2-t">
          <b>AI yordamchi</b>
          {locked ? <span className="a2-st off">Yoqilmagan</span>
            : <button className={'a2-st' + (left0 != null && left0 <= 3 ? ' warn' : '')} onClick={() => owner && setShowPay(true)} title="Muddat">
              <i />{left0 === 0 ? 'Bugun oxirgi kun' : `${left0} kun qoldi`}{left != null ? ` · bugun ${left} savol` : ''}
            </button>}
        </div>
        {msgs.length > 0 && !locked && !showPay && <button className="a2-ic" onClick={() => setMsgs([])} aria-label="Yangi suhbat" title="Yangi suhbat"><Icon name="plus" size={18} /></button>}
        <button className="a2-ic" onClick={onClose} aria-label="Yopish"><Icon name="x" size={18} /></button>
      </div>

      {(locked || showPay) ? <AiPaywall expired={locked} owner={owner} onBack={locked ? undefined : () => setShowPay(false)} /> : <>
        <div className="a2-body">
          {!msgs.length && <div className="a2-hello">
            <span className="a2-big" aria-hidden><Icon name="spark" size={28} /></span>
            <h3>Salom, {(user.name || '').split(' ')[0] || 'aka'}!</h3>
            <p>Do'koningiz haqida so'rang. Yuk kelsa, <b>ovoz bilan ayting</b> yoki <b>yuk xatini suratga oling</b> — tovarlarni o'zim jadvalga yozib beraman.</p>
            <div className="a2-recv">
              <button onClick={() => fileRef.current?.click()}><span><Icon name="camera" size={20} /></span><b>Yuk xatidan kirim</b><small>Rasm yoki ro'yxat surati</small></button>
              <button onClick={startRec}><span><Icon name="mic" size={20} /></span><b>Ovoz bilan kirim</b><small>"20 ta Cola 10 500 dan keldi"</small></button>
            </div>
            <div className="a2-grid">
              {START.map(([ic, t, q]) => <button key={t} onClick={() => ask(q)}><span><Icon name={ic} size={18} /></span><b>{t}</b><small>{q}</small></button>)}
            </div>
          </div>}
          {msgs.map((m, i) => m.role === 'user'
            ? <div className={'a2-me' + (m.img !== undefined || m.voice ? ' media' : '')} key={i}>
                {m.img !== undefined && (m.img ? <img src={m.img} alt="Yuborilgan rasm" /> : <span className="a2-ph"><Icon name="image" size={18} />Rasm</span>)}
                {m.voice ? <span className="a2-vc"><Icon name="mic" size={15} /><span className="a2-vbars" aria-hidden>{Array.from({ length: 14 }, (_, k) => <i key={k} style={{ height: 4 + ((k * 7) % 11) + 'px' }} />)}</span><span className="num">{mmss(m.voice)}</span></span> : null}
                {m.heard && <q>{m.heard}</q>}
                {m.text && <span>{m.text}</span>}
              </div>
            : <div className={'a2-bot' + (m.err ? ' err' : '') + (m.receive ? ' wide' : '')} key={i}><span className="a2-av" aria-hidden><Icon name={m.err ? 'alert' : 'spark'} size={13} /></span><div className="a2-msg">
                {m.err ? <p>{m.text}</p> : <Rich text={m.text} />}
                {m.receive && (m.done ? <div className="rv-ok"><div><Icon name="check" size={18} /><b>{m.done}</b></div><Link to="/mahsulotlar/kirimlar" className="btn sec" onClick={onClose}>Kirimlarda ko'rish</Link></div> : <AiReceive data={m.receive} onDone={(t) => markDone(i, t)} />)}
              </div></div>)}
          {busy && <div className="a2-bot"><span className="a2-av" aria-hidden><Icon name="spark" size={13} /></span><div className="a2-msg a2-wait"><span className="a2-dots"><i /><i /><i /></span>{WAIT[busy]}</div></div>}
          {lastBot && !busy && <div className="a2-next">{NEXT.map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}</div>}
          <div ref={end} />
        </div>
        <form className="a2-in" onSubmit={(e) => { e.preventDefault(); if (recording) stopRec(true); else ask(txt) }}>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
          {photo && <div className="a2-att"><img src={photo.preview} alt="" /><span><b>Rasm tayyor</b><small>Yuborsangiz, tovarlarni ajratib beraman</small></span><button type="button" className="a2-ic" aria-label="Rasmni olib tashlash" onClick={() => setPhoto(null)}><Icon name="x" size={16} /></button></div>}
          {micErr && <div className="a2-merr" role="alert">{micErr}</div>}
          {recording ? <div className="a2-box rec">
            <button type="button" className="a2-cancel" aria-label="Bekor qilish" onClick={() => stopRec(false)}><Icon name="x" size={18} /></button>
            <span className="a2-dot" aria-hidden />
            <span className="a2-timer num" aria-live="polite">{mmss(recSec)}</span>
            <span className="a2-lvl" aria-hidden>{lvl.map((v, k) => <i key={k} style={{ transform: `scaleY(${v})` }} />)}</span>
            <button className="a2-send go" aria-label="Ovozni yuborish"><Icon name="send" size={17} /></button>
          </div> : <div className={'a2-box' + (srOn ? ' rec' : '')}>
            <button type="button" className="a2-mic" aria-label="Rasm yuborish" title="Yuk xati rasmi" onClick={() => fileRef.current?.click()} disabled={!!busy}><Icon name="camera" size={19} /></button>
            <textarea ref={ta} rows={1} placeholder={photo ? "Izoh (ixtiyoriy)…" : "Savol yoki kelgan yukni yozing…"} value={txt} maxLength={800} aria-label="Savol"
              onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(txt) } }} />
            {(txt.trim() || photo)
              ? <button className="a2-send" aria-label="Yuborish" disabled={!!busy}><Icon name="send" size={17} /></button>
              : <button type="button" className="a2-send mic" aria-label="Ovoz bilan aytish" title="Bosib gapiring" onClick={startRec} disabled={!!busy}><Icon name="mic" size={18} /></button>}
          </div>}
          <div className="a2-note">{recording ? "Gapirib bo'lgach yuborish tugmasini bosing" : "AI xato qilishi mumkin. Kirimni saqlashdan oldin tekshiring."}</div>
        </form>
      </>}
    </aside>
  )
}

// Namuna rejimi: tayyor javoblar bilan dizayn ko'rinishi
function DemoPanel({ onClose }: { onClose: () => void }) {
  const { user } = useShop()
  const seed = localStorage.getItem('ombor-ai-seed')
  const [msgs, setMsgs] = useState<Msg[]>(() => seed ? seed.split('|').flatMap((q) => [q === 'NAKL' ? { me: true, img: true, text: "Yuk keldi, shuni omborga kiritib qo'y" } : { me: true, text: q }, { body: <Answer q={q} /> }]) : [])
  const [txt, setTxt] = useState('')
  const [typing, setTyping] = useState(false)
  const [rec, setRec] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs.length, typing])
  const ask = (q: string) => {
    if (!q.trim()) return
    setMsgs((m) => [...m, q === 'NAKL' ? { me: true, img: true, text: "Yuk keldi, shuni omborga kiritib qo'y" } : { me: true, text: q }]); setTxt(''); setTyping(true)
    setTimeout(() => { setTyping(false); setMsgs((m) => [...m, { body: <Answer q={q} /> }]) }, 900)
  }
  return (
    <aside className="ai-panel" role="dialog" aria-label="AI yordamchi">
      <div className="ai-h">
        <span className="ai-logo"><Icon name="spark" size={20} /></span>
        <div><b>Yordamchi</b><small>Do'koningiz ma'lumotlarini biladi</small></div>
        <button className="qb sp" style={{ border: 0, background: 'transparent', color: 'inherit' }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button>
      </div>
      <div className="ai-body">
        {!msgs.length && <>
          <div className="ai-hi"><b>Assalomu alaykum, {(user.name || '').split(' ')[0] || 'aka'}!</b><span>Do'kon haqida istalgan savolni oddiy so'z bilan yozing yoki ayting.</span></div>
          <div className="ai-tips-h">Bugungi maslahatlar</div>
          <div className="ai-tip red"><Icon name="alert" size={18} /><span><b>Shakar 2 kunda tugaydi.</b> Kuniga 6 kg sotilyapti, omborda 3 kg qoldi.</span><button onClick={() => ask('Nima tugayapti, nima buyurtma qilay?')}>Ko'rish</button></div>
          <div className="ai-tip gold"><Icon name="tag" size={18} /><span><b>{money(1240000)} so'mlik tovar turib qolgan.</b> 3 ta tovar 30 kundan beri sotilmayapti.</span><button onClick={() => ask('Qaysi tovar sotilmayapti?')}>Ko'rish</button></div>
          <div className="ai-tip teal"><Icon name="users" size={18} /><span><b>Shanba 17:00–19:00 eng gavjum.</b> Shu payt ikkinchi kassani oching.</span></div>
        </>}
        {msgs.map((m, i) => m.me ? <div className={'ai-me' + (m.img ? ' img' : '')} key={i}>{m.img && <InvoiceThumb />}{m.text}</div> : <div className="ai-bot" key={i}><span className="ai-av"><Icon name="spark" size={14} /></span><div className="ai-msg">{m.body}</div></div>)}
        {typing && <div className="ai-bot"><span className="ai-av"><Icon name="spark" size={14} /></span><div className="ai-msg ai-typing"><i /><i /><i /></div></div>}
        <div ref={end} />
      </div>
      <div className="ai-quick">{QUICK.map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}<button onClick={() => ask('NAKL')}>📷 Yuk xatidan kirim</button><button onClick={() => ask("20 ta Coca-Cola 10 500 dan, 12 ta Fanta 10 ming, 24 ta suv 2 800 dan keldi, Baraka Savdodan")}>🎤 Ovoz bilan kirim</button></div>
      <form className="ai-in" onSubmit={(e) => { e.preventDefault(); ask(txt) }}>
        <button type="button" className="ai-mic" aria-label="Yuk xati rasmini yuborish" onClick={() => ask('NAKL')}><Icon name="camera" size={20} /></button>
        <button type="button" className={'ai-mic' + (rec ? ' on' : '')} aria-label="Ovoz bilan aytish" onClick={() => setRec(!rec)}><Icon name="mic" size={20} /></button>
        {rec ? <div className="ai-wave" aria-live="polite"><span>Gapiring…</span>{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ animationDelay: i * 60 + 'ms' }} />)}</div>
          : <input className="fld" placeholder="Savolingizni yozing…" value={txt} onChange={(e) => setTxt(e.target.value)} aria-label="Savol" />}
        <button className="ai-send" aria-label="Yuborish" disabled={!txt.trim() && !rec}><Icon name="send" size={18} /></button>
      </form>
    </aside>
  )
}

// Yuk xati (nakladnoy) rasmi o'rnida chizilgan namuna
function InvoiceThumb() {
  return (
    <div className="inv-th" aria-label="Yuk xati rasmi">
      <b>NAKLADNOY № 1184</b><small>Toshkent Ichimliklar MChJ · 05.12.2026</small>
      {[78, 64, 70, 58, 66].map((w, i) => <i key={i}><span style={{ width: w + '%' }} /><span /></i>)}
      <em>Jami: 1 203 600</em>
    </div>
  )
}

// AI tuzgan kirim: tekshirib, bitta tugma bilan saqlanadi; 10 daqiqa ichida bekor qilsa bo'ladi
type DRow = { n: string; q: number; u: string; buy: number; sell: number; ex?: { st: number }; sug?: boolean; low?: 'q' | 'buy' | 'n' }
function Draft({ src }: { src: 'photo' | 'voice' }) {
  const init: DRow[] = src === 'photo' ? [
    { n: 'Coca-Cola 1,5 l', q: 48, u: 'dona', buy: 10500, sell: 14000, ex: { st: 46 } },
    { n: 'Fanta 1,5 l', q: 24, u: 'dona', buy: 10000, sell: 12500, ex: { st: 8 } },
    { n: 'Sprite 1 l', q: 24, u: 'dona', buy: 8200, sell: 10500, sug: true, low: 'buy' },
    { n: 'Suv Hydrolife 1,5 l', q: 36, u: 'dona', buy: 2800, sell: 4000, ex: { st: 12 } },
    { n: 'Pepsi 2 l', q: 12, u: 'dona', buy: 13500, sell: 17000, sug: true, low: 'n' },
  ] : [
    { n: 'Coca-Cola 1,5 l', q: 20, u: 'dona', buy: 10500, sell: 14000, ex: { st: 46 } },
    { n: 'Fanta 1,5 l', q: 12, u: 'dona', buy: 10000, sell: 12500, ex: { st: 8 } },
    { n: 'Suv Hydrolife 1,5 l', q: 24, u: 'dona', buy: 2800, sell: 4000, ex: { st: 12 } },
  ]
  const [rows, setRows] = useState(init)
  const [pay, setPay] = useState<'debt' | 'cash'>('debt')
  const [saved, setSaved] = useState(false)
  const total = rows.reduce((a, r) => a + r.q * r.buy, 0)
  const set = (i: number, k: 'q' | 'buy' | 'sell', v: string) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: Number(v.replace(/\D/g, '')) || 0, low: r.low === k ? undefined : r.low } : r))
  if (saved) return (
    <div className="ai-saved">
      <div><Icon name="check" size={18} /><b>{rows.length} ta tovar omborga qo'shildi</b></div>
      <span className="num">{money(total)} so'm · {pay === 'debt' ? "Toshkent Ichimliklar qarziga yozildi" : 'naqd to\'landi'} · Tarixda "AI qo'shdi" belgisi bilan</span>
      <button className="btn sec" onClick={() => setSaved(false)}><Icon name="x" size={16} />Bekor qilish <em className="num">9:58</em></button>
    </div>
  )
  return (
    <div className="ai-draft">
      <div className="ad-h"><Icon name={src === 'photo' ? 'camera' : 'mic'} size={18} /><b>Yangi kirim</b><span className="tag info">{src === 'photo' ? 'Toshkent Ichimliklar' : 'Baraka Savdo'}</span></div>
      {rows.map((r, i) => (
        <div className={'ad-row num' + (r.low ? ' low' : '')} key={r.n}>
          <div className="adr-n">
            <b className={r.low === 'n' ? 'warn' : ''}>{r.n}</b>
            <small>{r.ex ? <>bor · {r.ex.st} → <b>{r.ex.st + r.q}</b> {r.u}</> : <span className="new">yangi tovar</span>}{r.low === 'n' ? <span className="chk"> · nomi aniq o'qilmadi</span> : r.low === 'buy' ? <span className="chk"> · narxni tekshiring</span> : null}</small>
          </div>
          <label><small>Soni</small><input className={r.low === 'q' ? 'warn' : ''} value={r.q} onChange={(e) => set(i, 'q', e.target.value)} aria-label={r.n + ' soni'} /></label>
          <label><small>Kelish</small><input className={r.low === 'buy' ? 'warn' : ''} value={money(r.buy)} onChange={(e) => set(i, 'buy', e.target.value)} aria-label={r.n + ' kelish narxi'} /></label>
          <label className="adr-s"><small>Sotuv{r.sug && <em> · taklif</em>}</small><input value={money(r.sell)} onChange={(e) => set(i, 'sell', e.target.value)} aria-label={r.n + ' sotuv narxi'} /></label>
        </div>
      ))}
      <div className="ad-f num">
        <span>Jami: <b>{money(total)} so'm</b></span>
        <span className="ad-pay">{(['debt', 'cash'] as const).map((k) => <button key={k} className={pay === k ? 'on' : ''} onClick={() => setPay(k)}>{k === 'debt' ? 'Qarzga' : 'Naqd'}</button>)}</span>
      </div>
      <div className="ad-go"><button className="btn ok wide" onClick={() => setSaved(true)}><Icon name="check" size={18} />Omborga saqlash</button></div>
    </div>
  )
}

// Sinov tugaganda yoki uzaytirish: narx va adminga so'rov
export function AiPaywall({ expired, owner, onBack, backLabel = 'Suhbatga qaytish' }: { expired: boolean; owner: boolean; onBack?: () => void; backLabel?: string }) {
  const { shop } = useShop()
  const [m, setM] = useState(1)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  useEffect(() => { api.myRequests(shop.id).then((rs) => { if (rs.some((r) => r.kind === 'ai' && r.status === 'pending')) setSent('pending') }).catch(() => {}) }, [shop.id])
  async function send() {
    setBusy(true)
    try { await api.requestMore(shop.id, 'ai', m, null); setSent('ok') } catch (e) { const t = errText(e); if (t.includes('allaqachon')) setSent('pending'); else setSent('err:' + t) } finally { setBusy(false) }
  }
  return (
    <div className="ai-body ai-pay">
      {onBack && <button className="ai-back" onClick={onBack}><Icon name="chev" size={16} />{backLabel}</button>}
      <span className="ap-ic"><Icon name="spark" size={26} /></span>
      <h3>{expired ? 'AI sinov muddati tugadi' : 'AI yordamchini uzaytirish'}</h3>
      <p>{expired ? "Bir hafta bepul ishlatdingiz. Davom ettirish uchun AI'ni yoqtiring." : "Muddat tugashidan oldin uzaytirib qo'ying."}</p>
      <div className="ap-price num"><b>{money(AI_PRICE)}</b><span>so'm / oy</span></div>
      <ul className="ap-list">
        <li><Icon name="check" size={16} />Savdo, foyda, qarz haqida savolga javob</li>
        <li><Icon name="check" size={16} />Nima tugayapti, nimani buyurtma qilish kerak</li>
        <li><Icon name="check" size={16} />Turib qolgan tovar va maslahatlar</li>
        <li><Icon name="check" size={16} />Ovoz bilan so'rash</li>
      </ul>
      {!owner ? <div className="ap-note">AI'ni do'kon egasi yoqtiradi. Egangizga ayting.</div>
        : sent === 'ok' || sent === 'pending' ? <div className="ap-done"><Icon name="check" size={18} /><span><b>{sent === 'ok' ? "So'rov yuborildi" : "So'rov allaqachon yuborilgan"}</b>To'lovni qiling, admin tekshirib AI'ni yoqadi. Savol bo'lsa: <a href="tel:+998972149912" className="num">+998 97 214 99 12</a></span></div>
        : <>
          <div className="ap-months">{[1, 3, 6].map((n) => <button key={n} className={m === n ? 'on' : ''} onClick={() => setM(n)}><b className="num">{n} oy</b><small className="num">{money(AI_PRICE * n)}</small></button>)}</div>
          <button className="btn ok big wide" disabled={busy} onClick={send}><Icon name="send" size={18} />{busy ? 'Yuborilmoqda…' : "AI'ni yoqtirish"}</button>
          {sent?.startsWith('err:') && <div className="ap-err">{sent.slice(4)}</div>}
          <div className="ap-note">So'rov adminga boradi. To'lovdan keyin AI o'zi yoqiladi.</div>
        </>}
    </div>
  )
}
