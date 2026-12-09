import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { Settlement } from '../game/types'
import type { SettlementPlayback } from '../hooks/useSettlementPlayback'
import { money, multiplier, signed } from '../format'
import { GameButton } from './GameButton'
import { RollingNumber } from './RollingNumber'

function visibleAnchor(node: HTMLElement) {
  const rect = node.getBoundingClientRect()
  const clip = node.closest('.mobile-content')?.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  if (!rect.width || !rect.height || x < 0 || x > window.innerWidth || y < 0 || y > window.innerHeight) return
  if (clip && (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom)) return
  return { x, y }
}

export function FlyingIncome({ cashflow, source, target, elapsed, duration }: {
  cashflow: number
  source: RefObject<HTMLElement | null>
  target: RefObject<HTMLElement | null>
  elapsed: number
  duration: number
}) {
  const ref = useRef<HTMLElement>(null)
  const animation = useRef<Animation>(null)
  useLayoutEffect(() => {
    const token = ref.current
    const fill = target.current
    const meter = fill?.parentElement
    const panel = meter?.closest('.break-free')
    if (!token || !fill || !meter || !panel || !source.current) return
    const tip = fill.getBoundingClientRect()
    const track = meter.getBoundingClientRect()
    const landingY = track.top + track.height / 2
    const entryX = Math.max(tip.right, track.right - token.offsetWidth / 2)
    const entryY = panel.getBoundingClientRect().bottom + token.offsetHeight / 2
    const from = visibleAnchor(source.current) ?? { x: entryX, y: entryY }
    const landing = { transform: `translate(${tip.right}px, ${landingY}px) scale(.45)`, opacity: .8 }
    // Approach along the track so the chip finishes at the fill tip, clear of the HUD above it.
    const flight = token.animate([
      { transform: `translate(${from.x}px, ${from.y}px) scale(1)`, opacity: 1, offset: 0 },
      { transform: `translate(${entryX}px, ${entryY}px) scale(.8)`, opacity: 1, offset: .45 },
      { transform: `translate(${entryX}px, ${landingY}px) scale(.65)`, opacity: 1, offset: .68, easing: 'ease-out' },
      { ...landing, offset: .87 },
      { ...landing, offset: 1 },
    ], { duration, fill: 'both' })
    flight.pause()
    animation.current = flight
    return () => {
      flight.cancel()
      animation.current = null
    }
  }, [duration, source, target])
  useLayoutEffect(() => {
    if (animation.current) animation.current.currentTime = elapsed
  }, [elapsed])

  return <b ref={ref} data-testid="settlement-flight" className={`flying-income ${cashflow < 0 ? 'ink-red' : 'ink-teal'}`}
    aria-hidden="true">{signed(cashflow)}</b>
}

export function SettlementShow({ settlement, playback, tally }: {
  settlement: Settlement
  playback: SettlementPlayback
  tally: RefObject<HTMLSpanElement | null>
}) {
  const { advance, final, jump, taps, step, currentMultiplier, subtotal, showPassive, showCash, rollDuration } = playback
  const passive = showPassive ? settlement.passive : subtotal
  const cashLines = [
    { label: '薪資', value: settlement.salary },
    { label: '支出', value: -settlement.expenses },
    { label: '貸款利息', value: -settlement.interest },
    { label: '事件', value: settlement.eventCash },
  ]

  return <aside className="receipt settlement-show" data-testid="settlement" data-net={settlement.net}
    data-final={final} aria-label={`第 ${settlement.turn} 月結算`}>
    <header>
      <div className="settlement-summary">
        <span>第 {settlement.turn} 月結算</span>
        <div className="settlement-passive">
          {showPassive ? '實際被動收入' : '累計小計'} <span ref={tally} className={passive < 0 ? 'ink-red' : 'ink-teal'}>
            <RollingNumber key={showPassive ? 'passive' : 'subtotal'} id="settlement-passive" value={passive}
              format={signed} instant={showPassive} duration={rollDuration / 1000} initialValue={showPassive ? passive : 0}/>
          </span>
          <small className="settlement-mult" data-testid="settlement-mult">
            {step && <>{multiplier(step.multBefore)} → </>}{multiplier(currentMultiplier ?? settlement.mult)}
          </small>
        </div>
      </div>
      <GameButton id="btn-settlement-skip" onClick={advance}>
        {final ? '關閉' : taps ? '跳過' : '加速 ▶▶'}
      </GameButton>
    </header>
    <div className={`settlement-breakdown${showCash ? '' : ' settlement-pending'}`}>
      <div className="settlement-deductions">
        {cashLines.map(({ label, value }) => <span key={label}>{label}{' '}
          <b className={value < 0 ? 'ink-red' : value > 0 ? 'ink-teal' : undefined}>
            <RollingNumber value={showCash ? value : 0} format={signed} instant={final} duration={rollDuration / 1000}/>
          </b>
        </span>)}
        {settlement.emergencyLoan > 0 && <span className="ink-red">緊急信貸 <b>{money(settlement.emergencyLoan)}</b></span>}
      </div>
      <div className="settlement-final">
        <strong className={`${settlement.net < 0 ? 'ink-red' : 'ink-teal'}${final && !jump ? ' settlement-stamped' : ''}`}>
          本月淨 <RollingNumber value={showCash ? settlement.net : 0} format={signed} instant={final} duration={rollDuration / 1000}/>
        </strong>
        <span>現金 {money(settlement.cashBefore)} → <RollingNumber id="settlement-cash" value={showCash ? settlement.cashAfter : settlement.cashBefore}
          format={money} instant={final} duration={rollDuration / 1000}/></span>
      </div>
    </div>
  </aside>
}
