import { describe, expect, it } from 'vitest'
import { dispatch, newGame } from '../engine.ts'
import { nextInt, seedToRngState } from '../rng.ts'
import { availableActions, netWorth, totalDebt } from '../selectors.ts'
import { playGame } from '../sim.ts'
import type { GameAction, GameState } from '../types.ts'
import { endMonth } from './helpers.ts'

/**
 * B-5 property (seeded random sequences; fast-check is not a dependency):
 * any sequence of actions that does NOT advance the month never increases
 * liquidation net worth. Cash may rise only by borrowing (debt rises by the
 * same amount) or by selling (net worth unchanged: the asset's value turns
 * into cash).
 */
function randomAction(s: GameState, r: () => number): GameAction {
  const t = s.turn
  const av = availableActions(s)
  const pick = <T>(xs: T[]): T | undefined => (xs.length ? xs[r() % xs.length] : undefined)
  switch (r() % 8) {
    case 0: return { type: 'BUY_OFFER', turn: t, offerIndex: r() % 4 }
    case 1: return { type: 'SELL_ASSET', turn: t, uid: pick(s.board.map((b) => b.uid)) ?? 'none' }
    case 2: return { type: 'MOVE_ASSET', turn: t, uid: pick(s.board.map((b) => b.uid)) ?? 'none', toIndex: r() % 5 }
    case 3: return { type: 'TAKE_LOAN', turn: t, amount: (1 + (r() % 5)) * 1000 }
    case 4: {
      const l = pick(av.repayable)
      return { type: 'REPAY_LOAN', turn: t, loanId: l?.loanId ?? 'none', amount: l ? (r() % 2 ? l.maxRepay : 1000) : 1000 }
    }
    case 5: return { type: 'REROLL_MARKET', turn: t }
    case 6: return { type: 'TAKE_LOAN', turn: t, amount: 1 + (r() % 999) } // invalid amounts
    default: return { type: 'BUY_OFFER', turn: t, offerIndex: r() % 3 }
  }
}

describe('B-5: no money creation without advancing the month', () => {
  it('holds for 300 seeded games × 40 random actions per sampled month', () => {
    let checked = 0
    for (let g = 0; g < 300; g++) {
      let rng = seedToRngState(`prop-${g}`)
      const r = () => { let v: number; [v, rng] = nextInt(rng, 1 << 30); return v }
      const prof = ['nurse', 'rider', 'engineer'][g % 3]
      // Reach a varied mid-game state: play some months with buys, then fuzz one month.
      let s = newGame(`prop-${g}`, { professionId: prof })
      const months = r() % 18
      for (let m = 0; m < months && s.status.kind === 'playing'; m++) {
        if (s.phase === 'event') s = dispatch(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'A' }).state
        if (s.phase === 'event') s = dispatch(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'B' }).state
        for (let k = 0; k < 3; k++) s = dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: r() % 3 }).state
        s = endMonth(s)
      }
      if (s.status.kind !== 'playing') continue
      if (s.phase === 'event') s = dispatch(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'B' }).state
      if (s.phase !== 'action') continue
      const turn = s.turn
      const nw0 = netWorth(s)
      for (let i = 0; i < 40; i++) {
        const action = randomAction(s, r)
        const res = dispatch(s, action)
        if (res.error) { expect(res.state).toBe(s); continue }
        const prev = s
        s = res.state
        expect(s.turn).toBe(turn)
        expect(netWorth(s)).toBeLessThanOrEqual(nw0)
        expect(netWorth(s)).toBeLessThanOrEqual(netWorth(prev))
        if (s.cash > prev.cash) {
          if (action.type === 'TAKE_LOAN') expect(totalDebt(s) - totalDebt(prev)).toBe(s.cash - prev.cash)
          else {
            expect(action.type).toBe('SELL_ASSET')
            expect(netWorth(s)).toBe(netWorth(prev))
          }
        }
        checked++
      }
    }
    expect(checked).toBeGreaterThan(500)
  })
})

describe('sim guards (B-3, reproducibility)', () => {
  it('end-turn-only never wins (300 games per profession)', () => {
    for (const p of ['nurse', 'rider', 'engineer'])
      for (let i = 0; i < 300; i++) expect(playGame(`guard-${i}`, 'endTurnOnly', p).result).not.toBe('won')
  })
  it('a seeded game replays identically', () => {
    expect(playGame('rep-1', 'arbitrage', 'engineer')).toEqual(playGame('rep-1', 'arbitrage', 'engineer'))
  })
})
