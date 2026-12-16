import { DEFAULT_CONFIG } from './config/index.ts'
import { SCHEMA_VERSION } from './engine.ts'
import { isMoney } from './money.ts'
import type { GameConfig, GameState } from './types.ts'

type SaveObject = Record<string, unknown>
type LoadResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: 'parse' | 'schema_version' | 'invalid'; message: string }

export const MIGRATIONS: Record<number, (old: SaveObject) => SaveObject> = {}

export function serialize(state: GameState): string {
  return JSON.stringify(state)
}

const isObject = (value: unknown): value is SaveObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const isBoolean = (value: unknown): boolean => typeof value === 'boolean'
const isNullableString = (value: unknown): value is string | null => value === null || isString(value)
const isCycle = (value: unknown): boolean => value === 'stable' || value === 'boom' || value === 'recession'
const isUint32 = (value: unknown): boolean => isMoney(value) && value >= 0 && value <= 0xffffffff

class InvalidSave extends Error {}

function check(condition: boolean, path: string): asserts condition {
  if (!condition) throw new InvalidSave(`Invalid ${path}`)
}

function object(value: unknown, path: string): SaveObject {
  check(isObject(value), path)
  return value
}

function list(value: unknown, path: string): unknown[] {
  check(Array.isArray(value), path)
  return value
}

function fields(value: SaveObject, path: string, keys: string[], test: (field: unknown) => boolean): void {
  for (const key of keys) check(test(value[key]), path ? `${path}.${key}` : key)
}

/** Returns undefined when the migration chain has a missing step. */
export function migrate(raw: SaveObject, fromVersion: number, migrations = MIGRATIONS): SaveObject | undefined {
  let current = raw
  for (let version = fromVersion; version < SCHEMA_VERSION; version++) {
    if (!Object.hasOwn(migrations, version) || version + 1 === version) return undefined
    const step = migrations[version]
    if (typeof step !== 'function') return undefined
    const input = version === fromVersion ? structuredClone(raw) : current
    current = { ...object(step(input), 'state'), schemaVersion: version + 1 }
  }
  return current
}

function validateReport(value: unknown, path: string): void {
  const report = object(value, path)
  fields(report, path, [
    'turn', 'salary', 'passive', 'baselinePassive', 'base', 'mult', 'expenses', 'interest',
    'totalExpense', 'eventCash', 'payout', 'cashBefore', 'emergencyLoan', 'cashAfter',
  ], isMoney)
  fields(report, path, ['cycle'], isCycle)
  fields(report, path, ['winConditionMet'], isBoolean)
}

function validateState(raw: SaveObject, config: GameConfig): void {
  // Config versions may differ. Keep the saved values and check IDs against the
  // supplied config, where card and profession tunables are looked up at runtime.
  fields(raw, '', ['seed', 'configVersion'], isString)
  fields(raw, '', ['cash', 'expenseDelta', 'expenseFloor', 'lastSettledPassive',
    'winStreak', 'nextUid'], isMoney)
  check(isMoney(raw.salary) && raw.salary >= 0, 'salary')
  check(isMoney(raw.maxTurns) && raw.maxTurns >= 1, 'maxTurns')
  check(isMoney(raw.turn) && raw.turn >= 1 && raw.turn <= raw.maxTurns, 'turn')
  check(raw.phase === 'event' || raw.phase === 'action' || raw.phase === 'ended', 'phase')
  const status = object(raw.status, 'status')
  check(status.kind === 'playing' || status.kind === 'won' || status.kind === 'lost', 'status.kind')
  check((raw.phase === 'ended') === (status.kind !== 'playing'), 'phase (inconsistent with status.kind)')
  check(isMoney(raw.lastSettledTurn), 'lastSettledTurn')
  if (status.kind === 'playing') check(raw.lastSettledTurn === raw.turn - 1, 'lastSettledTurn')
  if (status.kind !== 'playing') fields(status, 'status', ['turn'], isMoney)
  if (status.kind === 'lost') check(status.reason === 'timeout' || status.reason === 'bankrupt', 'status.reason')
  fields(object(raw.rng, 'rng'), 'rng', ['market', 'event', 'cycle'], isUint32)

  const profession = object(raw.profession, 'profession')
  check(config.professions.some(({ id }) => id === profession.id), 'profession.id')
  fields(profession, 'profession', ['name'], isString)
  fields(profession, 'profession', ['digitalCashflowPct'], isMoney)
  for (const [i, value] of list(raw.expenseItems, 'expenseItems').entries()) {
    const path = `expenseItems[${i}]`
    const item = object(value, path)
    fields(item, path, ['id', 'label'], isString)
    fields(item, path, ['amount'], isMoney)
  }

  const cardIds = new Set(config.cards.map(({ id }) => id))
  const isCardId = (value: unknown): boolean => isString(value) && cardIds.has(value)
  const board = list(raw.board, 'board')
  check(isMoney(raw.boardSlots) && raw.boardSlots >= 0, 'boardSlots')
  check(board.length <= raw.boardSlots, 'board (exceeds boardSlots)')
  const assetUids = new Set<string>()
  for (const [i, value] of board.entries()) {
    const path = `board[${i}]`
    const asset = object(value, path)
    check(isString(asset.uid) && !assetUids.has(asset.uid), `${path}.uid`)
    assetUids.add(asset.uid)
    fields(asset, path, ['cardId'], isCardId)
    fields(asset, path, ['boughtTurn', 'purchasePrice'], isMoney)
    fields(asset, path, ['loanId'], isNullableString)
  }

  const loanIds = new Set<string>()
  for (const [i, value] of list(raw.loans, 'loans').entries()) {
    const path = `loans[${i}]`
    const loan = object(value, path)
    check(isString(loan.id) && !loanIds.has(loan.id), `${path}.id`)
    loanIds.add(loan.id)
    check(loan.kind === 'asset' || loan.kind === 'personal' || loan.kind === 'emergency', `${path}.kind`)
    check(isMoney(loan.principal) && loan.principal > 0, `${path}.principal`)
    check(isMoney(loan.rateBp) && loan.rateBp >= 0, `${path}.rateBp`)
    check(isNullableString(loan.assetUid), `${path}.assetUid`)
    if (loan.kind === 'asset') {
      check(loan.assetUid !== null && assetUids.has(loan.assetUid), `${path}.assetUid`)
    }
  }
  for (const [i, value] of board.entries()) {
    const { loanId } = value as { loanId: string | null }
    check(loanId === null || loanIds.has(loanId), `board[${i}].loanId`)
  }

  const market = object(raw.market, 'market')
  check(isMoney(market.rerollsThisTurn) && market.rerollsThisTurn >= 0, 'market.rerollsThisTurn')
  for (const [i, cardId] of list(market.offers, 'market.offers').entries()) {
    check(cardId === null || isCardId(cardId), `market.offers[${i}]`)
  }
  const piles = list(market.piles, 'market.piles')
  check(piles.length === 3, 'market.piles')
  for (const [i, pile] of piles.entries()) {
    for (const [j, cardId] of list(pile, `market.piles[${i}]`).entries()) {
      check(isCardId(cardId), `market.piles[${i}][${j}]`)
    }
  }
  for (const [i, value] of list(market.discard, 'market.discard').entries()) {
    const path = `market.discard[${i}]`
    const discarded = object(value, path)
    fields(discarded, path, ['cardId'], isCardId)
    fields(discarded, path, ['turn'], isMoney)
  }

  const cycle = object(raw.cycle, 'cycle')
  fields(cycle, 'cycle', ['current', 'next'], isCycle)
  fields(cycle, 'cycle', ['monthsInState'], isMoney)
  if (raw.phase === 'event') check(raw.event !== null, 'event')
  if (raw.event !== null) {
    const event = object(raw.event, 'event')
    fields(event, 'event', ['eventId'], isString)
    fields(event, 'event', ['optionId'], isNullableString)
    fields(event, 'event', ['resolved'], isBoolean)
    fields(event, 'event', ['cash'], isMoney)
    const definition = config.events.find(({ id }) => id === event.eventId)
    if (raw.phase === 'event') {
      check(definition?.type === 'choice' && Boolean(definition.options?.length), 'event.eventId')
      check(event.resolved === false, 'event.resolved')
      check(event.optionId === null, 'event.optionId')
    } else if (event.optionId !== null && definition) {
      check(definition.options?.some(({ id }) => id === event.optionId) === true, 'event.optionId')
    }
  }
  for (const [i, value] of list(raw.pendingPayouts, 'pendingPayouts').entries()) {
    const path = `pendingPayouts[${i}]`
    const pending = object(value, path)
    fields(pending, path, ['dueTurn'], isMoney)
    const payouts = list(pending.payouts, `${path}.payouts`)
    check(payouts.length > 0, `${path}.payouts`)
    for (const [j, payout] of payouts.entries()) check(isMoney(payout), `${path}.payouts[${j}]`)
  }
  if (raw.lastSettlement !== null) validateReport(raw.lastSettlement, 'lastSettlement')
  for (const [i, report] of list(raw.log, 'log').entries()) validateReport(report, `log[${i}]`)
  for (const [i, id] of list(raw.processedRequestIds, 'processedRequestIds').entries()) {
    check(isString(id), `processedRequestIds[${i}]`)
  }
}

export function deserialize(json: string, config: GameConfig = DEFAULT_CONFIG, migrations = MIGRATIONS): LoadResult {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { ok: false, reason: 'parse', message: 'Save is not valid JSON' }
  }
  if (!isObject(raw)) return { ok: false, reason: 'invalid', message: 'state must be an object' }
  const version = raw.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return { ok: false, reason: 'schema_version', message: 'schemaVersion must be an integer' }
  }
  if (version > SCHEMA_VERSION) {
    return { ok: false, reason: 'schema_version', message: 'save is from a newer version' }
  }
  try {
    const state = migrate(raw, version, migrations)
    if (!state) {
      return { ok: false, reason: 'schema_version', message: `No migration path from schemaVersion ${version}` }
    }
    validateState(state, config)
    return { ok: true, state: (state === raw ? state : structuredClone(state)) as unknown as GameState }
  } catch (error) {
    const message = error instanceof InvalidSave ? error.message : 'Invalid state after migration'
    return { ok: false, reason: 'invalid', message }
  }
}
