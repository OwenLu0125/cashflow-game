import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { GuideControls } from './course'
import './spotlight.css'

export interface Cue {
  selector: string
  title: string
  text: string
  onHit?: () => void
  alternate?: { label: string; switch: () => void }
}

type Props = GuideControls & {
  children: ReactNode
  cues: Cue[]
  step: number
  total: number
  back: () => void
  restart: () => void
}

const clamp = (value:number, min:number, max:number) => Math.max(min, Math.min(value,max))

// Put the note on the side with room for it. The hole is measured from the
// actual button, including the page's current scroll and responsive layout.
function place(target: HTMLElement, layer: HTMLElement) {
  const rect = target.getBoundingClientRect()
  const note = layer.querySelector<HTMLElement>('.walk-note')!
  const frame = layer.querySelector<HTMLElement>('.walk-frame')!
  const w = layer.clientWidth, h = layer.clientHeight
  const x = rect.left + rect.width/2, y = rect.top + rect.height/2
  const margin = 10, space = 18
  const right = w-rect.right, left = rect.left
  const sideRoom = Math.max(left,right)-space-margin
  const side = sideRoom >= 228 && (w > 720 || h < 480)
  note.style.width = Math.min(322,side ? sideRoom : w-margin*2)+'px'
  const nw = note.offsetWidth, nh = note.offsetHeight
  let nx, ny
  if (side) {
    nx = right > left ? rect.right+space : left-space-nw
    ny = clamp(y-nh/2,margin,h-nh-margin)
    note.dataset.edge = right > left ? 'left' : 'right'
    note.style.setProperty('--arrow',clamp(y-ny,18,nh-18)+'px')
  } else {
    const below = h-rect.bottom >= rect.top
    nx = clamp(x-nw/2,margin,w-margin-nw)
    ny = below ? rect.bottom+space : rect.top-space-nh
    note.dataset.edge = below ? 'top' : 'bottom'
    note.style.setProperty('--arrow',clamp(x-nx,18,nw-18)+'px')
  }
  Object.assign(note.style,{left:nx+'px',top:clamp(ny,margin,h-nh-margin)+'px'})
  Object.assign(frame.style,{
    left:rect.left-4+'px',top:rect.top-4+'px',width:rect.width+8+'px',height:rect.height+8+'px',
  })
  layer.style.visibility = 'visible'
}

export function Spotlight({ children, cues, step, total, back, restart, settings, close }: Props) {
  const root = useRef<HTMLDialogElement>(null)
  const layer = useRef<HTMLElement>(null)
  const [match, setMatch] = useState<{ target: HTMLElement; host: HTMLDialogElement; index: number }>()
  const cue = cues[match?.index ?? 0] ?? cues[0]
  const done = step === total

  useLayoutEffect(() => {
    const dialog = root.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  useLayoutEffect(() => {
    const dialog = root.current!
    // Choice sheets, purchase previews and the journal are native modals.
    // Only search the topmost sheet; give its spotlight the same top layer.
    function find() {
      const host = dialog.querySelector<HTMLDialogElement>('dialog[open]') ?? dialog
      for (const [index, hint] of cues.entries()) {
        const target = host.querySelector<HTMLElement>(hint.selector)
        if (!target || !target.getClientRects().length || target.matches(':disabled')) continue
        setMatch(old => old?.target === target && old.index === index && old.host === host ? old : { target, index, host })
        return
      }
      setMatch(undefined)
    }
    const observer = new MutationObserver(find)
    observer.observe(dialog, { subtree:true, childList:true, attributes:true, attributeFilter:['open','disabled','class','data-testid','aria-pressed'] })
    dialog.addEventListener('change',find)
    find()
    return () => { observer.disconnect(); dialog.removeEventListener('change',find) }
  }, [cues])

  useLayoutEffect(() => {
    if (!match || !layer.current) return
    const { target } = match
    const overlay = layer.current
    const position = () => place(target,overlay)
    function reveal() {
      const short = overlay.clientHeight <= 500 && overlay.clientWidth >= 530
      target.scrollIntoView({ block:'center',inline:short ? 'start' : 'center',behavior:'instant' })
      position()
      // A centered card can leave two gaps, neither tall enough for the note.
      // Combine the gaps by moving the practice view, keeping the card visible.
      const scene = target.closest('.walk-scene')
      const note = overlay.querySelector<HTMLElement>('.walk-note')!
      if (scene && (note.dataset.edge === 'top' || note.dataset.edge === 'bottom')) {
        const rect = target.getBoundingClientRect()
        const above = rect.top, below = overlay.clientHeight - rect.bottom
        const needed = note.offsetHeight + 28
        if (Math.max(above, below) < needed) {
          scene.scrollBy({top:below >= above ? needed - below : above - needed, behavior:'instant'})
        }
      }
      position()
    }
    target.setAttribute('data-walk-target','')
    target.setAttribute('aria-describedby','walk-instruction')
    if (done) overlay.querySelector<HTMLButtonElement>('.walk-finish')?.focus({preventScroll:true})
    else target.focus({preventScroll:true})
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(target)
    observer.observe(overlay)
    observer.observe(overlay.querySelector('.walk-note')!)
    document.addEventListener('scroll',position,true)
    window.addEventListener('resize',reveal)
    return () => {
      target.removeAttribute('data-walk-target')
      target.removeAttribute('aria-describedby')
      document.removeEventListener('scroll',position,true)
      window.removeEventListener('resize',reveal)
      observer.disconnect()
    }
  }, [match, cue, done])

  return <dialog className="walk" ref={root} aria-label="引導式教學"
    onCancel={e => { e.preventDefault(); e.stopPropagation(); close() }}
    onKeyDownCapture={e => {
      if (e.key !== 'Tab' || !layer.current || !match) return
      const items: HTMLElement[] = Array.from(layer.current.querySelectorAll('button:enabled'))
      if (!done) items.unshift(match.target)
      const i = items.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      items[(i+(e.shiftKey ? -1 : 1)+items.length)%items.length].focus({preventScroll:true})
    }}
    onClickCapture={e => {
      const target = e.target as Element
      if (target.closest('.walk-note')) return
      if (!match?.target.contains(target) || done) {
        e.stopPropagation()
        e.preventDefault()
      }
    }}
    onClick={e => {
      if (match?.target.contains(e.target as Node)) cue.onHit?.()
    }}>
    <div className="walk-scene">{children}</div>
    {match && createPortal(<aside className="walk-layer" ref={layer}>
      <div className="walk-frame" aria-hidden="true"/>
      <section className="walk-note">
        <div className="walk-head">
          <span>引導練習 · {step}/{total}</span>
          <button onClick={close} aria-label="離開教學">✕</button>
        </div>
        <div id="walk-instruction" aria-live="polite" aria-atomic="true">
          <strong>{cue.title}</strong>
          <p>{cue.text}</p>
        </div>
        <div className="walk-tools">
          <button onClick={back} disabled={step === 1}>上一步</button>
          <button onClick={restart}>重來</button>
          <button onClick={settings}>設定</button>
          {cue.alternate && <button onClick={cue.alternate.switch}>{cue.alternate.label}</button>}
          {done && <button className="walk-finish" onClick={close}>完成教學</button>}
        </div>
      </section>
    </aside>, match.host)}
  </dialog>
}
