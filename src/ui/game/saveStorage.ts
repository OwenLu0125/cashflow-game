import { deserialize, serialize } from './engine.ts'
import type { GameState } from './engine.ts'

export const SAVE_KEY = 'cashflow-quest:save:v1'

export interface SaveVersion {
  raw: string | null
  rev: number
}

type StoredGame = SaveVersion & (
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'ready'; state: GameState }
)

type SaveMutation =
  | { kind: 'committed'; version: SaveVersion }
  | { kind: 'conflict' }
  | { kind: 'unavailable' }

const emptyVersion: SaveVersion = { raw: null, rev: 0 }

function parseSave(raw: string | null): SaveVersion & { data: string | null } {
  if (raw === null) return { ...emptyVersion, data: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { raw, rev: 0, data: null }
  }
  if (parsed && typeof parsed === 'object' && ('rev' in parsed || 'data' in parsed)) {
    const rev = 'rev' in parsed ? parsed.rev : undefined
    if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0) {
      return { raw, rev: 0, data: null }
    }
    const data = 'data' in parsed && typeof parsed.data === 'string' ? parsed.data : null
    return { raw, rev, data }
  }
  return { raw, rev: 0, data: raw }
}

export function readSave(): StoredGame {
  try {
    const { raw, rev, data } = parseSave(localStorage.getItem(SAVE_KEY))
    if (raw === null) return { kind: 'empty', raw, rev }
    const result = data === null ? null : deserialize(data)
    if (!result?.ok) return { kind: 'invalid', raw, rev }
    return { kind: 'ready', raw, rev, state: result.state }
  } catch {
    return { kind: 'empty', ...emptyVersion }
  }
}

export function hasSaveChanged(observed: SaveVersion, stored: SaveVersion): boolean {
  // The raw value also detects legacy replacements and resets after a deletion.
  return stored.rev > observed.rev || stored.raw !== observed.raw
}

function mutateSave(observed: SaveVersion, state: GameState | null): SaveMutation {
  try {
    const storage = localStorage
    const stored = parseSave(storage.getItem(SAVE_KEY))
    if (hasSaveChanged(observed, stored)) return { kind: 'conflict' }
    if (state === null) {
      storage.removeItem(SAVE_KEY)
      return { kind: 'committed', version: emptyVersion }
    }
    const rev = stored.rev + 1
    if (!Number.isSafeInteger(rev)) return { kind: 'unavailable' }
    const raw = JSON.stringify({ rev, data: serialize(state) })
    storage.setItem(SAVE_KEY, raw)
    return { kind: 'committed', version: { raw, rev } }
  } catch {
    return { kind: 'unavailable' }
  }
}

export function writeSave(observed: SaveVersion, state: GameState): SaveMutation {
  return mutateSave(observed, state)
}

export function removeSave(observed: SaveVersion): SaveMutation {
  return mutateSave(observed, null)
}
