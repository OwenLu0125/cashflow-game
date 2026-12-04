import { describe, expect, it } from 'vitest'
import type { GameState } from './types.ts'

describe('engine contract stub', () => {
  it('accepts a GameState placeholder', () => {
    const state: GameState = { turn: 0, phase: 'rat-race' }
    expect(state.turn).toBe(0)
    expect(state.phase).toBe('rat-race')
  })
})
