import type { ReactNode } from 'react'

export function DesktopTable({ market, event, economy, board, settlement }: { market: ReactNode; event: ReactNode; economy: ReactNode; board: ReactNode; settlement: ReactNode }) {
  return <div className="desktop-table">
    <div className="market-event">{market}<div className="event-stage">{event}{economy}</div></div>
    <div className="board-stage">{board}{settlement}</div>
  </div>
}
