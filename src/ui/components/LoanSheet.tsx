import type { GameView } from '../game/useGame'
import { amount, money, signed } from '../format'
import { Drawer } from './Drawer'
import { GameButton } from './GameButton'

export function LoanSheet({ view, close, borrow, repay }: {
  view: GameView
  close: () => void
  borrow: () => void
  repay: (id: string, amount: number) => void
}) {
  return <Drawer title="貸款" close={close}>
    <div className="credit-summary">
      <span data-testid="loan-credit-limit" data-value={view.creditLimit}>信用額度 <b>{money(view.creditLimit)}</b></span>
      <span data-testid="loan-debt" data-value={view.debt}>未還本金 <b>{money(view.debt)}</b></span>
    </div>
    <GameButton id="btn-borrow" className="primary" onClick={borrow}
      reason={view.canBorrow ? undefined : view.settleBlockedReason ?? '信用額度不足'}>借 {amount(view.loanStep)}</GameButton>
    <div className="loan-list">
      {view.loans.length === 0 && <p>目前沒有貸款。</p>}
      {view.loans.map((loan) => {
        const option = view.repayable.find((item) => item.loan.id === loan.id)
        return <article key={loan.id}>
          <h3>{loan.name}</h3><p>本金 {money(loan.principal)} · 利息 {signed(-loan.interest)}／月</p>
          {option ? <div className="repay-actions">
            <GameButton id={`btn-repay-${loan.id}`} onClick={() => repay(loan.id, option.step)}
              reason={option.canRepayStep ? undefined : view.settleBlockedReason ?? '現金不足'}>還 {amount(option.step)}</GameButton>
            <GameButton id={`btn-repay-all-${loan.id}`} onClick={() => repay(loan.id, loan.principal)}
              reason={option.canRepayAll ? undefined : view.settleBlockedReason ?? '現金不足'}>全額還</GameButton>
          </div> : <small>出售資產時清償</small>}
        </article>
      })}
    </div>
  </Drawer>
}
