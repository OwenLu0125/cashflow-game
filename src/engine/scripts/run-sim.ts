// Usage: node --experimental-strip-types src/engine/scripts/run-sim.ts [games]
import { simulate, type PolicyName } from '../sim.ts'

const games = Number((globalThis as { process?: { argv: string[] } }).process?.argv[2] ?? 1000)
const policies: PolicyName[] = ['reasonable', 'random', 'endTurnOnly', 'arbitrage']
const rows = []
for (const policy of policies) {
  for (const professionId of ['nurse', 'rider', 'engineer']) {
    const r = simulate(policy, professionId, games, 'sim')
    rows.push(r)
    console.log(JSON.stringify(r))
  }
}
console.log('| policy | profession | win % | timeout | bankrupt | avg turns | avg win turn | max cash | max net worth | avg final NW |')
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const r of rows)
  console.log(`| ${r.policy} | ${r.professionId} | ${(r.winRate * 100).toFixed(1)}% | ${r.timeout} | ${r.bankrupt} | ${r.avgTurns.toFixed(2)} | ${r.avgWinTurn?.toFixed(2) ?? '—'} | ${r.maxCash} | ${r.maxNetWorth} | ${r.avgFinalNetWorth} |`)
