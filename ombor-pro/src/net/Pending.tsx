import { useEffect, useState } from 'react'
import { ask } from '../components/Ask'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { api } from '../lib/api'
import { dateOf, money, qty, timeOf } from '../lib/format'
import { dropSale, sendWaiting, useWaiting } from '../lib/offline'
import { PAY_NAME } from '../lib/pay'
import { useShop } from '../session'

/** Internet holati va yuborilishini kutayotgan savdolar */
export function Pending({ onSent }: { onSent: () => void }) {
  const { shop, user, role } = useShop(), l = useWaiting(shop.id, user.id), toast = useToast(), [net, setNet] = useState(navigator.onLine), [open, setOpen] = useState(false), [busy, setBusy] = useState(false)
  const bad = l.filter((x) => x.err).length, wait = l.length - bad
  const go = async (id?: string) => {
    setBusy(true); const r = await sendWaiting(user.id, id); setBusy(false)
    if (r.ok) { toast(`Internetsiz qilingan ${r.ok} ta savdo bazaga yozildi`); onSent(); dispatchEvent(new Event('ombor-sold')) }
    if (r.bad) toast(`${r.bad} ta savdo yozilmadi, sababini ko'ring`, 'err')
  }
  useEffect(() => { const f = () => { setNet(navigator.onLine); if (navigator.onLine) void go() }; addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }, [user.id])
  useEffect(() => { if (!wait) return; void go(); const t = setInterval(() => void go(), 20000); return () => clearInterval(t) }, [wait > 0, user.id])
  useEffect(() => { if (open && !l.length) setOpen(false) }, [l.length, open])
  const off = !net && api.mode !== 'demo'
  if (!off && !l.length) return null
  return <>
    <button className={'pn-b' + (bad ? ' bad' : '')} disabled={!l.length} onClick={() => setOpen(true)}><Icon name={bad ? 'alert' : off ? 'alert' : 'clock'} size={20} />
      <span><b>{bad ? `${bad} ta savdo bazaga yozilmadi` : off ? "Internet yo'q, sotishda davom eting" : `${wait} ta savdo yuborilmoqda`}</b><small>{bad ? "Bosib, sababini ko'ring" : off ? `Naqd va karta savdosi shu yerda saqlanadi${wait ? `, ${wait} tasi navbatda` : ''}` : 'Internetsiz qilingan savdolar'}</small></span>{!!l.length && <Icon name="chev" size={18} />}</button>
    {open && <Sheet title="Navbatdagi savdolar" sub="Internet kelganda o'zi yuboriladi. Brauzer xotirasini tozalamang" onClose={() => setOpen(false)}>
      <div className="pn-l">{l.map((x) => <article key={x.id} className={x.err ? 'bad' : ''}><header><b className="num">{money(x.total)} so'm</b><small className="num">{dateOf(x.at)} {timeOf(x.at)}, {PAY_NAME[x.method].toLowerCase()}</small></header>
        <p>{x.lines.map((i) => `${i.product.name} ${qty(i.qty, i.product.unit)}`).join(', ')}</p>
        {x.err && <><p className="pn-e">{x.err}</p><small className="muted">Pul olingan, lekin qoldiq yetmagan bo'lishi mumkin. Tovar sonini to'g'rilab, qayta yuboring.</small>
          <div className="row"><button className="btn" disabled={busy} onClick={() => void go(x.id)}>Qayta yuborish</button>{role === 'owner' && <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={async () => { if (await ask({ title: "Bu savdo o'chirilsinmi?", text: `${money(x.total)} so'mlik savdo hisobotga kirmaydi va qoldiq kamaymaydi.`, ok: "O'chirish", danger: true })) { dropSale(x.id) } }}>O'chirish</button>}</div></>}
      </article>)}</div>
      {wait > 0 && <button className="btn sec wide" disabled={busy || off} onClick={() => void go()}>{busy ? 'Yuborilmoqda…' : 'Hozir yuborish'}</button>}
    </Sheet>}
  </>
}
