// Usage: node --experimental-strip-types src/engine/scripts/find-bankrupt-fixture.ts
// Prints the first seed/profession whose leveraged replay reaches a one-END_TURN-before-bankrupt state.
import { findOneTurnBeforeBankrupt } from '../fixtures-core.ts'

let found = false
for (let i = 0; i < 2000 && !found; i++) {
  for (const professionId of ['rider', 'nurse', 'engineer']) {
    const seed = `fixture-bk-${i}`
    const s = findOneTurnBeforeBankrupt(seed, professionId)
    if (s) {
      console.log(JSON.stringify({ seed, professionId, turn: s.turn, cash: s.cash, event: s.event?.eventId, eventCash: s.event?.cash }))
      found = true
      break
    }
  }
}
if (!found) console.log('none found')
