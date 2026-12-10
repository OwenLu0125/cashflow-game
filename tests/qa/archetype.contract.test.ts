import { describe, expect, it } from 'vitest'
import { archetypeOutcomeOracle, classifyArchetypeOracle, inspectArchetypeOracle, type ArchetypeOptions } from './archetype-oracle.ts'
import { loadEngine, type QaState } from './qa-harness.ts'
import { CAREERS, playOne, STRATEGIES } from './sim.qa.ts'

const engineModule: Record<string, unknown> = await import('../../src/engine/index.ts')
const { classifyArchetype, archetypeOutcome } = engineModule
const classifierAvailable = typeof classifyArchetype === 'function'
const suiteName = classifierAvailable
  ? 'Engine ending archetype contract (§10)'
  : 'Engine ending archetype contract (§10): engine index does not export a classifyArchetype function'

function describeState(state: QaState): string {
  const board = state.board.map(({ cardId }) => cardId).join(',')
  const loans = state.loans.map(({ kind, principal }) => `${kind}:${principal}`).join(',')
  const { mult } = inspectArchetypeOracle(state)
  return `board=[${board}] loans=[${loans}] salary=${state.salary} mult=${mult}`
}

describe.skipIf(!classifierAvailable)(suiteName, () => {
  it('agrees with the oracle on 100 seeds × 3 careers × 7 strategies', async () => {
    if (typeof classifyArchetype !== 'function') throw new Error('classifyArchetype is required for the comparison')
    const engine = await loadEngine()
    const alternatives: { label: string; options: ArchetypeOptions; changed: number }[] = [
      { label: 'salarySource=profession', options: { salarySource: 'profession' }, changed: 0 },
      { label: 'emergencyThreshold=>', options: { emergencyThreshold: '>' }, changed: 0 },
      { label: 'compoundThreshold=>', options: { compoundThreshold: '>' }, changed: 0 },
      { label: 'marketCountsTowardBusiness=true', options: { marketCountsTowardBusiness: true }, changed: 0 },
    ]
    const mismatches: string[] = []
    let total = 0
    for (const strategy of STRATEGIES) {
      for (const career of CAREERS) {
        for (let i = 0; i < 100; i++) {
          const seed = `qa-sim-${career}-${i}`
          const { final } = playOne(engine, strategy, career, seed)
          const expected = classifyArchetypeOracle(final)
          const actual: unknown = classifyArchetype(final)
          const differences: string[] = []
          if (actual !== expected) differences.push(`archetype engine=${String(actual)} oracle=${expected}`)
          if (typeof archetypeOutcome === 'function') {
            const expectedOutcome = archetypeOutcomeOracle(final)
            const actualOutcome: unknown = archetypeOutcome(final)
            if (actualOutcome !== expectedOutcome) {
              differences.push(`outcome engine=${String(actualOutcome)} oracle=${expectedOutcome}`)
            }
          }
          if (differences.length > 0) {
            mismatches.push(`${strategy}/${career} seed=${seed} ${differences.join(', ')} ${describeState(final)}`)
          }
          for (const alternative of alternatives) {
            if (classifyArchetypeOracle(final, alternative.options) !== expected) alternative.changed++
          }
          total++
        }
      }
    }
    console.info(
      `Archetype classifications changed by each alternative (${total} final states)`,
      Object.fromEntries(alternatives.map(({ label, changed }) => [label, changed])),
    )
    const summary = [`${mismatches.length} of ${total} final states differed from the archetype oracle`, ...mismatches.slice(0, 20)]
    expect(mismatches.length, summary.join('\n')).toBe(0)
  })
})
