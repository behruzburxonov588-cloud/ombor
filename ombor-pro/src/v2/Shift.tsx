import { useCallback, useEffect, useState } from 'react'
import { SaleHeader } from '../components/SaleTabs'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import type { CashMove, Shift as ShiftT, Shop } from '../lib/types'
import { dateOf, money, parseMoney, timeOf } from '../lib/format'
import { useShop } from '../session'
import { printReceipt } from '../lib/print'

const NOTES = [200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000]
const dm = (iso: string) => dateOf(iso).slice(0, 5)
const sign = (n: number) => (n < 0 ? '−' : '+') + money(Math.abs(n))
const lasted = (from: string, to: number) => { const m = Math.max(0, Math.floor((to - Date.parse(from)) / 60000)); return `${Math.floor(m / 60)} soat ${m % 60} daqiqa` }

// Kassada bo'lishi kerak bo'lgan pul nimalardan yig'ilgani
const rowsOf = (h: ShiftT): [string, number][] => {
  const s = h.stats
  return ([['Smena boshida kassada', h.start_cash], ['Naqd savdo', s.cash], ["Mijozlar qarzini berdi", s.debt_in], ["Kassaga qo'yildi", s.put],
    [`Qaytarilgan chek (${s.back_n} ta)`, -s.back], ['Kassadan olingan xarajat', -s.out], ["Ta'minotchiga to'landi", -s.debt_out], ['Kassadan olindi', -s.took]] as [string, number][])
    .filter(([, v], i) => i < 2 || v !== 0)
}

function printZ(h: ShiftT, shop: Shop) {
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  const r = (a: string, b: string, c = '') => `<div class="r ${c}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`
  const s = h.stats, d = (h.counted ?? 0) - (h.expected ?? 0)
  printReceipt([`<div class="rc-head"><div class="rc-shop">${esc(shop.name)}</div><div>Z-HISOBOT</div></div>`,
    '<div class="rc-meta">', r('Ochildi', `${dateOf(h.opened_at)} ${timeOf(h.opened_at)}`), r('Ochdi', h.opened_name ?? ''), h.closed_at ? r('Yopildi', `${dateOf(h.closed_at)} ${timeOf(h.closed_at)}`) + r('Yopdi', h.closed_name ?? '') : '', '</div>',
    '<div class="rc-items">', r('Cheklar', s.checks + ' ta'), r('Naqd', money(s.cash)), r('Karta', money(s.card)), r('Qarzga', money(s.debt)), s.off ? r('Chegirma berildi', money(s.off)) : '', '</div>',
    `<div class="rc-total"><span>SAVDO</span><span>${money(s.cash + s.card + s.debt)} so'm</span></div>`,
    '<div class="rc-items">', ...rowsOf(h).map(([a, v], i) => r(a, i ? sign(v) : money(v))), '</div>',
    r("Bo'lishi kerak", money(h.expected ?? s.expected), 'b'), h.counted != null ? r('Sanaldi', money(h.counted), 'b') + r(d === 0 ? "Farq yo'q" : d < 0 ? 'Kamomad' : 'Ortiqcha', d === 0 ? '0' : sign(d), 'b') : '',
    h.note ? r('Izoh', h.note) : '', '<div class="rc-by">Ombor Pro</div>'].join(''), 'Z-hisobot')
}

// Smena: kun boshida kassadagi pul, kun oxirida sanab yopish
export function Shift() {
  const { shop } = useShop()
  const toast = useToast()
  const [cur, setCur] = useState<ShiftT | null | undefined>(undefined)
  const [moves, setMoves] = useState<CashMove[]>([])
  const [past, setPast] = useState<ShiftT[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState(false)
  const [start, setStart] = useState('')
  const [mv, setMv] = useState<{ dir: 1 | -1; sum: string; note: string } | null>(null)
  const [cnt, setCnt] = useState<Record<number, number>>({})
  const [byTotal, setByTotal] = useState(false)
  const [totTxt, setTotTxt] = useState('')
  const [note, setNote] = useState('')
  const [open, setOpen] = useState<ShiftT | null>(null)
  const [tick, setTick] = useState(() => Date.now())

  const load = useCallback(() => {
    api.shiftCurrent(shop.id).then((h) => { setErr(''); setCur(h); setTick(Date.now()); if (h) api.shiftMoves(h.id).then(setMoves).catch(() => {}); else setMoves([]) }).catch((e) => setErr(errText(e)))
    api.shiftList(shop.id).then(setPast).catch(() => {})
  }, [shop.id])
  useEffect(() => {
    load()
    const t = setInterval(load, 30000); window.addEventListener('ombor-sold', load)
    return () => { clearInterval(t); window.removeEventListener('ombor-sold', load) }
  }, [load])

  async function run(f: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try { await f(); toast(ok); load(); return true } catch (e) { toast(errText(e), 'err'); return false } finally { setBusy(false) }
  }

  const s = cur?.stats
  const counted = byTotal ? parseMoney(totTxt) : NOTES.reduce((a, n) => a + n * (cnt[n] || 0), 0)
  const touched = byTotal ? totTxt.trim() !== '' : NOTES.some((n) => cnt[n] != null)
  const diff = counted - (s?.expected ?? 0)

  const why = touched && diff !== 0 && !note.trim()
  async function close() {
    if (why) return toast("Kassada farq bor. Sababini izohga yozing", 'err')
    setBusy(true)
    try {
      const h = await api.shiftClose(shop.id, counted, note.trim() || null)
      toast('Smena yopildi'); setClosing(false); setCnt({}); setTotTxt(''); setNote(''); setCur(null); setOpen(h); load()
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function move() {
    if (!mv) return
    const n = parseMoney(mv.sum); if (!n) return toast('Summani kiriting', 'err')
    if (await run(() => api.shiftMove(shop.id, mv.dir * n, mv.note.trim() || null), mv.dir > 0 ? "Kassaga qo'yildi" : 'Kassadan olindi')) setMv(null)
  }

  return (
    <>
      <SaleHeader />
      {err && <div className="banner err">{err}</div>}
      {cur === undefined ? !err && <div className="muted">Yuklanmoqda…</div> : cur === null ? (
        <section className="sh-live">
          <div className="shl-l"><Icon name="lock" size={24} /><div><small>Smena yopiq</small><b>Yangi smenani oching</b></div></div>
          <form className="row" style={{ alignItems: 'flex-end', flex: '1 1 320px' }} onSubmit={(e) => { e.preventDefault(); void run(() => api.shiftOpen(shop.id, parseMoney(start)), 'Smena ochildi').then((ok) => ok && setStart('')) }}>
            <label className="lb" style={{ flex: '1 1 180px' }}>Hozir kassada qancha naqd bor<input className="fld num" inputMode="numeric" placeholder="0" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <button className="btn big" disabled={busy}><Icon name="check" size={20} />Smenani ochish</button>
          </form>
        </section>
      ) : (
        <section className="sh-live">
          <div className="shl-l">
            <span className="shl-dot" aria-hidden />
            <div><small>Smena ochiq · {dm(cur.opened_at)} {timeOf(cur.opened_at)} dan beri ({lasted(cur.opened_at, tick)})</small><b>{cur.opened_name || 'Kassir'}</b></div>
          </div>
          <div className="shl-n num"><small>Savdo</small><b>{money(s!.cash + s!.card + s!.debt)}</b><span>{s!.checks} ta chek</span></div>
          {!closing && <button className="btn big" onClick={() => { setClosing(true); load() }}><Icon name="lock" size={20} />Smenani yopish</button>}
        </section>
      )}

      <div className="cols">
        <div className="col-main">
          {cur && s ? <>
            <div className="shf-grid">
              <div className="shf c"><Icon name="cash" /><small>Naqd</small><b className="num">{money(s.cash)}</b></div>
              <div className="shf k"><Icon name="card" /><small>Karta</small><b className="num">{money(s.card)}</b></div>
              <div className="shf d"><Icon name="book" /><small>Qarzga</small><b className="num">{money(s.debt)}</b></div>
              <div className="shf g"><Icon name="tag" /><small>Chegirma berildi</small><b className="num">{money(s.off)}</b></div>
            </div>

            <section className="card pad cash-calc">
              <h2>Kassada qancha bo'lishi kerak</h2>
              <div className="cc-rows num">
                {rowsOf(cur).map(([l, v], i) => <span key={l}><em>{l}</em><b className={i === 0 ? '' : v < 0 ? 'm' : 'p'}>{i === 0 ? money(v) : sign(v)}</b></span>)}
                <span className="tot"><em>Bo'lishi kerak</em><b>{money(s.expected)} so'm</b></span>
              </div>
              {!mv ? <div className="row">
                <button className="btn sec" onClick={() => setMv({ dir: -1, sum: '', note: '' })}><Icon name="minus" size={18} />Kassadan olish</button>
                <button className="btn sec" onClick={() => setMv({ dir: 1, sum: '', note: '' })}><Icon name="plus" size={18} />Kassaga qo'yish</button>
              </div> : <form className="row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); void move() }}>
                <label className="lb" style={{ flex: '1 1 130px' }}>{mv.dir < 0 ? 'Qancha olindi' : "Qancha qo'yildi"}<input className="fld num" inputMode="numeric" autoFocus value={mv.sum} onChange={(e) => setMv({ ...mv, sum: e.target.value })} placeholder="0" /></label>
                <label className="lb" style={{ flex: '2 1 180px' }}>Izoh<input className="fld" value={mv.note} onChange={(e) => setMv({ ...mv, note: e.target.value })} placeholder={mv.dir < 0 ? 'Masalan: egaga berildi' : 'Masalan: mayda pul'} /></label>
                <button className="btn" disabled={busy}>Yozish</button><button type="button" className="btn ghost" onClick={() => setMv(null)}>Bekor</button>
              </form>}
              {moves.length > 0 && <div className="cc-rows num">{moves.map((m) => <span key={m.id}><em>{timeOf(m.created_at)} · {m.note || (m.amount < 0 ? 'Kassadan olindi' : "Kassaga qo'yildi")}</em><b className={m.amount < 0 ? 'm' : 'p'}>{sign(m.amount)}</b></span>)}</div>}
              <div className="muted" style={{ fontSize: 13 }}>Xarajatni Foyda bo'limida yozing, u bu yerda o'zi ayiriladi. Muddatli savdo qaytarilib, mijozga pul berilsa, uni "Kassadan olish" bilan yozing.</div>
            </section>
          </> : cur === null && <section className="card pad"><h2>Smena nima uchun kerak</h2><p className="muted" style={{ marginTop: 8, lineHeight: 1.6 }}>Kun boshida kassadagi pulni yozib ochasiz. Kun davomida savdo, xarajat va qarz to'lovlari o'zi hisoblanadi. Kechqurun pulni sanaysiz, kamomad yoki ortiqcha darhol ko'rinadi. Smena ochilmasa ham sotish mumkin, lekin kassa hisobi yuritilmaydi.</p></section>}

          {cur && s && closing && <section className="card pad count-box">
            <div className="head" style={{ gap: 10 }}>
              <div><h2>Kassadagi pulni sanang</h2><div className="sub">Har bir kupyuradan nechta borligini yozing</div></div>
              <div className="tabs sp"><button className={!byTotal ? 'on' : ''} onClick={() => setByTotal(false)}>Kupyuralab</button><button className={byTotal ? 'on' : ''} onClick={() => setByTotal(true)}>Umumiy summa</button></div>
            </div>
            {!byTotal ? <div className="notes">
              {NOTES.map((n) => (
                <div className="note" key={n}>
                  <span className={'nt-face n' + n}>{money(n / 1000)}<small>ming</small></span>
                  <span className="nt-q">
                    <button className="qb" aria-label="Kamaytirish" onClick={() => setCnt({ ...cnt, [n]: Math.max(0, (cnt[n] || 0) - 1) })}><Icon name="minus" size={16} /></button>
                    <input className="num" inputMode="numeric" value={cnt[n] || ''} placeholder="0" aria-label={`${money(n)} so'mlik nechta`} onChange={(e) => setCnt({ ...cnt, [n]: parseMoney(e.target.value) })} />
                    <button className="qb" aria-label="Ko'paytirish" onClick={() => setCnt({ ...cnt, [n]: (cnt[n] || 0) + 1 })}><Icon name="plus" size={16} /></button>
                  </span>
                  <b className="num nt-s">{money(n * (cnt[n] || 0))}</b>
                </div>
              ))}
            </div> : <label className="lb">Kassadagi jami naqd pul<input className="fld num" style={{ fontSize: 22, minHeight: 58 }} inputMode="numeric" value={totTxt} onChange={(e) => setTotTxt(e.target.value)} placeholder="0" /></label>}
            <div className={'cnt-res num ' + (!touched ? '' : diff === 0 ? 'ok' : diff < 0 ? 'bad' : 'over')}>
              <span><small>Sanaldi</small><b>{money(counted)}</b></span>
              <span><small>Bo'lishi kerak</small><b>{money(s.expected)}</b></span>
              {touched && <span className="d"><small>{diff === 0 ? "Farq yo'q" : diff < 0 ? 'Kamomad' : 'Ortiqcha'}</small><b>{diff === 0 ? <><Icon name="check" size={22} />To'g'ri</> : sign(diff)}</b></span>}
            </div>
            <label className="lb">{!touched || diff === 0 ? 'Izoh (ixtiyoriy)' : diff < 0 ? 'Kamomad sababi' : 'Ortiqcha pul sababi'}<input className="fld" required={touched && diff !== 0} aria-invalid={why} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: mijozga qaytim ko'p berildi" /></label>
            <div className="row">
              <button className="btn ok big" style={{ flex: 1 }} disabled={busy || (!touched && s.expected !== 0)} onClick={close}><Icon name="lock" size={20} />{busy ? 'Yopilmoqda…' : 'Smenani yopish'}</button>
              <button className="btn sec big" onClick={() => setClosing(false)}>Bekor</button>
            </div>
          </section>}
        </div>

        <aside className="col-side">
          <section className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Oldingi smenalar</h2></div>
            {!past.length ? <div className="empty" style={{ padding: 24 }}>Hali yopilgan smena yo'q</div> : past.map((x) => {
              const d = (x.counted ?? 0) - (x.expected ?? 0)
              return (
                <button className="sh-row" key={x.id} onClick={() => setOpen(x)} style={{ width: '100%', background: 'none', border: 0, borderTop: '1px solid var(--line-soft)', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
                  <div className="shr-d num"><b>{dm(x.opened_at)}</b><small>{timeOf(x.opened_at)}–{x.closed_at ? timeOf(x.closed_at) : ''}</small></div>
                  <div style={{ flex: 1, minWidth: 0 }}><b>{x.closed_name || x.opened_name}</b><div className="muted num" style={{ fontSize: 13 }}>{money(x.stats.cash + x.stats.card + x.stats.debt)} so'm · {x.stats.checks} chek</div></div>
                  <span className={'tag num ' + (d === 0 ? 'ok' : d < 0 ? 'bad' : 'warn')}>{d === 0 ? "To'g'ri" : sign(d)}</span>
                </button>
              )
            })}
          </section>
        </aside>
      </div>

      {open && <div className="modal-wrap" onClick={() => setOpen(null)}>
        <div className="modal" role="dialog" aria-label="Smena hisoboti" onClick={(e) => e.stopPropagation()}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap' }}><h2>Smena hisoboti</h2><button className="qb" aria-label="Yopish" onClick={() => setOpen(null)}><Icon name="x" size={16} /></button></div>
          <div className="muted num">{dateOf(open.opened_at)} {timeOf(open.opened_at)} – {open.closed_at ? timeOf(open.closed_at) : ''} · {open.closed_name}</div>
          <div className="cash-calc"><div className="cc-rows num">
            <span><em>Savdo ({open.stats.checks} chek)</em><b>{money(open.stats.cash + open.stats.card + open.stats.debt)}</b></span>
            <span><em>Karta</em><b>{money(open.stats.card)}</b></span><span><em>Qarzga</em><b>{money(open.stats.debt)}</b></span>
            {rowsOf(open).map(([l, v], i) => <span key={l}><em>{l}</em><b className={i === 0 ? '' : v < 0 ? 'm' : 'p'}>{i === 0 ? money(v) : sign(v)}</b></span>)}
            <span><em>Bo'lishi kerak</em><b>{money(open.expected ?? 0)}</b></span><span><em>Sanaldi</em><b>{money(open.counted ?? 0)}</b></span>
            <span className="tot"><em>Farq</em><b className={(open.counted ?? 0) < (open.expected ?? 0) ? 'm' : 'p'}>{open.counted === open.expected ? "Yo'q" : sign((open.counted ?? 0) - (open.expected ?? 0))}</b></span>
          </div></div>
          {open.note && <div className="banner">Izoh: {open.note}</div>}
          <button className="btn wide" onClick={() => printZ(open, shop)}><Icon name="printer" />Z-hisobotni chiqarish</button>
        </div>
      </div>}
    </>
  )
}
