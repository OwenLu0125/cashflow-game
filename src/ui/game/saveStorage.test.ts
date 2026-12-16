import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, deserialize, dispatch, nearBankruptFixture, newGameFixture, oneTurnBeforeWinFixture, serialize } from './engine.ts'
import { readSave, removeSave, SAVE_KEY, writeSave } from './saveStorage.ts'

const initial = createGame('save-test', { professionId: 'nurse' })

beforeEach(() => {
  const entries = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('save storage', () => {
  it('uses the QA save key', () => {
    expect(SAVE_KEY).toBe('cashflow-quest:save:v1')
  })

  it('round-trips the entire engine state with its advanced RNG streams', () => {
    const { state, error } = dispatch(initial, { type: 'END_TURN', turn: initial.turn })
    expect(error).toBeUndefined()
    expect(state.rng).not.toEqual(initial.rng)
    expect(writeSave(readSave(), state)).toMatchObject({ kind: 'committed', version: { rev: 1 } })
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!)).toEqual({ rev: 1, data: serialize(state) })
    expect(readSave()).toMatchObject({ kind: 'ready', rev: 1, state })
  })

  it('reads a legacy raw save at revision zero and upgrades it on the next write', () => {
    const raw = serialize(initial)
    localStorage.setItem(SAVE_KEY, raw)
    const legacy = readSave()
    expect(legacy).toEqual({ kind: 'ready', raw, rev: 0, state: initial })
    expect(writeSave(legacy, initial)).toMatchObject({ kind: 'committed', version: { rev: 1 } })
    expect(readSave()).toMatchObject({ kind: 'ready', rev: 1, state: initial })
  })

  it('increments each revision and refuses writes and deletions from a stale tab', () => {
    writeSave(readSave(), initial)
    const stale = readSave()
    const { state } = dispatch(initial, { type: 'END_TURN', turn: initial.turn })
    expect(writeSave(stale, state)).toMatchObject({ kind: 'committed', version: { rev: 2 } })
    const latest = readSave()

    expect(writeSave(stale, initial)).toEqual({ kind: 'conflict' })
    expect(removeSave(stale)).toEqual({ kind: 'conflict' })
    expect(readSave()).toEqual(latest)
    expect(writeSave(latest, state)).toMatchObject({ kind: 'committed', version: { rev: 3 } })
  })

  it('refuses to discard a corrupt save after it has been replaced', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ rev: 4, data: 'null' }))
    const corrupt = readSave()
    expect(corrupt).toMatchObject({ kind: 'invalid', rev: 4 })
    writeSave(corrupt, initial)

    expect(removeSave(corrupt)).toEqual({ kind: 'conflict' })
    expect(readSave()).toMatchObject({ kind: 'ready', rev: 5, state: initial })
  })

  it('refuses to replace a different legacy save at the same revision', () => {
    localStorage.setItem(SAVE_KEY, serialize(initial))
    const stale = readSave()
    localStorage.setItem(SAVE_KEY, serialize(newGameFixture))

    expect(writeSave(stale, initial)).toEqual({ kind: 'conflict' })
    expect(readSave()).toMatchObject({ kind: 'ready', rev: 0, state: newGameFixture })
  })

  it.each([-1, 0.5, '2', null])('rejects an envelope with an invalid revision (%s)', (rev) => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ rev, data: serialize(initial) }))
    expect(readSave()).toMatchObject({ kind: 'invalid' })
  })

  it.each([
    { before: oneTurnBeforeWinFixture, status: { kind: 'won' } },
    { before: nearBankruptFixture, status: { kind: 'lost', reason: 'bankrupt' } },
    { before: { ...initial, maxTurns: 1 }, status: { kind: 'lost', reason: 'timeout' } },
  ])('round-trips an ended game with status $status', ({ before, status }) => {
    const { state, error } = dispatch(before, { type: 'END_TURN', turn: before.turn })
    expect(error).toBeUndefined()
    expect(state.status).toMatchObject(status)
    expect(writeSave(readSave(), state)).toMatchObject({ kind: 'committed' })
    expect(readSave()).toMatchObject({ kind: 'ready', state })
  })

  it.each([
    ['parse', '{'],
    ['schema_version', JSON.stringify({ ...initial, schemaVersion: initial.schemaVersion - 1 })],
    ['schema_version', JSON.stringify({ ...initial, schemaVersion: initial.schemaVersion + 1 })],
    ['schema_version', JSON.stringify({ ...initial, schemaVersion: undefined })],
    ['invalid', 'null'],
    ['invalid', JSON.stringify({ ...initial, rng: null })],
    ['invalid', JSON.stringify({ ...initial, board: {} })],
  ])('reports a rejected save (%s) with a message so it can be discarded', (reason, json) => {
    localStorage.setItem(SAVE_KEY, json)
    expect(deserialize(json)).toEqual({ ok: false, reason, message: expect.stringMatching(/\S/) })
    const invalid = readSave()
    expect(invalid).toMatchObject({ kind: 'invalid' })
    removeSave(invalid)
    expect(localStorage.getItem(SAVE_KEY)).toBeNull()
  })

  it('removes a saved game without changing other localStorage entries', () => {
    expect(readSave()).toEqual({ kind: 'empty', raw: null, rev: 0 })
    writeSave(readSave(), initial)
    localStorage.setItem('cq.animSpeed', 'instant')
    removeSave(readSave())
    expect(readSave()).toEqual({ kind: 'empty', raw: null, rev: 0 })
    expect(localStorage.getItem('cq.animSpeed')).toBe('instant')
  })

  it('handles storage operations throwing', () => {
    function unavailable(): never { throw new Error('Storage unavailable') }
    vi.stubGlobal('localStorage', { getItem: unavailable, setItem: unavailable, removeItem: unavailable })
    const empty = readSave()
    expect(empty).toEqual({ kind: 'empty', raw: null, rev: 0 })
    expect(writeSave(empty, initial)).toEqual({ kind: 'unavailable' })
    expect(removeSave(empty)).toEqual({ kind: 'unavailable' })
  })
})
