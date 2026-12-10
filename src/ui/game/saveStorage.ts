import { deserialize, serialize } from './engine.ts'
import type { GameState } from './engine.ts'

export const SAVE_KEY = 'cashflow-quest:save:v1'

type StoredGame =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'ready'; state: GameState }

export function readSave(): StoredGame {
  try {
    const json = localStorage.getItem(SAVE_KEY)
    if (json === null) return { kind: 'empty' }
    const result = deserialize(json)
    if (!result.ok) return { kind: 'invalid' }
    return { kind: 'ready', state: result.state }
  } catch {
    return { kind: 'empty' }
  }
}

export function writeSave(state: GameState): boolean {
  try {
    localStorage.setItem(SAVE_KEY, serialize(state))
    return true
  } catch {
    return false
  }
}

export function removeSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY)
  } catch { /* Storage may be unavailable. */ }
}
