import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { money } from '../lib/format'
import { useShop } from '../session'
import { api, errText } from '../lib/api'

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

type LMsg = { role: 'user' | 'model'; text: string; err?: boolean }
type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null }

// Haqiqiy rejim: savollar Gemini'ga do'kon ma'lumotlari bilan yuboriladi
function LivePanel({ onClose }: { onClose: () => void }) {
  const { user, shop, role } = useShop()
  const KEY = 'ombor-ai-chat-' + shop.id
  const [msgs, setMsgs] = useState<LMsg[]>(() => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]') } catch { return [] } })
  const [txt, setTxt] = useState('')
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState<number | null>(null)
  const [rec, setRec] = useState(false)
  const recRef = useRef<SR | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }
  const SRC = W.SpeechRecognition ?? W.webkitSpeechRecognition
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs.length, busy])
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-20))) } catch { /* */ } }, [msgs])
  useEffect(() => () => recRef.current?.stop(), [])
  const quick = role === 'owner'
    ? ['Bugun qancha foyda qildim?', 'Nima tugayapti, nima buyurtma qilay?', 'Qaysi tovar sotilmayapti?', "Shu oy o'tgan oydan yaxshimi?", 'Kim qancha qarz?']
    : ['Bugun qancha sotdik?', 'Nima tugayapti?', "Qaysi tovar ko'p sotilyapti?"]

  async function ask(q: string) {
    q = q.trim(); if (!q || busy) return
    const next: LMsg[] = [...msgs, { role: 'user', text: q }]
    setMsgs(next); setTxt(''); setBusy(true)
    try {
      const r = await api.aiChat(shop.id, next.filter((m) => !m.err).slice(-10).map(({ role, text }) => ({ role, text })))
      setMsgs((m) => [...m, { role: 'model', text: r.text }]); setLeft(r.left)
    } catch (e) { setMsgs((m) => [...m, { role: 'model', text: errText(e), err: true }]) }
    finally { setBusy(false) }
  }
  function mic() {
    if (!SRC) return
    if (rec) { recRef.current?.stop(); return }
    const r = new SRC(); r.lang = 'uz-UZ'; r.interimResults = true; r.continuous = false
    r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setTxt(t) }
    r.onend = () => setRec(false); r.onerror = () => setRec(false)
    recRef.current = r; setRec(true); r.start()
  }
  return (
    <aside className="ai-panel" role="dialog" aria-label="AI yordamchi">
      <div className="ai-h">
        <span className="ai-logo"><Icon name="spark" size={20} /></span>
        <div><b>Yordamchi</b><small>{left != null ? `Bugun yana ${left} ta savol berish mumkin` : "Do'koningiz ma'lumotlarini biladi"}</small></div>
        {msgs.length > 0 && <button className="ai-new sp" onClick={() => setMsgs([])}>Yangi suhbat</button>}
        <button className={'qb' + (msgs.length ? '' : ' sp')} style={{ border: 0, background: 'transparent', color: 'inherit' }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button>
      </div>
      <div className="ai-body">
        {!msgs.length && <>
          <div className="ai-hi"><b>Assalomu alaykum, {(user.name || '').split(' ')[0] || 'aka'}!</b><span>Do'kon haqida istalgan savolni oddiy so'z bilan yozing{SRC ? ' yoki mikrofonni bosib ayting' : ''}. Savdo, qoldiq va qarzlarni ko'rib javob beraman.</span></div>
          <div className="ai-tips-h">Masalan, shunday so'rang</div>
          {quick.slice(0, 4).map((q) => <button key={q} className="ai-tip q" onClick={() => ask(q)}><Icon name="spark" size={16} /><span>{q}</span><Icon name="chev" size={16} /></button>)}
        </>}
        {msgs.map((m, i) => m.role === 'user' ? <div className="ai-me" key={i}>{m.text}</div>
          : <div className="ai-bot" key={i}><span className="ai-av"><Icon name="spark" size={14} /></span><div className={'ai-msg' + (m.err ? ' err' : '')}>{m.err ? <p>{m.text}</p> : <Rich text={m.text} />}</div></div>)}
        {busy && <div className="ai-bot"><span className="ai-av"><Icon name="spark" size={14} /></span><div className="ai-msg ai-typing"><i /><i /><i /></div></div>}
        <div ref={end} />
      </div>
      {msgs.length > 0 && <div className="ai-quick">{quick.map((q) => <button key={q} disabled={busy} onClick={() => ask(q)}>{q}</button>)}</div>}
      <form className="ai-in" onSubmit={(e) => { e.preventDefault(); ask(txt) }}>
        {SRC && <button type="button" className={'ai-mic' + (rec ? ' on' : '')} aria-label={rec ? "To'xtatish" : 'Ovoz bilan aytish'} onClick={mic}><Icon name="mic" size={20} /></button>}
        <input className="fld" placeholder={rec ? 'Gapiring…' : 'Savolingizni yozing…'} value={txt} onChange={(e) => setTxt(e.target.value)} aria-label="Savol" maxLength={800} />
        <button className="ai-send" aria-label="Yuborish" disabled={!txt.trim() || busy}><Icon name="send" size={18} /></button>
      </form>
      <div className="ai-note">AI ba'zan xato qilishi mumkin. Muhim raqamlarni Foyda va Tarix bo'limida tekshiring.</div>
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
