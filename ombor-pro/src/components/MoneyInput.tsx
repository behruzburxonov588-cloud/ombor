import { money, parseMoney } from '../lib/format'

// Narx katagi: ichida so'm / $ almashtirgich. So'mda minglar ajratiladi, dollarda tiyin (sent) ham yoziladi.
export type Cur = 'UZS' | 'USD'
export const fmtMoneyIn = (v: string, cur: Cur) => cur === 'USD' ? v.replace(/[^\d.,]/g, '').replace(',', '.') : (v.replace(/\D/g, '') ? money(parseMoney(v)) : '')

export function MoneyInput({ value, onChange, cur, onCur, usd, placeholder, ariaLabel, big, rate = 0, sell = false }: {
  value: string; onChange: (v: string) => void; cur: Cur; onCur?: (c: Cur) => void; usd: boolean; placeholder?: string; ariaLabel?: string; big?: boolean
  rate?: number; sell?: boolean   // dollarda yozilsa, ostida so'mdagi qiymati ko'rsatiladi
}) {
  const n = Number(String(value || placeholder || '').replace(/\s/g, '').replace(',', '.')) || 0
  const som = cur === 'USD' && rate > 0 && n > 0 ? (sell ? Math.ceil((n * rate) / 1000) * 1000 : Math.round(n * rate)) : 0
  return (
    <span className="mi-wrap">
    <span className={'mi' + (cur === 'USD' ? ' usd' : '') + (big ? ' big' : '')}>
      {cur === 'USD' && <span className="mi-sign">$</span>}
      <input className="num" inputMode={cur === 'USD' ? 'decimal' : 'numeric'} value={value} placeholder={placeholder ?? '0'} aria-label={ariaLabel}
        onChange={(e) => onChange(fmtMoneyIn(e.target.value, cur))} />
      {usd && onCur ? (
        <span className="mi-cur" role="radiogroup" aria-label="Valyuta">
          <button type="button" role="radio" aria-checked={cur === 'UZS'} className={cur === 'UZS' ? 'on' : ''} onClick={() => onCur('UZS')}>so'm</button>
          <button type="button" role="radio" aria-checked={cur === 'USD'} className={cur === 'USD' ? 'on' : ''} onClick={() => onCur('USD')}>$</button>
        </span>
      ) : <span className="mi-suf">{cur === 'USD' ? '' : "so'm"}</span>}
    </span>
    {cur === 'USD' && rate > 0 && <span className={'mi-som num' + (som ? '' : ' nil')}>{som ? `= ${money(som)} so'm` : '\u00a0'}</span>}
    </span>
  )
}
