/**
 * Seeded deterministic PRNG (mulberry32).
 *
 * The whole generator state is one uint32 stored in `GameState.rngState`,
 * so a saved game resumes the exact same random sequence. Functions are pure:
 * they return the value AND the next state; nothing global is mutated.
 */

/** FNV-1a hash of the seed into a uint32 initial state. */
export function seedToRngState(seed: number | string): number {
  const text = String(seed)
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** Next uint32 in [0, 2^32). Returns [value, nextState]. */
export function nextUint32(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return [(t ^ (t >>> 14)) >>> 0, next]
}

/** Integer in [0, maxExclusive). Returns [value, nextState]. */
export function nextInt(state: number, maxExclusive: number): [number, number] {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`nextInt: maxExclusive must be a positive integer, got ${maxExclusive}`)
  }
  const [u, next] = nextUint32(state)
  // u * max < 2^32 * 2^21 is exact in float64 for any realistic deck size.
  return [Math.floor((u * maxExclusive) / 0x100000000), next]
}

/** Weighted pick by integer weights (≥ 1). Returns [index, nextState]. */
export function pickWeighted(state: number, weights: readonly number[]): [number, number] {
  const total = weights.reduce((a, w) => a + w, 0)
  const [roll, next] = nextInt(state, total)
  let acc = 0
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i]
    if (roll < acc) return [i, next]
  }
  return [weights.length - 1, next]
}
