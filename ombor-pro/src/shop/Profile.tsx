import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { formatPhone, phoneDigits } from '../lib/format'
import type { MeForm, WebAddress } from './types'
import { errText } from './err'
import { useStore } from './ctx'
import { Line, Sheet, Top } from './bits'
import { Live, Pass, Quick, useOften } from './Room'
import { over } from './shared'
import { Face, useFace } from './Face'
import { TelField, local } from './Login'
import { AddressForm } from './Address'
import { About } from './Home'

const KeyOut = lazy(() => import('./Key').then((m) => ({ default: m.KeyOut })))
/** Instagram va Telegram ichidagi brauzer: xotirasi telefonning asosiy brauzeridan alohida */
const inApp = () => /Instagram|FBAN|FBAV|Telegram/.exec(navigator.userAgent)?.[0].replace(/FB../, 'Facebook')

export function Profile() {
  const s = useStore(), me = s.me?.me, url = useFace(me?.photo ?? null), [edit, setEdit] = useState<'me' | number | 'new' | null>(null), [del, setDel] = useState(false), [bye, setBye] = useState(false), [key, setKey] = useState(false), [f, setF] = useState({ first_name: '', last_name: '', phone: '' }), [err, setErr] = useState(''), favs = s.favs.map((id) => s.byId.get(id)).filter((p) => !!p)
  const save = async (p: Partial<MeForm>) => { s.setMe(await s.api.saveMe(s.slug, { ...me!, ...p })) }
  const addr = async (a: WebAddress) => { const l = [...me!.addresses]; if (typeof edit === 'number') l[edit] = a; else l.unshift(a); try { await save({ addresses: l.slice(0, 10) }); setEdit(null); s.say('Manzil saqlandi') } catch (e) { s.say(errText(e), { bad: true }) } }
  const out = async () => { await s.api.signOut(); location.assign(`/shop/${s.slug}`) }
  const app = inApp(), link = me?.verified === false && !s.api.demo, often = useOften(), live = (s.orders ?? []).filter((o) => !over(o.status)), open = () => { setF({ first_name: me!.first_name, last_name: me!.last_name ?? '', phone: local(me!.phone) }); setErr(''); setEdit('me') }
  return <><Top title="Profil" /><div className="room"><div className="room-h">
    {!s.me ? <section className="pass wait-c" aria-busy="true" aria-label="Yuklanmoqda" /> : <Pass me={me ?? null} url={url} onEdit={me ? open : undefined}><div className="pass-g"><h2>Mehmon sifatida ko'ryapsiz</h2><p>Kirsangiz, buyurtma berasiz, holatini kuzatasiz va manzillaringiz saqlanadi.</p><button className="btn" onClick={() => s.askLogin('Kirish uchun')}>Kirish</button></div></Pass>}
    {me?.blocked && <p className="err">Do'kon sizdan buyurtma olmayapti: {me.block_reason}</p>}<Quick /></div>
    <div className="room-r">{live.length > 0 && <div className="lives">{live.map((o) => <Live key={o.id} o={o} />)}</div>}
      {often.length > 0 && <section className="block"><header><h2>Avval olganlaringiz</h2><Link to={`/shop/${s.slug}/buyurtmalar?b=tovar`}>Hammasi</Link></header><div className="lns">{often.slice(0, 6).map((p, i) => <Line key={p.id} p={p} i={i} />)}</div></section>}
      {me && !often.length && !live.length && s.orders && <section className="boshi"><Icon name="bag" size={30} /><div><h2>Birinchi xaridingizni qiling</h2><p>Olgan tovarlaringiz shu yerda turadi, keyin bir bosishda yana olasiz.</p></div><Link className="btn" to={`/shop/${s.slug}/katalog`}>Tovar tanlash</Link></section>}
      {link && app && <section className="block kalit-c"><h2>Hisobingizni saqlab qo'ying</h2><p className="hint">Do'konni {app} ichida ochgansiz. Oddiy brauzerda ham shu hisob ochilishi uchun havolangizni o'zingizga yuborib qo'ying.</p><button type="button" className="btn ghost" onClick={() => setKey(true)}><Icon name="link" size={19} />Havolamni olish</button></section>}
      {favs.length > 0 && <section className="block"><header><h2>Sevimlilar</h2>{favs.length > 6 && <Link to={`/shop/${s.slug}/katalog?s=fav`}>Hammasi</Link>}</header><div className="lns">{favs.slice(0, 6).map((p, i) => <Line key={p.id} p={p} i={i} />)}</div></section>}
    </div>
    {me && <aside className="room-s"><section className="block"><header><h2>Manzillarim</h2><button type="button" className="txtb" onClick={() => setEdit('new')}>Qo'shish</button></header>{me.addresses.length ? <ul className="addrs">{me.addresses.map((a, i) => <li key={i}><Icon name="pin" size={20} /><div><b>{a.name}</b><span>{[a.zone, a.text].filter(Boolean).join(', ')}</span></div><button className="rb" aria-label={`${a.name}: tahrirlash`} onClick={() => setEdit(i)}><Icon name="edit" size={18} /></button><button className="rb" aria-label={`${a.name}: o'chirish`} onClick={() => save({ addresses: me.addresses.filter((_, k) => k !== i) }).then(() => s.say("Manzil o'chirildi", { act: { label: 'Qaytarish', run: () => { save({ addresses: me.addresses }).catch(() => {}) } } })).catch((e) => s.say(errText(e), { bad: true }))}><Icon name="trash" size={18} /></button></li>)}</ul> : <p className="hint">Manzil qo'shsangiz, buyurtma berish tezlashadi.</p>}</section>
      <section className="block set"><h2>Sozlamalar</h2><button type="button" onClick={open}><Icon name="user" size={21} />Ma'lumotlarim<Icon name="chev" size={17} /></button>{link && <button type="button" onClick={() => setKey(true)}><Icon name="qr" size={21} />Boshqa telefonda ochish<Icon name="chev" size={17} /></button>}{s.store.phone && <a href={'tel:' + s.store.phone}><Icon name="phone" size={21} />Do'konga qo'ng'iroq<small>{formatPhone(s.store.phone)}</small></a>}<button type="button" onClick={() => me.verified === false ? setBye(true) : out()}><Icon name="logout" size={21} />Chiqish<Icon name="chev" size={17} /></button><button type="button" className="red" onClick={() => setDel(true)}><Icon name="trash" size={21} />Ma'lumotlarimni o'chirish<Icon name="chev" size={17} /></button></section></aside>}</div>
    <About />
    {edit === 'me' && me && <Sheet title="Ma'lumotlarim" onClose={() => setEdit(null)}><form className="form" noValidate onSubmit={async (e) => { e.preventDefault(); if (!f.first_name.trim()) { setErr('Ismingizni yozing'); return } if (me.verified === false && phoneDigits(f.phone).length !== 12) { setErr("Telefon raqamni to'liq yozing"); return } try { await save({ first_name: f.first_name, last_name: f.last_name || null, ...(me.verified === false ? { phone: f.phone } : {}) }); setEdit(null); s.say('Saqlandi') } catch (x) { setErr(errText(x)) } }}>
      {(s.store.conf.photo !== 'off' || me.photo) && <Face photo={me.photo} name={me.first_name} must={s.store.conf.photo === 'must'} onChange={(photo) => save({ photo })} />}
      <label>Ism<input maxLength={60} autoComplete="given-name" value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} /></label><label>Familiya (ixtiyoriy)<input maxLength={60} autoComplete="family-name" value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} /></label>{me.verified === false && <TelField value={f.phone} onChange={(phone) => setF({ ...f, phone })} />}{err && <p className="err" role="alert">{err}</p>}<button className="btn wide">Saqlash</button></form></Sheet>}
    {(edit === 'new' || typeof edit === 'number') && me && <AddressForm at={typeof edit === 'number' ? me.addresses[edit] : null} onClose={() => setEdit(null)} onSave={addr} />}
    {key && <Suspense fallback={null}><KeyOut onClose={() => setKey(false)} /></Suspense>}
    {bye && <Sheet title="Chiqasizmi?" onClose={() => setBye(false)} foot={<><button className="btn ghost wide" onClick={() => setBye(false)}>Yo'q, qolaman</button><button className="btn danger wide" onClick={out}>Ha, chiqaman</button></>}><p className="lead">Chiqsangiz, hisobingiz va yozishmalaringiz faqat shaxsiy havolangiz bilan qayta ochiladi. Uni olmagan bo'lsangiz, avval «Boshqa telefonda ochish» ni bosing.</p></Sheet>}
    {del && <Sheet title="Ma'lumotlar o'chirilsinmi?" onClose={() => setDel(false)} foot={<><button className="btn ghost wide" onClick={() => setDel(false)}>Yo'q, qolsin</button><button className="btn danger wide" onClick={async () => { try { const p = me?.photo; await s.api.deleteMe(s.slug); if (p) await s.api.removePhoto(p).catch(() => {}); await out() } catch (e) { setDel(false); s.say(errText(e), { bad: true }) } }}>Ha, o'chirilsin</button></>}><p className="lead">Ismingiz, rasmingiz va manzillaringiz {s.store.name} do'konidan o'chadi. Yozishmalaringiz ham o'chadi. Oldingi buyurtmalar va to'lov cheklari do'kon hisobida qoladi, chunki ular savdo hujjati.</p></Sheet>}</>
}
