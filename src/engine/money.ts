/**
 * Integer-only money helpers. Money = integer 元 (smallest game unit).
 *
 * ROUNDING RULES (from GAME_DESIGN §2/§3, all tested):
 *  - Interest:        ceil(principal × bp / 10000)           (player pays the fraction)
 *  - Down payment:    ceil(price × buyPct × downPct / 10000) (player pays the fraction)
 *  - Purchase price:  floor(price × buyPct / 100)  (GAME_DESIGN §3, D-005)
 *  - Sale price:      floor(price × sellBasePct × sellPct / 10000) (player loses the fraction)
 *  - Passive income:  floor(base × mult / 1000); per-card factors floor.
 * Every rounding goes against the player, so no rounding loop can mint money.
 */
import type { Bp, Money } from './types.ts'

export function isMoney(value: unknown): value is Money {
  return typeof value === 'number' && Number.isSafeInteger(value)
}

export function assertMoney(value: number, label = 'money'): Money {
  if (!isMoney(value)) throw new TypeError(`${label} must be a safe integer (元), got ${value}`)
  return value
}

/** ceil(a / b) for integer a ≥ 0, b > 0. */
export function ceilDiv(a: number, b: number): number {
  if (a < 0 || b <= 0) throw new RangeError('ceilDiv expects a >= 0, b > 0')
  return Math.floor((a + b - 1) / b)
}

/** floor(a / b) for integers, b > 0 (works for negative a too). */
export function floorDiv(a: number, b: number): number {
  return Math.floor(a / b)
}

/** Monthly interest: ceil(principal × bp / 10000). 0 for principal ≤ 0. */
export function loanInterest(principal: Money, rateBp: Bp): Money {
  if (principal <= 0) return 0
  return ceilDiv(principal * rateBp, 10_000)
}

export function sum(values: readonly Money[]): Money {
  let total = 0
  for (const v of values) total += assertMoney(v)
  return total
}

/** Debug/display helper: 12345 → "12,345". */
export function formatMoney(value: Money): string {
  assertMoney(value)
  return value.toLocaleString('en-US')
}
