import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { useShop, useSession } from '../session'
import { useGo } from '../net/Switch'
import { SUB } from '../shop/shared'
import type { WebAdmin } from '../shop/types'
import { Switch } from './bits'

/** Bitta markaziy havola, har filialning o'z do'koni va o'z qoldig'i. Mijoz qaysi filialdan olishini tanlaydi */
export function WebBranches() {
  const { shop, branches, root } = useShop(), { reload } = useSession(), go = useGo(), toast = useToast(), [st, setSt] = useState<Record<string, WebAdmin | null> | null>(null), [busy, setBusy] = useState(false)
  const mine = branches.filter((b) => b.role === 'owner'), head = mine.find((b) => b.shop.id === root), ids = mine.map((b) => b.shop.id).join(',')
  useEffect(() => { if (mine.length < 2) return; let on = true; void Promise.all(mine.map((b) => api.web.admin(b.shop.id).catch(() => null))).then((l) => on && setSt(Object.fromEntries(mine.map((b, i) => [b.shop.id, l[i]])))); return () => { on = false } }, [ids])
  if (mine.length < 2 || !head) return null
  const cfg = head.shop.settings?.web ?? {}, have = mine.filter((b) => st?.[b.shop.id]?.store), main = cfg.main ?? root
  const save = async (p: Partial<typeof cfg>) => { setBusy(true); try { await api.saveSettings(root, { web: { ...cfg, ...p } }); await reload(); toast('Saqlandi') } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  return <section className="card pad wb"><div><h2>Filiallar do'koni</h2><p className="muted">Har filial o'z qoldig'idan sotadi. Buyurtma mijoz tanlagan filial kassasiga tushadi.</p></div>
    {!st ? <div className="skel" style={{ height: 90 }} /> : <>
      <div className="wb-l">{mine.map((b) => { const a = st[b.shop.id]; return <div className="hm-r" key={b.shop.id}><span className="hm-n"><b>{b.shop.name}{b.shop.id === shop.id ? ' (hozirgi)' : ''}</b><small>{a?.store ? `${SUB[a.state]}${a.store.closed ? ', vaqtincha yopiq' : ''}` : "Onlayn do'koni yo'q"}</small></span>{b.shop.id !== shop.id && <button className="btn soft" onClick={() => go(b.shop.id, '/onlayn')}>{a?.store ? 'Sozlash' : 'Yoqish'}<Icon name="chev" size={16} /></button>}</div> })}</div>
      {have.length > 1 ? <><Switch on={!!cfg.branches} set={(v) => { if (!busy) void save({ branches: v }) }} t="Mijoz filialni tanlasin" s="Do'kon tepasida filial nomi chiqadi, bosib boshqasiga o'tadi" />
        {cfg.branches && <div className="lb">Birinchi taklif qilinadigan filial<Picker value={main} title="Asosiy filial" onChange={(v) => void save({ main: v })} options={have.map((b) => ({ value: b.shop.id, label: b.shop.name }))} /></div>}</>
        : <p className="muted">Mijoz filial tanlashi uchun kamida ikkita filialda onlayn do'kon yoqilgan bo'lsin. Har filial do'koni alohida obuna: avval bepul sinov, keyin oylik to'lov.</p>}
    </>}</section>
}
