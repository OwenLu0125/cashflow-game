/**
 * Default game config. Every number here is PLACEHOLDER and owned by 設計 Agent.
 * To retune: edit the tables in this folder (money via `major()`), bump
 * CONFIG_VERSION, and re-run `npm test`.
 */
import type { GameConfig } from '../types.ts'
import { EVENT_CARDS, OPPORTUNITY_CARDS } from './cards.ts'
import { CONFIG_VERSION, MAX_TURNS, WIN_STREAK_REQUIRED } from './constants.ts'
import { BANK_LOAN } from './loans.ts'
import { PROFESSIONS } from './professions.ts'

export const DEFAULT_CONFIG: GameConfig = {
  version: CONFIG_VERSION,
  maxTurns: MAX_TURNS,
  winStreakRequired: WIN_STREAK_REQUIRED,
  bankLoan: BANK_LOAN,
  professions: PROFESSIONS,
  eventCards: EVENT_CARDS,
  opportunityCards: OPPORTUNITY_CARDS,
}

const isInt = (n: unknown): boolean => typeof n === 'number' && Number.isSafeInteger(n)

/** Throws with a list of problems if the config is unusable. */
export function validateConfig(config: GameConfig): void {
  const problems: string[] = []
  const req = (ok: boolean, msg: string) => { if (!ok) problems.push(msg) }
  req(isInt(config.maxTurns) && config.maxTurns >= 1, 'maxTurns must be integer ≥ 1')
  req(isInt(config.winStreakRequired) && config.winStreakRequired >= 1, 'winStreakRequired must be integer ≥ 1')
  const b = config.bankLoan
  req(isInt(b.step) && b.step > 0, 'bankLoan.step must be positive integer')
  req(isInt(b.monthlyRateBps) && b.monthlyRateBps >= 0, 'bankLoan.monthlyRateBps must be integer ≥ 0')
  req(isInt(b.maxPrincipalSalaryMultiple) && b.maxPrincipalSalaryMultiple >= 0, 'bankLoan.maxPrincipalSalaryMultiple must be integer ≥ 0')
  req(config.professions.length > 0, 'need at least one profession')
  for (const p of config.professions) {
    for (const k of ['salary', 'livingExpenses', 'startingCash'] as const) req(isInt(p[k]), `profession ${p.id}.${k} must be integer`)
    for (const l of p.startingLoans) req(isInt(l.principal) && isInt(l.monthlyRateBps), `profession ${p.id} loan must be integer`)
  }
  req(config.eventCards.length > 0 && config.opportunityCards.length > 0, 'need event and opportunity cards')
  const ids = new Set<string>()
  for (const c of [...config.eventCards, ...config.opportunityCards]) {
    req(!ids.has(c.id), `duplicate card id ${c.id}`)
    ids.add(c.id)
    req(isInt(c.weight) && c.weight >= 1, `card ${c.id} weight must be integer ≥ 1`)
  }
  for (const c of config.eventCards) {
    req(c.options.length > 0, `event ${c.id} needs ≥ 1 option`)
    const optIds = new Set(c.options.map((o) => o.id))
    req(optIds.size === c.options.length, `event ${c.id} has duplicate option ids`)
    for (const o of c.options) for (const e of o.effects) req(isInt(e.amount), `event ${c.id}/${o.id} effect amount must be integer`)
  }
  for (const c of config.opportunityCards) {
    if (c.offer.type === 'buyAsset') {
      const a = c.offer.asset
      req(isInt(a.price) && isInt(a.downPayment) && isInt(a.monthlyIncome) && isInt(a.mortgageRateBps), `asset ${a.id} numbers must be integers`)
      req(a.downPayment > 0 && a.downPayment <= a.price, `asset ${a.id}: 0 < downPayment ≤ price`)
    } else if (c.offer.type === 'buyer') {
      req(isInt(c.offer.priceBps) && c.offer.priceBps > 0, `buyer ${c.id} priceBps must be positive integer`)
    }
  }
  if (problems.length) throw new Error(`Invalid GameConfig:\n- ${problems.join('\n- ')}`)
}
