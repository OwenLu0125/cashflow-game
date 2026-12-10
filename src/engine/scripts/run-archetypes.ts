// Usage: node --experimental-strip-types src/engine/scripts/run-archetypes.ts [games]
import { archetypeOutcome, classifyArchetype, DEFAULT_CONFIG } from '../index.ts'
import type { ArchetypeId, Outcome } from '../index.ts'
import { playGameFinal, POLICIES } from '../sim.ts'
import type { PolicyName } from '../sim.ts'

const games = Number((globalThis as { process?: { argv: string[] } }).process?.argv[2] ?? 1000)
if (!Number.isSafeInteger(games) || games < 1) {
  throw new Error('games must be a positive integer')
}

function emptyCounts(): Record<ArchetypeId, number> {
  return { blank: 0, leverage: 0, compound: 0, frugal: 0, landlord: 0, business: 0, mixed: 0 }
}

const overall = emptyCounts()
const policies = Object.keys(POLICIES) as PolicyName[]
const byOutcome: Record<Outcome, ReturnType<typeof emptyCounts>> = {
  won: emptyCounts(),
  bankrupt: emptyCounts(),
  timeout: emptyCounts(),
}
const byPolicy = policies.map((policy) => {
  const counts = emptyCounts()
  for (const { id } of DEFAULT_CONFIG.professions) {
    for (let i = 0; i < games; i++) {
      const state = playGameFinal(`sim-${i}`, policy, id)
      const archetype = classifyArchetype(state)
      overall[archetype]++
      counts[archetype]++
      byOutcome[archetypeOutcome(state)][archetype]++
    }
  }
  return [policy, counts] as const
})

console.log(`| group | games | ${Object.keys(overall).join(' | ')} |`)
console.log(`| ${Array(2 + Object.keys(overall).length).fill('---').join(' | ')} |`)
for (const [group, counts] of [['overall', overall] as const, ...byPolicy, ...Object.entries(byOutcome)]) {
  const values = Object.values(counts)
  const total = values.reduce((sum, count) => sum + count, 0)
  const percentages = values.map((count) => total ? `${(100 * count / total).toFixed(1)}%` : '—')
  console.log(`| ${group} | ${total} | ${percentages.join(' | ')} |`)
}
