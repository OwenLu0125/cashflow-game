/**
 * Integer-only money helpers.
 *
 * Money is always an integer count of MINOR units (1 major = 100 minor).
 * Every helper asserts integer inputs and returns integers.
 *
 * ROUNDING RULES (explicit, tested):
 *  - Loan interest (monthly payment) rounds UP to the next minor unit
 *    (lender's favour), so no loan size yields free money / zero interest.
 *  - Sale proceeds from a percentage (bps) offer round DOWN (buyer's favour),
 *    so selling can never mint fractional gains.
 */

import type { Bps, Money } from './types.ts'

export const MINOR_PER_MAJOR = 100
const BPS_DENOMINATOR = 10_000

export function isMoney(value: unknown): value is Money {
  return typeof value === 'number' && Number.isSafeInteger(value)
}

export function assertMoney(value: number, label = 'money'): Money {
  if (!isMoney(value)) throw new TypeError(`${label} must be a safe integer (minor units), got ${value}`)
  return value
}

/** Config helper: whole major units → minor units. `major(5000)` = 500000. */
export function major(amount: number): Money {
  if (!Number.isSafeInteger(amount)) throw new TypeError(`major(): integer major units required, got ${amount}`)
  return amount * MINOR_PER_MAJOR
}

export function sum(values: readonly Money[]): Money {
  let total = 0
  for (const v of values) total += assertMoney(v)
  return assertMoney(total, 'sum')
}

/** ceil(a / b) for non-negative integer a and positive integer b. */
export function ceilDiv(a: number, b: number): number {
  if (a < 0 || b <= 0) throw new RangeError('ceilDiv expects a >= 0, b > 0')
  return Math.floor((a + b - 1) / b)
}

/** amount * bps / 10000, rounded down. */
export function applyBpsFloor(amount: Money, bps: Bps): Money {
  assertMoney(amount)
  return Math.floor((amount * bps) / BPS_DENOMINATOR)
}

/** amount * bps / 10000, rounded up (amount must be ≥ 0). */
export function applyBpsCeil(amount: Money, bps: Bps): Money {
  assertMoney(amount)
  return ceilDiv(amount * bps, BPS_DENOMINATOR)
}

/** Monthly interest on a loan. Rounds UP (see header). 0 principal → 0. */
export function loanInterest(principal: Money, monthlyRateBps: Bps): Money {
  if (principal <= 0) return 0
  return applyBpsCeil(principal, monthlyRateBps)
}

/** Debug/display helper: 123456 → "1,234.56". Negative keeps the sign. */
export function formatMoney(minor: Money): string {
  assertMoney(minor)
  const sign = minor < 0 ? '-' : ''
  const abs = Math.abs(minor)
  const whole = Math.floor(abs / MINOR_PER_MAJOR)
  const frac = abs % MINOR_PER_MAJOR
  return `${sign}${whole.toLocaleString('en-US')}.${String(frac).padStart(2, '0')}`
}
