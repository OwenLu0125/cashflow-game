import { describe, expect, it } from 'vitest'
import { dispatch } from '../engine.ts'
import { midGameFixture, nearBankruptFixture, newGameFixture, oneTurnBeforeWinFixture } from '../index.ts'
import { totalDebt } from '../selectors.ts'
import { nonIntegers } from './helpers.ts'

describe('fixtures (rebalanced config)', () => {
  it('all four are integer-only playing states in the action phase', () => {
    for (const f of [newGameFixture, midGameFixture, oneTurnBeforeWinFixture, nearBankruptFixture]) {
      expect(nonIntegers(f)).toEqual([])
      expect(f.status.kind).toBe('playing')
      expect(f.phase).toBe('action')
    }
  })
  it('oneTurnBeforeWinFixture: winStreak 1 and END_TURN wins', () => {
    expect(oneTurnBeforeWinFixture.winStreak).toBe(1)
    const r = dispatch(oneTurnBeforeWinFixture, { type: 'END_TURN', turn: oneTurnBeforeWinFixture.turn })
    expect(r.error).toBeUndefined()
    expect(r.state.status.kind).toBe('won')
  })
  it('nearBankruptFixture: one END_TURN ends the game lost/bankrupt', () => {
    const f = nearBankruptFixture
    expect(f.profession.id).toBe('rider')
    expect(f.turn).toBe(12)
    expect(f.event?.eventId).toBe('E04') // the bad event is already drawn
    expect(f.event?.cash).toBe(-1300)
    expect(totalDebt(f)).toBeGreaterThan(0)
    const r = dispatch(f, { type: 'END_TURN', turn: f.turn })
    expect(r.error).toBeUndefined()
    expect(r.state.status).toEqual({ kind: 'lost', turn: 12, reason: 'bankrupt' })
    expect(r.state.cash).toBeLessThan(0)
    expect(r.state.phase).toBe('ended')
  })
})
