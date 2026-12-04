import { dispatch } from '../engine.ts'
import type { GameAction, GameState } from '../types.ts'

export function ok(state: GameState, action: GameAction): GameState {
  const r = dispatch(state, action)
  if (r.error) throw new Error(`${action.type} rejected: ${r.error.code} ${r.error.message}`)
  return r.state
}

/** Resolve any choice event with its first enabled option, then end the month. */
export function endMonth(s: GameState): GameState {
  if (s.phase === 'event') s = ok(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: 'B' })
  return ok(s, { type: 'END_TURN', turn: s.turn })
}

export function nonIntegers(value: unknown, path = 'state'): string[] {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? [] : [path]
  if (Array.isArray(value)) return value.flatMap((v, i) => nonIntegers(v, `${path}[${i}]`))
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => nonIntegers(v, `${path}.${k}`))
  return []
}
