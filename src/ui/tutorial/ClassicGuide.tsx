import { useState } from 'react'
import { createGame, step, type GameAction, type GameState } from '../game/engine'
import { deriveView } from '../game/viewModel'
import { money, percent } from '../format'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { TitleScreen } from '../screens/TitleScreen'
import { ProfessionSelect } from '../screens/ProfessionSelect'
import { PlayingTable } from '../screens/PlayingTable'
import { button, type GuideControls } from './course'
import { Spotlight, type Cue } from './Spotlight'

type Stage = 'start' | 'job' | 'preview' | 'buy' | 'loans' | 'close' | 'settle' | 'report' | 'rent' | 'reroll' | 'done'
type Frame = { stage: Stage; game?: GameState }
const first: Frame = { stage: 'start' }
const noop = () => {}

export default function ClassicGuide(controls: GuideControls) {
  const mobile = useMediaQuery()
  const [history,setHistory] = useState([first])
  const [move,setMove] = useState(false)
  const {stage,game} = history.at(-1)!
  const next = (stage:Stage, state = game) => setHistory([...history,{stage,game:state}])
  const cues: Cue[] = []
  let scene
  if (stage === 'start') {
    scene = <TitleScreen start={() => next('job')} scenario={noop} confirming={false} confirm={noop} cancel={noop}/>
    cues.push({selector:button('btn-new-run'),title:'點「開始新局」',text:'這是練習局，不會覆蓋存檔。跟著亮框買一台販賣機，看看月底能剩多少錢。'})
  } else if (!game) {
    scene = <ProfessionSelect back={noop} choose={professionId => next('preview',createGame('lesson9',{professionId}))}/>
    cues.push({selector:button('profession-nurse'),title:'點「護理師」的職業卡',text:'每月薪資 3,000 元，扣掉支出剩 400 元。接下來用存款增加收入。'})
  } else {
    const before = stage === 'report' ? history.at(-2)?.game ?? null : null
    const view = deriveView(game,before,[])
    const act = (action:GameAction, stage:Stage) => {
      const result = step(game,action)
      if (result !== game) next(stage,result)
    }
    const tab = stage === 'report' || stage === 'rent' ? 'board' : stage === 'reroll' ? 'event' : 'market'
    const actions = {
      sell:noop, move:noop, borrow:noop, repay:noop,
      buy:(offerIndex:number) => act({type:'BUY_OFFER',turn:game.turn,offerIndex},'loans'),
      settle:() => act({type:'END_TURN',turn:game.turn},'report'),
      resolveEvent:(optionId:'A'|'B') => act({type:'RESOLVE_EVENT',turn:game.turn,optionId},'reroll'),
      reroll:() => act({type:'REROLL_MARKET',turn:game.turn},'done'),
    }
    scene = <PlayingTable key={stage+mobile} liveView={view} beforeSettlement={null} actions={actions}
      practice={{tab,preview:stage === 'buy' ? 1 : undefined,loans:stage === 'close',report:stage === 'report'}}
      preview={() => null} speed={0} cycleSpeed={noop}/>
    switch (stage) {
      case 'preview':
        cues.push({selector:button('offer-1')+' .card-control',title:'點開自動販賣機',text:'先看卡片預覽。'+(mobile ? '手機可以左右滑動市場，這次已幫你找到第二張。' : '點一下看價格和收益，先別急著買。'),onHit:() => next('buy')})
        break
      case 'buy':
        cues.push({selector:button('btn-buy-1'),title:'確認頭期，再點「買入」',text:'今天付 2,000 元，每月多賺 230 元。這台機器不必貸款。'})
        break
      case 'loans':
        cues.push({selector:button('tab-board')+'[aria-pressed=false]',title:'切到「資產板」',text:'點這裡看剛買的販賣機。買到的卡會留在板上，每月幫你賺錢。'})
        cues.push({selector:button('btn-loans'),title:'看看有沒有欠款',text:'機器已放進資產板。點「貸款」看未還本金，打開不會借錢。',onHit:() => next('close')})
        break
      case 'close':
        cues.push({selector:'.drawer button[aria-label="關閉"]',title:'本金是零，關閉貸款',text:'借錢會增加每月利息。這次用現金付清，點叉號回去領收入。',onHit:() => next('settle')})
        break
      case 'settle':
        cues.push({selector:button('btn-end-turn'),title:'點「結束本月」',text:'看「下月淨」，薪資扣支出剩 400 元，加上販賣機的 230 元。現在結算。'})
        break
      case 'report':
        cues.push({selector:button('btn-settlement-skip'),title:'第一筆收入入帳了',text:'本月多了 '+money(view.lastSettlement!.net)+'，手上有 '+money(view.cash)+'。點「關閉」看下個月。',onHit:() => next('rent')})
        break
      case 'rent':
        cues.push({selector:button('tab-event')+'[aria-pressed=false]',title:'紅點代表有事要處理',text:'點「事件」。遇到需要選擇的事件，要先回應才能買卡。'})
        cues.push({selector:button(move?'btn-event-B':'btn-event-A'),title:'房東要漲租了',text:move?'點 B 搬家，這次結算扣 1,200 元，往後租金不變。':'點 A 接受漲租，以後每月多花 150 元。也可以改選搬家。',
          alternate:{label:move?'改選漲租':'改選搬家',switch:() => setMove(!move)}})
        break
      case 'reroll':
        cues.push({selector:button('tab-market')+'[aria-pressed=false]',title:'回到市場',text:'事件處理好了。點「市場」，看這個月有哪些新機會。'})
        cues.push({selector:button('btn-reroll'),title:'換一批市場卡',text:'現在預估淨收入為 '+money(view.settlement.net)+'。試按「重抽」，這次要付 '+money(view.rerollCost)+'，同月再抽會更貴。'})
        break
      case 'done':
        cues.push({selector:'.break-free',title:'破圈進度 '+percent(view.progressBps),text:'在 24 個月內，讓基準被動收入連續兩個月付得起總支出就贏了。正式局的牌會不同。'})
    }
  }
  return <Spotlight {...controls} cues={cues} step={history.length} total={11}
    back={() => setHistory(history.slice(0,-1))}
    restart={() => { setHistory([first]); setMove(false) }}>{scene}</Spotlight>
}
