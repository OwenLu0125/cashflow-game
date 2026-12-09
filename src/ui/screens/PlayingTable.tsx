import { useState } from 'react'
import { useReducedMotion } from 'motion/react'
import type { BuyPreview } from '../game/engine'
import type { GameActions, GameView } from '../game/useGame'
import { useHotkeys } from '../hooks/useHotkeys'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { AssetBoard } from '../components/AssetBoard'
import { BottomBar } from '../components/BottomBar'
import { BreakFreeBar } from '../components/BreakFreeBar'
import { Drawer } from '../components/Drawer'
import { EventPanel } from '../components/EventPanel'
import { EventTape } from '../components/EventTape'
import { GameButton } from '../components/GameButton'
import { HintBubble } from '../components/HintBubble'
import { EconomyCard, Hud } from '../components/Hud'
import { LoanSheet } from '../components/LoanSheet'
import { Market } from '../components/Market'
import { OfferPreview } from '../components/MarketCard'
import { PurchaseFly } from '../components/PurchaseFly'
import { SettlementShow } from '../components/SettlementShow'
import { DesktopTable } from './DesktopTable'
import { MobileTable } from './MobileTable'

export function PlayingTable({ view, actions, preview, onboarding, speed, cycleSpeed }: {
  view: GameView
  actions: GameActions
  preview: (index: number, assetId: string) => BuyPreview | null
  onboarding: boolean
  speed: number
  cycleSpeed: () => void
}) {
  const mobile = useMediaQuery()
  const reduced = useReducedMotion()
  const instant = !speed || !!reduced
  const [tab, setTab] = useState<'market' | 'board' | 'event'>('market')
  const [selected, setSelected] = useState<number | null>(null)
  const [replacing, setReplacing] = useState<number | null>(null)
  const [sheet, setSheet] = useState<'loans' | 'offer' | null>(null)
  const [hint, setHint] = useState(0)
  const [activeAsset, setActiveAsset] = useState<string | null>(null)
  const [showTaps, setShowTaps] = useState(0)
  const [purchase, setPurchase] = useState<{ offer: BuyPreview; from?: DOMRect; previous: string[] } | null>(null)
  const pending = view.event?.def.kind === 'choice' && view.event.choice === null
  const purchased = purchase && view.board.find(({ id }) => !purchase.previous.includes(id))

  function dismissHint() { setHint((step) => Math.min(3, step + 1)) }
  function act(action: () => void) { dismissHint(); action() }
  function selectOffer(index: number) {
    if (!view.offers[index]) return
    setSelected(index)
    if (mobile) { setTab('market'); setSheet('offer') }
  }
  function buy(index: number, assetId?: string) {
    const offer = assetId ? preview(index, assetId) : view.offers[index]
    if (!offer) return
    if (!assetId && offer.needsReplace) {
      if (view.settleBlockedReason) return
      setReplacing(index)
      setSelected(null)
      setSheet(null)
      setTab('board')
      dismissHint()
      return
    }
    if (!offer.canBuy) return
    const from = !instant && !mobile ? document.querySelector(`[data-testid="offer-${index}"] .market-card`)?.getBoundingClientRect() : undefined
    setPurchase({ offer, from, previous: view.board.map(({ id }) => id) })
    setReplacing(null)
    setSelected(null)
    setSheet(null)
    act(() => actions.buy(index, assetId))
  }
  function reroll() {
    if (!view.canReroll) return
    setSelected(null)
    setReplacing(null)
    act(actions.reroll)
  }
  function settle() {
    if (!view.canSettle) return
    setShowTaps(0)
    setSelected(null)
    setReplacing(null)
    setPurchase(null)
    if (tab === 'event') setTab('market')
    act(actions.settle)
  }
  function choose(option: 'A' | 'B') {
    if (pending && view.event?.canChoose[option]) act(() => actions.resolveEvent(option))
  }
  function openLoans() { setSheet('loans'); dismissHint() }
  useHotkeys((key, target) => {
    if (key === 'escape') {
      if (sheet) { setSheet(null); setSelected(null) }
      else if (replacing !== null) setReplacing(null)
      else if (view.lastSettlement && showTaps < 2) setShowTaps(2)
      else setSelected(null)
      return true
    }
    if ((key === 'enter' || key === ' ') && target.closest('button')) return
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
  const hintBubble = onboarding && view.turn === 1 && <HintBubble step={hint} dismiss={dismissHint}/>
  const marketHint = !mobile && hint === 1
  const market = <Market view={view} mobile={mobile} selected={selected} onSelect={selectOffer} onBuy={buy} reroll={reroll} instant={!speed} hint={marketHint ? hintBubble : undefined}/>
  const event = <EventPanel event={view.event} turn={view.turn} pending={pending} choose={choose}/>
  const board = <AssetBoard view={view} replacing={replacing} cancel={() => setReplacing(null)} preview={preview} buy={buy}
    sell={(id) => act(() => actions.sell(id))} move={(id, to) => act(() => actions.move(id, to))} purchased={purchased?.id ?? null} instant={instant} activeAsset={activeAsset}/>
  const settlement = view.lastSettlement && <SettlementShow key={view.lastSettlement.turn}
    settlement={view.lastSettlement} speed={speed} taps={showTaps} onActiveAsset={setActiveAsset} advance={() => setShowTaps((taps) => taps + 1)}/>
  const drawerOffer = selected === null ? null : view.offers[selected]
  return <main className={`playing-table ${mobile ? 'mobile' : 'desktop'}`} onClickCapture={(event) => {
    if (view.lastSettlement && !sheet && event.target instanceof Element &&
      !event.target.closest('[data-testid="btn-settlement-skip"]')) {
      setShowTaps((taps) => Math.min(2, taps + 1))
    }
  }}>
    <Hud view={view} speed={speed} cycleSpeed={cycleSpeed}/>
    <BreakFreeBar view={view} instant={instant}/>
    {mobile ? <MobileTable market={market} board={board} event={event} settlement={settlement} tab={tab} onTab={setTab} pending={pending}/>
      : <DesktopTable market={market} board={board} event={event} economy={<EconomyCard economy={view.economy}/>} settlement={settlement}/>}
    <EventTape log={view.log}/>
    {!marketHint && hintBubble}
    <BottomBar view={view} loans={openLoans} settle={settle} instant={instant}/>
    {sheet === 'loans' && <LoanSheet view={view} close={() => setSheet(null)} borrow={actions.borrow} repay={actions.repay}/>}
    {mobile && sheet === 'offer' && drawerOffer && <Drawer id="drawer-offer" title={drawerOffer.card.name} close={() => { setSheet(null); setSelected(null) }}>
      <OfferPreview offer={drawerOffer}/>
      <GameButton className="primary drawer-buy" id={`btn-buy-${drawerOffer.index}`} onClick={() => buy(drawerOffer.index)}
        reason={drawerOffer.canBuy || (drawerOffer.needsReplace && !view.settleBlockedReason) ? undefined : drawerOffer.reason ?? '無法買入'}>{drawerOffer.needsReplace ? '替換…' : '買入'}</GameButton>
    </Drawer>}
    {!instant && purchase?.from && purchased && <PurchaseFly key={purchased.id} offer={purchase.offer} from={purchase.from} assetId={purchased.id}/>}
  </main>
}
