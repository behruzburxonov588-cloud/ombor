import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { api } from '../lib/api'
import { formatPhone, initials } from '../lib/format'
import { openShop } from '../lib/branch'
import { useSession, useShop } from '../session'

// Chiqishni tasdiqlash: kichik, bitta qatorda
export function LogoutConfirm({ onCancel }: { onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="lo-row" role="alertdialog" aria-label="Hisobdan chiqish">
      <span>Chiqasizmi?</span>
      <button className="lo-no" onClick={onCancel} autoFocus>Yo'q</button>
      <button className="lo-yes" disabled={busy} onClick={() => { setBusy(true); api.signOut() }}>{busy ? '…' : 'Chiqish'}</button>
    </div>
  )
}

// Kompyuter: chap pastdagi profil tugmasi va undan ochiladigan menyu
export function MeMenu() {
  const { user, role, shop } = useShop()
  const { isAdmin, shops } = useSession()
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
          {shops.length > 1 && <>{shops.map((m) => <button key={m.shop.id} role="menuitem" disabled={m.shop.id === shop.id} onClick={() => openShop(m.shop.id)}><Icon name={m.shop.id === shop.id ? 'check' : 'box'} size={18} />{m.shop.name}</button>)}<div className="mem-sep" /></>}
          <Link role="menuitem" to="/profil" onClick={() => setOpen(false)}><Icon name="user" size={18} />Profil</Link>
          <Link role="menuitem" to="/sozlamalar" onClick={() => setOpen(false)}><Icon name="gear" size={18} />Sozlamalar</Link>
          <Link role="menuitem" to="/menyu/printerlar" onClick={() => setOpen(false)}><Icon name="printer" size={18} />Printerlar</Link>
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
