import type { ReactNode } from 'react'

export function DesktopTable({ market, event, board }: { market: ReactNode; event: ReactNode; board: ReactNode }) {
  return <div className="desktop-table">
    <div className="market-event">{market}<div className="event-stage">{event}</div></div>
    <div className="board-stage">{board}</div>
  </div>
}
