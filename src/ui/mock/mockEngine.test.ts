import { describe, expect, it } from 'vitest'
import { createGame, step, selectMonthlyCashflow, selectPassiveIncome, selectTotalExpenses, selectBankLoan, LOAN_CAP, LOAN_STEP } from './mockEngine.ts'
import { fixtureMid, fixturePreWin, fixtureStart } from './fixtures.ts'
import type { GameState } from '../game/types.ts'

function playMonth(s: GameState): GameState {
  let x = step(s, { type: 'roll' })
  const ok = x.hand.find((o) => o.available)
  x = ok && x.hand[0].card.deck === 'life' ? step(x, { type: 'choose', cardId: ok.card.id }) : step(x, { type: 'pass' })
  if (x.stage === 'choose') x = step(x, { type: 'choose', cardId: x.hand[x.hand.length - 1].card.id })
  return step(x, { type: 'endMonth' })
}

describe('mock engine (temporary)', () => {
  it('is deterministic for a seed and does not mutate input', () => {
    const a = createGame(42, { careerId: 'teacher' })
    const frozen = JSON.stringify(a)
    const b1 = step(a, { type: 'roll' })
    const b2 = step(createGame(42, { careerId: 'teacher' }), { type: 'roll' })
    expect(JSON.stringify(a)).toBe(frozen)
    expect(b1).toEqual(b2)
  })

  it('rejects illegal actions by returning the same state', () => {
    const s = fixtureStart()
    expect(step(s, { type: 'endMonth' })).toBe(s)
    expect(step(s, { type: 'choose', cardId: 'nope' })).toBe(s)
    expect(step(s, { type: 'takeLoan', amount: 123 })).toBe(s)
  })

  it('settles salary + passive − expenses on endMonth, all integers', () => {
    let s = fixtureMid()
    const before = s.player.cash
    const cf = selectMonthlyCashflow(s)
    s = step(s, { type: 'roll' })
    // pass or resolve without cash change if possible
    if (s.hand[0].card.deck === 'life') s = step(s, { type: 'choose', cardId: s.hand[1].card.id })
    else s = step(s, { type: 'pass' })
    const cfAfterChoice = selectMonthlyCashflow(s)
    s = step(s, { type: 'endMonth' })
    expect(Number.isInteger(s.player.cash)).toBe(true)
    expect(s.lastSettlement?.cashflow).toBe(cfAfterChoice)
    expect(s.player.cash).toBe(before + cfAfterChoice + (s.lastSettlement?.forcedLoan ?? 0))
    expect(typeof cf).toBe('number')
    expect(s.turn).toBe(10)
  })

  it('wins after the second consecutive month with passive ≥ expenses', () => {
    const s0 = fixturePreWin()
    expect(selectPassiveIncome(s0)).toBeGreaterThanOrEqual(selectTotalExpenses(s0))
    const s1 = playMonth(s0)
    expect(s1.phase).toBe('won')
    expect(s1.freedomStreak).toBe(2)
  })

  it('loans are capped and repayable', () => {
    let s = fixtureStart()
    for (let i = 0; i < 30; i++) s = step(s, { type: 'takeLoan', amount: LOAN_STEP })
    expect(selectBankLoan(s)).toBe(LOAN_CAP)
    s = step(s, { type: 'repayLoan', amount: LOAN_STEP })
    expect(selectBankLoan(s)).toBe(LOAN_CAP - LOAN_STEP)
  })

  it('ending the month repeatedly without buying never wins and ends the run', () => {
    let s = fixtureStart(7)
    for (let i = 0; i < 40 && s.phase === 'rat-race'; i++) s = playMonth(s)
    expect(s.phase === 'lost' || s.phase === 'bankrupt').toBe(true)
  })
})
