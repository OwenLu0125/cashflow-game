import { describe, expect, it } from 'vitest'
import {
  availableActions, DEFAULT_CONFIG, nearBankruptFixture, newGame, nextInt, seedToRngState, settlementBreakdown,
} from '../index.ts'
import type { GameState } from '../index.ts'
import { POLICIES } from '../sim.ts'
import { ok } from './helpers.ts'

function checkSettlement(s: GameState) {
  const breakdown = settlementBreakdown(s)
  const next = ok(s, { type: 'END_TURN', turn: s.turn })
  const report = next.log.at(-1)!

  expect(report.turn).toBe(s.turn)
  expect(breakdown).toMatchObject({
    passive: report.passive,
    baselinePassive: report.baselinePassive,
    base: report.base,
    mult: report.mult,
    salary: report.salary,
    expenses: report.expenses,
    loanInterest: report.interest,
    totalExpense: report.totalExpense,
    eventCash: report.eventCash,
  })
  expect(breakdown.netCashflow + report.payout + report.emergencyLoan).toBe(report.cashAfter - report.cashBefore)

  const lastSlot = breakdown.slots.at(-1)
  expect(breakdown.slots).toHaveLength(s.board.length)
  expect(lastSlot?.subtotal ?? 0).toBe(breakdown.base)
  expect(lastSlot?.multAfter ?? 1000).toBe(breakdown.mult)
  expect(breakdown.slots.reduce((total, slot) => total + slot.baseCashflow, 0)).toBe(breakdown.base)

  const due = s.pendingPayouts.filter((p) => p.dueTurn === s.turn)
  expect(breakdown.pendingPayoutOptions).toEqual(due.map((p) => p.payouts))
  for (const [index, payout] of due.entries()) {
    expect(breakdown.pendingPayoutOptions[index]).not.toBe(payout.payouts)
  }
  return { breakdown, next }
}

describe('settlementBreakdown', () => {
  it.each([
    { order: ['M1', 'M4'], multipliers: [1000, 1100, 1320], subtotals: [140, 140] },
    { order: ['M4', 'M1'], multipliers: [1000, 1200, 1300], subtotals: [0, 140] },
  ])('records each multiplier step in board order $order', ({ order, multipliers, subtotals }) => {
    const s = newGame('multiplier-order', { professionId: 'nurse' })
    s.board = order.map((cardId) => ({ uid: `owned-${cardId}`, cardId, boughtTurn: s.turn, purchasePrice: 0, loanId: null }))

    const { slots, mult } = settlementBreakdown(s)
    expect(slots).toEqual(order.map((cardId, slot) => {
      const uid = `owned-${cardId}`
      const multBefore = multipliers[slot]
      const multAfter = multipliers[slot + 1]
      return {
        slot, uid, cardId, multBefore, multAfter,
        baseCashflow: cardId === 'M1' ? 140 : 0,
        subtotal: subtotals[slot],
        multiplierSteps: [{
          sourceUid: uid, sourceCardId: cardId,
          reason: cardId === 'M1' ? 'multAdd' : 'multTimes',
          value: cardId === 'M1' ? 100 : 1200,
          multBefore, multAfter,
        }],
      }
    }))
    expect(mult).toBe(multipliers[2])
  })

  it.each(['nurse', 'rider', 'engineer'])('matches END_TURN for 200 seeded %s games', (professionId) => {
    let sawEventCash = false
    let sawDuePayout = false
    let sawFuturePayout = false
    for (let i = 0; i < 200; i++) {
      const seed = `settlement-${i}`
      const ctx = { config: DEFAULT_CONFIG, rng: seedToRngState(`policy:${seed}`) }
      let s = newGame(seed, { professionId })
      while (s.status.kind === 'playing') {
        if (s.phase === 'event') {
          const options = availableActions(s).eventOptions.filter((o) => o.enabled)
          const [index, rng] = nextInt(ctx.rng, options.length)
          ctx.rng = rng
          s = ok(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: options[index].id })
        }
        for (let step = 0; step < 6; step++) {
          const actions = POLICIES.random(s, ctx)
          if (!actions.length) break
          for (const action of actions) s = ok(s, action)
        }

        const { breakdown, next } = checkSettlement(s)
        sawEventCash ||= breakdown.eventCash !== 0
        sawDuePayout ||= breakdown.pendingPayoutOptions.length > 0
        sawFuturePayout ||= s.pendingPayouts.some((p) => p.dueTurn > s.turn)
        s = next
      }
    }
    expect(sawEventCash).toBe(true)
    expect(sawDuePayout).toBe(true)
    expect(sawFuturePayout).toBe(true)
  })

  it('matches the settlement that ends in bankruptcy', () => {
    const { next } = checkSettlement(nearBankruptFixture)
    expect(next.status).toMatchObject({ kind: 'lost', reason: 'bankrupt' })
  })
})
