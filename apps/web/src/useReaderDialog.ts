import { useCallback, useState } from 'react'
import type { Runtime } from './runtime'

export type ReaderDialog<T> = { request: T; host: HTMLElement; modal: HTMLDialogElement }

// The router owns Back, Escape and focus return. Use a separate portal host
// so other reader dialogs can safely reuse the same native dialog.
export function useReaderDialog<T>(runtime: Runtime) {
  const [dialog, setDialog] = useState<ReaderDialog<T>>()
  const show = useCallback((title: string, request: T) => {
    const body = runtime.router.dialog(title)
    body.className = ''
    const host = document.createElement('div')
    body.append(host)
    const modal = body.closest('dialog')!
    modal.addEventListener('close', () => {
      host.remove()
      setDialog(current => current?.host === host ? undefined : current)
    }, { once: true })
    setDialog({ host, request, modal })
  }, [runtime])
  return [dialog, show] as const
}
