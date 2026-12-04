import type { ReactNode } from 'react'

export function DesktopTable({ market, event, board, settlement }: { market: ReactNode; event: ReactNode; board: ReactNode; settlement: ReactNode }) {
  return <div className="desktop-table">
    <div className="market-event">{market}{event}</div>
    <div className="board-stage">{board}{settlement}</div>
  </div>
}
