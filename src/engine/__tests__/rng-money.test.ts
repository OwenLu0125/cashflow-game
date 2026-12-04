import { describe, expect, it } from 'vitest'
import { applyBpsFloor, formatMoney, loanInterest, major } from '../money.ts'
import { nextInt, nextUint32, seedToRngState } from '../rng.ts'

describe('rng', () => {
  it('is deterministic for the same seed', () => {
    const seq = (seed: string) => {
      let s = seedToRngState(seed)
      const out: number[] = []
      for (let i = 0; i < 20; i++) { let v: number; [v, s] = nextUint32(s); out.push(v) }
      return out
    }
    expect(seq('abc')).toEqual(seq('abc'))
    expect(seq('abc')).not.toEqual(seq('abd'))
  })
  it('nextInt stays in range', () => {
    let s = seedToRngState(1)
    for (let i = 0; i < 1000; i++) {
      let v: number
      ;[v, s] = nextInt(s, 7)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(7)
      expect(Number.isInteger(v)).toBe(true)
    }
  })
})

describe('money', () => {
  it('major() converts to integer minor units', () => {
    expect(major(5000)).toBe(500000)
    expect(() => major(1.5)).toThrow()
  })
  it('loan interest rounds UP to a whole minor unit', () => {
    expect(loanInterest(100_000, 100)).toBe(1000) // exact
    expect(loanInterest(1, 100)).toBe(1) // 0.01 → 1, never free
    expect(loanInterest(150, 50)).toBe(1) // 0.75 → 1
    expect(loanInterest(0, 100)).toBe(0)
  })
  it('splitting principal never lowers total interest (no rounding exploit)', () => {
    for (const p of [1, 99, 12345, 1_000_00, 7_777_77]) {
      const whole = loanInterest(p, 100)
      const a = Math.floor(p / 3)
      const parts = loanInterest(a, 100) + loanInterest(a, 100) + loanInterest(p - 2 * a, 100)
      expect(parts).toBeGreaterThanOrEqual(whole)
    }
  })
  it('bps sale price rounds down', () => {
    expect(applyBpsFloor(333, 13000)).toBe(432) // 432.9 → 432
  })
  it('formats minor units', () => {
    expect(formatMoney(123456)).toBe('1,234.56')
    expect(formatMoney(-5)).toBe('-0.05')
  })
})
