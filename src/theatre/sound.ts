import type { Id } from './engine'
let context: AudioContext | undefined
let sequence: GainNode | undefined

export function silence() {
  sequence?.disconnect()
}
export function chime(id: Id, song = 0, finish = false) {
  if (!window.AudioContext) return
  const ctx = (context ??= new AudioContext())
  void ctx.resume()
  silence()
  const out = (sequence = ctx.createGain())
  out.connect(ctx.destination)
  const scale =
    song === 1
      ? [64, 67, 71, 76, 74, 71, 67, 69, 71, 74, 76, 79, 78, 74, 71, 67]
      : song === 2
        ? [69, 72, 76, 79, 76, 72, 69, 67, 65, 69, 72, 76]
        : finish
          ? [60, 64, 67, 72, 76, 79, 84]
          : id === 'relay'
            ? [55, 62, 74]
            : [72, 79]
  const phrase = song ? [...scale, ...scale] : scale
  const base = ctx.currentTime
  phrase.forEach((note, i) => {
    const start = base + i * (song ? 8 / phrase.length : 0.085)
    const release = song ? Math.min(base + 8, start + 1.4) : start + 0.55
    const osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.type = id === 'relay' ? 'triangle' : 'sine'
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.105, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, release)
    osc.connect(gain).connect(out)
    osc.start(start)
    osc.stop(release)
  })
}
