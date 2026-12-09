import type { GameView } from '../game/useGame'
import { signed } from '../format'
import { GameButton } from './GameButton'
import { RollingNumber } from './RollingNumber'

export function BottomBar({ view, loans, settle, instant }: { view: GameView; loans: () => void; settle: () => void; instant: boolean }) {
  const { salary, passive, totalExpense, net } = view.settlement
  return <footer className="bottom-bar">
    <div className="cash-flow">
      <span title="本月的職業薪資">薪資 <b className="good" data-testid="hud-salary" data-value={salary}>{signed(salary)}</b></span>
      <span title="按目前景氣實際入帳的被動收入">被動 <RollingNumber id="hud-passive-actual" value={passive} format={signed} instant={instant}/></span>
      <span title="生活支出與貸款利息">總支出 <RollingNumber value={-totalExpense} format={signed} instant={instant}/></span>
    </div>
    <div className="net" title="薪資加實際被動收入，扣除總支出，並計入事件現金"><span>下月淨</span>
      <strong className={net < 0 ? 'bad' : 'good'}><RollingNumber id="hud-net" value={net} format={signed} instant={instant}/></strong>
    </div>
    <GameButton id="btn-loans" onClick={loans}>貸款</GameButton>
    <GameButton className="primary end-turn" id="btn-end-turn" onClick={settle}
      reason={view.canSettle ? undefined : view.settleBlockedReason ?? '目前無法結算'}>結束本月 ▶</GameButton>
  </footer>
}
