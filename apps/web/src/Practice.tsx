import { useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, Check, CircleCheck, RotateCcw } from 'lucide-react'
import { saveWord, type Card } from './wordStudy'
import type { ReaderDialog } from './useReaderDialog'
import type { Runtime } from './runtime'

type Props = { runtime: Runtime; dialog: ReaderDialog<Card[]> }

export function Practice({ runtime, dialog }: Props) {
  const [queue, setQueue] = useState(dialog.request)
  const [revealed, setRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const focus = useRef<HTMLButtonElement>(null)
  const current = queue[0]
  const total = dialog.request.length
  const complete = total - queue.length

  useLayoutEffect(() => {
    if (!busy && dialog.modal.open) focus.current?.focus()
  }, [revealed, busy, dialog])

  async function answer(action: 'again' | 'known') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await saveWord(runtime.store, current.entry, action)
      const next = queue.slice(1)
      if (action === 'again') next.push(current)
      setQueue(next)
      setRevealed(false)
    } catch {
      setError('Could not save this review. Check your storage and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!current) return <div className="practice-finish">
    <CircleCheck aria-hidden="true" />
    <h3>Practice complete</h3>
    <p role="status">{total === 1 ? '1 word' : total + ' words'} reviewed. Your review dates are saved.</p>
    <button ref={focus} className="primary" onClick={() => dialog.modal.close()}>Done</button>
  </div>

  return <div className="practice-round" aria-busy={busy}>
    <div className="practice-progress">
      <progress value={complete} max={total} aria-label="Words reviewed" />
      <span>{complete} of {total} reviewed</span>
    </div>
    <div className="practice-card" aria-live="polite" aria-atomic="true">
      <small><BookOpen aria-hidden="true" />{current.title}</small>
      <h3 dir="auto">{current.entry.word}</h3>
      {revealed && <>
        <p dir="auto">{current.entry.definition}</p>
        {current.entry.note && <p className="word-note" dir="auto">{current.entry.note}</p>}
      </>}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="practice-choices">
      {!revealed
        ? <button ref={focus} className="primary" onClick={() => setRevealed(true)}>Show meaning</button>
        : <>
          <button ref={focus} disabled={busy} onClick={() => answer('again')}><RotateCcw />Review again</button>
          <button className="primary" disabled={busy} onClick={() => answer('known')}><Check />Got it</button>
        </>}
    </div>
  </div>
}
