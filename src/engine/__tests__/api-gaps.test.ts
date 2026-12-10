import { describe, expect, it } from 'vitest'
import {
  availableActions, DEFAULT_CONFIG, dispatch, escapeProgress, newGame, nextInt, passiveIncome,
  previewReplace, REASON_TO_ERROR_CODE, replaceDisabledReason, seedToRngState, totalExpense,
} from '../index.ts'
import type { DisabledReason, GameAction, GameState } from '../index.ts'
import { POLICIES } from '../sim.ts'
import { ok } from './helpers.ts'

function expectAvailability(s: GameState, action: GameAction, reason: DisabledReason | undefined) {
  const result = dispatch(s, action)
  expect(result.error?.code).toBe(reason === undefined ? undefined : REASON_TO_ERROR_CODE[reason])
  return result
}

function checkReplacement(s: GameState, uid: string, offerIndex: number, snapshot: GameState) {
  const preview = previewReplace(s, uid, offerIndex)!
  expect(preview.disabledReason).toBe(replaceDisabledReason(s, uid, offerIndex))
  expect(preview.enabled).toBe(preview.disabledReason === undefined)
  const turn = s.turn
  const result = expectAvailability(s, { type: 'REPLACE_ASSET', turn, uid, offerIndex }, preview.disabledReason)
  if (result.error) {
    expect(result.state).toBe(s)
    expect(result.state).toEqual(snapshot)
  } else {
    expect(result.state.cash).toBe(preview.cashAfter)
    expect(passiveIncome(result.state)).toBe(preview.passiveAfter)
    expect(totalExpense(result.state)).toBe(preview.totalExpenseAfter)
    expect(escapeProgress(result.state)).toBe(preview.progressAfter)
    const sold = ok(s, { type: 'SELL_ASSET', turn, uid })
    const bought = ok(sold, { type: 'BUY_OFFER', turn, offerIndex })
    expect(result.state.cash).toBe(bought.cash)
    expect(result.state.loans.map((loan) => loan.principal)).toEqual(bought.loans.map((loan) => loan.principal))
  }
  return { preview, result }
}

function checkAvailability(s: GameState) {
  const av = availableActions(s)
  const turn = s.turn
  const snapshot = structuredClone(s)
  expect(av.offers).toHaveLength(s.market.offers.length)
  expect(av.sellable).toHaveLength(s.board.length)
  const event = DEFAULT_CONFIG.events.find((e) => e.id === s.event?.eventId)
  expect(av.eventOptions).toHaveLength(event?.options?.length ?? 0)
  for (const option of av.eventOptions) {
    expect(option.enabled).toBe(option.disabledReason === undefined)
    if (s.phase === 'action') expect(option.disabledReason).toBe('wrong_phase')
    expectAvailability(s, { type: 'RESOLVE_EVENT', turn, optionId: option.id }, option.disabledReason)
  }
  for (const offer of av.offers) {
    expect(offer.enabled).toBe(offer.disabledReason === undefined)
    if (s.phase === 'event') expect(offer.disabledReason).toBe('wrong_phase')
    expectAvailability(s, { type: 'BUY_OFFER', turn, offerIndex: offer.offerIndex }, offer.disabledReason)
  }
  for (const asset of av.sellable) {
    expect(asset.enabled).toBe(asset.disabledReason === undefined)
    if (s.phase === 'event') expect(asset.disabledReason).toBe('wrong_phase')
    expectAvailability(s, { type: 'SELL_ASSET', turn, uid: asset.uid }, asset.disabledReason)
    for (const offer of av.offers) checkReplacement(s, asset.uid, offer.offerIndex, snapshot)
  }
  expect(av.canReroll).toBe(av.rerollDisabledReason === undefined)
  expectAvailability(s, { type: 'REROLL_MARKET', turn }, av.rerollDisabledReason)
  expect(s).toEqual(snapshot)
}

describe('availability and replacement during seeded random play', () => {
  it.each(DEFAULT_CONFIG.professions.map((p) => p.id))('matches dispatch for 60 seeds as %s', (professionId) => {
    let eventStates = 0
    let actionStatesWithAssets = 0
    for (let seed = 0; seed < 60; seed++) {
      const ctx = { config: DEFAULT_CONFIG, rng: seedToRngState(`policy:${seed}`) }
      let s = newGame(seed, { professionId })
      while (s.turn <= 8 && s.status.kind === 'playing') {
        checkAvailability(s)
        if (s.phase === 'event') {
          eventStates++
          const options = availableActions(s).eventOptions.filter((o) => o.enabled)
          let index: number
          ;[index, ctx.rng] = nextInt(ctx.rng, options.length)
          s = ok(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: options[index].id })
          continue
        }
        if (s.board.length) actionStatesWithAssets++
        for (const action of POLICIES.random(s, ctx)) s = ok(s, action)
        s = ok(s, { type: 'END_TURN', turn: s.turn })
      }
    }
    expect(eventStates).toBeGreaterThan(0)
    expect(actionStatesWithAssets).toBeGreaterThan(0)
  }, 30_000)
})

/** Start with a genuine purchased asset, then fix the next month's market and cycle. */
function setupReplacement(soldCardId: string, offer: string | null) {
  const s = newGame('replace')
  s.salary = 5300
  s.market.offers[0] = soldCardId
  const bought = ok(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
  bought.turn++
  bought.boardSlots = 1
  bought.market.offers = [offer]
  return { s: bought, uid: bought.board[0].uid }
}

describe('REPLACE_ASSET edge cases', () => {
  it.each([
    [0, 184],
    [1, 818],
    [2, 682],
  ])('replaces slot %i in place and projects %i passive income', (slot, expectedPassive) => {
    let s = newGame('replace-order')
    s.cash = 20_000
    s.salary = 5300
    s.cycle.current = 'stable'
    s.market.offers = ['H1', 'F2', 'M4']
    for (const offerIndex of s.market.offers.keys()) {
      s = ok(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex })
    }
    s.turn++
    s.market.offers = ['M1']

    const uid = s.board[slot].uid
    const { preview, result } = checkReplacement(s, uid, 0, structuredClone(s))
    expect(preview.enabled).toBe(true)
    expect(result.state.board.map((asset) => asset.uid)).toEqual(
      s.board.map((asset, index) => index === slot ? `A${s.nextUid}` : asset.uid),
    )
    expect(result.state.board[slot].cardId).toBe('M1')
    expect(passiveIncome(result.state)).toBe(expectedPassive)
    expect(preview.passiveAfter).toBe(expectedPassive)
  })

  it('frees a slot and uses cash and credit from the sale', () => {
    const { s, uid } = setupReplacement('H1', 'H1')
    s.cycle.current = 'boom'
    s.cash = 1190
    expect(availableActions(s).offers[0].disabledReason).toBe('board_full')
    const { preview, result } = checkReplacement(s, uid, 0, structuredClone(s))
    expect(preview.enabled).toBe(true)
    expect(preview.saleProceeds).toBe(150)
    expect(preview.cashAfter).toBe(20)
    expect(result.state.board).toHaveLength(s.boardSlots)
    expect(result.state.loans.map((l) => l.principal)).toEqual([5280])
    const [asset] = result.state.board
    expect(result.state.loans[0]).toMatchObject({ id: asset.loanId, assetUid: asset.uid })
  })

  it('preserves the asset and market when the sale shortfall makes the purchase unaffordable', () => {
    const { s, uid } = setupReplacement('H1', 'F2')
    s.cycle.current = 'recession'
    s.cash = 1420
    const { preview, result } = checkReplacement(s, uid, 0, structuredClone(s))
    expect(preview.saleProceeds).toBe(-1200)
    expect(ok(s, { type: 'SELL_ASSET', turn: s.turn, uid }).cash).toBe(220)
    expect(preview.disabledReason).toBe('insufficient_cash')
    expect(preview.cashAfter).toBe(s.cash)
    expect(result.state.board[0].uid).toBe(uid)
  })

  it('can sell and re-buy a unique card', () => {
    const { s, uid } = setupReplacement('F2', 'F2')
    const { preview, result } = checkReplacement(s, uid, 0, structuredClone(s))
    expect(preview.enabled).toBe(true)
    expect(result.state.board[0].cardId).toBe('F2')
    expect(result.state.board[0].uid).not.toBe(uid)
  })

  it('rejects an asset loan that exceeds credit even after the old loan is paid', () => {
    const { s, uid } = setupReplacement('H1', 'H1')
    s.salary = 4799
    const { preview } = checkReplacement(s, uid, 0, structuredClone(s))
    expect(preview.disabledReason).toBe('credit_limit')
  })

  it.each([
    ['same_month', 'F2', 0, true],
    ['bad_index', 'F2', -1, false],
    ['bad_index', 'F2', 0.5, false],
    ['bad_index', 'F2', 1, false],
    ['sold_out', null, 0, false],
  ] as const)('rejects %s atomically (offer %s, index %s, same month %s)', (reason, offer, offerIndex, sameMonth) => {
    const { s, uid } = setupReplacement('F2', offer)
    if (sameMonth) s.board[0].boughtTurn = s.turn
    expect(checkReplacement(s, uid, offerIndex, structuredClone(s)).preview.disabledReason).toBe(reason)
  })

  it('rejects unknown assets and de-duplicates successful replacements', () => {
    const { s, uid } = setupReplacement('F2', 'D1')
    const action = { type: 'REPLACE_ASSET', turn: s.turn, uid, offerIndex: 0, requestId: 'replace' } as const
    expect(previewReplace(s, 'missing', 0)).toBeNull()
    expectAvailability(s, { ...action, uid: 'missing' }, 'not_found')
    const replaced = ok(s, action)
    const repeated = dispatch(replaced, action)
    expect(repeated.error?.code).toBe('DUPLICATE_REQUEST')
    expect(repeated.state).toBe(replaced)
  })
})

describe('explicit availability reasons', () => {
  it.each([
    ['E10', 'insufficient_cash'],
    ['E11', 'board_full'],
  ] as const)('maps the blocked %s option to %s', (eventId, reason) => {
    const { s } = setupReplacement('F2', 'D1')
    s.cash = 0
    s.phase = 'event'
    s.event = { eventId, optionId: null, resolved: false, cash: 0 }
    expect(availableActions(s).eventOptions[0].disabledReason).toBe(reason)
    checkAvailability(s)
  })

  it('reports game_over for rerolls and wrong_phase on terminal previews', () => {
    const { s, uid } = setupReplacement('F2', 'D1')
    s.phase = 'ended'
    s.status = { kind: 'won', turn: s.turn }
    const av = availableActions(s)
    expect(av.rerollDisabledReason).toBe('game_over')
    expectAvailability(s, { type: 'REROLL_MARKET', turn: s.turn }, av.rerollDisabledReason)
    expect(av.offers[0].disabledReason).toBe('wrong_phase')
    expect(av.sellable[0].disabledReason).toBe('wrong_phase')
    expect(previewReplace(s, uid, 0)?.disabledReason).toBe('wrong_phase')
  })
})
