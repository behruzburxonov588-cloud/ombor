import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { LogoutConfirm } from '../components/AccountMenu'
import { openFx, useUsd } from '../components/FxPopup'
import { formatPhone, initials, money } from '../lib/format'
import { getTheme, setTheme } from '../lib/theme'
import { openShop } from '../lib/branch'
import { v2On, v3On, versionOf } from '../lib/plan'
import { useSession, useShop } from '../session'

interface Item { t: string; s: string; ic: string; to?: string; on?: () => void; need?: number; hide?: boolean }

export function Menu() {
  const { shop, role, user } = useShop(), { isAdmin, shops } = useSession()
  const usd = useUsd(), owner = role === 'owner', v2 = v2On(shop)
  const [dark, setDark] = useState(() => getTheme() === 'tun')
  const [bye, setBye] = useState(false)
  const days = Math.ceil((new Date(shop.paid_until + 'T23:59:59').getTime() - Date.now()) / 86400000)
  const groups: [string, Item[]][] = [
    ['Pul hisobi', [
      { t: 'Hisobotlar', s: "Savdo, foyda, grafik, Excel va PDF", ic: 'chart', to: '/hisobot' },
      { t: 'Foyda', s: "Qaysi tovar qancha foyda berdi", ic: 'up', to: '/foyda', hide: !owner },
      { t: 'Daromadlar', s: 'Kassaga tushgan pul', ic: 'cash', to: '/daromad' },
      { t: 'Xarajatlar', s: 'Ijara, ish haqi, svet va boshqa', ic: 'wallet', to: '/xarajat', hide: !owner },
      { t: 'Kunlik tarix', s: 'Qaysi kuni nima sotilgan, nima kelgan', ic: 'calendar', to: '/tarix' },
    ]],
    ["Mijoz va xodimlar", [
      { t: 'Mijozlar', s: 'Xaridlari, bonusi, qarzi', ic: 'users', to: '/mijozlar', need: 2 },
      { t: 'Xodimlar', s: "Sotuvchi qo'shish, bloklash", ic: 'user', to: '/sozlamalar?b=Xodimlar', hide: !owner },
      { t: 'Xodimlar natijasi', s: 'Kim qancha sotdi', ic: 'trophy', to: '/foyda/xodimlar', need: 2, hide: !owner },
      { t: 'Filiallar', s: "Hamma do'konlar hisoboti", ic: 'split', to: '/filiallar', need: 3, hide: !owner },
    ]],
    ['Sozlash', [
      { t: 'Sozlamalar', s: "Do'kon, skaner, Telegram, tarif", ic: 'gear', to: '/sozlamalar' },
      { t: 'Printerlar', s: 'Chek va etiketka printeri', ic: 'printer', to: '/menyu/printerlar' },
      { t: 'Dollar kursi', s: shop.usd_rate ? `1 $ = ${money(shop.usd_rate)} so'm` : 'Kursni kiriting', ic: 'cash', on: openFx, hide: !usd },
      { t: 'Zaxira nusxa', s: "Ma'lumotni faylga saqlash", ic: 'download', to: '/zaxira', hide: !owner },
      { t: 'Faoliyat tarixi', s: 'Kim nima qilgan', ic: 'clock', to: '/faoliyat', hide: !owner },
      { t: 'Yordam', s: "Qanday ishlatish, qo'llanma", ic: 'help', to: '/yordam' },
      { t: 'Admin panel', s: "Do'konlar va to'lovlar", ic: 'shield', to: '/admin', hide: !isAdmin },
    ]],
  ]
  return (
    <>
      <div className="head"><div><h1>Menyu</h1></div></div>
      <Link to="/profil" className="mn-me card"><span className="avatar">{initials(user.name || 'U')}</span><span className="mn-w"><b>{user.name || 'Foydalanuvchi'}</b><small className="num">{formatPhone(user.phone)}, {owner ? "do'kon egasi" : 'sotuvchi'}</small></span>
        <span className="mn-v num"><b>{shop.name}</b><small className={days < 7 ? 'warn' : ''}>{versionOf(shop).short}, {days < 0 ? 'muddati tugagan' : `${days} kun qoldi`}</small></span><Icon name="chev" size={18} /></Link>
      {shops.length > 1 && <section><h2 className="mn-h">Do'konlar</h2><div className="mn-g">{shops.map((m) => <button key={m.shop.id} disabled={m.shop.id === shop.id} onClick={() => openShop(m.shop.id)}><i><Icon name={m.shop.id === shop.id ? 'check' : 'home'} /></i><span><b>{m.shop.name}</b><small>{m.shop.id === shop.id ? 'Hozir ochiq' : m.shop.address || "O'tish"}</small></span></button>)}</div></section>}
      {groups.map(([g, items]) => <section key={g}><h2 className="mn-h">{g}</h2><div className="mn-g">
        {items.filter((x) => !x.hide).map((x) => {
          const lock = x.need && !(x.need === 2 ? v2 : v3On(shop))
          const body = <><i><Icon name={x.ic} /></i><span><b>{x.t}</b><small>{lock ? `${x.need}-versiyada ochiladi` : x.s}</small></span>{lock && <Icon name="lock" size={16} />}</>
          return x.to ? <Link key={x.t} className={lock ? 'lock' : ''} to={lock ? '/sozlamalar?b=Tarif%20va%20qurilmalar' : x.to}>{body}</Link> : <button key={x.t} onClick={x.on}>{body}</button>
        })}
        {g === 'Sozlash' && <label className="mn-sw"><i><Icon name="moon" /></i><span><b>Tungi rejim</b><small>{dark ? 'Yoqilgan' : "O'chiq"}</small></span><span className="sw"><input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); setTheme(e.target.checked ? 'tun' : 'toza') }} /><i /></span></label>}
      </div></section>)}
      {bye ? <LogoutConfirm onCancel={() => setBye(false)} /> : <button className="btn sec mn-out" onClick={() => setBye(true)}><Icon name="logout" size={18} />Tizimdan chiqish</button>}
    </>
  )
}
