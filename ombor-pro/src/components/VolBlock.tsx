import { Icon } from './Icon'
import { MoneyInput } from './MoneyInput'
import { packSize, sizeRank, type SizeSet } from '../lib/kinds'
import { parseNum } from '../lib/format'

export interface Vol { q: Record<string, string>; pr: Record<string, { buy: string; sell: string }> }
/** Idishdagi tovar: 0,5 l, 1 l, 1,5 l. Tanlangan har hajm bitta qator: nechta keldi, necha puldan oldik, necha puldan sotamiz */
export function VolBlock({ sets, set, onSet, v, onChange, cur, rate, was, gain }: { sets: SizeSet[]; set: string; onSet: (id: string) => void; v: Vol; onChange: (v: Vol) => void; cur: 'UZS' | 'USD'; rate: number; was: (z: string) => { buy: string; sell: string } | null; gain: (buy: string, sell: string) => string }) {
  const s = sets.find((x) => x.id === set) ?? sets[0], on = Object.keys(v.q).sort((a, b) => sizeRank([], a) - sizeRank([], b))
  const flip = (z: string) => {
    if (z in v.q) { const { [z]: _q, ...q } = v.q, { [z]: _p, ...pr } = v.pr; onChange({ q, pr }); return }
    onChange({ q: { ...v.q, [z]: '' }, pr: { ...v.pr, [z]: was(z) ?? { buy: '', sell: '' } } })
    setTimeout(() => document.getElementById('vol-' + z)?.focus(), 30)
  }
  const own = (e: HTMLInputElement) => { const z = packSize(e.value, s.id); if (z && !(z in v.q)) flip(z); if (z) e.value = '' }
  const price = (z: string, k: 'buy' | 'sell', x: string) => onChange({ ...v, pr: { ...v.pr, [z]: { buy: v.pr[z]?.buy ?? '', sell: v.pr[z]?.sell ?? '', [k]: x } } })
  return <div className="vol">
    <div className="vol-h"><b>Hajmini bosing</b><div className="vol-t" role="tablist" aria-label="O'lchov">{sets.map((x) => <button type="button" key={x.id} role="tab" aria-selected={s.id === x.id} className={s.id === x.id ? 'on' : ''} onClick={() => onSet(x.id)}>{x.label}</button>)}</div></div>
    <div className="vol-c">{[...s.list, ...on.filter((z) => !sets.some((x) => x.list.includes(z)))].map((z) => <button type="button" key={z} className={z in v.q ? 'on' : ''} aria-pressed={z in v.q} onClick={() => flip(z)}>{z in v.q && <Icon name="check" size={16} stroke={3} />}{z}</button>)}
      <input className="fld" aria-label="Boshqa hajm" placeholder={s.id === 'vazn' ? 'Boshqa: 750 g' : 'Boshqa: 0,75 l'} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); own(e.currentTarget) } }} onBlur={(e) => own(e.currentTarget)} /></div>
    {on.length > 0 && <div className="vol-l">{on.map((z) => { const p = v.pr[z] ?? { buy: '', sell: '' }, g = gain(p.buy, p.sell); return <div className={'vol-r' + (parseNum(v.q[z]) > 0 ? ' ok' : '')} key={z}>
      <b>{z}</b>
      <label className="lb">Nechta<input id={'vol-' + z} className="fld num" inputMode="numeric" aria-label={`${z} nechta`} placeholder="0" value={v.q[z]} onChange={(e) => onChange({ ...v, q: { ...v.q, [z]: e.target.value } })} /></label>
      <label className="lb">Kirim, bittasi<MoneyInput ariaLabel={`${z} kirim narxi`} value={p.buy} onChange={(x) => price(z, 'buy', x)} cur={cur} usd={false} rate={rate} /></label>
      <label className="lb">Sotuv, bittasi<MoneyInput ariaLabel={`${z} sotuv narxi`} value={p.sell} onChange={(x) => price(z, 'sell', x)} cur={cur} usd={false} rate={rate} sell /></label>
      <span className={'vol-g num' + (g.startsWith('−') ? ' bad' : '')}>{g && <><small>Foyda</small>{g}</>}</span>
      <button type="button" className="qb" aria-label={`${z} ni olib tashlash`} onClick={() => flip(z)}><Icon name="x" size={16} /></button></div> })}</div>}
  </div>
}
