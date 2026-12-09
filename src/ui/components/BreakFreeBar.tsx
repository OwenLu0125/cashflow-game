import type { RefObject } from 'react'
import type { GameView } from '../game/useGame'
import { amount, meterPercent, multiplier, percent, signed } from '../format'
import { RollingNumber } from './RollingNumber'

export function BreakFreeBar({ view, instant, fillRef, replay }: {
  view: GameView
  instant: boolean
  fillRef: RefObject<HTMLDivElement | null>
  replay?: { waiting: boolean; duration: number; progressAfter: number }
}) {
  const { winStreak, winStreakTarget, economyBonus, settlement } = view
  const progressBps = replay && !replay.waiting ? replay.progressAfter : view.progressBps
  const meterInstant = instant || replay?.waiting
  const showLanding = replay && !replay.waiting && replay.progressAfter === view.progressBps
  const { baselinePassive, totalExpense, interest, expenses, mult } = settlement
  return <section className={`break-free ${progressBps >= 10000 ? 'over-goal' : ''} ${meterInstant ? 'meter-instant' : ''}`} aria-label="破圈進度">
    <div className="progress-top">
      <div className="progress-label"><h1>破圈進度</h1><RollingNumber id="hud-progress" value={progressBps}
        format={percent} instant={meterInstant} duration={replay && replay.duration / 1000}/></div>
      <div className="meter" role="meter" aria-label="基準被動收入覆蓋率" aria-valuemin={0} aria-valuemax={10000}
        aria-valuenow={Math.min(10000, progressBps)} aria-valuetext={percent(progressBps)}>
        <div ref={fillRef} className="meter-fill" style={{ width: meterPercent(progressBps), transitionDuration: replay && !meterInstant ? `${replay.duration}ms` : undefined }}>
          <i key={progressBps} className="meter-flash"/>
          {showLanding && <i className="meter-landing" style={{ animationDuration: `${replay.duration}ms` }}/>}
          {economyBonus > 0 && <i className="meter-bonus"/>}
        </div>
      </div>
      <div className="streak" title="連續兩個月由基準被動收入覆蓋總支出">
        <span aria-hidden="true">{Array.from({ length: winStreakTarget }, (_, index) => <i key={index} className={index < winStreak ? 'lit' : ''}/>)}</span>
        <small data-testid="hud-streak" data-value={winStreak}>連續 {winStreak}/{winStreakTarget}</small>
      </div>
    </div>
    <div className="progress-details">
      <span title="以平穩景氣計算，作為勝利判定依據">基準被動收入 <RollingNumber id="hud-passive-baseline" value={baselinePassive} format={signed} instant={instant}/>{' '}
        <b className="gold" data-testid="hud-mult" data-value={mult}>{multiplier(mult)}</b></span>
      <span title="總支出包含生活支出與貸款利息"> vs 總支出 <RollingNumber id="hud-total-expense" value={totalExpense} format={amount} instant={instant}/>{' '}
        <span className="expense-details">（支出 <b data-testid="hud-expenses" data-value={expenses}>{amount(expenses)}</b> + 利息 <b data-testid="hud-interest" data-value={interest}>{amount(interest)}</b>）</span></span>
      <span data-testid="hud-economy-bonus" data-value={economyBonus} className={economyBonus ? 'bonus-chip' : 'sr-only'}>
        {!economyBonus ? '景氣加成 0' : economyBonus > 0 ? `繁榮加成 ${signed(economyBonus)}（不計入勝利）` : `衰退 ${signed(economyBonus)}`}
      </span>
    </div>
  </section>
}
