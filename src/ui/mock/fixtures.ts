/**
 * ⚠️ TEMPORARY MOCK FIXTURES — for UI development and QA play-testing only.
 * Three canonical states (start / mid-game / one settlement before a win), built from
 * the mock engine using docs/BALANCE.md numbers so they stay internally consistent.
 */
import type { Asset, GameState, Loan } from '../game/types.ts'
import { newGame } from './mockEngine.ts'

export type ScenarioId = 'start' | 'mid' | 'pre-win'

export const SCENARIOS: { id: ScenarioId; label: string; blurb: string }[] = [
  { id: 'start', label: '開局', blurb: '護理師・第 1 月・空資產板' },
  { id: 'mid', label: '中盤', blurb: '第 10 月・4 張資產・一筆信貸' },
  { id: 'pre-win', label: '勝利前一回合', blurb: '第 18 月・被動 ≥ 總支出・勝利燈 1/2' },
]

const asset = (id: string, templateId: string, acquiredTurn: number): Asset => ({ id, templateId, acquiredTurn })
const assetLoan = (id: string, name: string, principal: number): Loan => ({ id: `loan-${id}`, kind: 'mortgage', name: `${name}貸款`, principal, monthlyRateBps: 50, assetId: id })

export function fixtureStart(seed = 20261205): GameState {
  return newGame(seed, { professionId: 'nurse' })
}

/** Turn 10: H1 (loan 4,800), B5 + B1 (physical synergy), M1 (+0.1 mult), personal loan 2,000. */
export function fixtureMid(seed = 20261205): GameState {
  const s = newGame(seed, { professionId: 'nurse' })
  return {
    ...s,
    turn: 10,
    phase: 'action',
    event: { eventId: 'E03', choice: null, cashAtSettlement: 500, outcome: '結算時 +500' },
    cash: 4200,
    assets: [asset('fx1', 'H1', 3), asset('fx2', 'B5', 5), asset('fx3', 'B1', 7), asset('fx4', 'M1', 9)],
    loans: [assetLoan('fx1', '頂樓加蓋套房', 4800), { id: 'bank', kind: 'bank', name: '信貸', principal: 2000, monthlyRateBps: 150, assetId: null }],
    market: { offers: ['H2', 'M4', 'D2'], rerollsThisTurn: 0, discard: [] },
    cycle: { current: 'stable', next: 'recession', monthsInState: 3 },
    lastPassive: 770,
    lastSettledTurn: 9,
    log: [{ id: 900, turn: 10, tone: 'neutral', text: '載入中盤 fixture（mock）。' }],
    nextId: 1000,
  }
}

/**
 * Turn 18, winStreak 1. Board base 2,980 (H2 700 + B2 670 + M2 330 + B3 1,280) then M4 ×1.2 → passive 3,576
 * vs total expense 2,600 + interest 100 = 2,700. Ending the month (after any event) wins.
 */
export function fixturePreWin(seed = 20261205): GameState {
  const s = newGame(seed, { professionId: 'nurse' })
  return {
    ...s,
    turn: 18,
    phase: 'action',
    event: { eventId: 'E04', choice: null, cashAtSettlement: -500, outcome: '結算時 −500' },
    cash: 5200,
    assets: [asset('fx1', 'H2', 6), asset('fx2', 'B2', 9), asset('fx3', 'M2', 11), asset('fx4', 'B3', 14), asset('fx5', 'M4', 16)],
    loans: [assetLoan('fx1', '老公寓兩房', 12000), assetLoan('fx4', '手搖飲加盟', 8000)],
    market: { offers: ['H4', 'D3', 'F2'], rerollsThisTurn: 0, discard: [] },
    cycle: { current: 'stable', next: 'boom', monthsInState: 2 },
    winStreak: 1,
    lastPassive: 3576,
    lastSettledTurn: 17,
    log: [{ id: 900, turn: 18, tone: 'good', text: '載入勝利前一回合 fixture（mock）：勝利燈 1/2。' }],
    nextId: 1000,
  }
}

export function loadScenario(id: ScenarioId, seed?: number): GameState {
  if (id === 'mid') return fixtureMid(seed)
  if (id === 'pre-win') return fixturePreWin(seed)
  return fixtureStart(seed)
}

/** Same names as engine v0's fixtures (frozen, fixed seed). */
export const newGameFixture: GameState = Object.freeze(fixtureStart())
export const midGameFixture: GameState = Object.freeze(fixtureMid())
export const oneTurnBeforeWinFixture: GameState = Object.freeze(fixturePreWin())
