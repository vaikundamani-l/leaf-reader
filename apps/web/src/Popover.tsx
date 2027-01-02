import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  trigger: ReactNode
  label: string
  name: string
  children: (close: () => void) => ReactNode
}

export function Popover({ trigger, label, name, children }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(false)
  const focusOnOpen = useRef(false)
  useLayoutEffect(() => {
    if (visible && focusOnOpen.current) {
      host.current?.querySelector<HTMLElement>('.popup :is(button, select):enabled')?.focus()
    }
  }, [visible])
  function close() {
    setVisible(false)
    button.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!visible) return
    const outside = (event: Event) => {
      if (!host.current?.contains(event.target as Node)) setVisible(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        close()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [visible])
  return <div className={'popover ' + name} ref={host}>
    <button ref={button} aria-label={label} aria-expanded={visible} aria-controls={visible ? name : undefined}
      onClick={event => {
        focusOnOpen.current = event.detail === 0
        setVisible(!visible)
      }}>{trigger}</button>
    {visible && <div role="group" aria-label={label} className="popup" id={name}>{children(close)}</div>}
  </div>
}
