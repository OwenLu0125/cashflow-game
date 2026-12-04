import { describe, expect, it } from 'vitest'
import { midGameFixture, newGameFixture, oneTurnBeforeWinFixture } from '../fixtures.ts'
import { isWinConditionMet } from '../selectors.ts'
import { allIntegers, defaultTurn } from './helpers.ts'

describe('fixtures', () => {
  it('are valid, integer-only, JSON-safe states', () => {
    for (const f of [newGameFixture, midGameFixture, oneTurnBeforeWinFixture]) {
      expect(allIntegers(f)).toEqual([])
      expect(JSON.parse(JSON.stringify(f))).toEqual(f)
      expect(f.status.kind).toBe('playing')
      expect(f.phase).toBe('draw')
    }
  })
  it('newGameFixture is turn 1', () => {
    expect(newGameFixture.turn).toBe(1)
    expect(newGameFixture.history).toHaveLength(0)
  })
  it('midGameFixture is mid-run with history', () => {
    expect(midGameFixture.turn).toBe(9)
    expect(midGameFixture.history).toHaveLength(8)
  })
  it('oneTurnBeforeWinFixture wins on the next settlement', () => {
    expect(oneTurnBeforeWinFixture.winStreak).toBe(1)
    expect(isWinConditionMet(oneTurnBeforeWinFixture)).toBe(true)
    const next = defaultTurn(structuredClone(oneTurnBeforeWinFixture))
    expect(next.status.kind).toBe('won')
  })
})
