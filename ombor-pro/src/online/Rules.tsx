import { useState } from 'react'
import { api, errText } from '../lib/api'
import type { WebConf } from '../shop/types'
import { money, parseMoney } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { Line, Switch } from './bits'
import { NotifyPrefs } from './notify'
import { cardNo } from '../shop/shared'
import type { P } from './Online'

export function Rules({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), [f, setF] = useState<WebConf>(a.store!.conf), [busy, setBusy] = useState(false), dirty = JSON.stringify(f) !== JSON.stringify(a.store!.conf), set = (p: Partial<WebConf>) => setF((x) => ({ ...x, ...p })), needCard = f.transfer || f.dep_for !== 'off'
  const num = (k: 'fee' | 'free_from' | 'min_order' | 'max_km' | 'prep_min' | 'max_pending' | 'expire_hours' | 'dep_pct' | 'dep_from', label: string, ph = "Yo'q") => <input className="fld num" inputMode="numeric" aria-label={label} placeholder={ph} value={f[k] ? money(f[k]) : ''} onChange={(e) => set({ [k]: parseMoney(e.target.value) })} />
  async function save() {
    if (busy) return
    if (f.max_km > 0 && a.store!.lat == null) return toast("Masofa cheklovi uchun avval «Ko'rinish» bo'limida do'kon joyini xaritada belgilang", 'err')
    if (needCard && (f.card_no.length !== 16 || !f.card_name.trim())) return toast((f.transfer ? "O'tkazma" : "Oldindan to'lov") + " uchun 16 xonali karta raqami va egasining ismini yozing", 'err')
    setBusy(true); try { const x = await api.web.save(shop.id, { conf: f }); setA(x); setF(x.store!.conf); toast('Saqlandi') } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return <div className="on-c on-ru">
    <section className="card s2-card"><h2>Mijoz tovarni qanday oladi</h2>
      <Switch on={f.pickup} set={(v) => set({ pickup: v })} t="Do'kondan olib ketish" s="Mijoz o'zi kelib oladi" /><Switch on={f.delivery} set={(v) => set({ delivery: v })} t="Uyga yetkazib berish" s="Mijoz manzil yozadi" />
      {f.delivery && <>
      <Line t="Hududlar" s="Har biriga alohida narx. Bo'sh qoldirsangiz, hamma joyga bitta narx"><div className="on-zn">{f.zones.map((z, i) => <span key={i}><input className="fld" aria-label={`${i + 1}-hudud nomi`} placeholder="Hudud" maxLength={60} value={z.name} onChange={(e) => set({ zones: f.zones.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} /><input className="fld num" inputMode="numeric" aria-label={`${i + 1}-hudud narxi`} placeholder="Bepul" value={z.fee ? money(z.fee) : ''} onChange={(e) => set({ zones: f.zones.map((y, j) => (j === i ? { ...y, fee: parseMoney(e.target.value) } : y)) })} /><button className="qb" aria-label="Hududni o'chirish" onClick={() => set({ zones: f.zones.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button></span>)}<button className="btn sec" onClick={() => set({ zones: [...f.zones, { name: '', fee: 0 }] })}><Icon name="plus" size={18} />Hudud qo'shish</button></div></Line>
      {!f.zones.length && <Line t="Yetkazish narxi, so'm">{num('fee', 'Yetkazish narxi', 'Bepul')}</Line>}
      <Line t="Bepul yetkazish, so'm" s="Shu summadan oshsa, yetkazish bepul">{num('free_from', 'Bepul yetkazish chegarasi')}</Line>
      <Line t="Eng uzoq masofa, km" s="Undan uzoqqa buyurtma olinmaydi">{num('max_km', 'Eng uzoq masofa', 'Cheklov yo\'q')}</Line></>}
      <Line t="Tayyorlash vaqti, daqiqa" s="Mijoz rasmiylashtirishda ko'radi">{num('prep_min', 'Tayyorlash vaqti', '0')}</Line>
      <Line t="Eng kam buyurtma, so'm">{num('min_order', 'Eng kam buyurtma', 'Cheklov yo\'q')}</Line></section>
    <section className="card s2-card"><h2>To'lov</h2>
      <Switch on={f.cash} set={(v) => set({ cash: v })} t="Naqd pul" s="Olganda to'laydi" /><Switch on={f.card} set={(v) => set({ card: v })} t="Olganda karta orqali" s="Kuryer yoki do'kon terminalida" /><Switch on={f.transfer} set={(v) => set({ transfer: v })} t="Kartaga o'tkazma" s="Hammasini oldindan o'tkazib, chekini chatga yuboradi" />
      {needCard && <><Line t="Karta raqami" s="Faqat pul o'tkazishi kerak bo'lgan mijozga ko'rinadi"><input className="fld num" inputMode="numeric" autoComplete="off" aria-label="Karta raqami" placeholder="8600 0000 0000 0000" value={cardNo(f.card_no)} onChange={(e) => set({ card_no: e.target.value.replace(/\D/g, '').slice(0, 16) })} /></Line><Line t="Karta egasi" s="Mijoz o'tkazayotganda ismni solishtiradi"><input className="fld" autoComplete="off" aria-label="Karta egasi" placeholder="Ism Familiya" maxLength={60} value={f.card_name} onChange={(e) => set({ card_name: e.target.value })} /></Line></>}
      <p className="muted">Click va Payme hozircha ulanmagan: ularning savdogar shartnomasi kerak. Onlayn mijozga nasiya o'zi berilmaydi.</p></section>
    <section className="card s2-card"><h2>Hazil buyurtmadan himoya</h2>
      <Line t="Qo'ng'iroq bilan tasdiqlash" s="Qo'ng'iroq qilinmaguncha buyurtma qabul qilinmaydi"><Picker value={f.confirm} title="Qo'ng'iroq bilan tasdiqlash" onChange={(v) => set({ confirm: v as WebConf['confirm'] })} options={[{ value: 'new', label: "Yangi mijozga qo'ng'iroq shart" }, { value: 'always', label: "Har doim qo'ng'iroq shart" }, { value: 'off', label: 'Shart emas' }]} /></Line>
      <Line t="Oldindan to'lov" s="Mijoz bir qismini kartangizga o'tkazadi, qolganini olganda to'laydi"><Picker value={f.dep_for} title="Oldindan to'lov" onChange={(v) => set({ dep_for: v as WebConf['dep_for'] })} options={[{ value: 'off', label: "So'ralmaydi" }, { value: 'new', label: 'Faqat yangi mijozdan', hint: "Bir marta olgan mijozdan so'ralmaydi" }, { value: 'all', label: 'Hamma mijozdan' }]} /></Line>
      {f.dep_for !== 'off' && <><Line t="Necha foizi" s={`100 000 so'mlik buyurtmadan ${money(f.dep_pct * 1000)} so'm`}><Picker value={String(f.dep_pct)} title="Necha foizi" onChange={(v) => set({ dep_pct: Number(v) })} options={[...new Set([10, 20, 30, 50, f.dep_pct])].sort((x, y) => x - y).map((x) => ({ value: String(x), label: x + '%' }))} /></Line>
        <Line t="Qaysi summadan, so'm" s="Bundan arzon buyurtmada so'ralmaydi">{num('dep_from', "Oldindan to'lov chegarasi", 'Har qanday')}</Line></>}
      <Line t="Bir mijozda ochiq buyurtma" s="Bir vaqtda ko'pi bilan">{num('max_pending', 'Ochiq buyurtmalar soni', '1')}</Line>
      <Line t="Javobsiz buyurtma, soat" s="Shuncha vaqt javob berilmasa, bekor bo'ladi va tovar bo'shaydi">{num('expire_hours', 'Javobsiz buyurtma muddati', '1')}</Line>
      <Line t="Mijoz bekor qila oladi"><Picker value={f.cancel} title="Mijoz bekor qila oladi" onChange={(v) => set({ cancel: v as WebConf['cancel'] })} options={[{ value: 'accepted', label: 'Tayyorlash boshlanguncha' }, { value: 'new', label: 'Faqat siz tasdiqlaguncha' }, { value: 'never', label: 'Bekor qila olmaydi' }]} /></Line></section>
    <section className="card s2-card"><h2>Mijoz hisobi</h2>
      <Line t="Profil rasmi" s="Buyurtmani adashmay egasiga berish uchun. Rasm shaxsni isbotlamaydi va boshqalarga ko'rinmaydi"><Picker value={f.photo} title="Profil rasmi" onChange={(v) => set({ photo: v as WebConf['photo'] })} options={[{ value: 'off', label: "So'ralmaydi" }, { value: 'ask', label: "So'raladi, majburiy emas" }, { value: 'must', label: 'Majburiy' }]} /></Line>
      <Switch on={f.login_first} set={(v) => set({ login_first: v })} t="Tovarlar faqat ro'yxatdan o'tganlarga" s="O'chiq tursa, mehmon ham ko'radi, telefon raqami faqat buyurtmada so'raladi" /></section>
    <section className="card s2-card"><h2>Bildirishnoma</h2><NotifyPrefs /></section>
    {dirty && <div className="on-sv"><span>Saqlanmagan o'zgarish bor</span><button className="btn sec" disabled={busy} onClick={() => setF(a.store!.conf)}>Qaytarish</button><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></div>}</div>
}
