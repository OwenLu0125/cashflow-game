// Usage: node --experimental-strip-types src/engine/scripts/find-win-fixture.ts
// Prints the first seed/profession whose greedy replay reaches a one-turn-before-win state.
import { findOneTurnBeforeWin } from '../fixtures-core.ts'

let found = false
for (let i = 0; i < 2000 && !found; i++) {
  for (const professionId of ['nurse', 'rider', 'engineer']) {
    const seed = `fixture-win-${i}`
    const s = findOneTurnBeforeWin(seed, professionId)
    if (s) {
      console.log(JSON.stringify({ seed, professionId, turn: s.turn }))
      found = true
      break
    }
  }
}
if (!found) console.log('none found')
