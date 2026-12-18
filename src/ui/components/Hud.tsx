import { Tutorial } from '../tutorial/Tutorial'
import { classic } from '../tutorial/classic'
import { useEffect, useRef, useState } from 'react'
import type { GameView } from '../game/useGame'
import { money, signed } from '../format'
import { GameButton } from './GameButton'
import { RollingNumber } from './RollingNumber'

const economyNames = { stable: '平穩', boom: '繁榮', recession: '衰退' }
const economyGlyphs = { stable: '', boom: ' ✦', recession: ' ⚠' }

function MoneyPopups({ cash }: { cash: number }) {
  const previous = useRef(cash)
  const [popups, setPopups] = useState<{ id: number; change: number }[]>([])
  const nextId = useRef(0)
  useEffect(() => {
    const change = cash - previous.current
    previous.current = cash
    if (!change) return
    const id = nextId.current++
    const spawn = requestAnimationFrame(() => setPopups((items) => [...items, { id, change }]))
    return () => cancelAnimationFrame(spawn)
  }, [cash])
  return <span className="money-popups" aria-hidden="true">{popups.map(({ id, change }) =>
    <span key={id} className={change > 0 ? 'good' : 'bad'}
      onAnimationEnd={() => setPopups((items) => items.filter((item) => item.id !== id))}>{signed(change)}</span>)}</span>
}

export function EconomyPreview({ economy, compact = false }: { economy: GameView['economy']; compact?: boolean }) {
  return <div className={`economy${compact ? '' : ' event-economy'}`} data-testid="hud-economy"
    data-economy={economy.current} data-next={economy.next} role="group"
    aria-label={`景氣，本月${economyNames[economy.current]}，下月${economyNames[economy.next]}`}>
    <span>{!compact && '本月 '}<strong className={economy.current}>{economyNames[economy.current]}</strong></span>
    <span aria-hidden="true">→</span>
    <span>{!compact && '下月 '}<strong className={economy.next}>{economyNames[economy.next]}{compact && economyGlyphs[economy.next]}</strong></span>
  </div>
}

export function Hud({ view, speed, cycleSpeed, settlementVisible, showEconomy, setTutorialOpen }: {
  view: GameView
  speed: number
  cycleSpeed: () => void
  settlementVisible: boolean
  showEconomy: boolean
  setTutorialOpen: (open: boolean) => void
}) {
  const { turn, maxTurns, economy, profession, cash } = view
  return <header className="hud">
    <div className="hud-turn"><span>第 </span><b data-testid="hud-turn" data-value={turn}>{turn}</b><span> / {maxTurns} 月</span></div>
    {showEconomy && <EconomyPreview economy={economy} compact/>}
    <div className="cash" title="目前可用現金"><span className="cash-label">現金</span>
      <RollingNumber id="hud-cash" value={cash} format={money} instant={!speed || settlementVisible}/>
      {!!speed && !settlementVisible && <MoneyPopups cash={cash}/>}
    </div>
    <span className="profession-chip">{profession.name}</span>
    <GameButton id="btn-anim-speed" className="speed-chip" onClick={cycleSpeed} label={`演出速度 ${speed ? `${speed}×` : '即時'}`}><span>演出速度 </span>{speed ? `${speed}×` : '即時'}</GameButton>
    <Tutorial course={classic} onOpenChange={setTutorialOpen}/>
  </header>
}
