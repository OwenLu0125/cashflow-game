import { GameButton } from './GameButton'

const hints = ['這是你的薪水與支出', '買這張卡會讓進度條前進', '按結束本月看看會發生什麼']

export function HintBubble({ step, dismiss }: { step: number; dismiss: () => void }) {
  if (!hints[step]) return null
  return <GameButton className={`hint-bubble hint-${step}`} onClick={dismiss}>{hints[step]} <small>›</small></GameButton>
}
