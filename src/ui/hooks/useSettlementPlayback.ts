import { useEffect, useMemo, useState } from 'react'
import type { Settlement, SettlementCardLine } from '../game/types'
import { settlementCardEffects } from '../game/viewModel'

const CARD_MS = 200
const CARD_NUMBER_MS = 420
const BASE_MS = 80
const SMASH_MS = 300
const FLIGHT_MS = 420
const PROGRESS_MS = 600
const ROLL_MS = 750
const RESULT_MS = 1700

function boardTimeline(lines: SettlementCardLine[]) {
  let next = 0
  const cards = lines.map((line, index) => {
    const start = next
    const rollAt = start + BASE_MS
    const effects = settlementCardEffects(line)
    const steps = effects.steps.map((step, stepIndex) => ({
      ...step, start: rollAt + stepIndex * SMASH_MS,
    }))
    const hitUntil = steps.length ? rollAt + steps.length * SMASH_MS : start
    next = Math.max(start + Math.max(80, CARD_MS * 0.85 ** index), hitUntil)
    return { line, start, rollAt, hitUntil, steps, cashflowPop: effects.cashflowPop, previousSubtotal: lines[index - 1]?.subtotal ?? 0 }
  })
  const last = cards.at(-1)
  const flightAt = last ? Math.max(next, last.rollAt + ROLL_MS) : 0
  return { cards, flightAt }
}

export function useSettlementPlayback(
  settlement: Settlement | null, speed: number, instant: boolean, onDismiss?: () => void, paused = false,
) {
  const turn = settlement?.turn
  const [clock, setClock] = useState<{ turn: number; elapsed: number; taps: number }>()
  const [dismissedTurn, setDismissedTurn] = useState<number>()
  const elapsed = clock?.turn === turn ? clock?.elapsed ?? 0 : 0
  const taps = clock?.turn === turn ? clock?.taps ?? 0 : 0
  const rate = taps === 1 ? 3 : speed || 1
  const { cards, flightAt } = useMemo(() => boardTimeline(settlement?.lines ?? []), [settlement])
  const landAt = flightAt + FLIGHT_MS
  const cashAt = landAt + PROGRESS_MS
  const jump = instant || taps >= 2
  const final = jump || elapsed >= cashAt + ROLL_MS
  const visible = turn !== undefined && dismissedTurn !== turn

  useEffect(() => {
    if (paused || !visible || turn === undefined) return
    if (final) {
      const timer = window.setTimeout(() => {
        setDismissedTurn(turn)
        onDismiss?.()
      }, RESULT_MS)
      return () => window.clearTimeout(timer)
    }
    let previous = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = (now - previous) * rate
      previous = now
      setClock((current) => current?.turn === turn
        ? { ...current, elapsed: current.elapsed + delta }
        : { turn, elapsed: delta, taps: 0 })
    }, 16)
    return () => window.clearInterval(timer)
  }, [visible, turn, final, rate, onDismiss, paused])

  function setTaps(next: (current: number) => number) {
    if (turn === undefined) return
    setClock((current) => current?.turn === turn
      ? { ...current, taps: next(current.taps) }
      : { turn, elapsed: 0, taps: next(0) })
  }

  function advance() {
    if (!visible) return
    if (final) {
      setDismissedTurn(turn)
      onDismiss?.()
    } else setTaps((current) => Math.min(2, current + 1))
  }

  const showingBoard = visible && !jump && elapsed < flightAt
  const active = showingBoard ? cards.findLast(({ start }) => start <= elapsed) : undefined
  const activeSlot = active && elapsed < Math.max(active.start + CARD_MS, active.hitUntil) ? active.line.slot : -1
  const step = active?.steps.findLast(({ start }) => start <= elapsed && elapsed < start + SMASH_MS)
  const showPassive = jump || elapsed >= flightAt
  const flightElapsed = visible && !jump && elapsed >= flightAt && elapsed < landAt
    ? elapsed - flightAt : null

  return {
    visible, advance, skip: () => setTaps(() => 2), final, jump, taps, activeSlot, showingBoard, showPassive,
    rollDuration: ROLL_MS / rate,
    progressDuration: PROGRESS_MS / rate,
    flightElapsed,
    flightDuration: FLIGHT_MS,
    step,
    smashDelay: step ? step.start - elapsed : 0,
    currentMultiplier: step?.multAfter ?? (active && (elapsed < active.rollAt ? active.line.multBefore : active.line.multAfter)) ?? settlement?.mult,
    subtotal: active && elapsed >= active.rollAt ? active.line.subtotal : active?.previousSubtotal ?? 0,
    waitingForProgress: visible && !jump && elapsed < landAt,
    showCash: jump || elapsed >= cashAt,
    cardAt: (index: number) => {
      const card = showingBoard ? cards[index] : undefined
      if (!card || elapsed < card.start) return undefined
      return {
        line: card.line,
        previousSubtotal: card.previousSubtotal,
        showSubtotal: elapsed >= card.rollAt,
        popping: elapsed < card.start + CARD_MS,
        showNumber: elapsed < card.start + CARD_NUMBER_MS,
        cashflowPop: card.cashflowPop,
        popDelay: card.start - elapsed,
        rolling: elapsed < card.rollAt + ROLL_MS,
      }
    },
  }
}

export type SettlementPlayback = ReturnType<typeof useSettlementPlayback>
