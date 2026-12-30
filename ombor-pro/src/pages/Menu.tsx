import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { LogoutConfirm } from '../components/AccountMenu'
import { openFx, useUsd } from '../components/FxPopup'
import { formatPhone, initials, money } from '../lib/format'
import { v2On, versionOf } from '../lib/plan'
import { useSession, useShop } from '../session'
import { useWebState } from '../online/notify'
import { jobName } from '../net/types'
import { Mini } from '../shop/Bezak'

interface Item { t: string; s: string; ic: string; to?: string; on?: () => void; hide?: boolean }
const PLAN = '/sozlamalar?b=Tarif%20va%20qurilmalar'

export function Menu() {
  const { shop, role, user, can, branches, all } = useShop(), { isAdmin, membership } = useSession()
  const usd = useUsd(), owner = role === 'owner', v2 = v2On(shop), web = useWebState()
  const [bye, setBye] = useState(false)
  const days = Math.ceil((new Date(shop.paid_until + 'T23:59:59').getTime() - Date.now()) / 86400000)
  const groups: [string, Item[]][] = [
    ["Do'konim", [
      { t: "Onlayn do'kon", s: web ? (web.open ? `${web.open} ta ochiq buyurtma` : 'Ishlayapti') : 'Internet orqali ham soting', ic: 'globe', to: owner ? '/onlayn' : '/savdo/onlayn', hide: !owner && !web },
      { t: 'Mijozlar', s: 'Kim nima olgan', ic: 'users', to: '/mijozlar', hide: !can('debt') && !can('sell') && !can('report') },
      { t: 'Xodimlar', s: 'Sotuvchilar va ularga ruxsat', ic: 'user', to: '/xodimlar', hide: !can('staff') },
      { t: 'Filiallar', s: branches.length > 1 ? `${branches.length} ta filial` : "Boshqa do'kon yoki ombor qo'shish", ic: 'split', to: '/filiallar', hide: !owner && branches.length < 2 },
      { t: "Filialga tovar jo'natish", s: 'Biridan ikkinchisiga', ic: 'truck', to: '/otkazma', hide: branches.length < 2 || !can('transfer') },
    ]],
    ['Pul', [
      { t: 'Hisobotlar', s: 'Savdo, foyda, tushgan pul', ic: 'chart', to: '/hisobot', hide: !can('report') },
      { t: 'Xarajatlar', s: 'Ijara, ish haqi, svet', ic: 'wallet', to: '/xarajat', hide: !can('profit') },
      { t: 'Dollar kursi', s: shop.usd_rate ? `1 $ = ${money(shop.usd_rate)} so'm` : 'Kursni kiriting', ic: 'cash', on: openFx, hide: !usd },
    ]],
    ['Sozlash', [
      { t: "Do'kon ma'lumotlari", s: 'Nomi, telefoni, chek yozuvi', ic: 'home', to: "/sozlamalar?b=Do'kon", hide: !owner },
      { t: 'Printerlar', s: 'Chek va etiketka chiqarish', ic: 'printer', to: '/menyu/printerlar' },
      { t: 'Skaner va tarozi', s: "Ulash va sinab ko'rish", ic: 'barcode', to: '/sozlamalar?b=Uskunalar' },
      { t: "Ko'rinish", s: 'Rang va tungi rejim', ic: 'image', to: "/sozlamalar?b=Ko'rinish" },
      { t: 'Telegram va AI', s: 'Hisobot telefoningizga keladi', ic: 'send', to: '/sozlamalar?b=' + (v2 ? 'Telegram' : 'AI%20yordamchi'), hide: !owner },
    ]],
    ['Boshqa', [
      { t: 'Tarif', s: `${versionOf(shop).short}, ${days < 0 ? 'muddati tugagan' : `${days} kun qoldi`}`, ic: 'card', to: PLAN, hide: !owner },
      { t: 'Kim nima qildi', s: 'Hamma ish yozib boriladi', ic: 'clock', to: '/faoliyat', hide: !owner },
      { t: "Ma'lumot nusxasi", s: 'Har kuni saqlanadi', ic: 'download', to: '/zaxira', hide: !owner },
      { t: 'Yordam', s: "Qo'llanma va savol yuborish", ic: 'help', to: '/yordam' },
      { t: 'Admin panel', s: "Do'konlar va to'lovlar", ic: 'shield', to: '/admin', hide: !isAdmin },
    ]],
  ]
  const row = (x: Item) => {
    const body = <><i><Icon name={x.ic} size={20} /></i><span><b>{x.t}</b><small>{x.s}</small></span><Icon name="chev" size={16} /></>
    return x.to ? <Link key={x.t} to={x.to}>{body}</Link> : <button key={x.t} type="button" onClick={x.on}>{body}</button>
  }
  return (
    <>
      <div className="head"><div><h1>Menyu<Mini /></h1></div></div>
      <Link to="/profil" className="mn-me card"><span className="avatar">{initials(user.name || 'U')}</span><span className="mn-w"><b>{user.name || 'Foydalanuvchi'}</b><small className="num">{formatPhone(user.phone)}, {jobName(role, membership?.job).toLowerCase()}</small></span>
        <span className="mn-v num"><b>{all ? 'Barcha filiallar' : shop.name}</b><small className={days < 7 ? 'warn' : ''}>{versionOf(shop).short}, {days < 0 ? 'muddati tugagan' : `${days} kun qoldi`}</small></span><Icon name="chev" size={18} /></Link>
      <div className="mg">{groups.map(([g, l]) => { const v = l.filter((x) => !x.hide); return v.length ? <section key={g}><h2>{g}</h2><div className="mg-l">{v.map(row)}</div></section> : null })}</div>
      {bye ? <LogoutConfirm onCancel={() => setBye(false)} /> : <button className="btn sec mn-out" onClick={() => setBye(true)}><Icon name="logout" size={18} />Tizimdan chiqish</button>}
    </>
  )
}
