/**
 * Default config = docs/BALANCE.md (Sprint 1). Designer owns every number;
 * to retune, edit the tables in this folder and bump CONFIG_VERSION.
 */
import type { GameConfig } from '../types.ts'
import { CARDS } from './cards.ts'
import { CONFIG_VERSION, CONSTANTS } from './constants.ts'
import { EVENTS } from './events.ts'
import { PROFESSIONS } from './professions.ts'

export const DEFAULT_CONFIG: GameConfig = {
  version: CONFIG_VERSION,
  ...CONSTANTS,
  professions: PROFESSIONS,
  cards: CARDS,
  events: EVENTS,
}

const isInt = (n: unknown): boolean => typeof n === 'number' && Number.isSafeInteger(n)

/** Throws listing every problem when the config is unusable. */
export function validateConfig(c: GameConfig): void {
  const p: string[] = []
  const req = (ok: boolean, msg: string) => { if (!ok) p.push(msg) }
  for (const k of ['maxTurns', 'winStreakRequired', 'boardSlots', 'marketOffers', 'rerollBaseCost', 'rerollStepCost', 'assetLoanRateBp', 'sellBasePct', 'expenseFloorPct'] as const)
    req(isInt(c[k]) && c[k] >= 0, `${k} must be a non-negative integer`)
  req(c.maxTurns >= 1 && c.winStreakRequired >= 1 && c.boardSlots >= 1 && c.marketOffers >= 1, 'maxTurns/winStreakRequired/boardSlots/marketOffers ≥ 1')
  for (const l of [c.personalLoan, c.emergencyLoan]) req(isInt(l.step) && l.step > 0 && isInt(l.rateBp), 'loan step/rate must be integers, step > 0')
  const ids = new Set<string>()
  for (const card of c.cards) {
    req(!ids.has(card.id), `duplicate card ${card.id}`)
    ids.add(card.id)
    req(isInt(card.price) && card.price > 0 && isInt(card.cashflow), `card ${card.id}: integer price/cashflow`)
    req(isInt(card.downPaymentPct) && card.downPaymentPct > 0 && card.downPaymentPct <= 100, `card ${card.id}: downPaymentPct 1..100`)
  }
  for (const id of c.firstMonthMarket) req(ids.has(id), `firstMonthMarket: unknown card ${id}`)
  req(c.firstMonthMarket.length === c.marketOffers, 'firstMonthMarket length must equal marketOffers')
  for (const t of [1, 2, 3]) req(c.cards.some((x) => x.tier === t), `no tier ${t} cards`)
  for (const tw of c.tierWeights) req(tw.weights.every(isInt) && tw.weights.some((w) => w > 0), 'tierWeights must be integers with a positive entry')
  for (let turn = 1; turn <= c.maxTurns; turn++) req(c.tierWeights.some((t) => turn >= t.fromTurn && turn <= t.toTurn), `no tierWeights for turn ${turn}`)
  for (const e of c.events) {
    req(isInt(e.weight) && e.weight >= 1, `event ${e.id}: weight ≥ 1`)
    if (e.type === 'choice') req((e.options?.length ?? 0) >= 2, `choice event ${e.id} needs ≥ 2 options`)
    else req(!!e.effects, `event ${e.id} needs effects`)
    for (const o of e.options ?? []) for (const fx of o.effects) if (fx.type === 'gainCard') req(ids.has(fx.cardId), `event ${e.id}: unknown card ${fx.cardId}`)
  }
  req(c.professions.length > 0, 'need a profession')
  if (p.length) throw new Error(`Invalid GameConfig:\n- ${p.join('\n- ')}`)
}
