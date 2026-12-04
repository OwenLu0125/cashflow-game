/**
 * ⚠️ TEMPORARY MOCK FIXTURES — for UI development and QA play-testing only.
 * Three canonical states requested from 引擎 Agent: start, mid-game, one turn before a win.
 * Built from the mock engine so they stay internally consistent.
 */
import type { GameState } from '../game/types.ts'
import { createGame } from './mockEngine.ts'

const $ = (d: number) => Math.round(d * 100)

export type ScenarioId = 'start' | 'mid' | 'pre-win'

export const SCENARIOS: { id: ScenarioId; label: string; blurb: string }[] = [
  { id: 'start', label: 'Fresh start', blurb: 'Teacher, month 1, no assets.' },
  { id: 'mid', label: 'Mid-game', blurb: 'Month 10, a rental and a cart, one bank loan.' },
  { id: 'pre-win', label: 'One step from freedom', blurb: 'Month 16, passive ≥ expenses, 1/2 streak.' },
]

export function fixtureStart(seed = 20261205): GameState {
  return createGame(seed, { careerId: 'teacher' })
}

export function fixtureMid(seed = 20261205): GameState {
  const s = createGame(seed, { careerId: 'teacher' })
  return {
    ...s,
    turn: 9,
    player: {
      ...s.player,
      cash: $(3850),
      assets: [
        { id: 'fx-a1', name: 'Studio condo', kind: 'realestate', costBasis: $(3000), monthlyIncome: $(800), liabilityId: 'fx-l1' },
        { id: 'fx-a2', name: 'Coffee cart', kind: 'business', costBasis: $(2500), monthlyIncome: $(320) },
      ],
      liabilities: [
        ...s.player.liabilities,
        { id: 'fx-l1', name: 'Studio condo loan', balance: $(27000), monthlyPayment: $(590), kind: 'asset-debt' },
        { id: 'bank-loan', name: 'Bank loan', balance: $(2000), monthlyPayment: $(200), kind: 'bank-loan' },
      ],
    },
    log: [{ id: 900, month: 10, tone: 'neutral', text: 'Loaded mid-game fixture.' }, ...s.log],
    nextId: 1000,
  }
}

export function fixturePreWin(seed = 20261205): GameState {
  const s = createGame(seed, { careerId: 'teacher' })
  return {
    ...s,
    turn: 15,
    freedomStreak: 1,
    player: {
      ...s.player,
      cash: $(6400),
      salary: $(3650),
      assets: [
        { id: 'fx-a1', name: 'Studio condo', kind: 'realestate', costBasis: $(3000), monthlyIncome: $(800), liabilityId: 'fx-l1' },
        { id: 'fx-a2', name: 'Coffee cart', kind: 'business', costBasis: $(2500), monthlyIncome: $(320) },
        { id: 'fx-a3', name: 'Laundromat', kind: 'business', costBasis: $(9000), monthlyIncome: $(900) },
        { id: 'fx-a4', name: 'Maple St duplex', kind: 'realestate', costBasis: $(6000), monthlyIncome: $(1400), liabilityId: 'fx-l2' },
        { id: 'fx-a5', name: 'Online store', kind: 'business', costBasis: $(4000), monthlyIncome: $(450) },
        { id: 'fx-a6', name: 'Vending route', kind: 'business', costBasis: $(1200), monthlyIncome: $(150) },
      ],
      liabilities: [
        ...s.player.liabilities,
        { id: 'fx-l1', name: 'Studio condo loan', balance: $(26000), monthlyPayment: $(590), kind: 'asset-debt' },
        { id: 'fx-l2', name: 'Maple St duplex loan', balance: $(53500), monthlyPayment: $(1050), kind: 'asset-debt' },
      ],
    },
    log: [{ id: 900, month: 16, tone: 'good', text: 'Loaded pre-win fixture: passive income already covers expenses (1/2).' }, ...s.log],
    nextId: 1000,
  }
}

export function loadScenario(id: ScenarioId, seed?: number): GameState {
  if (id === 'mid') return fixtureMid(seed)
  if (id === 'pre-win') return fixturePreWin(seed)
  return fixtureStart(seed)
}
