import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

export function GameButton({ children, onClick, id, reason, className = '', label, autoFocus, pressed }: {
  children: ReactNode
  onClick: () => void
  id?: string
  reason?: string
  className?: string
  label?: string
  autoFocus?: boolean
  pressed?: boolean
}) {
  const reduced = useReducedMotion()
  return <span className={`button-wrap ${className}`}>
    <motion.button type="button" data-testid={id} onClick={onClick} disabled={Boolean(reason)}
      aria-label={label} aria-pressed={pressed} title={reason} autoFocus={autoFocus}
      whileTap={reduced || reason ? undefined : { scale: 0.95 }}>{children}</motion.button>
    {reason && <small className="disabled-reason" data-testid={id === 'btn-end-turn' ? 'end-turn-reason' : undefined}>{reason}</small>}
  </span>
}
