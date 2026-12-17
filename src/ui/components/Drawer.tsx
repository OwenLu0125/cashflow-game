import { Tutorial } from '../tutorial/Tutorial'
import { classic } from '../tutorial/classic'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { GameButton } from './GameButton'

export function Drawer({ title, id, close, children }: { title: string; id?: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} className="drawer" aria-label={title} data-testid={id}
    onCancel={(event) => { event.preventDefault(); close() }}
    onClick={(event) => { if (event.target === event.currentTarget) close() }}>
    <div className="drawer-inner">
      <header className="panel-heading"><h2>{title}</h2><Tutorial course={classic}/><GameButton onClick={close} label="關閉">✕</GameButton></header>
      {children}
    </div>
  </dialog>
}
