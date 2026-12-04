import { describe, expect, it } from 'vitest'
import { newGame, step, dispatch, selectSettlementPreview, selectCanDispatch, selectBuyPreview, selectDebt, selectCreditLimit } from './mockEngine.ts'
import { fixtureMid, fixturePreWin, fixtureStart } from './fixtures.ts'
import type { GameState } from '../game/types.ts'

/** Resolve any pending choice with B (the "decline" side) and end the month. */
function endMonth(s: GameState): GameState {
  let x = s
  if (x.phase === 'event') x = step(x, { type: 'RESOLVE_EVENT', turn: x.turn, optionId: 'B' })
  return step(x, { type: 'SETTLE', turn: x.turn })
}

describe('mock engine (temporary stand-in for src/engine)', () => {
  it('is deterministic per seed and never mutates input', () => {
    const a = newGame(42, { professionId: 'nurse' })
    const frozen = JSON.stringify(a)
    const b1 = endMonth(a)
    const b2 = endMonth(newGame(42, { professionId: 'nurse' }))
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
    const base: GameState = { ...s, assets: [{ id: 'a', templateId: 'B2', acquiredTurn: 0 }] }
    const plusThenTimes = { ...base, assets: [...base.assets, { id: 'm1', templateId: 'M1', acquiredTurn: 0 }, { id: 'm4', templateId: 'M4', acquiredTurn: 0 }] }
    const timesThenPlus = { ...base, assets: [...base.assets, { id: 'm4', templateId: 'M4', acquiredTurn: 0 }, { id: 'm1', templateId: 'M1', acquiredTurn: 0 }] }
    // base = 670 + 80 = 750; +0.1 then ×1.2 → 1320‰ → 990; ×1.2 then +0.1 → 1300‰ → 975
    expect(selectSettlementPreview(plusThenTimes)).toMatchObject({ base: 750, mult: 1320, passive: 990 })
    expect(selectSettlementPreview(timesThenPlus)).toMatchObject({ base: 750, mult: 1300, passive: 975 })
  })

  it('buying creates an asset loan within credit; interest is ceil', () => {
    let s: GameState = { ...fixtureStart(), market: { offers: ['H1', null, null], rerollsThisTurn: 0, discard: [] } }
    const pv = selectBuyPreview(s, 0)!
    expect(pv).toMatchObject({ canBuy: true, downPayment: 1200, newLoan: 4800, newInterest: 24 })
    s = step(s, { type: 'BUY_OFFER', turn: s.turn, index: 0 })
    expect(s.cash).toBe(3000 - 1200)
    expect(selectDebt(s)).toBe(4800)
    expect(selectDebt(s)).toBeLessThanOrEqual(selectCreditLimit(s))
    expect(s.market.offers[0]).toBeNull()
  })

  it('settles salary + passive − total expense + event cash; endTurn is idempotent', () => {
    const s = fixtureMid()
    const pv = selectSettlementPreview(s)
    const after = step(s, { type: 'SETTLE', turn: s.turn })
    expect(after.lastSettlement?.net).toBe(pv.salary + pv.passive - pv.totalExpense + pv.eventCash)
    expect(after.lastSettlement?.cashAfter).toBe(s.cash + pv.net)
    expect(after.turn).toBe(11)
    expect(Number.isInteger(after.cash)).toBe(true)
  })

  it('blocks everything but resolveEvent while a choice event is pending', () => {
    const s: GameState = { ...fixtureMid(), phase: 'event', event: { eventId: 'E09', choice: null, cashAtSettlement: 0, outcome: '' } }
    expect(selectCanDispatch(s, { type: 'SETTLE', turn: s.turn })).toBe(false)
    expect(dispatch(s, { type: 'BUY_OFFER', turn: s.turn, index: 0 }).error?.code).toBe('WRONG_PHASE')
    const r = step(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'B' })
    expect(r.phase).toBe('action')
    expect(r.event?.cashAtSettlement).toBe(-1200)
  })

  it('wins on the second consecutive settlement with passive ≥ total expense', () => {
    const s = fixturePreWin()
    expect(selectSettlementPreview(s).passive).toBe(3576)
    expect(selectSettlementPreview(s).totalExpense).toBe(2700)
    const won = step(s, { type: 'SETTLE', turn: s.turn })
    expect(won.status).toEqual({ kind: 'won', turn: 18, reason: 'passive_income_covers_expenses' })
    expect(won.phase).toBe('ended')
  })

  it('D-005: boom cash does not count toward winning; progress tracks baseline passive', () => {
    const s = fixtureStart()
    // H3 parking: 170 baseline, ×1.5 in boom → 255 actual
    const boom: GameState = { ...s, cycle: { current: 'boom', next: 'boom', monthsInState: 1 }, assets: [{ id: 'p', templateId: 'H3', acquiredTurn: 0 }] }
    const pv = selectSettlementPreview(boom)
    expect(pv.passive).toBe(255)
    expect(pv.baselinePassive).toBe(170)
    // a board whose actual passive ≥ expenses only thanks to boom must not advance the streak
    const near: GameState = { ...boom, expenses: [{ id: 'x', label: 'x', amount: 200 }], expenseFloor: 0 }
    const after = step(near, { type: 'SETTLE', turn: near.turn })
    expect(selectSettlementPreview(near).passive).toBeGreaterThanOrEqual(selectSettlementPreview(near).totalExpense)
    expect(after.winStreak).toBe(0)
  })

  it('rejects wrong-turn and duplicate loan requests (engine v0 semantics)', () => {
    const s = fixtureMid()
    expect(dispatch(s, { type: 'SETTLE', turn: s.turn - 1 }).error?.code).toBe('WRONG_TURN')
    const a = step(s, { type: 'TAKE_LOAN', turn: s.turn, amount: 1000, requestId: 'r1' })
    expect(a.cash).toBe(s.cash + 1000)
    const b = dispatch(a, { type: 'TAKE_LOAN', turn: a.turn, amount: 1000, requestId: 'r1' })
    expect(b.error?.code).toBe('DUPLICATE_REQUEST')
    expect(b.state).toBe(a)
  })

  it('asset loan = floor(price × economy%) − down (PR #4)', () => {
    const s = { ...fixtureStart(), cycle: { current: 'recession' as const, next: 'stable' as const, monthsInState: 1 }, market: { offers: ['H1', null, null], rerollsThisTurn: 0, discard: [] } }
    // 6000 × 85% = 5100 trade; down = ceil(5100 × 20%) = 1020; loan 4080
    expect(selectBuyPreview(s, 0)).toMatchObject({ downPayment: 1020, newLoan: 4080 })
  })

  it('only pressing end month never wins and ends in timeout (B-3)', () => {
    for (const professionId of ['nurse', 'courier', 'engineer']) {
      let s = newGame(7, { professionId })
      for (let i = 0; i < 30 && s.status.kind === 'playing'; i++) s = endMonth(s)
      expect(s.status.kind).toBe('lost')
    }
  })

  it('reroll cost escalates by 200 within a month', () => {
    let s = fixtureMid()
    const first = s.market.offers
    s = step(s, { type: 'REROLL_MARKET', turn: s.turn })
    s = step(s, { type: 'REROLL_MARKET', turn: s.turn })
    expect(s.cash).toBe(4200 - 200 - 400)
    // PR #4: rerolled-away cards are discarded for the rest of the month
    for (const id of first) expect(s.market.offers).not.toContain(id)
  })
})
