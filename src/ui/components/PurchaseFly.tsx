import { animate } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import type { BuyPreview } from '../game/engine'
import { MarketCard } from './MarketCard'

export function PurchaseFly({ offer, from, assetId }: { offer: BuyPreview; from: DOMRect; assetId: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const clone = ref.current
    const asset = [...document.querySelectorAll<HTMLElement>('[data-asset-id]')].find((element) => element.dataset.assetId === assetId)
    if (!clone || !asset) return
    const to = asset.getBoundingClientRect()
    const flight = animate(clone, {
      x: [0, to.left + to.width / 2 - from.left - from.width / 2],
      y: [0, to.top + to.height / 2 - from.top - from.height / 2],
      scale: [1, Math.min(to.width / from.width, to.height / from.height)],
      opacity: [1, 0.85, 0],
    }, { duration: 0.38, ease: [0.2, 0.8, 0.2, 1.1] })
    return () => flight.stop()
  }, [assetId, from])
  return <div ref={ref} className="purchase-fly" aria-hidden="true"
    style={{ left: from.left, top: from.top, width: from.width, height: from.height }}><MarketCard offer={offer}/></div>
}
