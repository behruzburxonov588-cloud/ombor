import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { Mini } from '../shop/Bezak'

/** Ichki sahifa sarlavhasi: orqaga qaytish har doim bir joyda */
export function PageHead({ title, sub, back, children }: { title: string; sub?: ReactNode; back?: string; children?: ReactNode }) {
  return (
    <div className="head">
      {back && <Link className="back" to={back} aria-label="Orqaga"><Icon name="back" size={22} /></Link>}
      <div><h1>{title}<Mini /></h1>{sub && <div className="sub">{sub}</div>}</div>
      {children && <div className="head-acts">{children}</div>}
    </div>
  )
}
