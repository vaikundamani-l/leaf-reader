import { useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, Check, CircleCheck, RotateCcw } from 'lucide-react'
import { displayDay, nextReview, saveWord, type Card } from './wordStudy'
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

  const due = nextReview(current.entry, true).due
  return <div className="practice-round" aria-busy={busy}>
    <div className="practice-progress">
      <progress value={complete} max={total} aria-label="Words reviewed" />
      <span>{complete} of {total} reviewed</span>
    </div>
    <div className="practice-card" key={current.entry.id} aria-live="polite" aria-atomic="true">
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
        ? <button key="reveal" ref={focus} className="primary" onClick={() => setRevealed(true)}>Show meaning</button>
        : <>
          <button ref={focus} disabled={busy} aria-label="Review again" aria-describedby="practice-repeat"
            onClick={() => answer('again')}>
            <span><RotateCcw />Review again</span>
            <small id="practice-repeat">This session</small>
          </button>
          <button className="primary" disabled={busy} aria-label="Got it" aria-describedby="practice-due"
            onClick={() => answer('known')}>
            <span><Check />Got it</span>
            <small id="practice-due">Due <time dateTime={due}>{displayDay(due)}</time></small>
          </button>
        </>}
    </div>
  </div>
}
