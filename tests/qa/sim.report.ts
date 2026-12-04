/**
 * 產生 1000 局 × 職業 × 策略的獨立平衡報告。
 *   node tests/qa/sim.report.ts [局數=1000]
 * 輸出：docs/qa-evidence/sim-results.json、docs/qa-evidence/sim-results.md
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { formatTable, runSim } from './sim.qa.ts'

const games = Number(process.argv[2] ?? 1000)
const t0 = Date.now()
const rows = await runSim(games)
const dir = new URL('../../docs/qa-evidence/', import.meta.url)
mkdirSync(dir, { recursive: true })
writeFileSync(new URL('sim-results.json', dir), JSON.stringify({ games, generatedBy: 'tests/qa/sim.report.ts', rows }, null, 2))
const md = `# QA 獨立模擬結果（${games} 局 / 職業 / 策略）\n\n產生方式：\`node tests/qa/sim.report.ts ${games}\`（只用引擎公開 API，策略為 QA 自行實作）。\n\n${formatTable(rows)}\n`
writeFileSync(new URL('sim-results.md', dir), md)
console.log(md)
console.log(`耗時 ${((Date.now() - t0) / 1000).toFixed(1)}s`)
