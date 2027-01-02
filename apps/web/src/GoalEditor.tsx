import { useLayoutEffect, useRef, useState } from 'react'
import { goalRange, saveGoal } from './readingReport'
import type { ReaderDialog } from './useReaderDialog'
import type { Runtime } from './runtime'

type Props = { runtime: Runtime; dialog: ReaderDialog<number> }

export function GoalEditor({ runtime, dialog }: Props) {
  const [minutes, setMinutes] = useState(String(dialog.request))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  useLayoutEffect(() => {
    if (error) input.current?.focus()
  }, [error])

  async function submit() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await saveGoal(runtime.store, Number(minutes))
    } catch (reason) {
      setError(reason instanceof RangeError ? reason.message : 'Could not save your goal. Reload if your library changed in another tab.')
      setBusy(false)
      return
    }
    if (dialog.host.isConnected && dialog.modal.open) dialog.modal.close()
    runtime.render()
  }

  return <form className="goal-form" aria-busy={busy} onSubmit={event => {
    event.preventDefault()
    void submit()
  }}>
    <label htmlFor="goal-minutes">Minutes per day</label>
    <input id="goal-minutes" type="number" inputMode="numeric" ref={input} {...goalRange}
      required step="1" value={minutes} disabled={busy} aria-describedby="goal-hint"
      onChange={event => { setMinutes(event.target.value); setError('') }} />
    <small id="goal-hint">Choose a shortcut or enter 1 to 240 minutes.</small>
    <div className="goal-shortcuts">
      {[10,20,30,60].map(value => <button type="button" key={value} disabled={busy}
        aria-pressed={Number(minutes) === value} onClick={() => { setMinutes(String(value)); setError('') }}>
        {value} min
      </button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="goal-submit">
      <button type="button" disabled={busy} onClick={() => dialog.modal.close()}>Cancel</button>
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button>
    </div>
  </form>
}
