import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import type { BuyPreview } from '../game/engine'
import type { GameActions, GameView } from '../game/useGame'
import { useHotkeys } from '../hooks/useHotkeys'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useSettlementPlayback } from '../hooks/useSettlementPlayback'
import { AssetBoard } from '../components/AssetBoard'
import { BottomBar } from '../components/BottomBar'
import { BreakFreeBar } from '../components/BreakFreeBar'
import { Drawer } from '../components/Drawer'
import { EventPanel } from '../components/EventPanel'
import { EventTape } from '../components/EventTape'
import { Hud } from '../components/Hud'
import { LoanSheet } from '../components/LoanSheet'
import { Market } from '../components/Market'
import { OfferActions, OfferPreview } from '../components/MarketCard'
import { PurchaseFly } from '../components/PurchaseFly'
import { FlyingIncome, SettlementShow } from '../components/SettlementShow'
import { DesktopTable } from './DesktopTable'
import { MobileTable } from './MobileTable'

const END_TURN_COOLDOWN_MS = 450

export function PlayingTable({ liveView, beforeSettlement, actions, preview, speed, cycleSpeed, onSettlementDismiss, practice }: {
  liveView: GameView
  beforeSettlement: GameView | null
  actions: Pick<GameActions, 'buy' | 'move' | 'sell' | 'reroll' | 'borrow' | 'repay' | 'resolveEvent' | 'settle'>
  practice?: { tab: 'market' | 'board' | 'event'; preview?: number; loans?: boolean; report?: boolean }
  preview: (index: number, assetId: string) => BuyPreview | null
  speed: number
  cycleSpeed: () => void
  onSettlementDismiss?: () => void
}) {
  const mobile = useMediaQuery()
  const reduced = useReducedMotion()
  const instant = !speed || !!reduced
  const [tab, setTab] = useState<'market' | 'board' | 'event'>(practice?.tab ?? 'market')
  const [selected, setSelected] = useState<number | null>(practice?.preview ?? null)
  const [replacing, setReplacing] = useState<number | null>(null)
  const [sheet, setSheet] = useState<'loans' | 'offer' | null>(practice?.loans ? 'loans' : mobile && practice?.preview !== undefined ? 'offer' : null)
  const [purchase, setPurchase] = useState<{ offer: BuyPreview; from?: DOMRect; previous: string[] } | null>(null)
  const [endTurnCoolingDown, setEndTurnCoolingDown] = useState(false)
  const endTurnTimer = useRef<number | undefined>(undefined)
  const tally = useRef<HTMLSpanElement>(null)
  const progressFill = useRef<HTMLDivElement>(null)
  const report = practice && !practice.report ? null : liveView.lastSettlement
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const playback = useSettlementPlayback(report, speed, instant, onSettlementDismiss, tutorialOpen || !!practice)
  const settling = playback.visible && !playback.final
  const view = settling && beforeSettlement ? beforeSettlement : liveView
  const instantSettlement = instant || (playback.visible && playback.jump)
  const pending = view.event?.def.kind === 'choice' && view.event.choice === null
  const purchased = purchase && view.board.find(({ id }) => !purchase.previous.includes(id))

  useEffect(() => () => window.clearTimeout(endTurnTimer.current), [])

  function lockEndTurn() {
    window.clearTimeout(endTurnTimer.current)
    setEndTurnCoolingDown(true)
    endTurnTimer.current = window.setTimeout(() => setEndTurnCoolingDown(false), END_TURN_COOLDOWN_MS)
  }
  function closeSheet() {
    lockEndTurn()
    setSheet(null)
    setSelected(null)
  }
  function advanceSettlement() {
    if (settling) lockEndTurn()
    playback.advance()
  }
  function act(action: () => void) {
    if (settling) return
    action()
  }
  function selectOffer(index: number) {
    if (settling || !view.offers[index]) return
    setSelected(index)
    if (mobile) { setTab('market'); setSheet('offer') }
  }
  function buy(index: number, assetId?: string) {
    if (settling) return
    const offer = assetId ? preview(index, assetId) : view.offers[index]
    if (!offer) return
    if (!assetId && offer.needsReplace) {
      setReplacing(index)
      if (sheet) closeSheet()
      else setSelected(null)
      setTab('board')
      return
    }
    if (!offer.canBuy) return
    const from = !instant && !mobile ? document.querySelector(`[data-testid="offer-${index}"] .market-card`)?.getBoundingClientRect() : undefined
    setPurchase({ offer, from, previous: view.board.map(({ id }) => id) })
    setReplacing(null)
    closeSheet()
    act(() => actions.buy(index, assetId))
  }
  function reroll() {
    if (settling || !view.canReroll) return
    setSelected(null)
    setReplacing(null)
    act(actions.reroll)
  }
  function settle() {
    if (settling || sheet || endTurnCoolingDown || !view.canSettle) return
    setSelected(null)
    setReplacing(null)
    setPurchase(null)
    if (mobile) setTab('board')
    act(actions.settle)
  }
  function choose(option: 'A' | 'B') {
    if (pending && view.event?.canChoose[option]) act(() => actions.resolveEvent(option))
  }
  function openLoans() {
    if (settling) return
    setSheet('loans')
  }
  useHotkeys((key, target) => {
    if (key === 'escape') {
      if (sheet) closeSheet()
      else if (replacing !== null) setReplacing(null)
      else if (playback.visible) {
        if (playback.final) playback.advance()
        else {
          lockEndTurn()
          playback.skip()
        }
      }
      else setSelected(null)
      return true
    }
    const button = target.closest('button')
    if (settling) {
      if (key === 'e' || key === 'enter' || key === ' ') {
        advanceSettlement()
        return true
      }
      return
    }
    if ((key === 'enter' || key === ' ') && button) return
    if (sheet === 'loans') return
    if (sheet === 'offer') {
      if ((key === 'enter' || key === 'b') && selected !== null) { buy(selected); return true }
      return
    }
    if (pending && (key === 'a' || key === 'b')) { choose(key === 'a' ? 'A' : 'B'); return true }
    const offerIndex = ['1', '2', '3'].indexOf(key)
    if (offerIndex >= 0) {
      selectOffer(offerIndex)
      if (!mobile) document.querySelector<HTMLElement>(`[data-testid="offer-${offerIndex}"]`)?.focus()
      return true
    }
    if (key === 'e' || (key === 'enter' && (selected === null || !target.closest('.offer-slot')))) { settle(); return true }
    if (key === 'r') { reroll(); return true }
    if (key === 'l') { openLoans(); return true }
    if ((key === 'enter' || key === 'b') && selected !== null) { buy(selected); return true }
    if (key === 'arrowleft' || key === 'arrowright') {
      const id = target.closest<HTMLElement>('[data-asset-id]')?.dataset.assetId
      const asset = view.board.find((item) => item.id === id)
      if (!asset) return
      const left = key === 'arrowleft'
      if (left ? asset.canMoveLeft : asset.canMoveRight) act(() => actions.move(asset.id, asset.index + (left ? -1 : 1)))
      return true
    }
  })
  const market = <Market view={view} mobile={mobile} selected={selected} onSelect={selectOffer} onBuy={buy} reroll={reroll}
    instant={instantSettlement}/>
  const event = <EventPanel event={view.event} turn={view.turn} pending={pending} choose={choose} economy={mobile ? undefined : view.economy}/>
  const settlement = playback.visible && report && <SettlementShow key={report.turn}
    settlement={report} playback={playback} tally={tally}/>
  const board = <AssetBoard view={view} replacing={replacing} cancel={() => setReplacing(null)} preview={preview} buy={buy}
    sell={(id) => act(() => actions.sell(id))} move={(id, to) => act(() => actions.move(id, to))}
    purchased={purchased?.id ?? null} instant={instantSettlement} playback={playback} settlement={settlement}/>
  const drawerOffer = selected === null ? null : view.offers[selected]
  return <main className={`playing-table ${mobile ? 'mobile' : 'desktop'}${settling ? ' settling' : ''}`} onClickCapture={(event) => {
    if (!settling || (event.target instanceof Element && event.target.closest('.tu-tools, .tu-panel, .walk'))) return
    event.preventDefault()
    event.stopPropagation()
    advanceSettlement()
  }}>
    <Hud view={view} speed={speed} cycleSpeed={cycleSpeed} settlementVisible={playback.visible} showEconomy={mobile} setTutorialOpen={setTutorialOpen}/>
    <BreakFreeBar view={view} instant={instantSettlement} fillRef={progressFill} replay={settling && beforeSettlement ? {
      waiting: playback.waitingForProgress, duration: playback.progressDuration, progressAfter: liveView.progressBps,
    } : undefined}/>
    {mobile ? <MobileTable market={market} board={board} event={event} tab={settling ? 'board' : tab} onTab={setTab} pending={pending}/>
      : <DesktopTable market={market} board={board} event={event}/>}
    <EventTape log={view.log}/>
    <BottomBar view={view} loans={openLoans} settle={settle} instant={instantSettlement} settling={settling}
      endTurnLocked={sheet !== null || endTurnCoolingDown}/>
    {sheet === 'loans' && <LoanSheet view={view} close={closeSheet}
      borrow={() => act(actions.borrow)} repay={(id, amount) => act(() => actions.repay(id, amount))}/>}
    {mobile && sheet === 'offer' && drawerOffer && <Drawer id="drawer-offer" title={drawerOffer.card.name} close={closeSheet}>
      <OfferPreview offer={drawerOffer}/>
      <OfferActions className="drawer-buy" id={`btn-buy-${drawerOffer.index}`} act={() => buy(drawerOffer.index)} offer={drawerOffer}/>
    </Drawer>}
    {!instant && purchase?.from && purchased && <PurchaseFly key={purchased.id} offer={purchase.offer} from={purchase.from} assetId={purchased.id}/>}
    {playback.flightElapsed !== null && report &&
      <FlyingIncome cashflow={report.passive} source={tally} target={progressFill}
        elapsed={playback.flightElapsed} duration={playback.flightDuration}/>}
  </main>
}
