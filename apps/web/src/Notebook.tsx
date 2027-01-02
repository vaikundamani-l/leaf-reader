import { useState } from 'react'
import { Download, Search } from 'lucide-react'
import { searchFor } from '../../../src/library/filters.js'
import { markdown } from '../../../src/study/markdown.js'
import { download } from '../../../src/shared/dom.js'
import { Popover } from './Popover'
import type { Runtime } from './runtime'
import './notebook.css'

type Entry = Runtime['store']['annotations'][number]
const colors = {
  Yellow: '#e2c86b', Green: '#87bf83', Blue: '#7daed8',
  Pink: '#e49ab8', Purple: '#b49bd5', Orange: '#eab078',
}

export function Notebook({ runtime }: { runtime: Runtime }) {
  const { store, router } = runtime
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('')
  const [kind, setKind] = useState('')
  // Keep drafts while filtering, but never include them in persisted data or exports.
  const [drafts, setDrafts] = useState(new Map<Entry, string>())
  function draft(item: Entry, value?: string) {
    setDrafts(current => {
      const next = new Map(current)
      if (value === undefined) next.delete(item)
      else next.set(item, value)
      return next
    })
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(30)
  const books = new Map(store.books.map(book => [book.id, book]))
  const entries = store.annotations.filter(item => books.has(item.bookId))
  const title = (item: Entry) => books.get(item.bookId)!.title
  const sources = new Map(entries.map(item => [item.bookId, title(item)]))
  const matches = searchFor(query)
  const visible = entries.filter(item =>
    (!source || source === item.bookId) &&
    (!kind || kind === item.type || (kind === 'note' && item.note)) &&
    matches([title(item), item.text, item.note])
  ).sort((a,b) => (b.created ?? 0) - (a.created ?? 0))

  function exportResults(json: boolean) {
    // Recheck ownership at download time, including after a shelf refresh.
    const ids = new Set(store.books.map(book => book.id))
    const current = new Set(store.annotations)
    const rows = visible.filter(item => ids.has(item.bookId) && current.has(item))
    if (!rows.length) return
    if (json) download(JSON.stringify(rows, null, 2), 'leaf-annotations.json')
    else download(markdown(rows, title, false), 'leaf-annotations.md', 'text/markdown;charset=utf-8')
  }

  async function save(item: Entry, patch?: Pick<Entry, 'color' | 'note'>) {
    const items = store.annotations
    const index = items.indexOf(item)
    if (busy || index < 0 || !store.books.some(book => book.id === item.bookId)) return
    if (!patch && !window.confirm('Delete this entry and its note?')) return
    setBusy(true)
    setError('')
    const previous = { ...item }
    if (patch) Object.assign(item, patch)
    else items.splice(index, 1)
    try {
      await store.save()
      if (!patch?.color) draft(item)
      if (source && !items.some(row => row.bookId === source)) setSource('')
    } catch {
      if (patch) {
        delete item.color
        delete item.note
        Object.assign(item, previous)
      } else if (items === store.annotations && store.books.some(book => book.id === item.bookId)) {
        items.splice(index, 0, item)
      }
      setError('Changes could not be saved. Check your storage and try again.')
    } finally {
      setBusy(false)
      runtime.render()
    }
  }

  return <section className="journal" aria-label="Reading notebook" aria-busy={busy}>
    <h1>Notebook</h1>
    {error && <p role="alert">{error}</p>}
    {!entries.length ? <p className="vacant">Bookmark a page or highlight a passage while reading to save it here.</p> : <>
      <div className="journal-tools">
        <label className="find"><Search />
          <input type="search" aria-label="Search saved passages" placeholder="Search passages and notes"
            value={query} onChange={e => { setQuery(e.target.value); setLimit(30) }} />
        </label>
        <select aria-label="Source book" value={source} onChange={e => { setSource(e.target.value); setLimit(30) }}>
          <option value="">All books</option>
          {[...sources].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select aria-label="Type" value={kind} onChange={e => { setKind(e.target.value); setLimit(30) }}>
          <option value="">All types</option><option value="note">Notes</option>
          <option value="highlight">Highlights</option><option value="bookmark">Bookmarks</option>
        </select>
      </div>
      <div className="journal-actions">
        <span role="status">{visible.length} of {entries.length} saved</span>
        {(query || source || kind) && <button onClick={() => { setQuery(''); setSource(''); setKind('') }}>Clear filters</button>}
        {!!visible.length && !busy && <Popover trigger={<><Download />Export</>} label="Export" name="journal-export">
          {close => <>{[false,true].map(json => <button key={String(json)} onClick={() => {
            close()
            exportResults(json)
          }}>{json ? 'JSON (.json)' : 'Markdown (.md)'}</button>)}</>}
        </Popover>}
      </div>
      {!visible.length && <p className="vacant">No matches. Try another book or search phrase.</p>}
      {visible.slice(0, limit).map(item => <article key={item.id}
        style={{borderInlineStartColor: Object.values(colors).find(c => c === item.color) || 'var(--accent)'}}>
        <small>{item.type || 'Passage'}</small>
        <h2>{title(item)}</h2>
        <p>{item.text}</p>
        {drafts.has(item) ? <form onSubmit={e => {
          e.preventDefault()
          void save(item, { note: (drafts.get(item) ?? '').trim() })
        }}>
          <textarea autoFocus name="note" aria-label="Note" rows={4} disabled={busy}
            value={drafts.get(item)} onChange={event => draft(item, event.target.value)} />
          <div><button disabled={busy} className="primary">Save note</button>
            <button disabled={busy} type="button" onClick={() => draft(item)}>Cancel</button></div>
        </form> : item.note && <p className="reflection">{item.note}</p>}
        <div className="journal-links">
          <button disabled={busy} onClick={() => router.enterReader(books.get(item.bookId)!, item.cfi)}>Go to passage</button>
          {!drafts.has(item) && <button disabled={busy} onClick={() => draft(item, item.note ?? '')}>Edit note</button>}
          <button disabled={busy} onClick={() => save(item)}>Delete</button>
        </div>
        {item.type !== 'bookmark' && <details>
          <summary>Highlight color</summary>
          <div className="swatches">{Object.entries(colors).map(([name,color]) =>
            <button key={color} disabled={busy} style={{color}} aria-label={name} aria-pressed={item.color === color}
              onClick={() => save(item, {color})}>●</button>)}</div>
        </details>}
      </article>)}
      {visible.length > limit && <button onClick={() => setLimit(limit + 30)}>Show more entries</button>}
    </>}
  </section>
}
