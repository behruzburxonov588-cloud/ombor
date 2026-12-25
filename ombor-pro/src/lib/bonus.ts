import type { BonusCfg, Shop } from './types'

export const SILVER = 1500000, GOLD = 5000000
export const BONUS_DEF: BonusCfg = { on: false, base: 1, silver: 2, gold: 3 }
export const bonusCfg = (s: Pick<Shop, 'settings'>): BonusCfg => ({ ...BONUS_DEF, ...(s.settings?.bonus ?? {}) })
export const level = (c: { spent: number }) => c.spent >= GOLD ? { id: 'gold' as const, name: 'Oltin' } : c.spent >= SILVER ? { id: 'silver' as const, name: 'Kumush' } : { id: 'base' as const, name: 'Oddiy' }
/** Keyingi xariddan necha foiz bonus */
export const bonusPct = (s: Pick<Shop, 'settings'>, spent: number) => { const b = bonusCfg(s); return b.on ? b[level({ spent }).id] : 0 }
