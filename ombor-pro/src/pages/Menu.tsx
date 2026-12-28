import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { LogoutConfirm } from '../components/AccountMenu'
import { openFx, useUsd } from '../components/FxPopup'
import { formatPhone, initials, money } from '../lib/format'
import { getTheme, setTheme } from '../lib/theme'
import { v2On, versionOf } from '../lib/plan'
import { useSession, useShop } from '../session'
import { useWebState } from '../online/notify'
import { jobName } from '../net/types'
import { Mini } from '../shop/Bezak'

interface Item { t: string; s: string; ic: string; to?: string; on?: () => void; lock?: boolean; hide?: boolean }
const PLAN = '/sozlamalar?b=Tarif%20va%20qurilmalar'

export function Menu() {
  const { shop, role, user, can, branches, all } = useShop(), { isAdmin, membership } = useSession()
  const usd = useUsd(), owner = role === 'owner', v2 = v2On(shop), web = useWebState()
  const [dark, setDark] = useState(() => getTheme() === 'tun'), [bye, setBye] = useState(false)
  const days = Math.ceil((new Date(shop.paid_until + 'T23:59:59').getTime() - Date.now()) / 86400000)
  const groups: [string, Item[]][] = [
    ['Biznes', [
      { t: 'Filiallar', s: branches.length > 1 ? `${branches.length} ta filial` : "Do'konlaringiz va omborlar", ic: 'split', to: '/filiallar', hide: !owner && branches.length < 2 },
      { t: 'Mijozlar', s: 'Xaridlari, qarzi va tarixi', ic: 'users', to: '/mijozlar', hide: !can('debt') && !can('sell') && !can('report') },
      { t: 'Xodimlar', s: 'Lavozim va filiallari', ic: 'user', to: '/xodimlar', hide: !can('staff') },
      { t: "Onlayn do'kon", s: web ? `${web.open} ta ochiq buyurtma` : 'Mijozlar internetdan buyurtma beradi', ic: 'globe', to: owner ? '/onlayn' : '/savdo/onlayn', hide: !owner && !web },
    ]],
    ['Moliya', [
      { t: 'Hisobotlar', s: 'Kunlik, oylik, Excel va PDF', ic: 'chart', to: '/hisobot', hide: !can('report') },
      { t: 'Foyda', s: 'Qaysi tovar qancha foyda berdi', ic: 'up', to: '/foyda', hide: !can('profit') },
      { t: 'Daromadlar', s: 'Kassaga tushgan pul', ic: 'cash', to: '/daromad', hide: !can('report') },
      { t: 'Xarajatlar', s: 'Ijara, ish haqi, svet', ic: 'wallet', to: '/xarajat', hide: !can('profit') },
      { t: 'Kunlik tarix', s: 'Qaysi kuni nima sotilgan', ic: 'calendar', to: '/tarix', hide: !can('report') },
      { t: 'Xodimlar natijasi', s: 'Kim qancha sotdi', ic: 'trophy', to: '/foyda/xodimlar', lock: !v2, hide: !can('profit') },
      { t: 'Dollar kursi', s: shop.usd_rate ? `1 $ = ${money(shop.usd_rate)} so'm` : 'Kursni kiriting', ic: 'cash', on: openFx, hide: !usd },
    ]],
    ['Ombor', [
      { t: "Filiallararo o'tkazma", s: "Tovar jo'natish va qabul qilish", ic: 'truck', to: '/otkazma', hide: branches.length < 2 || !can('transfer') },
      { t: 'Inventarizatsiya', s: 'Tovarni sanab, farqini topish', ic: 'check', to: '/mahsulotlar/sanash', lock: !v2, hide: !can('price') },
      { t: 'Yetkazib beruvchilar', s: 'Kimdan nima olingan', ic: 'in', to: '/mahsulotlar/yetkazib', hide: !can('stock') },
      { t: 'Mahsulotlar tahlili', s: 'Yaxshi sotilgan va yotib qolgan', ic: 'star', to: '/mahsulotlar/tahlil', hide: !can('report') },
    ]],
    ['Qurilmalar', [
      { t: 'Chek printeri', s: 'Ulash va sinab ko\'rish', ic: 'printer', to: '/menyu/printerlar' },
      { t: 'Etiketka printeri', s: "O'lchami va sinov", ic: 'tag', to: '/menyu/printerlar?b=etiketka' },
      { t: 'Skaner', s: 'Shtrix-kod o\'qish', ic: 'barcode', to: '/sozlamalar?b=Uskunalar' },
      { t: 'Tarozi', s: 'Kilolik tovar uchun', ic: 'scale', to: '/sozlamalar?b=Uskunalar' },
    ]],
    ['Xavfsizlik', [
      { t: 'Zaxira nusxa', s: "Ma'lumot har kuni saqlanadi", ic: 'download', to: '/zaxira', hide: !owner },
      { t: 'Faoliyat tarixi', s: 'Kim, qachon, nima qilgan', ic: 'clock', to: '/faoliyat', hide: !owner },
      { t: 'Ruxsatlar', s: 'Xodim nimani ko\'radi', ic: 'shield', to: '/xodimlar?b=ruxsat', hide: !can('staff') },
    ]],
    ['Sozlamalar', [
      { t: "Do'kon ma'lumotlari", s: 'Nomi, telefoni, chek yozuvi', ic: 'home', to: "/sozlamalar?b=Do'kon", hide: !owner },
      { t: 'Profil', s: 'Ismingiz va parolingiz', ic: 'user', to: '/profil' },
      { t: 'Tarif', s: `${versionOf(shop).short}, ${days < 0 ? 'muddati tugagan' : `${days} kun qoldi`}`, ic: 'card', to: PLAN, hide: !owner },
      { t: "Ko'rinish", s: 'Rang va mavzu', ic: 'image', to: "/sozlamalar?b=Ko'rinish" },
      { t: 'Telegram va AI', s: 'Hisobot va yordamchi', ic: 'send', to: '/sozlamalar?b=AI%20yordamchi', hide: !owner },
      { t: 'Yordam', s: "Qo'llanma va savol yuborish", ic: 'help', to: '/yordam' },
      { t: 'Admin panel', s: "Do'konlar va to'lovlar", ic: 'shield', to: '/admin', hide: !isAdmin },
    ]],
  ]
  const row = (x: Item) => {
    const body = <><i><Icon name={x.ic} size={20} /></i><span><b>{x.t}</b><small>{x.lock ? '«Biznes» versiyasida ochiladi' : x.s}</small></span><Icon name={x.lock ? 'lock' : 'chev'} size={16} /></>
    return x.to ? <Link key={x.t} className={x.lock ? 'lock' : ''} to={x.lock ? PLAN : x.to}>{body}</Link> : <button key={x.t} type="button" onClick={x.on}>{body}</button>
  }
  return (
    <>
      <div className="head"><div><h1>Menyu<Mini /></h1></div></div>
      <Link to="/profil" className="mn-me card"><span className="avatar">{initials(user.name || 'U')}</span><span className="mn-w"><b>{user.name || 'Foydalanuvchi'}</b><small className="num">{formatPhone(user.phone)}, {jobName(role, membership?.job).toLowerCase()}</small></span>
        <span className="mn-v num"><b>{all ? 'Barcha filiallar' : shop.name}</b><small className={days < 7 ? 'warn' : ''}>{versionOf(shop).short}, {days < 0 ? 'muddati tugagan' : `${days} kun qoldi`}</small></span><Icon name="chev" size={18} /></Link>
      <div className="mg">{groups.map(([g, l]) => { const v = l.filter((x) => !x.hide); return v.length ? <section key={g}><h2>{g}</h2><div className="mg-l">{v.map(row)}
        {g === 'Sozlamalar' && <label><i><Icon name="moon" size={20} /></i><span><b>Tungi rejim</b><small>{dark ? 'Yoqilgan' : "O'chiq"}</small></span><span className="sw"><input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); setTheme(e.target.checked ? 'tun' : 'toza') }} /><i /></span></label>}</div></section> : null })}</div>
      {bye ? <LogoutConfirm onCancel={() => setBye(false)} /> : <button className="btn sec mn-out" onClick={() => setBye(true)}><Icon name="logout" size={18} />Tizimdan chiqish</button>}
    </>
  )
}
