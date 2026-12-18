import { useEffect } from 'react'

export function useHotkeys(handler: (key: string, target: HTMLElement) => boolean | void) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target
      if (document.querySelector('.tu-panel[open], .walk[open]') || !(target instanceof HTMLElement) || event.defaultPrevented || event.repeat ||
        event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        target.closest('input, textarea, select, [contenteditable="true"]')) return
      const key = event.key.toLowerCase()
      if (handler(key, target)) event.preventDefault()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [handler])
}
