import { useState } from 'react'
import { api, errText } from '../lib/api'
import type { WebConf } from '../shop/types'
import { money, parseMoney } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { Opt, Opts } from '../components/Opt'
import { Line, Switch } from './bits'
import { NotifyPrefs } from './notify'
import { cardNo } from '../shop/shared'
import type { P } from './Online'

type O<T> = { value: T; label: string; hint?: string }[]
const CONFIRM: O<WebConf['confirm']> = [{ value: 'new', label: 'Yangi mijozga' }, { value: 'always', label: 'Har safar' }, { value: 'off', label: 'Shart emas' }]
const DEP: O<WebConf['dep_for']> = [{ value: 'off', label: "So'ralmaydi" }, { value: 'new', label: 'Faqat yangi mijozdan', hint: "Bir marta olgan mijozdan so'ralmaydi" }, { value: 'all', label: 'Hamma mijozdan' }]
const CANCEL: O<WebConf['cancel']> = [{ value: 'accepted', label: 'Tayyorlay boshlaguningizcha' }, { value: 'new', label: 'Siz qabul qilguningizcha' }, { value: 'never', label: 'Bekor qila olmaydi' }]
const PHOTO: O<WebConf['photo']> = [{ value: 'off', label: "So'ralmaydi" }, { value: 'ask', label: "So'raladi, shart emas" }, { value: 'must', label: 'Majburiy' }]

export function Rules({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), [f, setF] = useState<WebConf>(a.store!.conf), [busy, setBusy] = useState(false), dirty = JSON.stringify(f) !== JSON.stringify(a.store!.conf), set = (p: Partial<WebConf>) => setF((x) => ({ ...x, ...p })), needCard = f.transfer || f.dep_for !== 'off'
  const num = (k: 'fee' | 'free_from' | 'min_order' | 'max_km' | 'prep_min' | 'max_pending' | 'expire_hours' | 'dep_pct' | 'dep_from', label: string, ph = "Yo'q") => <input className="fld num" inputMode="numeric" aria-label={label} placeholder={ph} value={f[k] ? money(f[k]) : ''} onChange={(e) => set({ [k]: parseMoney(e.target.value) })} />
  async function save() {
    if (busy) return
    if (f.max_km > 0 && a.store!.lat == null) return toast("Masofa cheklovi uchun avval «Do'kon haqida» bo'limida do'kon joyini xaritada belgilang", 'err')
    if (needCard && (f.card_no.length !== 16 || !f.card_name.trim())) return toast((f.transfer ? "O'tkazma" : "Oldindan to'lov") + " uchun 16 xonali karta raqami va egasining ismini yozing", 'err')
    setBusy(true); try { const x = await api.web.save(shop.id, { conf: f }); setA(x); setF(x.store!.conf); toast('Saqlandi') } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return <div className="on-c on-ru">
    <section className="card s2-card"><h2>Mijoz tovarni qanday oladi?</h2>
      <Switch on={f.pickup} set={(v) => set({ pickup: v })} t="O'zi kelib oladi" /><Switch on={f.delivery} set={(v) => set({ delivery: v })} t="Uyiga olib borasiz" s={f.delivery ? undefined : "Yoqsangiz, narxi va joylarini yozasiz"} />
      {f.delivery && <>
      <Line t="Qayerlarga olib borasiz" s="Har joyga o'z narxi. Yozmasangiz, hamma joyga bitta narx"><div className="on-zn">{f.zones.map((z, i) => <span key={i}><input className="fld" aria-label={`${i + 1}-hudud nomi`} placeholder="Masalan: Chilonzor" maxLength={60} value={z.name} onChange={(e) => set({ zones: f.zones.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} /><input className="fld num" inputMode="numeric" aria-label={`${i + 1}-hudud narxi`} placeholder="Bepul" value={z.fee ? money(z.fee) : ''} onChange={(e) => set({ zones: f.zones.map((y, j) => (j === i ? { ...y, fee: parseMoney(e.target.value) } : y)) })} /><button className="qb" aria-label="Hududni o'chirish" onClick={() => set({ zones: f.zones.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button></span>)}<button className="btn sec" onClick={() => set({ zones: [...f.zones, { name: '', fee: 0 }] })}><Icon name="plus" size={18} />Joy qo'shish</button></div></Line>
      {!f.zones.length && <Line t="Yetkazish narxi, so'm">{num('fee', 'Yetkazish narxi', 'Bepul')}</Line>}
      <Line t="Qanchadan oshsa bepul, so'm">{num('free_from', 'Bepul yetkazish chegarasi')}</Line>
      <Line t="Necha km gacha borasiz">{num('max_km', 'Eng uzoq masofa', "Farqi yo'q")}</Line></>}
      <Line t="Necha daqiqada tayyor bo'ladi">{num('prep_min', 'Tayyorlash vaqti', '0')}</Line>
      <Line t="Eng kam buyurtma, so'm" s="Bundan arzonini olmaysiz">{num('min_order', 'Eng kam buyurtma', "Farqi yo'q")}</Line></section>
    <section className="card s2-card"><h2>Mijoz qanday to'laydi?</h2>
      <Switch on={f.cash} set={(v) => set({ cash: v })} t="Naqd pul" s="Tovarni olganda" /><Switch on={f.card} set={(v) => set({ card: v })} t="Karta, terminal orqali" s="Tovarni olganda" /><Switch on={f.transfer} set={(v) => set({ transfer: v })} t="Kartangizga o'tkazadi" s="Oldindan. Chekini chatga yuboradi" />
      {needCard && <><Line t="Karta raqami" s="Faqat pul o'tkazishi kerak bo'lgan mijozga ko'rinadi"><input className="fld num" inputMode="numeric" autoComplete="off" aria-label="Karta raqami" placeholder="8600 0000 0000 0000" value={cardNo(f.card_no)} onChange={(e) => set({ card_no: e.target.value.replace(/\D/g, '').slice(0, 16) })} /></Line><Line t="Karta egasi" s="Mijoz o'tkazayotganda ismni solishtiradi"><input className="fld" autoComplete="off" aria-label="Karta egasi" placeholder="Ism Familiya" maxLength={60} value={f.card_name} onChange={(e) => set({ card_name: e.target.value })} /></Line></>}
      </section>
    <Opts t="Qo'shimcha qoidalar">
      <Opt ic="phone" t="Qo'ng'iroq qilish" s="Buyurtma tushganda mijozga qo'ng'iroq qilasizmi?" v={CONFIRM.find((x) => x.value === f.confirm)?.label}><Picker value={f.confirm} title="Qo'ng'iroq qilish" ariaLabel="Qo'ng'iroq bilan tasdiqlash" onChange={(v) => set({ confirm: v as WebConf['confirm'] })} options={CONFIRM} /><small className="muted">Yolg'on buyurtma bo'lmasligi uchun: qo'ng'iroq qilmaguningizcha buyurtma qabul qilinmaydi.</small></Opt>
      <Opt ic="wallet" t="Oldindan pul" s="Mijozdan oldindan pul so'raymizmi?" v={DEP.find((x) => x.value === f.dep_for)?.label}><Picker value={f.dep_for} title="Oldindan pul so'rash" ariaLabel="Oldindan to'lov" onChange={(v) => set({ dep_for: v as WebConf['dep_for'] })} options={DEP} />
        <small className="muted">Mijoz bir qismini kartangizga o'tkazadi, qolganini olganda to'laydi.{needCard && f.card_no.length !== 16 ? " Karta raqamingizni yuqorida, «Mijoz qanday to'laydi?» ichida yozing." : ''}</small>
        {f.dep_for !== 'off' && <div className="grid2"><div className="lb">Necha foizi<Picker value={String(f.dep_pct)} title="Necha foizi" onChange={(v) => set({ dep_pct: Number(v) })} options={[...new Set([10, 20, 30, 50, f.dep_pct])].sort((x, y) => x - y).map((x) => ({ value: String(x), label: x + '%' }))} /></div><label className="lb">Qaysi summadan, so'm{num('dep_from', "Oldindan to'lov chegarasi", 'Har qanday')}</label></div>}</Opt>
      <Opt ic="undo" t="Bekor qilish" s="Mijoz buyurtmani qachongacha o'zi bekor qila oladi?" v={CANCEL.find((x) => x.value === f.cancel)?.label}><Picker value={f.cancel} title="Mijoz qachongacha bekor qila oladi" ariaLabel="Mijoz bekor qila oladi" onChange={(v) => set({ cancel: v as WebConf['cancel'] })} options={CANCEL} /></Opt>
      <Opt ic="clock" t="Javob berilmasa" s="Siz javob bermasangiz, buyurtma o'zi bekor bo'ladi" v={`${f.expire_hours} soatdan keyin`}><label className="lb">Necha soatdan keyin{num('expire_hours', 'Javobsiz buyurtma muddati', '1')}</label><small className="muted">Band qilingan tovar yana sotuvga qaytadi.</small></Opt>
      <Opt ic="bag" t="Ochiq buyurtmalar" s="Bitta mijozda birdaniga nechta ochiq buyurtma bo'lsin?" v={`${f.max_pending} tagacha`}><label className="lb">Ko'pi bilan nechta{num('max_pending', 'Ochiq buyurtmalar soni', '1')}</label></Opt>
      <Opt ic="user" t="Mijozning rasmi" s="Mijozdan rasmini so'raymizmi?" v={PHOTO.find((x) => x.value === f.photo)?.label}><Picker value={f.photo} title="Mijozdan rasmini so'rash" ariaLabel="Profil rasmi" onChange={(v) => set({ photo: v as WebConf['photo'] })} options={PHOTO} /><small className="muted">Buyurtmani adashmay egasiga berish uchun. Rasm shaxsni isbotlamaydi va boshqa mijozlarga ko'rinmaydi.</small></Opt>
      <Opt ic="lock" t="Kim ko'radi" s="Do'koningizni kimlar ko'ra oladi?" v={f.login_first ? "Faqat ro'yxatdan o'tgan" : 'Hamma'}><Switch on={f.login_first} set={(v) => set({ login_first: v })} t="Faqat ro'yxatdan o'tganlar ko'rsin" s="O'chiq tursa, hamma ko'radi. Telefon raqami faqat buyurtmada so'raladi" /></Opt>
      <Opt ic="bell" t="Ovoz va xabar" s="Ovoz va ekrandagi bildirishnoma"><NotifyPrefs /></Opt></Opts>
    {dirty && <div className="on-sv"><span>Saqlanmagan o'zgarish bor</span><button className="btn sec" disabled={busy} onClick={() => setF(a.store!.conf)}>Qaytarish</button><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></div>}</div>
}
