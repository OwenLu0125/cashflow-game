import { describe, expect, it } from 'vitest'
import {
  availableActions, DEFAULT_CONFIG, deserialize, midGameFixture, migrate, nearBankruptFixture,
  newGame, newGameFixture, nextInt, oneTurnBeforeWinFixture, SCHEMA_VERSION, seedToRngState, serialize,
} from '../index.ts'
import { POLICIES } from '../sim.ts'
import type { GameAction, GameState } from '../types.ts'
import { ok } from './helpers.ts'

function roundTrip(state: GameState): GameState {
  const json = serialize(state)
  const loaded = deserialize(json)
  if (!loaded.ok) throw new Error(`Could not reload save: ${JSON.stringify(loaded)}`)
  expect(loaded.state).toEqual(state)
  expect(serialize(loaded.state)).toBe(json)
  return loaded.state
}

describe('engine save/load', () => {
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
    const ended = ok(oneTurnBeforeWinFixture, { type: 'END_TURN', turn: oneTurnBeforeWinFixture.turn })
    expect(ended.status.kind).toBe('won')
    roundTrip(ended)
  })

  it('loads a bankrupt game', () => {
    const ended = ok(nearBankruptFixture, { type: 'END_TURN', turn: nearBankruptFixture.turn })
    expect(ended.status).toEqual({ kind: 'lost', turn: ended.turn, reason: 'bankrupt' })
    roundTrip(ended)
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

  const tampering: [string, (state: GameState) => void][] = [
    ['cash', (s) => { s.cash = 1.5 }],
    ['cash', (s) => { Object.assign(s, { cash: '1000' }) }],
    ['salary', (s) => { s.salary = Number.MAX_SAFE_INTEGER + 1 }],
    ['turn', (s) => { s.turn = s.maxTurns + 1 }],
    ['phase', (s) => { Object.assign(s, { phase: 'bogus' }) }],
    ['board[0].cardId', (s) => { s.board[0].cardId = 'missing-card' }],
    ['board', (s) => { s.boardSlots = s.board.length - 1 }],
    ['rng.market', (s) => { s.rng.market = -1 }],
    ['rng.event', (s) => { s.rng.event = 0x100000000 }],
    ['board[1].uid', (s) => { s.board[1].uid = s.board[0].uid }],
    ['board[0].loanId', (s) => { s.board[0].loanId = 'missing-loan' }],
    ['loans[0].assetUid', (s) => {
      s.loans = [{ id: 'new-loan', kind: 'asset', principal: 1000, rateBp: 50, assetUid: 'missing-asset' }]
    }],
    ['loans[1].id', (s) => {
      const loan = { id: 'new-loan', kind: 'personal', principal: 1000, rateBp: 50, assetUid: null } as const
      s.loans = [loan, { ...loan }]
    }],
    ['market.offers[0]', (s) => { s.market.offers[0] = 'missing-card' }],
    ['market.piles[0][0]', (s) => { s.market.piles[0][0] = 'missing-card' }],
    ['market.discard[0].cardId', (s) => { s.market.discard = [{ cardId: 'missing-card', turn: 1 }] }],
    ['expenseItems[0].amount', (s) => { s.expenseItems[0].amount = 0.5 }],
    ['event.cash', (s) => { s.event = { eventId: 'E10', optionId: 'A', resolved: true, cash: 0.5 } }],
    ['pendingPayouts[0].payouts[0]', (s) => { s.pendingPayouts = [{ dueTurn: s.turn, payouts: [0.5] }] }],
    ['lastSettlement.cashBefore', (s) => { s.lastSettlement = { ...s.log[0], cashBefore: 0.5 } }],
    ['log[0].cashAfter', (s) => { s.log[0] = { ...s.log[0], cashAfter: 0.5 } }],
    ['phase', (s) => { s.phase = 'ended' }],
    ['profession.id', (s) => { s.profession.id = 'missing-profession' }],
  ]

  it.each(tampering)('rejects tampered %s with a field path', (path, mutate) => {
    const state = structuredClone(midGameFixture)
    mutate(state)
    expect(deserialize(serialize(state))).toMatchObject({
      ok: false, reason: 'invalid', message: expect.stringContaining(path),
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
