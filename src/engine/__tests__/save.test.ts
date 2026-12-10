import { describe, expect, it } from 'vitest'
import {
  availableActions, DEFAULT_CONFIG, deserialize, dispatch, midGameFixture, migrate, nearBankruptFixture,
  newGame, newGameFixture, nextInt, oneTurnBeforeWinFixture, rerollCost, SCHEMA_VERSION, seedToRngState, serialize,
} from '../index.ts'
import { POLICIES } from '../sim.ts'
import type { EngineErrorCode, GameAction, GameState } from '../types.ts'
import { ok } from './helpers.ts'

function roundTrip(state: GameState): GameState {
  const json = serialize(state)
  const loaded = deserialize(json)
  if (!loaded.ok) throw new Error(`Could not reload save: ${JSON.stringify(loaded)}`)
  expect(loaded.state).toEqual(state)
  expect(serialize(loaded.state)).toBe(json)
  return loaded.state
}

function drawE10(): GameState {
  // This seed draws E10 in month 2 and pays a nonzero reward in month 3.
  const state = ok(newGame('save-e10-3'), { type: 'END_TURN', turn: 1 })
  expect(state.phase).toBe('event')
  expect(state.event).toEqual({ eventId: 'E10', optionId: null, resolved: false, cash: 0 })
  expect(state.cash).toBeGreaterThanOrEqual(1000)
  return state
}

function expectRejectedEndTurn(state: GameState, action: GameAction, code: EngineErrorCode): void {
  const { state: rejected, error } = dispatch(state, action)
  expect(error?.code).toBe(code)
  expect(rejected).toBe(state)
}

function settleAcrossReload(pre: GameState): GameState {
  const action = { type: 'END_TURN', turn: pre.turn } as const
  const loadedPre = roundTrip(pre)
  expect(loadedPre.lastSettledTurn).toBe(pre.turn - 1)
  expect(loadedPre.log).toHaveLength(pre.turn - 1)
  expect(loadedPre.lastSettlement).toEqual(loadedPre.log.at(-1) ?? null)
  const preJson = serialize(pre)

  const post = ok(pre, action)
  expect(post).not.toBe(pre)
  expect(serialize(pre)).toBe(preJson)
  expect(ok(loadedPre, action)).toEqual(post)

  const loadedPost = roundTrip(post)
  const playing = post.status.kind === 'playing'
  expect(loadedPost.turn).toBe(pre.turn + (playing ? 1 : 0))
  expect(loadedPost.lastSettledTurn).toBe(pre.turn)
  expect(loadedPost.log).toHaveLength(pre.log.length + 1)
  expect(loadedPost.log.slice(0, -1)).toEqual(pre.log)
  expect(loadedPost.lastSettlement).toEqual(loadedPost.log.at(-1))
  expect(loadedPost.lastSettlement).toMatchObject({ turn: pre.turn, cashBefore: pre.cash, cashAfter: post.cash })

  const duplicateCode = playing ? 'WRONG_TURN' : 'GAME_OVER'
  expectRejectedEndTurn(post, action, duplicateCode)
  expectRejectedEndTurn(loadedPost, action, duplicateCode)
  return post
}

describe('engine save/load', () => {
  it('preserves an unresolved E10 and resolves the same choice after reload', () => {
    const state = drawE10()
    const loaded = roundTrip(state)
    const action = { type: 'RESOLVE_EVENT', turn: state.turn, optionId: 'A' } as const
    const original = ok(state, action)

    expect(loaded.phase).toBe('event')
    expect(original.phase).toBe('action')
    expect(original.event).toEqual({ eventId: 'E10', optionId: 'A', resolved: true, cash: -1000 })
    expect(ok(loaded, action)).toEqual(original)
  })

  it('preserves E10 payout timing and outcome across saves in both months', () => {
    const drawn = drawE10()
    const gamble = ok(drawn, { type: 'RESOLVE_EVENT', turn: drawn.turn, optionId: 'A' })
    expect(gamble.pendingPayouts).toEqual([{ dueTurn: gamble.turn + 1, payouts: [0, 500, 1500, 2300] }])
    expect(JSON.parse(serialize(gamble))).toMatchObject({
      rng: { market: gamble.rng.market, event: gamble.rng.event, cycle: gamble.rng.cycle },
      event: gamble.event,
      market: { offers: gamble.market.offers, piles: gamble.market.piles, discard: gamble.market.discard },
      pendingPayouts: gamble.pendingPayouts,
    })

    const finishGambleMonth = { type: 'END_TURN', turn: gamble.turn } as const
    const due = ok(gamble, finishGambleMonth)
    const loadedDue = ok(roundTrip(gamble), finishGambleMonth)
    expect(loadedDue).toEqual(due)
    expect(due.lastSettlement?.payout).toBe(0)
    expect(due.turn).toBe(gamble.turn + 1)
    expect(due.pendingPayouts).toEqual(gamble.pendingPayouts)

    const settlePayout = { type: 'END_TURN', turn: due.turn } as const
    const paid = ok(due, settlePayout)
    expect(paid.lastSettlement?.payout).toBe(1500)
    expect(paid.pendingPayouts).toEqual([])
    for (const resumed of [loadedDue, roundTrip(due)]) {
      const resumedPaid = ok(resumed, settlePayout)
      expect(resumedPaid.lastSettlement?.payout).toBe(paid.lastSettlement?.payout)
      expect(resumedPaid.cash).toBe(paid.cash)
      expect(resumedPaid.rng).toEqual(paid.rng)
      expect(resumedPaid.pendingPayouts).toEqual([])
    }
  })

  it('preserves market rerolls and the following month’s event and market', () => {
    const state = midGameFixture
    const reroll = { type: 'REROLL_MARKET', turn: state.turn } as const
    const original = ok(state, reroll)
    const loaded = ok(roundTrip(state), reroll)
    expect(original.market.rerollsThisTurn).toBe(state.market.rerollsThisTurn + 1)
    expect(original.cash).toBe(state.cash - rerollCost(state))
    expect(original.rng.market).not.toBe(state.rng.market)
    expect(loaded.market).toEqual(original.market)
    expect(loaded.cash).toBe(original.cash)
    expect(loaded.rng).toEqual(original.rng)

    const finish = { type: 'END_TURN', turn: state.turn } as const
    const next = ok(original, finish)
    expect(next.turn).toBe(state.turn + 1)
    expect(next.event).not.toBeNull()
    expect(ok(loaded, finish)).toEqual(next)
  })

  it.each(Array.from({ length: 50 }, (_, i) => i))('saves atomic settlements in random game %i', (i) => {
    const seed = `save-atomic-${i}`
    const professionId = DEFAULT_CONFIG.professions[i % DEFAULT_CONFIG.professions.length].id
    const policy = { config: DEFAULT_CONFIG, rng: seedToRngState(`${seed}:policy`) }
    let state = newGame(seed, { professionId })

    const applyBeforeSettlement = (action: GameAction) => {
      const pre = state
      state = roundTrip(ok(pre, action))
      expect(state.turn).toBe(pre.turn)
      expect(state.lastSettledTurn).toBe(pre.lastSettledTurn)
      expect(state.lastSettlement).toEqual(pre.lastSettlement)
      expect(state.log).toEqual(pre.log)
    }

    while (state.status.kind === 'playing') {
      if (state.phase === 'event') {
        const premature = { type: 'END_TURN', turn: state.turn } as const
        expectRejectedEndTurn(state, premature, 'WRONG_PHASE')
        expectRejectedEndTurn(roundTrip(state), premature, 'WRONG_PHASE')

        const options = availableActions(state).eventOptions.filter(({ enabled }) => enabled)
        const [index, rng] = nextInt(policy.rng, options.length)
        policy.rng = rng
        applyBeforeSettlement({ type: 'RESOLVE_EVENT', turn: state.turn, optionId: options[index].id })
      }
      for (let step = 0; step < 6; step++) {
        const actions = POLICIES.random(state, policy)
        if (!actions.length) break
        for (const action of actions) applyBeforeSettlement(action)
      }
      state = settleAcrossReload(state)
    }
  })

  it.each(['nurse', 'rider', 'engineer'])('resumes 100 seeded random games as %s', (professionId) => {
    for (let i = 0; i < 100; i++) {
      const seed = `save-${i}`
      const policy = { config: DEFAULT_CONFIG, rng: seedToRngState(`${seed}:policy`) }
      const randomIndex = (count: number): number => {
        const [index, rng] = nextInt(policy.rng, count)
        policy.rng = rng
        return index
      }
      const checkpoints = [randomIndex(11), 11 + randomIndex(10), 21 + randomIndex(10)]
      let original = newGame(seed, { professionId })
      let loaded = [roundTrip(original)]
      let actions = 0
      let policySteps = 0
      while (original.status.kind === 'playing') {
        if (checkpoints.includes(actions)) loaded.push(roundTrip(original))
        let action: GameAction
        if (original.phase === 'event') {
          const options = availableActions(original).eventOptions.filter(({ enabled }) => enabled)
          action = { type: 'RESOLVE_EVENT', turn: original.turn, optionId: options[randomIndex(options.length)].id }
        } else {
          const choice = policySteps < 6 ? POLICIES.random(original, policy)[0] : undefined
          action = choice ?? { type: 'END_TURN', turn: original.turn }
          policySteps = choice ? policySteps + 1 : 0
        }
        action.requestId = `save-test-${actions++}`
        original = ok(original, action)
        loaded = loaded.map((state) => {
          const next = ok(state, action)
          expect(next).toEqual(original)
          return next
        })
      }
      roundTrip(original)
    }
  }, 20_000)

  it('loads a won game', () => {
    const ended = settleAcrossReload(oneTurnBeforeWinFixture)
    expect(ended.status.kind).toBe('won')
    expect(ended.lastSettledTurn).toBe(ended.turn)
  })

  it('loads a bankrupt game', () => {
    const ended = settleAcrossReload(nearBankruptFixture)
    expect(ended.status).toEqual({ kind: 'lost', turn: ended.turn, reason: 'bankrupt' })
    expect(ended.lastSettledTurn).toBe(ended.turn)
  })

  it('returns a fresh mutable state', () => {
    const loaded = roundTrip(newGameFixture)
    expect(loaded).not.toBe(newGameFixture)
    expect(loaded.rng).not.toBe(newGameFixture.rng)
    loaded.rng.market = 0
    expect(newGameFixture.rng.market).not.toBe(0)
  })

  it.each(['{"schemaVersion":', 'not json'])('reports malformed JSON for %s', (json) => {
    expect(deserialize(json)).toMatchObject({ ok: false, reason: 'parse' })
  })

  it.each(['null', '[]', '"x"'])('reports an invalid state for %s', (json) => {
    expect(deserialize(json)).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it.each(['{}', '{"schemaVersion":1.5}', '{"schemaVersion":"1"}', '{"schemaVersion":0}'])(
    'reports an unsupported schema version for %s',
    (json) => expect(deserialize(json)).toMatchObject({ ok: false, reason: 'schema_version' }),
  )

  it('rejects a newer schema version', () => {
    expect(deserialize(JSON.stringify({ ...newGameFixture, schemaVersion: 999 }))).toEqual({
      ok: false, reason: 'schema_version', message: 'save is from a newer version',
    })
  })

  it('applies injected migrations without modifying the input or default registry', () => {
    const { seed, ...state } = newGameFixture
    const old = { ...state, schemaVersion: 0, oldSeed: seed }
    const migrations: NonNullable<Parameters<typeof deserialize>[2]> = {
      0: (input) => {
        input.seed = input.oldSeed
        delete input.oldSeed
        return input
      },
    }
    const json = JSON.stringify(old)
    expect(migrate(old, 0, migrations)).toEqual({ ...newGameFixture, schemaVersion: SCHEMA_VERSION })
    expect(JSON.stringify(old)).toBe(json)
    expect(deserialize(json, undefined, migrations)).toEqual({ ok: true, state: newGameFixture })
    expect(deserialize(json)).toMatchObject({ ok: false, reason: 'schema_version' })
    expect(deserialize('{"schemaVersion":-1}', undefined, migrations)).toMatchObject({
      ok: false, reason: 'schema_version',
    })
  })

  it('validates the output of a migration', () => {
    expect(deserialize('{"schemaVersion":0}', undefined, { 0: () => ({ garbage: true }) })).toMatchObject({
      ok: false, reason: 'invalid', message: expect.stringContaining('seed'),
    })
  })

  const requiredFields = [
    'cash', 'rng', 'board', 'loans', 'market', 'cycle', 'profession', 'status',
    'phase', 'turn', 'maxTurns', 'seed', 'configVersion',
  ] as const
  const tampering: [string, (state: GameState) => void, (() => GameState)?][] = [
    ...requiredFields.map((field): [string, (state: GameState) => void] => [
      field, (s) => { delete (s as Partial<GameState>)[field] },
    ]),
    ['rng.market', (s) => { delete (s.rng as Partial<GameState["rng"]>).market }],
    ['market.piles', (s) => { delete (s.market as Partial<GameState["market"]>).piles }],
    ['cash', (s) => { s.cash = 1.5 }],
    ['cash', (s) => { Object.assign(s, { cash: '1000' }) }],
    ['cash', (s) => { Object.assign(s, { cash: null }) }],
    ['cash', (s) => { Object.assign(s, { cash: 'NaN' }) }],
    ['cash', (s) => { Object.assign(s, { cash: 'Infinity' }) }],
    ['salary', (s) => { s.salary = 1.5 }],
    ['salary', (s) => { s.salary = -1 }],
    ['salary', (s) => { s.salary = Number.MAX_SAFE_INTEGER + 1 }],
    ['loans[0].principal', (s) => { s.loans[0].principal = 0.5 }],
    ['loans[0].principal', (s) => { s.loans[0].principal = 0 }],
    ['loans[0].principal', (s) => { s.loans[0].principal = -1 }],
    ['loans[0].rateBp', (s) => { s.loans[0].rateBp = -1 }],
    ['market.rerollsThisTurn', (s) => { s.market.rerollsThisTurn = -1 }],
    ['board[0].purchasePrice', (s) => { s.board[0].purchasePrice = 1.1 }],
    ['expenseDelta', (s) => { s.expenseDelta = 0.1 }],
    ['turn', (s) => { s.turn = 0 }],
    ['turn', (s) => { s.turn = -1 }],
    ['turn', (s) => { s.turn = s.maxTurns + 1 }],
    ['lastSettledTurn', (s) => { s.lastSettledTurn = s.turn }],
    ['lastSettledTurn', (s) => { s.lastSettledTurn = s.turn - 2 }, drawE10],
    ['maxTurns', (s) => { s.maxTurns = 0 }],
    ['phase', (s) => { Object.assign(s, { phase: 'bogus' }) }],
    ['status.kind', (s) => { Object.assign(s.status, { kind: 'bogus' }) }],
    ['phase', (s) => { s.status = { kind: 'won', turn: s.turn } }],
    ['status.reason', (s) => { Object.assign(s.status, { reason: 'bogus' }) },
      () => ok(nearBankruptFixture, { type: 'END_TURN', turn: nearBankruptFixture.turn })],
    ['board[0].cardId', (s) => { s.board[0].cardId = 'missing-card' }],
    ['board', (s) => { s.board.push({ ...s.board[0], uid: `A${s.nextUid}`, loanId: null }) }],
    ['rng.market', (s) => { s.rng.market = -1 }],
    ['rng.event', (s) => { s.rng.event = 0x100000000 }],
    ['rng.cycle', (s) => { s.rng.cycle = 0.5 }],
    ['board[1].uid', (s) => { s.board[1].uid = s.board[0].uid }],
    ['board[0].loanId', (s) => { s.board[0].loanId = 'missing-loan' }],
    ['loans[0].assetUid', (s) => { s.loans[0].assetUid = 'missing-asset' }],
    ['loans[1].id', (s) => {
      const loan = { id: 'new-loan', kind: 'personal', principal: 1000, rateBp: 50, assetUid: null } as const
      s.loans = [loan, { ...loan }]
    }],
    ['market.offers[0]', (s) => { s.market.offers[0] = 'missing-card' }],
    ['market.piles[0][0]', (s) => { s.market.piles[0][0] = 'missing-card' }],
    ['market.discard[0].cardId', (s) => { s.market.discard[0].cardId = 'missing-card' }],
    ['board', (s) => { Object.assign(s, { board: {} }) }],
    ['loans', (s) => { Object.assign(s, { loans: null }) }],
    ['market.offers', (s) => { Object.assign(s.market, { offers: 'F1' }) }],
    ['market.piles', (s) => { Object.assign(s.market, { piles: {} }) }],
    ['market.piles[0]', (s) => { Object.assign(s.market.piles, { 0: 'F1' }) }],
    ['market.discard', (s) => { Object.assign(s.market, { discard: {} }) }],
    ['expenseItems', (s) => { Object.assign(s, { expenseItems: 0 }) }],
    ['pendingPayouts', (s) => { Object.assign(s, { pendingPayouts: {} }) }],
    ['log', (s) => { Object.assign(s, { log: {} }) }],
    ['processedRequestIds', (s) => { Object.assign(s, { processedRequestIds: 'id-1' }) }],
    ['expenseItems[0].amount', (s) => { s.expenseItems[0].amount = 0.5 }],
    ['event.cash', (s) => { s.event!.cash = 0.5 }],
    ['event', (s) => { s.event = null }, drawE10],
    ['event.eventId', (s) => { s.event!.eventId = 'missing-event' }, drawE10],
    ['event.eventId', (s) => { s.event!.eventId = 'E01' }, drawE10],
    ['event.resolved', (s) => { s.event!.resolved = true }, drawE10],
    ['event.optionId', (s) => { s.event!.optionId = 'B' }, drawE10],
    ['event.optionId', (s) => { s.event!.optionId = 'missing-option' }, () => {
      const state = drawE10()
      return ok(state, { type: 'RESOLVE_EVENT', turn: state.turn, optionId: 'B' })
    }],
    ['pendingPayouts[0].payouts[0]', (s) => { s.pendingPayouts = [{ dueTurn: s.turn, payouts: [0.5] }] }],
    ['lastSettlement.cashBefore', (s) => { s.lastSettlement = { ...s.log[0], cashBefore: 0.5 } }],
    ['log[0].cashAfter', (s) => { s.log[0] = { ...s.log[0], cashAfter: 0.5 } }],
    ['phase', (s) => { s.phase = 'ended' }],
    ['profession.id', (s) => { s.profession.id = 'missing-profession' }],
  ]

  it.each(tampering)('rejects tampered %s with a field path (case %#)', (path, mutate, fixture) => {
    const json = serialize(fixture?.() ?? midGameFixture)
    expect(deserialize(json).ok).toBe(true)
    const state: GameState = JSON.parse(json)
    mutate(state)
    expect(deserialize(JSON.stringify(state))).toMatchObject({
      ok: false, reason: 'invalid', message: expect.stringContaining(path),
    })
  })

  it.each([NaN, Infinity])('rejects cash serialized from %s as JSON null', (cash) => {
    const json = serialize({ ...midGameFixture, cash })
    expect(JSON.parse(json).cash).toBeNull()
    expect(deserialize(json)).toMatchObject({
      ok: false, reason: 'invalid', message: expect.stringContaining('cash'),
    })
  })

  it('preserves the saved state across config version changes', () => {
    const state = { ...midGameFixture, configVersion: 'old' }
    expect(deserialize(serialize(state))).toEqual({ ok: true, state })
  })

  it('validates identifiers against the supplied config', () => {
    const config = { ...DEFAULT_CONFIG, professions: [{ ...DEFAULT_CONFIG.professions[0], id: 'custom' }] }
    const state = newGame('custom-config', { config })
    const json = serialize(state)
    expect(deserialize(json, config)).toEqual({ ok: true, state })
    expect(deserialize(json)).toMatchObject({
      ok: false, reason: 'invalid', message: expect.stringContaining('profession.id'),
    })
  })
})
