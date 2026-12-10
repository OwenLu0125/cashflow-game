import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame, deserialize, dispatch, nearBankruptFixture, oneTurnBeforeWinFixture, serialize } from './engine.ts'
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
    expect(writeSave(state)).toBe(true)
    expect(localStorage.getItem(SAVE_KEY)).toBe(serialize(state))
    expect(readSave()).toEqual({ kind: 'ready', state })
  })

  it.each([
    { before: oneTurnBeforeWinFixture, status: { kind: 'won' } },
    { before: nearBankruptFixture, status: { kind: 'lost', reason: 'bankrupt' } },
    { before: { ...initial, maxTurns: 1 }, status: { kind: 'lost', reason: 'timeout' } },
  ])('round-trips an ended game with status $status', ({ before, status }) => {
    const { state, error } = dispatch(before, { type: 'END_TURN', turn: before.turn })
    expect(error).toBeUndefined()
    expect(state.status).toMatchObject(status)
    expect(writeSave(state)).toBe(true)
    expect(readSave()).toEqual({ kind: 'ready', state })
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
    expect(readSave()).toEqual({ kind: 'invalid' })
    removeSave()
    expect(localStorage.getItem(SAVE_KEY)).toBeNull()
  })

  it('removes a saved game without changing other localStorage entries', () => {
    expect(readSave()).toEqual({ kind: 'empty' })
    writeSave(initial)
    localStorage.setItem('cq.animSpeed', 'instant')
    removeSave()
    expect(readSave()).toEqual({ kind: 'empty' })
    expect(localStorage.getItem('cq.animSpeed')).toBe('instant')
  })

  it('handles storage operations throwing', () => {
    function unavailable(): never { throw new Error('Storage unavailable') }
    vi.stubGlobal('localStorage', { getItem: unavailable, setItem: unavailable, removeItem: unavailable })
    expect(readSave()).toEqual({ kind: 'empty' })
    expect(writeSave(initial)).toBe(false)
    expect(() => removeSave()).not.toThrow()
  })
})
