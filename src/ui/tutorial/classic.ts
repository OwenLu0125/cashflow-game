import { createGame, step } from '../game/engine'
import { deriveView } from '../game/viewModel'
import { money, percent } from '../format'
import type { Course, Lesson } from './course'

// This seed gives the nurse a vending machine, then a rent decision in month 2.
function lesson(path: number[]): Lesson {
  const game = createGame('lesson9', { professionId: 'nurse' })
  const start = deriveView(game, null, [])
  const offer = start.offers[1]!
  const name = offer.card.name
  if (!path.length) return {
    title: '下班後，誰幫你賺錢？',
    text: '這次扮演護理師。每月薪水扣掉支出，只剩一點錢。想在 24 個月內破圈，就要讓資產賺的錢養得起你。',
    facts: [['現金', money(start.cash)], ['每月薪資', money(start.settlement.salary)], ['總支出', money(start.settlement.totalExpense)]],
    actions: ['逛機會市場'],
  }
  if (path.length === 1) return {
    title: '找一份睡著也有的收入',
    text: '醫院樓下有個空位。點開販賣機，比較現在要付的頭期，和每個月能收到的錢。手機可以左右滑動市場卡片。',
    facts: [['手上現金', money(start.cash)], ['頭期', money(offer.downPayment)], ['每月被動收入', money(offer.passiveAfter)]],
    actions: [name + '  ·  查看買入預覽'],
  }
  if (path.length === 2) return {
    title: '買入預覽',
    text: '這台機器能用現金付清，沒有新增利息。看破圈進度會升多少，再按「買入」。正式遊戲每局的市場都不同。',
    facts: [['頭期', money(offer.downPayment)], ['新增貸款', money(offer.newLoan)], ['破圈進度', percent(offer.progressBefore)+' → '+percent(offer.progressAfter)]],
    actions: ['買入' + name],
  }
  const bought = step(game, { type: 'BUY_OFFER', turn: game.turn, offerIndex: offer.index })
  const board = deriveView(bought, null, [])
  if (path.length === 3) return {
    title: '第一台機器上工了',
    text: '在「資產板」可以看到買下的卡。「下月淨」是這次結算預計多出或少掉的錢。按「結束本月」，領第一筆收入。',
    facts: [['買完剩下', money(board.cash)], ['被動收入', money(board.settlement.passive)], ['下月淨', money(board.settlement.net)]],
    actions: ['結束本月 ▶'],
  }
  const next = step(bought, { type: 'END_TURN', turn: bought.turn })
  const month = deriveView(next, bought, [])
  const report = month.lastSettlement!
  const event = month.event!.def
  if (path.length === 4) return {
    title: '第 1 月結算單',
    text: '薪資加上機器賺的錢，再扣掉支出，已經入帳。第 2 月跳出「待處理」了！要先打開「事件」做選擇，才能再買卡或結算。',
    facts: [['結算前', money(report.cashBefore)], ['本月淨收入', money(report.net)], ['現在有', money(report.cashAfter)]],
    actions: ['事件  ·  '+event.name],
  }
  const choices = event.choices!
  if (path.length === 5) return {
    title: event.name,
    text: '房東來電了。留下來，每個月都要多付一點。搬走，這個月得付一大筆。選一個，看看帳本怎麼變。',
    facts: [['本月現金', money(month.cash)], ['原本總支出', money(month.settlement.totalExpense)]],
    actions: choices.map(c => c.id+'  '+c.label),
  }
  const choice = choices[path[5]]
  const after = deriveView(step(next, { type: 'RESOLVE_EVENT', turn: next.turn, optionId: choice.id }), null, [])
  return {
    title: '練習完成，換你開局',
    text: (choice.id === 'A' ? '租金從這個月起增加，破圈門檻也跟著升高。' : '搬家費在這次結算扣一次，下個月就輕鬆了。') +
      '每月先看事件、再逛市場。讓基準被動收入連續兩個月足以支付總支出，就能破圈。',
    facts: [['本月總支出', money(after.settlement.totalExpense)], ['下月淨', money(after.settlement.net)], ['破圈進度', percent(after.progressBps)]],
    actions: [],
  }
}

export const classic: Course = {
  id: 'classic', name: '夜市現金流', steps: 7, lesson,
  intro: '買一台販賣機、領收入，再處理房東漲租。',
  topics: [
    ['怎麼贏？', '24 個月內，讓「基準被動收入」連續兩個月達到總支出。薪水能養你，但不算破圈收入。', '看上方的破圈進度和兩盞燈。達標一次亮一盞，中斷會重新計算。'],
    ['第一個月怎麼玩？', '新局先選職業。護理師收支穩定，適合練習。先看事件，再看市場、整理資產板，最後按「結束本月」。', '手機用「市場／資產板／事件」切換。市場的卡可以左右滑。'],
    ['為什麼不能結算？', '事件出現「待處理」時，先選 A 或 B。選項灰掉代表條件不足。沒遇到抉擇可以直接交易。', '有些事件只在結算時扣一次錢，有些會永久改變每月支出。'],
    ['怎麼挑第一張卡？', '點卡看預覽。先找買得起、能增加被動收入的卡。比較頭期、每月利息和破圈進度。', '沒有合適的可以留錢等下個月。重抽要花錢，同月越抽越貴。'],
    ['資產板滿了怎麼辦？', '資產板有 5 格。選「替換」比較賣舊買新的結果。當月買的卡要等下個月才能賣。', '複利卡可調整順序。試把加法排在乘法前，觀察進度變化。'],
    ['借錢有什麼風險？', '頭期只付一部分的卡會增加貸款。利息算進每月總支出。打開「貸款」看本金和可還金額。', '結算後缺錢可能觸發高利緊急信貸。額度仍不夠就會破產。'],
    ['錢去哪了？', '「下月淨」估算薪資加實際被動收入，扣支出和利息，再計入已知的事件收支。景氣會改變實際收入。', '破圈看平穩景氣下的基準收入。別把一個月的繁榮加成當成永久收入。'],
    ['怎麼繼續玩？', '正式遊戲會在這個瀏覽器自動存檔。回到首頁選「繼續上一局」。新開正式遊戲會取代舊進度。', '在「設定」重做練習不會改動正式存檔。'],
  ],
}
