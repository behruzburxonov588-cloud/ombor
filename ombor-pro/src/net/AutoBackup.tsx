import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { dateOf, money, qty, timeOf } from '../lib/format'
import { useShop } from '../session'
import type { BackupCheck, BackupRow } from './types'

/** Kuniga bir marta, ega saytga kirganda. Oxirgi 7 kunligi bazada turadi */
export function useAutoBackup() {
  const { branches, shop, role } = useShop(), ids = (branches.length ? branches : [{ shop, role }]).filter((b) => b.role === 'owner').map((b) => b.shop.id).join(',')
  useEffect(() => {
    if (!ids) return
    const day = new Date().toDateString(), t = setTimeout(async () => { for (const s of ids.split(',')) { const k = 'ombor-avto-nusxa-' + s; if (localStorage.getItem(k) === day) continue; try { await api.net.backupAuto(s); localStorage.setItem(k, day) } catch { /* keyingi kirishda yana urinadi */ } } }, 9000)
    return () => clearTimeout(t)
  }, [ids])
}

const NAME: Record<string, string> = { products: 'Tovarlar', contacts: 'Mijoz va yetkazib beruvchilar', sales: 'Cheklar', receipts: 'Kirimlar', debt_payments: "Qarz to'lovlari", expenses: 'Xarajatlar', shifts: 'Smenalar', stock: 'Jami qoldiq', balance: 'Jami qarz', total: 'Jami savdo' }
export function CheckTable({ l }: { l: BackupCheck[] }) {
  const v = (x: BackupCheck, n: number) => (x.t === 'balance' || x.t === 'total' ? money(n) : qty(n)), diff = l.filter((x) => !x.ok).length
  return <div className="bk-t"><p className={diff ? 'warn' : 'ok'}><Icon name={diff ? 'alert' : 'check'} size={18} />{diff ? `${diff} qatorda farq bor. Nusxadan keyin savdo qilingan bo'lsa, bu tabiiy.` : "Nusxa bazadagi ma'lumot bilan to'liq mos"}</p>
    <table className="tbl"><thead><tr><th>Ma'lumot</th><th>Hozir bazada</th><th>Nusxada</th></tr></thead><tbody>{l.map((x) => <tr key={x.t} className={x.ok ? '' : 'df'}><td>{NAME[x.t] ?? x.t}</td><td className="num">{v(x, x.baza)}</td><td className="num">{v(x, x.nusxa)}</td></tr>)}</tbody></table></div>
}

export function AutoList({ onPick }: { onPick: (name: string, d: Record<string, unknown>) => void }) {
  const { shop } = useShop(), toast = useToast(), [l, setL] = useState<BackupRow[] | null>(null), [busy, setBusy] = useState(''), [chk, setChk] = useState<{ day: string; l: BackupCheck[] } | null>(null)
  const load = () => api.net.backups(shop.id).then(setL).catch((e) => { setL([]); toast(errText(e), 'err') })
  useEffect(() => { setL(null); setChk(null); void load() }, [shop.id])
  const run = async (k: string, f: () => Promise<void>) => { setBusy(k); try { await f() } catch (e) { toast(errText(e), 'err') } finally { setBusy('') } }
  const take = () => run('new', async () => { const y = await api.net.backupAuto(shop.id); await load(); toast(y ? 'Bugungi nusxa olindi' : 'Bugungi nusxa allaqachon olingan') })
  const check = (day: string) => run(day, async () => { const d = await api.net.backupGet(shop.id, day); setChk({ day, l: await api.net.backupCheck(shop.id, d) }) })
  const pick = (day: string) => run(day, async () => onPick(day, await api.net.backupGet(shop.id, day)))
  const today = l?.[0] && dateOf(l[0].at) === dateOf(new Date().toISOString())
  return <section className="card pad bk">
    <div className="bk-r"><div><h2>Avtomatik nusxalar</h2><p>Har kuni saytga kirganingizda o'zi olinadi, oxirgi 7 kunligi saqlanadi.</p></div>{l && !today && <button className="btn sec" disabled={!!busy} onClick={() => void take()}><Icon name="plus" size={18} />Hozir olish</button>}</div>
    {!l ? <div className="skel" style={{ height: 90 }} /> : !l.length ? <p className="muted">Hali avtomatik nusxa yo'q. «Hozir olish»ni bosing.</p> : <div className="bk-l">{l.map((x) => <div key={x.day}><div className="bk-i"><span><b className="num">{dateOf(x.at)} {timeOf(x.at)}</b><small className="num">{x.info.products ?? 0} ta tovar, {x.info.sales ?? 0} ta chek, {Math.max(1, Math.round(x.size / 1024))} KB</small></span><button className="btn soft" disabled={!!busy} onClick={() => void check(x.day)}>{busy === x.day ? '…' : 'Tekshirish'}</button><button className="btn soft" disabled={!!busy} onClick={() => void pick(x.day)}>Tiklash</button></div>{chk?.day === x.day && <CheckTable l={chk.l} />}</div>)}</div>}
  </section>
}
