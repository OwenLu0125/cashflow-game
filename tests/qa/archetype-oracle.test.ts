import { beforeAll, describe, expect, it } from 'vitest'
import { ARCHETYPE_ORDER, archetypeOutcomeOracle, classifyArchetypeOracle, inspectArchetypeOracle } from './archetype-oracle.ts'
import { addAsset, addPersonalLoan, clone, craft, deepFreeze, loadEngine, midGameBase, type QaState } from './qa-harness.ts'
import { CAREERS, playOne, STRATEGIES } from './sim.qa.ts'

describe('Ending archetype oracle (§10)', () => {
  let base: QaState

  beforeAll(async () => {
    base = midGameBase(await loadEngine(), 'nurse')
  })

  function withBoard(cardIds: readonly string[], patch?: (state: QaState) => void): QaState {
    return craft(base, (state) => {
      state.board = []
      state.loans = []
      for (const id of cardIds) addAsset(state, id)
      patch?.(state)
    })
  }

  it('classifies an empty board with a personal loan as blank because leverage requires two cards', () => {
    const state = withBoard([], (s) => addPersonalLoan(s, 1000))
    expect(inspectArchetypeOracle(state).matches).toMatchObject({ blank: true, leverage: false })
    expect(classifyArchetypeOracle(state)).toBe('blank')
  })

  it.each([
    { cards: ['M2'], expected: 'mixed' },
    { cards: ['F1'], expected: 'mixed' },
    { cards: ['F1', 'F2'], expected: 'frugal' },
    { cards: ['H1'], expected: 'mixed' },
    { cards: ['H1', 'G1'], expected: 'landlord' },
    { cards: ['B1', 'B5'], expected: 'business' },
    { cards: ['B1', 'D1'], expected: 'business' },
    { cards: ['B1', 'M2'], expected: 'mixed' },
    { cards: ['M2', 'M5'], expected: 'mixed' },
  ])('classifies $cards as $expected', ({ cards, expected }) => {
    expect(classifyArchetypeOracle(withBoard(cards))).toBe(expected)
  })

  it('requires two cards for a positive personal loan to qualify', () => {
    const borrow = (s: QaState) => addPersonalLoan(s, 1)
    expect(classifyArchetypeOracle(withBoard(['M2'], borrow))).toBe('mixed')
    expect(classifyArchetypeOracle(withBoard(['M2', 'M5'], borrow))).toBe('leverage')
  })

  it('classifies two market cards with zero personal principal or no loans as mixed', () => {
    expect(classifyArchetypeOracle(withBoard(['M2', 'M5'], (s) => addPersonalLoan(s, 0)))).toBe('mixed')
    expect(classifyArchetypeOracle(withBoard(['M2', 'M5']))).toBe('mixed')
  })

  it.each([
    { offset: -1, expected: 'mixed' },
    { offset: 0, expected: 'leverage' },
    { offset: 1, expected: 'leverage' },
  ])('classifies emergency principal of salary + $offset as $expected', ({ offset, expected }) => {
    const state = withBoard(['M2', 'M5'], (s) => addPersonalLoan(s, s.salary + offset, 800, 'emergency'))
    expect(classifyArchetypeOracle(state)).toBe(expected)
  })

  it('sums emergency principals by kind and excludes asset principal from leverage', () => {
    const state = withBoard([], (s) => {
      addAsset(s, 'H1', { withLoan: true })
      addAsset(s, 'M2')
      addPersonalLoan(s, s.salary - 1, 800, 'emergency')
    })
    expect(classifyArchetypeOracle(state)).toBe('landlord')
    addPersonalLoan(state, 1, 800, 'emergency')
    expect(classifyArchetypeOracle(state)).toBe('leverage')
  })

  it('classifies one property with an asset loan as landlord, even with two cards on the board', () => {
    const state = withBoard(['M2'], (s) => addAsset(s, 'H1', { withLoan: true }))
    expect(classifyArchetypeOracle(state)).toBe('landlord')
  })

  it.each([
    { cards: [], mult: 1000, expected: 'blank' },
    { cards: ['M4'], mult: 1200, expected: 'compound' },
    { cards: ['M1', 'M1'], mult: 1200, expected: 'compound' },
    { cards: ['M1'], mult: 1100, expected: 'mixed' },
    { cards: ['F3'], mult: 1050, expected: 'mixed' },
    { cards: ['M1', 'F3'], mult: 1150, expected: 'mixed' },
    { cards: ['M1', 'M4'], mult: 1320, expected: 'compound' },
    { cards: ['M4', 'M1'], mult: 1300, expected: 'compound' },
    { cards: ['M4', 'M4', 'M4', 'M4', 'M4'], mult: 2487, expected: 'compound' },
  ])('uses multiplier $mult for $cards', ({ cards, mult, expected }) => {
    const state = withBoard(cards)
    expect(inspectArchetypeOracle(state).mult).toBe(mult)
    expect(classifyArchetypeOracle(state)).toBe(expected)
  })

  it.each([
    { cards: ['M4', 'M2'], personal: true, matching: ['leverage', 'compound'] },
    { cards: ['M4', 'F1', 'F2'], personal: false, matching: ['compound', 'frugal'] },
    { cards: ['F1', 'F2', 'G1', 'H1'], personal: false, matching: ['frugal', 'landlord'] },
    { cards: ['H1', 'G1', 'B1', 'B5'], personal: false, matching: ['landlord', 'business'] },
    { cards: ['M4', 'F1', 'F2'], personal: true, matching: ['leverage', 'compound', 'frugal'] },
  ])('chooses the first match from $matching', ({ cards, personal, matching }) => {
    const state = withBoard(cards, (s) => {
      if (personal) addPersonalLoan(s, 1000)
    })
    const { matches } = inspectArchetypeOracle(state)
    expect(Object.keys(matches).filter((id) => matches[id as keyof typeof matches])).toEqual(matching)
    expect(classifyArchetypeOracle(state)).toBe(matching[0])
  })

  it('uses current salary by default and can use base profession salary after a raise', () => {
    const state = withBoard(['M2', 'M5'], (s) => {
      addPersonalLoan(s, s.salary + 100, 800, 'emergency')
      s.salary += 200
    })
    expect(classifyArchetypeOracle(state)).toBe('mixed')
    expect(classifyArchetypeOracle(state, { salarySource: 'profession' })).toBe('leverage')
  })

  it('can exclude emergency principal exactly equal to salary', () => {
    const state = withBoard(['M2', 'M5'], (s) => addPersonalLoan(s, s.salary, 800, 'emergency'))
    expect(classifyArchetypeOracle(state, { emergencyThreshold: '>=' })).toBe('leverage')
    expect(classifyArchetypeOracle(state, { emergencyThreshold: '>' })).toBe('mixed')
  })

  it('can exclude a multiplier of exactly 1200 while accepting higher multipliers', () => {
    const state = withBoard(['M4'])
    expect(classifyArchetypeOracle(state, { compoundThreshold: '>=' })).toBe('compound')
    expect(classifyArchetypeOracle(state, { compoundThreshold: '>' })).toBe('mixed')
    expect(classifyArchetypeOracle(withBoard(['M4', 'M1']), { compoundThreshold: '>' })).toBe('compound')
  })

  it.each([['B1', 'M2'], ['M2', 'M5']])('can count %s + %s toward business', (first, second) => {
    const state = withBoard([first, second])
    expect(classifyArchetypeOracle(state)).toBe('mixed')
    expect(classifyArchetypeOracle(state, { marketCountsTowardBusiness: true })).toBe('business')
  })

  it.each([
    { status: { kind: 'won', turn: 16 }, expected: 'won' },
    { status: { kind: 'lost', reason: 'bankrupt', turn: 8 }, expected: 'bankrupt' },
    { status: { kind: 'lost', reason: 'timeout', turn: 24 }, expected: 'timeout' },
  ] as const)('derives the $expected outcome from status', ({ status, expected }) => {
    expect(archetypeOutcomeOracle({ status })).toBe(expected)
  })

  it('is deterministic and leaves a deeply frozen state unchanged', () => {
    const state = withBoard(['M1', 'M4', 'F1', 'F2'], (s) => {
      addPersonalLoan(s, s.salary, 800, 'emergency')
      s.status = { kind: 'lost', reason: 'timeout', turn: s.turn }
    })
    const snapshot = clone(state)
    deepFreeze(state)
    const options = Object.freeze({ emergencyThreshold: '>' } as const)
    expect(classifyArchetypeOracle(state, options)).toBe('compound')
    expect(classifyArchetypeOracle(state, options)).toBe('compound')
    expect(archetypeOutcomeOracle(state)).toBe('timeout')
    expect(state).toEqual(snapshot)
  })
})

// Keep the distribution available before the engine has a classifier to compare.
it('reports the oracle distribution across 100 seeds × 3 careers × 7 strategies', async () => {
  const engine = await loadEngine()
  const counts = new Map(ARCHETYPE_ORDER.map((id) => [id, 0]))
  for (const strategy of STRATEGIES) {
    for (const career of CAREERS) {
      for (let i = 0; i < 100; i++) {
        const { final } = playOne(engine, strategy, career, `qa-sim-${career}-${i}`)
        const id = classifyArchetypeOracle(final)
        counts.set(id, counts.get(id)! + 1)
      }
    }
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0)
  console.info(`Archetype oracle distribution (${total} final states)`, Object.fromEntries(counts))
  expect(total).toBe(2100)
})
