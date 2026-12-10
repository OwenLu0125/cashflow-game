import { describe, expect, it } from 'vitest'
import {
  archetypeOutcome, classifyArchetype, DEFAULT_CONFIG, dispatch, nearBankruptFixture,
  newGame, oneTurnBeforeWinFixture,
} from '../index.ts'
import type { ArchetypeId, GameState, Loan, LoanKind } from '../index.ts'
import { playGameFinal, POLICIES } from '../sim.ts'
import type { PolicyName } from '../sim.ts'

function withBoard(...cardIds: string[]): GameState {
  const state = newGame('archetype', { professionId: 'nurse' })
  return {
    ...state,
    board: cardIds.map((cardId, index) => ({
      uid: `asset-${index}`, cardId, boughtTurn: state.turn, purchasePrice: 0, loanId: null,
    })),
  }
}

function loan(kind: LoanKind, principal: number, id: string = kind): Loan {
  return { id, kind, principal, rateBp: 0, assetUid: kind === 'asset' ? 'asset-0' : null }
}

describe('classifyArchetype', () => {
  it.each([
    { cards: [], expected: 'blank' },
    { cards: ['M4'], expected: 'compound' },
    { cards: ['M1', 'M1'], expected: 'compound' },
    { cards: ['F1', 'F2'], expected: 'frugal' },
    { cards: ['H1', 'H2'], expected: 'landlord' },
    { cards: ['H1', 'G1'], expected: 'landlord' },
    { cards: ['B1', 'D1'], expected: 'business' },
    { cards: ['B1', 'B2'], expected: 'business' },
    { cards: ['B1', 'M2', 'M5'], expected: 'mixed' },
    { cards: ['M1'], expected: 'mixed' },
  ])('classifies $cards as $expected', ({ cards, expected }) => {
    expect(classifyArchetype(withBoard(...cards))).toBe(expected)
  })

  it('uses a positive personal balance and requires at least two cards', () => {
    const loans = [loan('personal', 1000)]
    expect(classifyArchetype({ ...withBoard('B1', 'D1'), loans })).toBe('leverage')
    expect(classifyArchetype({ ...withBoard('B1'), loans })).toBe('mixed')
    expect(classifyArchetype({ ...withBoard('B1', 'D1'), loans: [loan('personal', 0)] })).toBe('business')
  })

  it('sums emergency balances and compares them with the current salary', () => {
    const state = { ...withBoard('B1', 'D1'), salary: 4000 }
    expect(classifyArchetype({ ...state, loans: [loan('emergency', 4000)] })).toBe('leverage')
    expect(classifyArchetype({ ...state, loans: [loan('emergency', 4001)] })).toBe('leverage')

    const loans = [loan('emergency', 3000), loan('emergency', 999, 'second')]
    expect(classifyArchetype({ ...state, loans })).toBe('business')
    expect(classifyArchetype({ ...state, loans: [...loans, loan('emergency', 1, 'third')] })).toBe('leverage')
  })

  it('requires a positive asset loan for a lone property', () => {
    const state = withBoard('H1')
    expect(classifyArchetype({ ...state, loans: [loan('asset', 4800)] })).toBe('landlord')
    expect(classifyArchetype({ ...state, loans: [loan('asset', 0)] })).toBe('mixed')
    expect(classifyArchetype({ ...withBoard('H1', 'B1'), loans: [loan('asset', 4800)] })).toBe('landlord')
  })

  it.each([
    { cards: [], loans: [loan('personal', 1000), loan('emergency', 4000), loan('asset', 4800)], expected: 'blank' },
    { cards: ['M4', 'B1', 'D1'], loans: [loan('personal', 1000)], expected: 'leverage' },
    { cards: ['M4', 'F1', 'F2'], loans: [], expected: 'compound' },
    { cards: ['F1', 'F2', 'H1', 'G1'], loans: [], expected: 'frugal' },
    { cards: ['H1', 'G1', 'B1', 'D1'], loans: [], expected: 'landlord' },
  ])('gives $expected priority on board $cards', ({ cards, loans, expected }) => {
    expect(classifyArchetype({ ...withBoard(...cards), loans })).toBe(expected)
  })

  it.each([
    { mult: 1199, expected: 'mixed' },
    { mult: 1200, expected: 'compound' },
  ])('classifies a multiplier of $mult as $expected', ({ mult, expected }) => {
    const config = {
      ...DEFAULT_CONFIG,
      cards: DEFAULT_CONFIG.cards.map((card) => card.id === 'M4' ? { ...card, multTimes: mult } : card),
    }
    expect(classifyArchetype(withBoard('M4'), config)).toBe(expected)
  })
})

describe('archetypeOutcome', () => {
  const initial = withBoard()
  const timeoutState: GameState = { ...initial, phase: 'action', turn: initial.maxTurns }

  it.each([
    { state: oneTurnBeforeWinFixture, outcome: 'won' },
    { state: nearBankruptFixture, outcome: 'bankrupt' },
    { state: timeoutState, outcome: 'timeout' },
  ])('returns $outcome after settlement', ({ state, outcome }) => {
    const result = dispatch(state, { type: 'END_TURN', turn: state.turn })
    expect(result.error).toBeUndefined()
    expect(archetypeOutcome(result.state)).toBe(outcome)
  })

  it('throws for a playing state', () => {
    expect(() => archetypeOutcome(withBoard())).toThrow('requires a finished game')
  })
})

it('meets the GAME_DESIGN §10.5 distribution targets across 3,600 games', () => {
  const counts: Record<ArchetypeId, number> = {
    blank: 0, leverage: 0, compound: 0, frugal: 0, landlord: 0, business: 0, mixed: 0,
  }
  let passiveBlanks = 0
  let total = 0
  for (const policy of Object.keys(POLICIES) as PolicyName[]) {
    for (const { id } of DEFAULT_CONFIG.professions) {
      for (let i = 0; i < 300; i++) {
        const archetype = classifyArchetype(playGameFinal(`sim-${i}`, policy, id))
        counts[archetype]++
        total++
        if (archetype === 'blank' && policy === 'endTurnOnly') passiveBlanks++
      }
    }
  }
  expect(total).toBe(3600)
  for (const [archetype, count] of Object.entries(counts)) {
    expect(count, archetype).toBeGreaterThan(0)
    expect(count * 100, archetype).toBeLessThanOrEqual(40 * total)
  }
  expect(counts.mixed * 100).toBeLessThan(15 * total)
  expect(counts.blank * 100).toBeGreaterThan(20 * total)
  // §10.5 reports 900 of 937 blank games from endTurnOnly (about 96%).
  expect(passiveBlanks * 100).toBeGreaterThanOrEqual(95 * counts.blank)
}, 30_000)
