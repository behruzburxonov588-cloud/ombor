import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { Count } from './Count'

// "12 503 500" kabi butun son sanalib chiqadi, boshqa yozuvlar o'z holicha
const whole = (v: ReactNode) => typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^-?\d{1,3}( \d{3})*$/.test(v) ? Number(v.replace(/ /g, '')) : null

// Ko'rsatkich kartochkasi: rangli belgi, nomi, katta raqam
export function Stat({ icon, tone = 'blue', label, value, sub }: { icon: string; tone?: 'blue' | 'teal' | 'red' | 'gold'; label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  const n = whole(value)
  return (
    <div className={'stat2 ' + tone}>
      <span className="s2-ic"><Icon name={icon} size={20} /></span>
      <div className="s2-t">
        <small>{label}</small>
        <b className="num">{n == null ? value : <Count n={n} />}</b>
        {sub && <span className="s2-sub num">{sub}</span>}
      </div>
    </div>
  )
}
