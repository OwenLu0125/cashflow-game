import { describe, expect, it } from 'vitest'
import { createGame, step, selectSettlementPreview, selectCanDispatch, selectBuyPreview, selectDebt, selectCreditLimit } from './mockEngine.ts'
import { fixtureMid, fixturePreWin, fixtureStart } from './fixtures.ts'
import type { GameState } from '../game/types.ts'

/** Resolve any pending choice with B (the "decline" side) and end the month. */
function endMonth(s: GameState): GameState {
  let x = s
  if (x.phase === 'event') x = step(x, { type: 'resolveEvent', choice: 'B' })
  return step(x, { type: 'endTurn' })
}

describe('mock engine (temporary stand-in for src/engine)', () => {
  it('is deterministic per seed and never mutates input', () => {
    const a = createGame(42, { professionId: 'nurse' })
    const frozen = JSON.stringify(a)
    const b1 = endMonth(a)
    const b2 = endMonth(createGame(42, { professionId: 'nurse' }))
    expect(JSON.stringify(a)).toBe(frozen)
    expect(b1).toEqual(b2)
  })

  it('month 1 uses the fixed tutorial market and has no event (BALANCE §5)', () => {
    const s = fixtureStart()
    expect(s.market.offers).toEqual(['F2', 'B5', 'M1'])
    expect(s.event).toBeNull()
  })

  it('applies +mult and ×mult in board order, floored at the end (GAME_DESIGN §2)', () => {
    const s = fixtureStart()
    const base: GameState = { ...s, board: [{ uid: 'a', cardId: 'B2', boughtTurn: 0 }] }
    const plusThenTimes = { ...base, board: [...base.board, { uid: 'm1', cardId: 'M1', boughtTurn: 0 }, { uid: 'm4', cardId: 'M4', boughtTurn: 0 }] }
    const timesThenPlus = { ...base, board: [...base.board, { uid: 'm4', cardId: 'M4', boughtTurn: 0 }, { uid: 'm1', cardId: 'M1', boughtTurn: 0 }] }
    // base = 670 + 80 = 750; +0.1 then ×1.2 → 1320‰ → 990; ×1.2 then +0.1 → 1300‰ → 975
    expect(selectSettlementPreview(plusThenTimes)).toMatchObject({ base: 750, mult: 1320, passive: 990 })
    expect(selectSettlementPreview(timesThenPlus)).toMatchObject({ base: 750, mult: 1300, passive: 975 })
  })

  it('buying creates an asset loan within credit; interest is ceil', () => {
    let s = { ...fixtureStart(), market: { offers: ['H1', null, null], rerollsThisTurn: 0 } }
    const pv = selectBuyPreview(s, 0)!
    expect(pv).toMatchObject({ canBuy: true, downPayment: 1200, newLoan: 4800, newInterest: 24 })
    s = step(s, { type: 'buyOffer', index: 0 })
    expect(s.cash).toBe(3000 - 1200)
    expect(selectDebt(s)).toBe(4800)
    expect(selectDebt(s)).toBeLessThanOrEqual(selectCreditLimit(s))
    expect(s.market.offers[0]).toBeNull()
  })

  it('settles salary + passive − total expense + event cash; endTurn is idempotent', () => {
    const s = fixtureMid()
    const pv = selectSettlementPreview(s)
    const after = step(s, { type: 'endTurn' })
    expect(after.lastSettlement?.net).toBe(pv.salary + pv.passive - pv.totalExpense + pv.eventCash)
    expect(after.lastSettlement?.cashAfter).toBe(s.cash + pv.net)
    expect(after.turn).toBe(11)
    expect(Number.isInteger(after.cash)).toBe(true)
  })

  it('blocks everything but resolveEvent while a choice event is pending', () => {
    const s: GameState = { ...fixtureMid(), phase: 'event', event: { eventId: 'E09', choice: null, cashAtSettlement: 0, outcome: '' } }
    expect(selectCanDispatch(s, { type: 'endTurn' })).toBe(false)
    expect(selectCanDispatch(s, { type: 'buyOffer', index: 0 })).toBe(false)
    const r = step(s, { type: 'resolveEvent', choice: 'B' })
    expect(r.phase).toBe('action')
    expect(r.event?.cashAtSettlement).toBe(-1200)
  })

  it('wins on the second consecutive settlement with passive ≥ total expense', () => {
    const s = fixturePreWin()
    expect(selectSettlementPreview(s).passive).toBe(3576)
    expect(selectSettlementPreview(s).totalExpense).toBe(2700)
    const won = step(s, { type: 'endTurn' })
    expect(won.status).toEqual({ kind: 'won', turn: 18 })
  })

  it('only pressing end month never wins and ends in timeout (B-3)', () => {
    for (const professionId of ['nurse', 'courier', 'engineer']) {
      let s = createGame(7, { professionId })
      for (let i = 0; i < 30 && s.status.kind === 'playing'; i++) s = endMonth(s)
      expect(s.status.kind).toBe('lost')
    }
  })

  it('reroll cost escalates by 200 within a month', () => {
    let s = fixtureMid()
    s = step(s, { type: 'rerollMarket' })
    s = step(s, { type: 'rerollMarket' })
    expect(s.cash).toBe(4200 - 200 - 400)
  })
})
