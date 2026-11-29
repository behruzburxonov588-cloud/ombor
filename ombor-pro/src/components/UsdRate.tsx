import { useState } from 'react'
import { api, errText } from '../lib/api'
import { money, parseMoney } from '../lib/format'
import { useShop } from '../session'
import { useToast } from './Toast'
import { Icon } from './Icon'

// Dollar kursi: kiritilsa, dollardagi barcha tovarlarning so'mdagi narxi qayta hisoblanadi
export function UsdRate({ compact = false }: { compact?: boolean }) {
  const { shop, role, reload } = useShop()
  const toast = useToast()
  const cur = shop.usd_rate ?? 0
  const [v, setV] = useState(cur ? money(cur) : '')
  const [busy, setBusy] = useState(false)
  const owner = role === 'owner'
  const rate = parseMoney(v)

  async function save() {
    if (!owner) return
    if (rate < 1000) return toast("Kursni to'liq yozing, masalan 12 850", 'err')
    setBusy(true)
    try {
      const n = await api.setUsdRate(shop.id, rate)
      await reload()
      toast(n ? `Kurs saqlandi. ${n} ta tovar narxi yangilandi` : 'Kurs saqlandi')
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }

  return (
    <div className={'usd' + (compact ? ' compact' : '')}>
      <span className="usd-ic">$</span>
      <div className="usd-t">
        <b>Dollar kursi</b>
        <small>{cur ? <>Hozir: 1 $ = <b className="num">{money(cur)}</b> so'm. Dollardagi narxlar shu kurs bilan so'mga o'giriladi.</> : "Kurs kiritilmagan. Narxi dollarda bo'lgan tovarlar uchun kerak."}</small>
      </div>
      {owner ? (
        <div className="usd-f">
          <span className="usd-in"><span>1 $ =</span><input className="num" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} placeholder="12 850" aria-label="Dollar kursi, so'mda" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), save())} /><span>so'm</span></span>
          <button type="button" className="btn" disabled={busy || rate === cur} onClick={save}><Icon name="check" size={18} />{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
        </div>
      ) : <div className="muted" style={{ fontSize: 13 }}>Kursni do'kon egasi o'zgartiradi</div>}
    </div>
  )
}
