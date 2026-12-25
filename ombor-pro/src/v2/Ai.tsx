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
import { AiDo } from './AiDo'
import { aiMode } from '../lib/ai'

// AI yordamchi (Gemini): do'kon ma'lumotlarini ko'rib savolga javob beradi,
// maslahat beradi va gapirilgan gapdan kirim qoralamasini tuzadi.

export function AiButton() {
  const [open, setOpen] = useState(() => localStorage.getItem('ombor-ai-open') === '1')
  useEffect(() => { const f = () => setOpen(true); window.addEventListener('ombor-ai', f); return () => window.removeEventListener('ombor-ai', f) }, [])
  return <>
    {open && <LivePanel onClose={() => { setOpen(false); localStorage.removeItem('ombor-ai-open') }} />}
  </>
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
type LMsg = { role: 'user' | 'model'; text: string; err?: boolean; img?: string; voice?: number; heard?: string | null; receive?: AiReply['receive']; action?: AiReply['action']; safe?: boolean; done?: string }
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
        return [...c, { role: 'model', text: r.text, receive: r.receive ?? null, action: r.receive ? null : r.action ?? null, safe: kind === 'text' }]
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
  const lastBot = msgs.length > 0 && msgs[msgs.length - 1].role === 'model' && !msgs[msgs.length - 1].err && !msgs[msgs.length - 1].receive && !msgs[msgs.length - 1].action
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
            : <div className={'a2-bot' + (m.err ? ' err' : '') + (m.receive || m.action ? ' wide' : '')} key={i}><span className="a2-av" aria-hidden><Icon name={m.err ? 'alert' : 'spark'} size={13} /></span><div className="a2-msg">
                {m.err ? <p>{m.text}</p> : <Rich text={m.text} />}
                {m.receive && !m.done && aiMode(shop, role, 'recv') === 'off' ? <div className="rv-err">Kirim qo'shish sizga o'chirilgan. {owner ? "Sozlamalar → AI yordamchi bo'limida yoqing." : "Do'kon egasidan so'rang."}</div> : m.receive && (m.done ? <div className="rv-ok"><div><Icon name="check" size={18} /><b>{m.done}</b></div><Link to="/mahsulotlar/kirimlar" className="btn sec" onClick={onClose}>Kirimlarda ko'rish</Link></div> : <AiReceive data={m.receive} onDone={(t) => markDone(i, t)} />)}
                {m.action && (m.done ? <div className="rv-ok"><div><Icon name="check" size={18} /><b>{m.done}</b></div></div> : <AiDo a={m.action} safe={!!m.safe} onAuto={() => setMsgs((l) => l.map((x, j) => j === i ? { ...x, safe: false } : x)) /* oyna yopilib ochilsa, ikki marta bajarilmasin */} onDone={(t) => markDone(i, t)} />)}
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
          <div className="a2-note">{recording ? "Gapirib bo'lgach yuborish tugmasini bosing" : "AI xato qilishi mumkin. Saqlashdan oldin tekshiring."}</div>
        </form>
      </>}
    </aside>
  )
}

// Sinov tugaganda yoki uzaytirish: narx va adminga so'rov
export function AiPaywall({ expired, owner, onBack, backLabel = 'Suhbatga qaytish' }: { expired: boolean; owner: boolean; onBack?: () => void; backLabel?: string }) {
  const { shop } = useShop()
  const [m, setM] = useState(1)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [phone, setPhone] = useState('')
  useEffect(() => { api.payInfo().then((i) => setPhone(i.phone ?? '')).catch(() => {}); api.myRequests(shop.id).then((rs) => { if (rs.some((r) => r.kind === 'ai' && r.status === 'pending')) setSent('pending') }).catch(() => {}) }, [shop.id])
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
        : sent === 'ok' || sent === 'pending' ? <div className="ap-done"><Icon name="check" size={18} /><span><b>{sent === 'ok' ? "So'rov yuborildi" : "So'rov allaqachon yuborilgan"}</b>To'lovni qiling, admin tekshirib AI'ni yoqadi.{phone && <> Savol bo'lsa: <a href={'tel:' + phone.replace(/[^\d+]/g, '')} className="num">{phone}</a></>}</span></div>
        : <>
          <div className="ap-months">{[1, 3, 6].map((n) => <button key={n} className={m === n ? 'on' : ''} onClick={() => setM(n)}><b className="num">{n} oy</b><small className="num">{money(AI_PRICE * n)}</small></button>)}</div>
          <button className="btn ok big wide" disabled={busy} onClick={send}><Icon name="send" size={18} />{busy ? 'Yuborilmoqda…' : "AI'ni yoqtirish"}</button>
          {sent?.startsWith('err:') && <div className="ap-err">{sent.slice(4)}</div>}
          <div className="ap-note">So'rov adminga boradi. To'lovdan keyin AI o'zi yoqiladi.</div>
        </>}
    </div>
  )
}
