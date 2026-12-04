import { availableActions } from '../selectors.ts'
import { dispatch } from '../engine.ts'
import type { GameAction, GameState } from '../types.ts'

export function ok(state: GameState, action: GameAction): GameState {
  const r = dispatch(state, action)
  if (r.error) throw new Error(`${action.type} rejected: ${r.error.code} ${r.error.message}`)
  return r.state
}

/** Draw → default event option + pass/first → settle. */
export function defaultTurn(s: GameState): GameState {
  s = ok(s, { type: 'DRAW_CARDS', turn: s.turn })
  const av = availableActions(s)
  const op = av.opportunityOptions.find((c) => c.id === 'pass') ?? av.opportunityOptions[0]
  s = ok(s, { type: 'CHOOSE', turn: s.turn, eventOptionId: av.eventOptions[0].id, opportunityOptionId: op.id })
  return ok(s, { type: 'SETTLE', turn: s.turn })
}

export function allIntegers(value: unknown, path = 'state'): string[] {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? [] : [path]
  if (Array.isArray(value)) return value.flatMap((v, i) => allIntegers(v, `${path}[${i}]`))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => allIntegers(v, `${path}.${k}`))
  return []
}
