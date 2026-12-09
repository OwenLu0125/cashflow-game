import { describe, expect, it } from 'vitest'
import { createGameStore, dispatch, newGame, step } from '../engine.ts'
import { midGameFixture, newGameFixture, oneTurnBeforeWinFixture } from '../fixtures.ts'
import { loanInterest } from '../money.ts'
import { nextUint32, seedToRngState } from '../rng.ts'
import { availableActions, isWinConditionMet, passiveIncome, totalDebt } from '../selectors.ts'
import type { GameState } from '../types.ts'
import { endMonth, nonIntegers, ok } from './helpers.ts'

describe('rng & money', () => {
  it('mulberry32 is deterministic per seed', () => {
    const seq = (seed: string) => {
      let s = seedToRngState(seed)
      return Array.from({ length: 10 }, () => { let v: number; [v, s] = nextUint32(s); return v })
    }
    expect(seq('a')).toEqual(seq('a'))
    expect(seq('a')).not.toEqual(seq('b'))
  })
  it('interest rounds up (ceil) and is never 0 for a positive principal', () => {
    expect(loanInterest(1000, 150)).toBe(15)
    expect(loanInterest(1, 50)).toBe(1)
    expect(loanInterest(0, 300)).toBe(0)
  })
})

describe('newGame', () => {
  it('is deterministic, JSON-safe, integer-only', () => {
    const a = newGame('seed-1', { professionId: 'engineer' })
    expect(newGame('seed-1', { professionId: 'engineer' })).toEqual(a)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
    expect(nonIntegers(a)).toEqual([])
    expect(a.turn).toBe(1)
    expect(a.phase).toBe('action')
    expect(a.status).toEqual({ kind: 'playing' })
    expect(a.market.offers).toEqual(['F2', 'B5', 'M1'])
    expect(a.event).toBeNull()
    expect(a.cycle.current).toBe('stable')
  })
  it('same seed + same actions → identical states for a whole game', () => {
    const playSafe = () => {
      let s = newGame('det', { professionId: 'nurse' })
      while (s.status.kind === 'playing') {
        if (s.phase === 'event') s = ok(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'B' })
        s = dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 }).state
        s = ok(s, { type: 'END_TURN', turn: s.turn })
        expect(nonIntegers(s)).toEqual([])
      }
      return s
    }
    expect(playSafe()).toEqual(playSafe())
  })
})

describe('idempotency & phase machine', () => {
  it('dispatch never mutates input; rejection returns the same reference', () => {
    const s0 = newGame('imm')
    const snap = structuredClone(s0)
    const s1 = ok(s0, { type: 'BUY_OFFER', turn: 1, offerIndex: 0 })
    expect(s0).toEqual(snap)
    expect(s1.board).toHaveLength(1)
    const bad = dispatch(s0, { type: 'END_TURN', turn: 2 })
    expect(bad.error?.code).toBe('WRONG_TURN')
    expect(bad.state).toBe(s0)
    expect(step(s0, { type: 'END_TURN', turn: 2 })).toBe(s0)
  })
  it('a repeated END_TURN never settles twice', () => {
    const s0 = newGame('dup-end')
    const s1 = ok(s0, { type: 'END_TURN', turn: 1 })
    const again = dispatch(s1, { type: 'END_TURN', turn: 1 })
    expect(again.error?.code).toBe('WRONG_TURN')
    expect(again.state).toBe(s1)
    expect(s1.log).toHaveLength(1)
    expect(s1.cash).toBe(s0.cash + s0.salary - 2600)
  })
  it('a repeated BUY_OFFER never buys twice', () => {
    const s1 = ok(newGame('dup-buy'), { type: 'BUY_OFFER', turn: 1, offerIndex: 1 })
    const r = dispatch(s1, { type: 'BUY_OFFER', turn: 1, offerIndex: 1 })
    expect(r.error?.code).toBe('NOT_ALLOWED')
    expect(r.state.board).toHaveLength(1)
  })
  it('a repeated requestId is applied once', () => {
    const s0 = newGame('dup-loan', { professionId: 'engineer' })
    const a = { type: 'TAKE_LOAN', turn: 1, amount: 1000, requestId: 'r1' } as const
    const s1 = ok(s0, a)
    const r = dispatch(s1, a)
    expect(r.error?.code).toBe('DUPLICATE_REQUEST')
    expect(totalDebt(r.state)).toBe(1000)
  })
  it('a choice event blocks other actions until resolved', () => {
    let s = newGame('choice-search', { professionId: 'nurse' })
    for (let i = 0; i < 24 && s.phase !== 'event' && s.status.kind === 'playing'; i++) s = endMonth(s)
    expect(s.phase).toBe('event')
    expect(dispatch(s, { type: 'END_TURN', turn: s.turn }).error?.code).toBe('WRONG_PHASE')
    expect(availableActions(s).eventOptions.length).toBeGreaterThanOrEqual(2)
  })
  it('store ignores rejected actions and notifies accepted ones', () => {
    const store = createGameStore('store')
    let n = 0
    const unsub = store.subscribe(() => { n++ })
    store.dispatch({ type: 'END_TURN', turn: 9 })
    expect(n).toBe(0)
    store.dispatch({ type: 'END_TURN', turn: 1 })
    expect(n).toBe(1)
    unsub()
    store.dispatch({ type: 'END_TURN', turn: store.getState().turn })
    expect(n).toBe(1)
  })
})

describe('win & lose', () => {
  it('end-turn-only: passive stays 0, never wins, times out at 24', () => {
    for (const professionId of ['nurse', 'rider', 'engineer']) {
      let s = newGame(`eto-${professionId}`, { professionId })
      while (s.status.kind === 'playing') {
        if (s.phase === 'event') s = ok(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'B' })
        s = ok(s, { type: 'END_TURN', turn: s.turn })
      }
      expect(passiveIncome(s)).toBe(0)
      expect(s.status.kind).toBe('lost')
      if (s.status.kind === 'lost') expect(['timeout', 'bankrupt']).toContain(s.status.reason)
    }
  })
  it('win needs 2 consecutive settlements (oneTurnBeforeWinFixture)', () => {
    expect(oneTurnBeforeWinFixture.winStreak).toBe(1)
    expect(isWinConditionMet(oneTurnBeforeWinFixture)).toBe(true)
    const won = ok(structuredClone(oneTurnBeforeWinFixture) as GameState, { type: 'END_TURN', turn: oneTurnBeforeWinFixture.turn })
    expect(won.status).toEqual({ kind: 'won', turn: oneTurnBeforeWinFixture.turn })
    expect(won.phase).toBe('ended')
    expect(dispatch(won, { type: 'END_TURN', turn: won.turn }).error?.code).toBe('GAME_OVER')
  })
  it('bankrupt when cash < 0 and credit cannot cover it', () => {
    const s = structuredClone(newGame('bk', { professionId: 'rider' })) as GameState
    s.cash = -100_000
    const r = ok(s, { type: 'END_TURN', turn: 1 })
    expect(r.status).toEqual({ kind: 'lost', turn: 1, reason: 'bankrupt' })
  })
  it('negative cash is covered by an emergency loan in 1,000 steps when credit allows', () => {
    const s = structuredClone(newGame('em', { professionId: 'engineer' })) as GameState
    s.cash = -2_000 // engineer nets +400/month; credit limit = 1 × 3,900 → 2,000 emergency loan fits
    const r = ok(s, { type: 'END_TURN', turn: 1 })
    expect(r.status.kind).toBe('playing')
    expect(r.cash).toBeGreaterThanOrEqual(0)
    expect(r.lastSettlement!.emergencyLoan % 1000).toBe(0)
    expect(r.loans.find((l) => l.kind === 'emergency')?.rateBp).toBe(800)
  })
})

describe('fixtures', () => {
  it('are valid integer-only playing states', () => {
    for (const f of [newGameFixture, midGameFixture, oneTurnBeforeWinFixture]) {
      expect(nonIntegers(f)).toEqual([])
      expect(f.status.kind).toBe('playing')
      expect(f.phase).toBe('action')
    }
    expect(newGameFixture.turn).toBe(1)
    expect(midGameFixture.turn).toBe(11)
  })
})
