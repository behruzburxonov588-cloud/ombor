import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { FxRow } from './FxPopup'
import { api } from '../lib/api'
import { formatPhone, initials, money } from '../lib/format'
import { v2On, aiOn, versionOf } from '../lib/plan'
import { useSession, useShop } from '../session'

const SEC: [string, string, string][] = [
  ["Do'kon", 'box', "Nomi, turi, chek yozuvi"], ['Xodimlar', 'users', "Sotuvchilar"], ['Uskunalar', 'printer', 'Skaner, chek, tarozi'],
  ['Telegram', 'send', 'Hisobotlar'], ['AI yordamchi', 'spark', 'Ruxsatlar'], ["Ko'rinish", 'image', 'Rang va mavzu'], ['Tarif va qurilmalar', 'device', 'Versiya, muddat'],
]

// Chiqishni tasdiqlash: kichik, bitta qatorda
function LogoutConfirm({ onCancel }: { onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="lo-row" role="alertdialog" aria-label="Hisobdan chiqish">
      <span>Chiqasizmi?</span>
      <button className="lo-no" onClick={onCancel} autoFocus>Yo'q</button>
      <button className="lo-yes" disabled={busy} onClick={() => { setBusy(true); api.signOut() }}>{busy ? '…' : 'Chiqish'}</button>
    </div>
  )
}

// Telefon: chap tomondan ochiladigan menyu
export function SideDrawer({ onClose, today }: { onClose: () => void; today: { total: number; count: number } | null }) {
  const { shop, user, role } = useShop()
  const { isAdmin } = useSession()
  const [bye, setBye] = useState(false)
  const v2 = v2On(shop)
  const days = Math.ceil((new Date(shop.paid_until + 'T23:59:59').getTime() - Date.now()) / 86400000)
  const secs = role === 'owner' ? SEC.filter(([s]) => v2 || (s !== 'Telegram' && s !== 'AI yordamchi')) : SEC.filter(([s]) => s === 'Uskunalar' || s === "Ko'rinish")
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  return (
    <div className="dr-wrap" onClick={onClose}>
      <aside className="dr" role="dialog" aria-label="Menyu" onClick={(e) => e.stopPropagation()}>
        <div className="dr-brand">
          <Logo size={34} />
          <div><b>Ombor Pro</b><small>{shop.name}</small></div>
          <button className="dr-x" aria-label="Yopish" onClick={onClose}><Icon name="x" size={20} /></button>
        </div>

        <div className="dr-me">
          <span className="avatar">{initials(user.name || 'U')}</span>
          <div className="dr-who"><b>{user.name}</b><small className="num">{user.phone ? formatPhone(user.phone) : ''}</small></div>
          <span className={'dr-role' + (role === 'owner' ? ' own' : '')}>{role === 'owner' ? 'Ega' : 'Sotuvchi'}</span>
        </div>
        <div className="dr-stats num">
          <span><small>Bugun</small><b>{money(today?.total ?? 0)}</b><em>{today?.count ?? 0} chek</em></span>
          <span><small>Versiya</small><b>{versionOf(shop).short}</b><em>{versionOf(shop).n}-versiya</em></span>
          <span className={days < 7 ? 'warn' : ''}><small>Muddat</small><b>{days < 0 ? 'Tugagan' : days + ' kun'}</b><em>qoldi</em></span>
        </div>

        <div className="dr-scroll">
          <FxRow className="dr-fx" onOpen={onClose} />
          {aiOn(shop) && <button className="dr-ai" onClick={() => { onClose(); window.dispatchEvent(new Event('ombor-ai')) }}>
            <span className="ais-ic"><Icon name="spark" size={18} /></span><span><b>AI yordamchi</b><small>Savol bering yoki kirim qo'shing</small></span><Icon name="chev" size={18} />
          </button>}
          <div className="dr-h">Sozlamalar</div>
          <nav className="dr-list">
            {secs.map(([s, ic, sub]) => (
              <Link key={s} to={`/sozlamalar?b=${encodeURIComponent(s)}`} onClick={onClose}><span className="dr-ic"><Icon name={ic} size={18} /></span><span><b>{s}</b><small>{sub}</small></span><Icon name="chev" size={16} /></Link>
            ))}
          </nav>
          {isAdmin && <>
            <div className="dr-h">Boshqaruv</div>
            <nav className="dr-list"><Link to="/admin" onClick={onClose}><span className="dr-ic adm"><Icon name="shield" size={18} /></span><span><b>Admin panel</b><small>Do'konlar, to'lovlar, kodlar</small></span><Icon name="chev" size={16} /></Link></nav>
          </>}
        </div>

        <div className="dr-foot">
          {bye ? <LogoutConfirm onCancel={() => setBye(false)} />
            : <><span className="dr-ver">Ombor Pro · {versionOf(shop).n}-versiya</span><button className="dr-out" onClick={() => setBye(true)}><Icon name="logout" size={16} />Chiqish</button></>}
        </div>
      </aside>
    </div>
  )
}

// Kompyuter: chap pastdagi profil tugmasi va undan ochiladigan menyu
export function MeMenu() {
  const { user, role } = useShop()
  const { isAdmin } = useSession()
  const [open, setOpen] = useState(false)
  const [bye, setBye] = useState(false)
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && (setOpen(false), setBye(false))
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [open])
  return (
    <div className="mem">
      {open && <div className="mem-bg" onClick={() => { setOpen(false); setBye(false) }} />}
      {open && <div className="mem-pop" role="menu">
        {<>
          <div className="mem-head"><span className="avatar">{initials(user.name || 'U')}</span><div><b>{user.name}</b><small className="num">{user.phone ? formatPhone(user.phone) : ''}</small></div></div>
          <Link role="menuitem" to="/sozlamalar" onClick={() => setOpen(false)}><Icon name="gear" size={18} />Sozlamalar</Link>
          <Link role="menuitem" to="/sozlamalar?b=Uskunalar" onClick={() => setOpen(false)}><Icon name="printer" size={18} />Uskunalar</Link>
          {isAdmin && <Link role="menuitem" to="/admin" onClick={() => setOpen(false)}><Icon name="shield" size={18} />Admin panel</Link>}
          <div className="mem-sep" />
          {bye ? <LogoutConfirm onCancel={() => setBye(false)} /> : <button role="menuitem" className="mem-out" onClick={() => setBye(true)}><Icon name="logout" size={18} />Chiqish</button>}
        </>}
      </div>}
      <button className={'mem-btn' + (open ? ' on' : '')} onClick={() => { setOpen(!open); setBye(false) }} aria-haspopup="menu" aria-expanded={open}>
        <span className="avatar">{initials(user.name || 'U')}</span>
        <span className="mem-who"><b>{user.name}</b><small>{role === 'owner' ? "Do'kon egasi" : 'Sotuvchi'}</small></span>
        <Icon name="chev" size={16} />
      </button>
    </div>
  )
}
