import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { errText, lost } from './err'
import { Sheet } from './bits'
import { useStore } from './ctx'

/** Shaxsiy havola bilan kelgan mijoz: kalit manzil qatoridan darrov olinadi va hisob o'zi ochiladi */
export function KeyIn() {
  const s = useStore(), loc = useLocation(), go = useNavigate(), [ask, setAsk] = useState<string | null>(null), [busy, setBusy] = useState(false), last = useRef('')
  const enter = async (k: string, sure?: boolean) => {
    if (busy) return; setBusy(true)
    try {
      const r = await s.api.useKey(k, sure); if (r === 'other') { setAsk(k); return }
      const m = await s.api.me(s.slug); s.setMe(m); setAsk(null); if (m.me) { s.loadOrders().catch(() => {}); if (s.needLogin) void s.reload() }
      s.say(m.me ? `Xush kelibsiz, ${m.me.first_name}` : 'Hisobingiz ochildi')
    } catch (e) { if (lost(e)) s.say('Hisobingiz ochilmadi', { bad: true, act: { label: 'Qayta urinish', quiet: true, run: () => { void enter(last.current, sure) } } }); else { setAsk(null); s.say(errText(e), { bad: true }) } } finally { setBusy(false) }
  }
  useEffect(() => { const k = /^#hisob=(.+)$/.exec(loc.hash)?.[1]; if (!k) return; last.current = k; go(loc.pathname + loc.search, { replace: true }); void enter(k) }, [loc.hash])
  return ask && <Sheet title="Boshqa hisobga o'tasizmi?" onClose={() => setAsk(null)} foot={<><button className="btn ghost wide" onClick={() => setAsk(null)}>Yo'q, qolaman</button><button className="btn wide" disabled={busy} onClick={() => enter(ask, true)}>Ha, o'taman</button></>}><p className="lead">Bu telefonda boshqa hisob ochiq{s.me?.me ? `: ${s.me.me.first_name}` : ''}. O'tsangiz, uning yozishmalari va buyurtmalari bu yerda ko'rinmaydi. Kerak bo'lsa, avval uning havolasini olib qo'ying.</p></Sheet>
}
