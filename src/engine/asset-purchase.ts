import type { GameState, Money } from './types.ts'

type UidCounter = Pick<GameState, 'nextUid'>

export function newUid(counter: UidCounter, prefix: 'A' | 'L'): string {
  const id = `${prefix}${counter.nextUid}`
  counter.nextUid += 1
  return id
}

/** Apply a validated purchase to a copy of the financial state, leaving the market to dispatch. */
export function assetPurchaseChanges(
  s: GameState,
  cardId: string,
  { purchasePrice, downPayment, loan }: { purchasePrice: Money; downPayment: Money; loan: Money },
  rateBp: number,
  boardIndex = s.board.length,
): Pick<GameState, 'cash' | 'board' | 'loans' | 'nextUid'> {
  const counter = { nextUid: s.nextUid }
  const uid = newUid(counter, 'A')
  const loanId = loan > 0 ? newUid(counter, 'L') : null
  const loans = [...s.loans]
  if (loanId) loans.push({ id: loanId, kind: 'asset', principal: loan, rateBp, assetUid: uid })

  const board = [...s.board]
  board.splice(boardIndex, 0, { uid, cardId, boughtTurn: s.turn, purchasePrice, loanId })
  return { cash: s.cash - downPayment, board, loans, nextUid: counter.nextUid }
}
