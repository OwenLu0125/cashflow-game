import { useState } from 'react'
import { revenge as R } from '../game/engine'
import { Revenge } from '../revenge/Revenge'
import { button, type GuideControls } from './course'
import { Spotlight, type Cue } from './Spotlight'

const offers = [
  ['先認識盟友', '點 B，把小費留給泊車員。他會記住你，日後能幫忙出價。'],
  ['接下第一筆訂單', '點 B，找兩家早餐店合作。這筆錢只收一次，盟友會留下來。'],
  ['讓訂單每月賺錢', '點 A 接下長約。這次增加的是每月淨利，還沒領到現金。'],
  ['領一整年的淨利', '點 B 加賣滷味。遇到「經過一年」，新月利會一次入帳 12 個月。'],
]

export default function RevengeGuide(controls: GuideControls) {
  const [history, setHistory] = useState<(R.State | null)[]>([null])
  const [investor, setInvestor] = useState(false)
  const game = history.at(-1)!
  const step = history.length
  const play = (next: R.State | null) => setHistory([...history, next])
  const cues: Cue[] = []
  if (!game) {
    cues.push({selector:button('rv-start'),title:'點「回到那一晚」',text:'在這裡試一次收購。練習不會寫入存檔，離開就回到原畫面。'})
  } else if (step <= 6) {
    const i = game.path.length
    if (i === 0) cues.push({selector:button('rv-next')+':enabled',title:'翻到下一頁',text:'按「下一頁」讀完這一幕。翻頁不會花錢，也不會做出決定。'})
    cues.push({selector:button('rv-options'),title:'打開這一幕的選項',text:'按「查看選項」。打開後可以先看條件，選定才會進下一幕。'})
    if (i < 4) {
      const [title,text] = offers[i]
      cues.push({selector:button('rv-pick-'+[1,1,0,1][i]),title,text})
    } else {
      cues.push({
        selector:button(investor ? 'rv-pick-2' : 'rv-pick-0'),
        title:investor ? '讓金主出錢' : '買下第一間公司',
        text:investor ? '點 C 保留現金，代價是讓出逆流集團 12% 的股份。' :
          '點 A 花 34 萬收購，保留全部持股。也可以換一種買法。',
        alternate:{ label:investor ? '改用現金' : '改找金主',switch:() => setInvestor(!investor) },
      })
    }
  } else if (step === 7) {
    cues.push({selector:button('rv-log'),title:'查收購結果',text:'御膳餐飲到手了！點「收購紀錄」，確認公司歸誰、自己還有多少股份。', onHit:() => play(game)})
  } else if (step === 8) {
    cues.push({selector:'select:has(option[value="-1"]:checked)',title:'查一筆舊交易',text:'點開「集團總覽」，選任一幕，看看當時的選擇和收支。'})
    cues.push({selector:'header button[aria-label="關閉"]',title:'回到故事',text:'回顧不會改寫決定。點右上角的叉號，回到剛才的場景。',onHit:() => play(game)})
  } else {
    cues.push({selector:'.rv-shell > .rv-stats',title:'收購完成 · 持股 '+game.stake+'%',text:'正式挑戰要拿下四間公司，持股還要超過一半。練習結束後，這筆交易不會帶回去。'})
  }

  return <Spotlight {...controls} cues={cues} step={step} total={9}
    back={() => setHistory(history.slice(0,-1))}
    restart={() => { setHistory([null]); setInvestor(false) }}>
    <Revenge key={step} exit={controls.close} practice={{game, play, log:step === 8}}/>
  </Spotlight>
}
