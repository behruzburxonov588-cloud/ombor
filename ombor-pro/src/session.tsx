import { printShop } from './lib/printer'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, lost } from './lib/api'
import type { Membership, User } from './lib/types'
import { canDo, type Perm } from './net/types'
import { cartFor } from './lib/cart'
import { deviceKey, deviceName } from './lib/device'

interface SessionState {
  loading: boolean
  user: User | null
  membership: Membership | null
  /** Shu odamning hamma do'kon va filiallari */
  shops: Membership[]
  /** «Barcha filiallar» tanlangan: faqat umumiy ko'rinish, savdo va ombor ishi uchun bitta filial tanlanadi */
  all: boolean
  deviceOk: boolean | null
  isAdmin: boolean
  reload: () => Promise<void>
  /** Filialni almashtiradi: 'all' yoki filial raqami */
  go: (id: string) => void
}

const Ctx = createContext<SessionState>(null as unknown as SessionState)
export const useSession = () => useContext(Ctx)
export const useShop = () => {
  const s = useContext(Ctx)
  const m = s.membership!, root = m.shop.parent_id ?? m.shop.id
  return { shop: m.shop, role: m.role, job: m.job ?? null, user: s.user!, reload: s.reload, all: s.all, go: s.go, root,
    /** Shu filialda shu ishga ruxsat bormi (server ham alohida tekshiradi) */
    can: (k: Perm) => canDo(m, k),
    /** Shu biznesning shu odam kira oladigan, arxivda bo'lmagan filiallari */
    branches: branchesOf(s.shops, root) }
}
export const branchesOf = (l: Membership[], root: string) => l.filter((x) => (x.shop.id === root || x.shop.parent_id === root) && !x.shop.archived_at).sort((a, b) => Number(!!a.shop.parent_id) - Number(!!b.shop.parent_id) || a.shop.name.localeCompare(b.shop.name))
/** Umumiy ko'rinish kamida ikki filial hisobotini ko'ra oladigan odamga ochiladi */
export const canAll = (l: Membership[]) => l.filter((x) => canDo(x, 'report')).length > 1
const ALL = (uid: string) => 'ombor-hamma-' + uid

export function SessionProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<Omit<SessionState, 'reload' | 'go'>>({ loading: true, user: null, membership: null, shops: [], all: false, deviceOk: null, isAdmin: false })

  const again = useRef(0)
  const reload = useCallback(async () => {
    clearTimeout(again.current)
    try {
      const user = await api.currentUser()
      if (!user) { setSt({ loading: false, user: null, membership: null, shops: [], all: false, deviceOk: null, isAdmin: false }); return }
      // O'tgan safargi do'kon ma'lum bo'lsa, qurilma ham birdan tekshiriladi: sahifa tezroq ochiladi
      const was = localStorage.getItem('ombor-oxirgi-dokon'), dev = was?.startsWith(user.id + '|') ? was.split('|')[1] : null
      const [membership, shops, isAdmin, early] = await Promise.all([api.myMembership(), api.myShops(), api.isAdmin().catch(() => false), dev ? api.registerDevice(dev, deviceKey(), deviceName()).catch(() => null) : null])
      let deviceOk: boolean | null = null
      if (membership) { deviceOk = (dev === membership.shop.id && early ? early : await api.registerDevice(membership.shop.id, deviceKey(), deviceName())) === 'ok'; localStorage.setItem('ombor-oxirgi-dokon', user.id + '|' + membership.shop.id) }
      if (membership) { cartFor(membership.shop.id); printShop(membership.shop.id) }
      const all = !!membership && localStorage.getItem(ALL(user.id)) === '1' && canAll(branchesOf(shops, membership.shop.parent_id ?? membership.shop.id))
      setSt({ loading: false, user, membership, shops, all, deviceOk, isAdmin })
    } catch (e) {
      console.error(e)
      // Aloqa uzilgani uchun kirgan odam kirish sahifasiga tushib qolmaydi: aloqa qaytguncha qayta uriniladi
      if (lost(e)) again.current = window.setTimeout(reload, 3000)
      else setSt((s) => ({ ...s, loading: false }))
    }
  }, [])

  const cur = useRef(st); cur.current = st
  const go = useCallback((id: string) => {
    const { user, membership, shops } = cur.current; if (!user || !membership) return
    // Umumiy ko'rinishda asosiy filial ochiq turadi, lekin unda savdo va ombor ishi yopiq bo'ladi
    const all = id === 'all', to = shops.find((x) => x.shop.id === (all ? membership.shop.parent_id ?? membership.shop.id : id)) ?? membership
    api.useShop(to.shop.id); localStorage.setItem(ALL(user.id), all ? '1' : '0'); cartFor(to.shop.id); printShop(to.shop.id)
    setSt((s) => ({ ...s, membership: to, all })); void reload()
  }, [reload])

  useEffect(() => { reload(); addEventListener('online', reload); const off = api.onAuthChange(() => { reload() }); return () => { off(); clearTimeout(again.current); removeEventListener('online', reload) } }, [reload])

  return <Ctx.Provider value={{ ...st, reload, go }}>{children}</Ctx.Provider>
}
