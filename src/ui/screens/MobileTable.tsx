import type { ReactNode } from 'react'
import { GameButton } from '../components/GameButton'

type Tab = 'market' | 'board' | 'event'
const labels: Record<Tab, string> = { market: '市場', board: '資產板', event: '事件' }

export function MobileTable({ market, event, board, settlement, tab, onTab, pending }: {
  market: ReactNode
  event: ReactNode
  board: ReactNode
  settlement: ReactNode
  tab: Tab
  onTab: (tab: Tab) => void
  pending: boolean
}) {
  return <div className="mobile-table">
    <nav className="mobile-tabs" aria-label="遊戲分頁">
      {(['market', 'board', 'event'] as const).map((item) => <GameButton key={item}
        id={`tab-${item}`} pressed={tab === item} onClick={() => onTab(item)}>
        {labels[item]} {item === 'event' && pending && <i className="pending-dot" aria-label="待處理"/>}
      </GameButton>)}
    </nav>
    <div className="mobile-content">{tab === 'market' ? market : tab === 'board' ? board : event}</div>
    {settlement}
  </div>
}
