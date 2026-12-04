// Usage: node --experimental-strip-types src/engine/scripts/run-sim.ts [games]
import { endTurnOnlyPolicy, heuristicPolicy, simulate } from '../sim.ts'

const games = Number(globalThis.process?.argv?.[2] ?? 1000)
for (const [name, policy] of [['heuristic', heuristicPolicy], ['end-turn-only', endTurnOnlyPolicy]] as const) {
  console.log(name, JSON.stringify(simulate(policy, games, 'sim')))
}
