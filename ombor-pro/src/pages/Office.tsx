import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { ActivityRow, Expense } from '../lib/types'
import { dateOf, formatPhone, initials, money, parseMoney, timeOf } from '../lib/format'
import { EXP_CATS } from '../lib/ai'
import { v2On, versionOf } from '../lib/plan'
import { downloadXlsx } from '../lib/xlsx'
import { AGENT_FILE } from '../lib/agent'
import { useSession, useShop } from '../session'
import { PageHead } from '../components/PageHead'
import { usePeriod } from '../components/PeriodBar'
import { LogoutConfirm } from '../components/AccountMenu'
import { Picker } from '../components/Picker'
import { Icon } from '../components/Icon'
import { ask } from '../components/Ask'
import { Stat } from '../components/Stat'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'
import { AutoList, CheckTable } from '../net/AutoBackup'
import { Support } from '../net/Support'
import type { BackupCheck } from '../net/types'

const OwnerOnly = ({ title }: { title: string }) => <><PageHead title={title} back="/menyu" /><div className="card"><Empty icon="lock" title="Bu bo'limni faqat do'kon egasi ko'radi" /></div></>

export function Expenses() {
  const { shop, role, can } = useShop(), see = can('profit'), toast = useToast(), p = usePeriod('month'), v2 = v2On(shop)
  const [list, setList] = useState<Expense[] | null>(null), [f, setF] = useState({ amount: '', cat: EXP_CATS[0], note: '', cash: true }), [busy, setBusy] = useState(false), [tick, setTick] = useState(0)
  useEffect(() => { if (!see) return; let on = true; api.expenses(shop.id, p.from, p.to).then((l) => on && setList(l)).catch((e) => { if (on) { setList([]); toast(errText(e), 'err') } }); return () => { on = false } }, [shop.id, see, p.from, p.to, tick, toast])
  if (!see) return <OwnerOnly title="Xarajatlar" />
  async function add(e: React.FormEvent) {
    e.preventDefault()
    const n = parseMoney(f.amount); if (busy) return
    if (!n) return toast('Summani yozing', 'err')
    setBusy(true)
    try { await api.addExpense(shop.id, n, f.cat, f.note.trim() || null, f.cash); toast('Xarajat yozildi'); setF({ ...f, amount: '', note: '' }); setTick((t) => t + 1) } catch (x) { toast(errText(x), 'err') } finally { setBusy(false) }
  }
  async function del(x: Expense) { if (!await ask({ title: "Xarajat o'chirilsinmi?", text: `${x.category}, ${money(x.amount)} so'm. O'chirilgani faoliyat tarixida qoladi.`, ok: "O'chirish", danger: true })) return; try { await api.deleteExpense(shop.id, x.id); setTick((t) => t + 1) } catch (e) { toast(errText(e), 'err') } }
  const l = list ?? [], sum = l.reduce((a, x) => a + x.amount, 0), by = Object.entries(l.reduce<Record<string, number>>((a, x) => ({ ...a, [x.category]: (a[x.category] ?? 0) + x.amount }), {})).sort((a, b) => b[1] - a[1])
  return (
    <>
      <PageHead title="Xarajatlar" sub="Ijara, ish haqi, svet va boshqa to'lovlar" back="/menyu"><button className="btn sec" disabled={!l.length} onClick={() => downloadXlsx(`xarajatlar-${p.a}-${p.b}.xlsx`, [['Sana', 'Turi', 'Izoh', 'Summa'], ...l.map((x) => [`${dateOf(x.created_at)} ${timeOf(x.created_at)}`, x.category, x.note ?? '', x.amount])])}><Icon name="download" size={18} />Excel</button></PageHead>
      <form onSubmit={add} className="card pad ex-f">
        <label className="lb">Summa, so'm<input className="fld num" inputMode="numeric" value={f.amount} placeholder="0" onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '' })} /></label>
        <div className="lb">Nima uchun<Picker value={f.cat} title="Xarajat turi" onChange={(cat) => setF({ ...f, cat })} options={EXP_CATS.map((c) => ({ value: c, label: c }))} /></div>
        <label className="lb ex-n">Izoh<input className="fld" value={f.note} placeholder="Shart emas" onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <button className="btn" disabled={busy}><Icon name="plus" size={18} />Yozish</button>
        {v2 && <label className="sw-row ex-c"><span className="sw"><input type="checkbox" checked={f.cash} onChange={(e) => setF({ ...f, cash: e.target.checked })} /><i /></span><span><b>Kassadagi naqd puldan</b></span></label>}
      </form>
      {p.bar}
      <div className="stats"><Stat icon="wallet" tone="gold" label="Jami xarajat" value={money(sum)} sub={p.text} />{by.slice(0, 3).map(([c, v]) => <Stat key={c} icon="tag" label={c} value={money(v)} sub={`${Math.round(v / sum * 100)}%`} />)}</div>
      <section className="card">{!list ? <div className="skel" style={{ height: 120, margin: 16 }} /> : !l.length ? <Empty icon="wallet" title="Bu davrda xarajat yo'q" /> : l.map((x) => <div className="hm-r" key={x.id}><span className="hm-n"><b>{x.category}</b><small className="num">{dateOf(x.created_at)} {timeOf(x.created_at)}{x.note ? `, ${x.note}` : ''}{v2 && x.from_cash === false ? ', kassadan emas' : ''}</small></span><b className="num">−{money(x.amount)}</b>{role === 'owner' && <button className="qb" aria-label="O'chirish" onClick={() => del(x)}><Icon name="trash" size={16} /></button>}</div>)}</section>
    </>
  )
}

const KINDS: [string, string, string][] = [['', 'Hammasi', 'clock'], ['sotuv', 'Savdo', 'cart'], ['qaytarish', 'Qaytarish', 'undo'], ['qarz', 'Qarz', 'handcoin'], ['kirim', 'Kirim', 'in'], ['ombor', 'Ombor', 'box'], ['tovar', 'Tovar', 'box'], ['narx', 'Narx', 'tag'], ['xarajat', 'Xarajat', 'wallet'], ['smena', 'Smena', 'register'], ['otkazma', "O'tkazma", 'truck'], ['filial', 'Filial', 'split'], ['xodim', 'Xodim', 'user'], ['mijoz', 'Mijoz', 'users'], ['zaxira', 'Zaxira', 'download']]
export function Activity() {
  const { shop, role, all, branches } = useShop(), toast = useToast(), many = all && branches.length > 1
  const [list, setList] = useState<(ActivityRow & { at?: string })[] | null>(null), [more, setMore] = useState(true), [busy, setBusy] = useState(false), [k, setK] = useState('')
  async function load(before?: string) {
    setBusy(true)
    try { // Hamma filial: har biridan 100 tadan olinadi va vaqt bo'yicha birlashtiriladi
      const bs = many ? branches.filter((b) => b.role === 'owner') : [], ls = many ? await Promise.all(bs.map(async (b) => (await api.activity(b.shop.id, before)).map((x) => ({ ...x, at: b.shop.name })))) : [await api.activity(shop.id, before)]
      // Biror filialda yana yozuv qolgan bo'lsa, undan eskisini hozircha ko'rsatmaymiz: tartib buzilmasin
      const cut = ls.filter((l) => l.length >= 100).map((l) => l[l.length - 1].created_at).sort().at(-1) ?? '', r = ls.flat().filter((x) => x.created_at >= cut).sort((a, b) => b.created_at.localeCompare(a.created_at))
      setList((l) => before ? [...(l ?? []), ...r] : r); setMore(!!cut) } catch (e) { setList((l) => l ?? []); toast(errText(e), 'err') } finally { setBusy(false) }
  }
  useEffect(() => { if (role === 'owner') void load() }, [shop.id, role, many])
  if (role !== 'owner') return <OwnerOnly title="Kim nima qildi" />
  const l = (list ?? []).filter((x) => !k || x.kind === k); let day = ''
  return (
    <>
      <PageHead title="Kim nima qildi" sub="Hamma ish yozib boriladi. Bu yozuvlarni hech kim o'chira olmaydi" back="/menyu" />
      <div className="seg-chips">{KINDS.map(([v, t]) => <button key={v} className={'chip' + (k === v ? ' on' : '')} aria-pressed={k === v} onClick={() => setK(v)}>{t}</button>)}</div>
      <section className="card">{!list ? <div className="skel" style={{ height: 200, margin: 16 }} /> : !l.length ? <Empty icon="clock" title="Yozuv yo'q" /> : l.map((x) => { const d = dateOf(x.created_at), h = d !== day; day = d; return <div key={x.id}>{h && <div className="ac-d num">{d}</div>}<div className="hm-r"><span className="ac-i"><Icon name={KINDS.find((y) => y[0] === x.kind)?.[2] ?? 'clock'} size={18} /></span><span className="hm-n"><b>{x.text}</b><small className="num">{timeOf(x.created_at)}{x.who ? `, ${x.who}` : ''}{x.at ? `, ${x.at}` : ''}</small></span>{x.amount != null && x.amount !== 0 && <b className="num">{x.amount < 0 ? '−' : ''}{money(Math.abs(x.amount))}</b>}</div></div> })}</section>
      {!!list?.length && more && <button className="btn sec" disabled={busy} onClick={() => void load(list[list.length - 1].created_at)}>{busy ? 'Yuklanmoqda…' : 'Eskiroqlarini ko\'rsatish'}</button>}
    </>
  )
}

export function Backup() {
  const { shop, role } = useShop(), toast = useToast(), KEY = 'ombor-zaxira-' + shop.id
  const [last, setLast] = useState(() => localStorage.getItem(KEY)), [busy, setBusy] = useState(false), { reload } = useSession()
  const [file, setFile] = useState<{ name: string; d: Record<string, unknown> } | null>(null), n = (k: string) => (Array.isArray(file?.d[k]) ? (file.d[k] as unknown[]).length : 0), [chk, setChk] = useState<{ l: BackupCheck[]; done?: boolean } | null>(null)
  const day = new Date().toISOString().slice(0, 10)
  async function json(): Promise<boolean> {
    setBusy(true)
    try {
      const d = await api.backup(shop.id), t = new Date().toISOString()
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ dastur: 'Ombor Pro', sana: t, ...d })], { type: 'application/json' })); a.download = `ombor-pro-zaxira-${day}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      localStorage.setItem(KEY, t); setLast(t); toast('Nusxa yuklab olindi'); return true
    } catch (e) { toast(errText(e), 'err'); return false } finally { setBusy(false) }
  }
  async function pickFile(f?: File) {
    if (!f) return
    try {
      const d = JSON.parse(await f.text()) as Record<string, unknown>
      if (!d || d.dastur !== 'Ombor Pro' || !Array.isArray(d.products) || !Array.isArray(d.sales) || !Array.isArray(d.contacts)) throw new Error()
      if ((d.manba === 'demo') !== (api.mode === 'demo')) return toast(api.mode === 'demo' ? "Bu nusxa bazaga ulangan saytdan olingan, namuna rejimida tiklanmaydi" : "Bu nusxa namuna rejimida olingan, haqiqiy do'konga tiklanmaydi", 'err')
      setFile({ name: f.name, d })
    } catch { toast("Bu Ombor Pro zaxira fayli emas yoki fayl buzilgan", 'err') }
  }
  async function restore() {
    if (!file || !await ask({ title: "Do'kon shu nusxaga qaytarilsinmi?", text: "Tovar, savdo, qarz va xarajatlar fayldagi holatga qaytadi. Nusxadan keyin yozilganlari o'rnidan ketadi. Avval hozirgi holat alohida faylga yuklab olinadi, xato bo'lsa o'sha fayl bilan ortga qaytasiz.", ok: 'Tiklash', danger: true })) return
    if (!await json()) return toast('Hozirgi holatdan nusxa olib bo\'lmadi, shuning uchun tiklash boshlanmadi', 'err')
    setBusy(true)
    try { const r = await api.restore(shop.id, file.d), l = await api.net.backupCheck(shop.id, file.d).catch(() => null); setFile(null); setChk(l && { l, done: true }); await reload(); toast(`Tiklandi: ${r.products ?? 0} ta tovar, ${r.sales ?? 0} ta chek`) } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function excel() {
    setBusy(true)
    try {
      const [ps, cs, ss] = await Promise.all([api.products(shop.id), api.contacts(shop.id, 'customer'), api.contacts(shop.id, 'supplier')])
      downloadXlsx(`tovar-va-qarzlar-${day}.xlsx`, [['Tovar', 'Shtrix-kod', 'Qoldiq', 'Birligi', 'Kirim narxi', 'Sotuv narxi'], ...ps.map((p) => [p.name + (p.size ? ' ' + p.size : ''), p.barcode ?? '', p.stock, p.unit, p.buy_price, p.sell_price]), [], ['Ism', 'Telefon', 'Qarzi', 'Kim'], ...[...cs, ...ss].map((c) => [c.name, formatPhone(c.phone), c.balance, c.kind === 'customer' ? 'Mijoz' : 'Yetkazib beruvchi'])])
      toast('Excel fayl tayyor')
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function pickAuto(name: string, d: Record<string, unknown>) { setChk(null); setFile({ name, d }); setTimeout(() => document.getElementById('tiklash')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50) }
  useEffect(() => { if (!file) return; let on = true; api.net.backupCheck(shop.id, file.d).then((l) => on && setChk({ l })).catch(() => {}); return () => { on = false } }, [file, shop.id])
  const old = last ? Math.floor((Date.now() - Date.parse(last)) / 86400000) : null
  if (role !== 'owner') return <OwnerOnly title="Ma'lumot nusxasi" />
  return (
    <>
      <PageHead title="Ma'lumot nusxasi" sub="Kompyuter buzilsa ham ma'lumotingiz yo'qolmaydi" back="/menyu" />
      <section className="card pad bk">
        <div className={'bk-s ' + (old == null || old > 30 ? 'warn' : 'ok')}><Icon name={old == null || old > 30 ? 'alert' : 'check'} /><span><b>{last ? `Oxirgi nusxa: ${dateOf(last)} ${timeOf(last)}` : 'Bu qurilmada hali nusxa olinmagan'}</b><small>{old == null ? 'Hozir bitta olib qo\'ying.' : old > 30 ? `${old} kun bo'lib qoldi, yangisini oling.` : 'Oyda bir marta yangilab turing.'}</small></span></div>
        <div className="bk-r"><div><h2>To'liq nusxa</h2><p>Tovar, savdo, qarz, to'lov, xarajat, smena va tarix. Hammasi bitta faylda.</p></div><button className="btn" disabled={busy} onClick={json}><Icon name="download" size={18} />{busy ? 'Tayyorlanmoqda…' : 'Yuklab olish'}</button></div>
        <div className="bk-r"><div><h2>Excel jadvali</h2><p>Tovarlar qoldig'i va qarzdorlar. Excel'da ochib ko'rish uchun.</p></div><button className="btn sec" disabled={busy} onClick={excel}><Icon name="file" size={18} />Excel</button></div>
      </section>
      <AutoList onPick={(a, d) => void pickAuto(a, d)} />
      {chk?.done && <section className="card pad bk"><h2>Tiklash tekshirildi</h2><CheckTable l={chk.l} /></section>}
      <section className="card pad bk" id="tiklash">
        <div className="bk-r"><div><h2>Nusxadan tiklash</h2><p>Avval yuklab olingan to'liq nusxani tanlang. Ichida nima borligini ko'rsatamiz, keyin o'zingiz tasdiqlaysiz.</p></div>
          <label className={'btn sec' + (busy ? ' off' : '')}><Icon name="undo" size={18} />Fayl tanlash<input type="file" accept=".json,application/json" className="vh" disabled={busy} onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = '' }} /></label></div>
        {file && <div className="bk-f">
          <b>{typeof file.d.sana === 'string' ? `${dateOf(file.d.sana)} ${timeOf(file.d.sana)} dagi nusxa` : file.name}</b>
          <span className="num">{(file.d.shop as { name?: string } | undefined)?.name ?? 'Do\'kon'}: {n('products')} ta tovar, {n('sales')} ta chek, {n('contacts')} ta mijoz va yetkazib beruvchi, {n('debt_payments')} ta qarz to'lovi</span>
          {chk && !chk.done && <CheckTable l={chk.l} />}
          <div className="row"><button className="btn sec" disabled={busy} onClick={() => setFile(null)}>Bekor qilish</button><button className="btn danger" disabled={busy} onClick={() => void restore()}>{busy ? 'Tiklanmoqda…' : 'Shu nusxaga qaytarish'}</button></div>
        </div>}
      </section>
      <p className="muted sh-t">Faylda mijozlar telefoni va qarzlari bor: uni begonaga bermang, fleshka yoki o'z diskingizda saqlang.{api.mode === 'demo' ? " Namuna rejimida ma'lumot faqat shu brauzerda turadi, brauzer tozalansa o'chadi." : ''}</p>
    </>
  )
}

export function Profile() {
  const { user, shop, role } = useShop(), { reload } = useSession(), toast = useToast()
  const [name, setName] = useState(user.name), [pw, setPw] = useState({ a: '', b: '', c: '' }), [busy, setBusy] = useState(''), [bye, setBye] = useState(false)
  async function saveName(e: React.FormEvent) { e.preventDefault(); if (!name.trim()) return toast('Ismingizni yozing', 'err'); setBusy('n'); try { await api.updateMe(name.trim()); await reload(); toast('Saqlandi') } catch (x) { toast(errText(x), 'err') } finally { setBusy('') } }
  async function savePw(e: React.FormEvent) {
    e.preventDefault()
    if (pw.b.length < 6) return toast("Yangi parol kamida 6 belgidan iborat bo'lsin", 'err')
    if (pw.b !== pw.c) return toast('Yangi parollar bir xil emas', 'err')
    setBusy('p')
    try { await api.changePassword(user.phone, pw.a, pw.b); setPw({ a: '', b: '', c: '' }); toast("Parol o'zgardi") } catch (x) { const m = errText(x); toast(/parol noto/.test(m) ? "Hozirgi parol noto'g'ri" : m, 'err') } finally { setBusy('') }
  }
  return (
    <>
      <PageHead title="Profil" back="/menyu" />
      <section className="card pad pf-me"><span className="avatar">{initials(user.name || 'U')}</span><div><h2>{user.name}</h2><span className="num">{formatPhone(user.phone)}</span><small>{role === 'owner' ? "Do'kon egasi" : 'Sotuvchi'}, {shop.name}, {versionOf(shop).name}</small></div></section>
      <div className="pf-2">
        <form className="card pad" onSubmit={saveName}><h2>Ism</h2><label className="lb">Chekda va tarixda shu ism chiqadi<input className="fld" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn" disabled={busy === 'n' || name.trim() === user.name}>Saqlash</button></form>
        <form className="card pad" onSubmit={savePw}><h2>Parolni almashtirish</h2>
          <input type="text" autoComplete="username" value={user.phone} readOnly hidden />
          <label className="lb">Hozirgi parol<input className="fld" type="password" autoComplete="current-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} /></label>
          <label className="lb">Yangi parol<input className="fld" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} /></label>
          <label className="lb">Yangi parol yana bir marta<input className="fld" type="password" autoComplete="new-password" value={pw.c} onChange={(e) => setPw({ ...pw, c: e.target.value })} /></label>
          <button className="btn" disabled={busy === 'p' || !pw.a || !pw.b}>Almashtirish</button></form>
      </div>
      {bye ? <LogoutConfirm onCancel={() => setBye(false)} /> : <button className="btn sec mn-out" onClick={() => setBye(true)}><Icon name="logout" size={18} />Tizimdan chiqish</button>}
    </>
  )
}

const H: [string, string, string, React.ReactNode][] = [
  ['savdo', 'register', 'Kassada sotish', <ol><li>Pastdagi menyudan <b>Kassa</b> ni oching.</li><li>Tovarni skanerlang yoki ustiga bosing, u savatga tushadi.</li><li>To'lov turini tanlang: naqd, karta yoki qarzga.</li><li><b>Sotish</b> ni bosing (kompyuterda F8). Qoldiq o'zi kamayadi.</li></ol>],
  ['qarz', 'handcoin', 'Qarzga sotish va to\'lov olish', <ol><li>Kassada <b>Qarzga sotish</b> ni tanlang va mijozni belgilang.</li><li>Hozir bergan puli va qaytarish kunini yozing.</li><li>Pul olib kelganda <b>Qarzlar</b> bo'limida mijozni topib, <b>To'lov olish</b> ni bosing.</li><li>Adashib yozilgan to'lovni do'kon egasi mijoz daftaridan bekor qiladi. Yozuv tarixda qoladi.</li></ol>],
  ['kirim', 'in', 'Tovar kiritish', <ol><li><b>Ombor</b> → <b>Kirim</b> ni oching.</li><li>Shtrix-kodni skanerlang yoki nomini yozing, soni va narxini kiriting.</li><li>Kimdan olganingiz va qancha to'laganingizni yozing. Qolgani qarz bo'lib yoziladi.</li></ol>],
  ['filial', 'split', 'Filial bilan ishlash', <ol><li><b>Menyu</b> → <Link to="/filiallar">Filiallar</Link> da <b>Filial qo'shish</b> ni bosing: nomi, turi va manzilini yozing.</li><li>Qaysi filialda ishlayotganingiz tepada yozib turadi. Nomini bosib, boshqasiga o'tasiz.</li><li><b>Barcha filiallar</b> da faqat umumiy ko'rinish ochiladi. Sotish yoki pul yozish uchun bitta filialni tanlang.</li><li>Tarixi bor filial o'chmaydi: uni vaqtincha yopasiz yoki arxivga olasiz.</li></ol>],
  ['otkazma', 'truck', "Filialga tovar jo'natish", <ol><li><Link to="/otkazma">O'tkazma</Link> da <b>Tovar jo'natish</b> ni bosing, qayerga va nima ketayotganini tanlang.</li><li>Jo'natilganda tovar birinchi filial qoldig'idan chiqadi va yo'lda deb turadi.</li><li>Boshqa filial kelganini sanab qabul qiladi: nechta keldi, nechta shikastlangan, nechta yetishmaydi.</li><li>Bu savdo emas, hisobotda tushum bo'lib ko'rinmaydi.</li></ol>],
  ['xodim', 'users', 'Xodim va ruxsatlar', <ol><li><Link to="/xodimlar">Xodimlar</Link> da <b>Xodim qo'shish</b> ni bosing: ismi, telefoni va paroli.</li><li>Lavozimini va qaysi filialda ishlashini belgilang.</li><li><b>Ruxsatlar</b> da kim nimani ko'rishi va qila olishini o'zgartirasiz.</li><li>Kim nima qilgani <Link to="/faoliyat">Faoliyat tarixi</Link> da turadi.</li></ol>],
  ['internet', 'alert', "Internet uzilsa", <ul><li>Kassa sahifasi ochiq bo'lsa, naqd va karta savdosini davom ettiring. Savdolar shu kompyuterda navbatda turadi, internet kelganda o'zi yoziladi.</li><li>Internet kelguncha sahifani yopmang va yangilamang, brauzer xotirasini tozalamang.</li><li>Qarzga va bonus bilan sotish uchun internet kerak.</li></ul>],
  ['printer', 'printer', 'Xprinter\'ni ulash', <><ol><li>Printerni tokka va USB orqali Windows kompyuterga ulang, qog'ozini soling.</li><li><a href={AGENT_FILE} download>Ombor Pro Print</a> dasturini yuklab oling va oching, «Ha» ni bosing. U soat yonida turadi va Windows bilan birga yonadi.</li><li><Link to="/menyu/printerlar">Printerlar</Link> sahifasida <b>Ulash</b> ni bosing, chiqqan oynada «Ha» ni bosing.</li><li><b>Sozlash</b> ni bosing: printerni, qog'oz o'lchamini tanlang va sinov chiqaring.</li></ol>
    <h3>Ishlamasa</h3><ul><li><b>Printer ulanmagan:</b> simi va tugmasini tekshiring, o'chirib yoqing.</li><li><b>Yozuv surilgan:</b> etiketka sozlamasida «O'ngga surish» va «Pastga surish» ni o'zgartiring.</li><li><b>Och chiqsa:</b> qoraligini oshiring.</li><li><b>Belgilar aralash chiqsa:</b> buyruq tilini «Windows drayveri» ga qaytaring.</li><li><b>Windows ogohlantirsa:</b> dastur hali imzolanmagan. «Batafsil» → «Baribir ishga tushirish» faqat faylni shu saytdan olgan bo'lsangiz.</li></ul></>],
  ['etiketka', 'tag', 'Narx yorlig\'i', <ol><li><b>Ombor</b> → <b>Etiketkalar</b> ni oching.</li><li>Tovarni bosing va sonini yozing. Ro'yxatda yo'q tovarni «O'zim yozaman» dan qo'shasiz.</li><li>Qog'oz o'lchamini tanlang va chiqaring. Qoldiqqa ta'sir qilmaydi.</li></ol>],
  ['zaxira', 'download', 'Ma\'lumotni saqlash', <p>Do'kon egasi <Link to="/zaxira">Ma'lumot nusxasi</Link> sahifasida har kuni o'zi olinadigan nusxalarni ko'radi, tekshiradi va shu kunga qaytara oladi. Oyda bir marta to'liq nusxani faylga ham yuklab oling.</p>],
]
export function Help() {
  const loc = useLocation(), [open, setOpen] = useState(loc.hash.slice(1) || 'savdo')
  useEffect(() => { const h = loc.hash.slice(1); if (h) { setOpen(h); document.getElementById(h)?.scrollIntoView({ block: 'start' }) } }, [loc.hash])
  return (
    <>
      <PageHead title="Yordam" sub="Qisqa qo'llanma" back="/menyu" />
      <div className="hp">{H.map(([id, ic, t, body]) => <section className={'card hp-c' + (open === id ? ' on' : '')} id={id} key={id}><button aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)}><i><Icon name={ic} /></i><b>{t}</b><Icon name="chev" size={18} /></button>{open === id && <div className="hp-b">{body}</div>}</section>)}</div>
      <Support />
    </>
  )
}
