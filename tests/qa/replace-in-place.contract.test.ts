import { describe, expect, it } from 'vitest'
import { boardPassive, floorDiv, SPEC, type CardSpec, type PassiveResult } from './oracle.ts'
import {
  addAsset,
  cardOf,
  craft,
  loadEngine,
  makeRng,
  midGameBase,
  must,
  pick,
  resolveEventAction,
  rint,
  type QaAction,
  type QaState,
} from './qa-harness.ts'

interface ReplacePreview {
  enabled: boolean
  passiveAfter: number
  multAfter?: number
  baseAfter?: number
}

interface WalkActions {
  offers: { offerIndex: number; enabled: boolean }[]
  canMove: boolean
  canReroll: boolean
  canEndTurn: boolean
}

const engine = await loadEngine()
const { mod } = engine
const replaceAvailable = typeof mod.previewReplace === 'function'
const previewReplace = mod.previewReplace as (state: QaState, uid: string, offerIndex: number) => ReplacePreview | null
const settlementBreakdown = mod.settlementBreakdown as (state: QaState) => Omit<PassiveResult, 'cards'> & { slots: unknown[] }
const availableActions = mod.availableActions as (state: QaState) => WalkActions

function context(state: QaState): Parameters<typeof boardPassive>[1] {
  return { cycle: state.cycle.current, digitalPct: state.profession.digitalCashflowPct }
}

function oracleSlots(board: readonly CardSpec[], uids: readonly string[], cashflows: readonly number[]) {
  let mult: number = SPEC.startMult
  let subtotal = 0

  return board.map(({ id: cardId, multAdd, multTimes }, slot) => {
    const uid = uids[slot]
    const baseCashflow = cashflows[slot]
    subtotal += baseCashflow

    const multBefore = mult
    const multiplierSteps = []
    if (multAdd) {
      mult += multAdd
      multiplierSteps.push({ sourceUid: uid, sourceCardId: cardId, reason: 'multAdd', value: multAdd, multBefore, multAfter: mult })
    }
    if (multTimes) {
      const beforeTimes = mult
      mult = floorDiv(mult * multTimes, 1000)
      multiplierSteps.push({ sourceUid: uid, sourceCardId: cardId, reason: 'multTimes', value: multTimes, multBefore: beforeTimes, multAfter: mult })
    }

    return { slot, uid, cardId, baseCashflow, subtotal, multBefore, multAfter: mult, multiplierSteps }
  })
}

function assertInPlace(before: QaState, index: number, offerIndex: number, label: string): void {
  const { turn } = before
  const { uid } = before.board[index]
  const cardId = before.market.offers[offerIndex]
  if (!cardId) throw new Error(`${label}: missing offer at index ${offerIndex}`)

  const oldUids = before.board.map((asset) => asset.uid)
  const specs = before.board.map((asset, slot) => cardOf(slot === index ? cardId : asset.cardId))
  const expected = boardPassive(specs, context(before))
  const preview = previewReplace(before, uid, offerIndex)
  const after = must(engine, before, { type: 'REPLACE_ASSET', turn, uid, offerIndex })
  const newAssets = after.board.filter((asset) => !oldUids.includes(asset.uid))

  expect(after.board, label).toHaveLength(oldUids.length)
  expect(newAssets, label).toHaveLength(1)
  expect(newAssets[0].cardId, label).toBe(cardId)
  const expectedUids = oldUids.map((oldUid, slot) => slot === index ? newAssets[0].uid : oldUid)
  // A full ordered UID comparison also checks the index of every surviving card.
  expect(after.board.map((asset) => asset.uid), `${label}: replacement must stay in slot ${index}`).toEqual(expectedUids)

  const breakdown = settlementBreakdown(after)
  expect(preview?.enabled, label).toBe(true)
  expect(preview?.passiveAfter, `${label}: preview passive income`).toBe(expected.passive)
  expect(preview?.passiveAfter, `${label}: preview and dispatch passive income`).toBe(breakdown.passive)
  if (preview?.multAfter !== undefined) expect(preview.multAfter, label).toBe(expected.mult)
  if (preview?.baseAfter !== undefined) expect(preview.baseAfter, label).toBe(expected.base)
  expect(breakdown, label).toMatchObject({ passive: expected.passive, mult: expected.mult, base: expected.base })
  expect(breakdown.slots, label).toEqual(oracleSlots(specs, expectedUids, expected.cards))
}

function fixture(cards: readonly string[], offer: string): QaState {
  return craft(midGameBase(engine, 'engineer'), (state) => {
    state.cash = 30_000
    state.cycle = { current: 'boom', next: 'boom', monthsInState: 3 }
    state.market.offers[0] = offer
    for (const cardId of cards) addAsset(state, cardId, { boughtTurn: state.turn - 1 })
  })
}

function walkActions(state: QaState, rnd: () => number): QaAction[] {
  const { turn } = state
  const legal = availableActions(state)
  const actions: QaAction[] = legal.offers
    .filter(({ enabled }) => enabled)
    .map(({ offerIndex }) => ({ type: 'BUY_OFFER', turn, offerIndex }))
  if (legal.canMove) {
    actions.push({ type: 'MOVE_ASSET', turn, uid: pick(rnd, state.board).uid, toIndex: rint(rnd, state.board.length) })
  }
  if (legal.canReroll) actions.push({ type: 'REROLL_MARKET', turn })
  if (legal.canEndTurn) actions.push({ type: 'END_TURN', turn })
  return actions
}

describe.skipIf(!replaceAvailable)(replaceAvailable
  ? 'REPLACE_ASSET in-place contract (design PR #28)'
  : 'REPLACE_ASSET in-place contract: engine does not export previewReplace / REPLACE_ASSET (skipped)', () => {
  it.each([
    { position: 'first', index: 0, cards: ['M1', 'F3', 'D2'], offer: 'M4' },
    { position: 'middle', index: 2, cards: ['H3', 'D1', 'B1', 'M4', 'D2'], offer: 'M1' },
    { position: 'last', index: 2, cards: ['M1', 'M4', 'B1'], offer: 'D2' },
  ])('replaces the $position card in its original slot', ({ position, index, cards, offer }) => {
    assertInPlace(fixture(cards, offer), index, 0, position)
  })

  it('uses the in-place multiplier order in the preview and settlement', () => {
    const before = fixture(['M1', 'F3', 'D2'], 'M4')
    const [replaced, ...survivors] = before.board
    const remainingSpecs = survivors.map(({ cardId }) => cardOf(cardId))
    const newSpec = cardOf('M4')
    const ctx = context(before)
    const inPlace = boardPassive([newSpec, ...remainingSpecs], ctx)
    const appended = boardPassive([...remainingSpecs, newSpec], ctx)
    expect(inPlace.mult).not.toBe(appended.mult)
    expect(inPlace.passive).not.toBe(appended.passive)

    const { uid } = replaced
    const preview = previewReplace(before, uid, 0)
    const after = must(engine, before, { type: 'REPLACE_ASSET', turn: before.turn, uid, offerIndex: 0 })
    const { mult, passive } = settlementBreakdown(after)
    expect({ previewPassive: preview?.passiveAfter, settlementPassive: passive, settlementMult: mult }).toEqual({
      previewPassive: inPlace.passive,
      settlementPassive: inPlace.passive,
      settlementMult: inPlace.mult,
    })
  })

  it.each(['nurse', 'rider', 'engineer'])('checks replacements in seeded mid-game boards for %s', (professionId) => {
    let checked = 0
    for (let seed = 1; seed <= 30; seed++) {
      const rnd = makeRng(seed)
      let state = engine.createGame(`qa-replace-${seed}`, { professionId })
      let sampledTurn = 0
      for (let step = 0; step < 100 && state.turn <= 18 && state.status.kind === 'playing'; step++) {
        if (state.phase === 'event') {
          state = must(engine, state, resolveEventAction(state, engine, 'random', rnd))
          continue
        }

        if (state.turn >= 4 && state.turn !== sampledTurn && state.board.length >= 3) {
          const candidates = state.board.flatMap(({ uid }, index) =>
            state.market.offers.flatMap((cardId, offerIndex) =>
              cardId && previewReplace(state, uid, offerIndex)?.enabled ? [{ index, offerIndex }] : [],
            ),
          )
          if (candidates.length > 0) {
            const { index, offerIndex } = pick(rnd, candidates)
            const label = `${professionId}, seed ${seed}, turn ${state.turn}, offer ${offerIndex}, slot ${index}`
            assertInPlace(state, index, offerIndex, label)
            sampledTurn = state.turn
            checked++
          }
        }

        const actions = walkActions(state, rnd)
        expect(actions.length, `${professionId}, seed ${seed}, turn ${state.turn}: legal actions`).toBeGreaterThan(0)
        state = must(engine, state, pick(rnd, actions))
      }
    }
    expect(checked, `${professionId}: sampled legal mid-game replacements`).toBeGreaterThan(0)
  })
})
