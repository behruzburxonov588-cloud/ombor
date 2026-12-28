import { useEffect, useState } from 'react'
import { api, errText } from '../lib/api'
import type { Contact, ContactKind } from '../lib/types'
import type { CustFound } from '../net/types'
import { Icon } from './Icon'
import { formatPhone, money, phoneDigits } from '../lib/format'
import { useShop } from '../session'
import { PhotoPicker } from './PhotoPicker'
import { Sheet } from './Sheet'
import { useToast } from './Toast'

/** Mijoz yoki yetkazib beruvchini qo'shish va tahrirlash */
export function ContactForm({ id, kind, onClose, onSaved }: { id?: string; kind: ContactKind; onClose: () => void; onSaved: (c: Contact) => void | Promise<void> }) {
  const { shop } = useShop(), toast = useToast()
  const [all, setAll] = useState<Contact[] | null>(null)
  const [f, setF] = useState({ name: '', phone: '', address: '', note: '', photo_url: null as string | null })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api.contacts(shop.id, kind).then((l) => {
      setAll(l)
      const c = l.find((x) => x.id === id)
      if (c) setF({ name: c.name, phone: formatPhone(c.phone), address: c.address ?? '', note: c.note ?? '', photo_url: c.photo_url ?? null })
    }).catch((e) => toast(errText(e), 'err'))
  }, [shop.id, kind, id, toast])
  // Shu biznesning boshqa filialida bo'lsa, qayta yozmasdan ma'lumoti olinadi
  const [far, setFar] = useState<CustFound | null>(null), digits = phoneDigits(f.phone)
  useEffect(() => { setFar(null); if (id || kind !== 'customer' || digits.length !== 12) return; let on = true; api.net.customerFind(shop.id, '+' + digits).then((x) => on && setFar(x)).catch(() => {}); return () => { on = false } }, [digits, id, kind, shop.id])
  const what = kind === 'customer' ? 'Mijoz' : 'Yetkazib beruvchi'
  async function save() {
    const name = f.name.trim(), raw = f.phone.replace(/\D/g, ''), d = raw === '' || raw === '998' ? '' : phoneDigits(f.phone)
    if (!name) return toast('Ismni kiriting', 'err')
    if (d && (d.length !== 12 || !d.startsWith('998'))) return toast("Telefon raqam to'liq emas. Masalan: 90 123 45 67", 'err')
    const twin = d ? all?.find((x) => x.id !== id && x.phone && phoneDigits(x.phone) === d) : undefined
    if (twin) return toast(`Bu raqam ${twin.name}ga yozilgan`, 'err')
    setBusy(true)
    try {
      const c = await api.saveContact(shop.id, { ...(id ? { id } : {}), kind, name, phone: d ? '+' + d : null, address: f.address.trim() || null, note: f.note.trim() || null, photo_url: f.photo_url })
      toast(id ? 'Saqlandi' : what + " qo'shildi"); await onSaved(c)
    } catch (e) { toast(errText(e), 'err'); setBusy(false) }
  }
  return (
    <Sheet title={id ? `${what}ni tahrirlash` : `Yangi ${what.toLowerCase()}`} onClose={onClose} onSubmit={save}
      foot={<><button type="button" className="btn sec" onClick={onClose}>Bekor</button><button className="btn" disabled={busy || !all}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></>}>
      <div className="cf-top"><PhotoPicker compact size={72} url={f.photo_url} name={f.name} onChange={(photo_url) => setF({ ...f, photo_url })} />
        <label className="lb">Ismi<input className="fld" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label></div>
      <label className="lb">Telefon<input className="fld num" type="tel" value={f.phone} placeholder="+998 90 123 45 67" onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      {far && <div className="banner"><Icon name="user" /><span style={{ flex: 1 }}>{far.shop} filialida bor: <b>{far.name}</b>{far.debt > 0 ? `, u yerda ${money(far.debt)} so'm qarzi bor` : ''}</span><button type="button" className="btn sec" onClick={() => { setF({ ...f, name: far.name, address: far.address ?? '', note: far.note ?? '', photo_url: far.photo_url }); setFar(null) }}>Ma'lumotini olish</button></div>}
      <label className="lb">Manzil<input className="fld" value={f.address} placeholder="Shart emas" onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
      <label className="lb">Izoh<textarea className="fld" rows={2} value={f.note} placeholder="Shart emas" onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
    </Sheet>
  )
}
