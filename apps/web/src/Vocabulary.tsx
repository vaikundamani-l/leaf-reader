import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, Layers, Search, Trash2 } from 'lucide-react'
import { dayKey } from '../../../src/insights/history.js'
import { searchFor } from '../../../src/library/filters.js'
import { download } from '../../../src/shared/dom.js'
import { markdown } from '../../../src/study/markdown.js'
import { Practice } from './Practice'
import { StudyExport } from './StudyExport'
import { useReaderDialog } from './useReaderDialog'
import { publicCards, saveWord, schedule, type Card } from './wordStudy'
import type { Runtime, Word } from './runtime'
import './vocabulary.css'

const filters = { all: 'All words', due: 'Due now', later: 'Upcoming' }
const batch = 30
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

function useToday() {
  const [today, setToday] = useState(dayKey())
  useEffect(() => {
    const update = () => setToday(dayKey())
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const timer = window.setTimeout(update, midnight.getTime() - now.getTime() + 100)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [today])
  return today
}

function sourceKey(card: Card) {
  return card.book ? 'book:' + card.book.id : 'lookup:' + card.title
}

function sourcesFor(cards: Card[]) {
  const sources = new Map(cards.map(card => [sourceKey(card), card]))
  const counts = new Map<string, number>()
  for (const {title} of sources.values()) counts.set(title, (counts.get(title) ?? 0) + 1)
  return [...sources].map(([key, card]) => {
    const repeated = counts.get(card.title)! > 1
    const label = repeated ? card.title + ' · ' + (card.book?.author || 'Lookup') : card.title
    return { key, label }
  }).sort((a,b) => a.label.localeCompare(b.label))
}

function exportWords(cards: Card[], json: boolean) {
  const rows = cards.map(({entry, book}) => book ? {...entry, book:book.title} : entry)
  if (!rows.length) return
  if (json) download(JSON.stringify(rows, null, 2), 'leaf-vocabulary.json')
  else download(markdown(rows, (item: Word) => item.book || 'No source book', true),
    'leaf-vocabulary.md', 'text/markdown;charset=utf-8')
}

export function Vocabulary({runtime}: {runtime: Runtime}) {
  const { store } = runtime
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('')
  const [filter, setFilter] = useState<keyof typeof filters>('all')
  const [limit, setLimit] = useState(batch)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, show] = useReaderDialog<Card[]>(runtime)
  const search = useRef<HTMLInputElement>(null)
  const today = useToday()
  const cards = publicCards(store)
  const sources = sourcesFor(cards)
  const matches = searchFor(query)
  const results = cards.filter(card => (!source || sourceKey(card) === source) &&
    matches([card.title, card.entry.word, card.entry.definition, card.entry.note]))
    .map(card => {
      const due = schedule(card.entry)?.due
      return {card, due, ready: !due || due <= today}
    })
  const dueCount = results.filter(row => row.ready).length
  const counts = { all: results.length, due: dueCount, later: results.length - dueCount }
  const visible = results.filter(row => filter === 'all' || row.ready === (filter === 'due'))
    .sort((a,b) => {
      if (filter === 'later') return a.due!.localeCompare(b.due!)
      return (b.card.entry.created ?? 0) - (a.card.entry.created ?? 0)
    })

  // Practice and exports include every match, even past the rendered batch.
  function selection() {
    const current = new Map(publicCards(store).map(card => [card.entry, card]))
    return visible.flatMap(({card}) => current.get(card.entry) ?? [])
  }

  async function remove(entry: Word) {
    if (busy || !window.confirm('Delete “' + entry.word + '” from Vocabulary?')) return
    setBusy(true)
    setError('')
    try {
      await saveWord(store, entry, 'delete')
      if (source && !publicCards(store).some(item => sourceKey(item) === source)) setSource('')
    } catch {
      setError('Could not delete this word. Check your storage and try again.')
    } finally {
      setBusy(false)
      runtime.render()
      search.current?.focus({preventScroll:true})
    }
  }

  function clear() {
    setQuery('')
    setSource('')
    setFilter('all')
    setLimit(batch)
    search.current?.focus()
  }

  return <section aria-label="Saved vocabulary" className="wordbook" aria-busy={busy}>
    <h1>Vocabulary</h1>
    {error && <p role="alert">{error}</p>}
    {!cards.length ? <div className="word-empty">
      <Layers aria-hidden="true" />
      <h2>Save your first word</h2>
      <p>Select text while reading, choose Dictionary or Translate, then choose Save to vocabulary.</p>
    </div> : <>
      <div className="word-tools">
        <label className="find"><Search />
          <input type="search" ref={search} value={query} placeholder="Search words and meanings"
            aria-label="Search words and meanings" onChange={e => { setQuery(e.target.value); setLimit(batch) }} />
        </label>
        <select value={source} aria-label="Source book" onChange={e => { setSource(e.target.value); setLimit(batch) }}>
          <option value="">All books</option>
          {sources.map(({key,label}) => <option key={key} value={key}>{label}</option>)}
        </select>
        {!!visible.length && !busy && <StudyExport onExport={json => exportWords(selection(), json)} />}
      </div>
      <div className="word-actions">
        <div role="group" aria-label="Review status" className="word-filters">
          {(Object.keys(filters) as (keyof typeof filters)[]).map(key =>
            <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setLimit(batch) }}>
              {filters[key]}<span>{counts[key]}</span>
            </button>)}
        </div>
        <button className="primary" disabled={busy || !visible.length} onClick={() => {
          const deck = selection()
          if (deck.length) show('Vocabulary practice', deck)
        }}><Layers />Practice</button>
      </div>
      <div className="word-count">
        <span role="status">{visible.length} of {cards.length} saved {cards.length === 1 ? 'word' : 'words'}</span>
        {(query || source || filter !== 'all') && <button onClick={clear}>Clear filters</button>}
      </div>
      {!visible.length && <p className="vacant">{!results.length ? 'No matches. Try another book or search phrase.' :
        filter === 'due' ? 'You’re caught up. Choose All words to practice again.' :
        'No upcoming reviews. Practice a word to schedule it.'}</p>}
      <div className="word-grid">
        {visible.slice(0, limit).map(({card:{entry, title}, due, ready}) => <article key={entry.id}>
          <div className="word-meta">
            <small className={ready ? 'ready' : ''}>{!due ? 'New' : ready ? 'Due now' :
              <time dateTime={due}>Due {dateFormat.format(new Date(due + 'T12:00:00'))}</time>}</small>
            <button aria-label={'Delete ' + entry.word} title="Delete word" disabled={busy}
              onClick={() => remove(entry)}><Trash2 /></button>
          </div>
          <h2 dir="auto">{entry.word}</h2>
          <p dir="auto">{entry.definition}</p>
          {entry.note && <p className="word-note" dir="auto">{entry.note}</p>}
          <small className="word-source"><BookOpen aria-hidden="true" />{title}</small>
        </article>)}
      </div>
      {limit < visible.length && <button className="more-words" onClick={() => setLimit(limit + batch)}>Show more words</button>}
    </>}
    {dialog && createPortal(<Practice dialog={dialog} runtime={runtime} />, dialog.host)}
  </section>
}
