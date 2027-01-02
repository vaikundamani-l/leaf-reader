import { useEffect, useRef, useState } from 'react'
import { ArrowDownWideNarrow, Check, LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react'
import { shelfBooks, languageOf } from '../../../src/library/filters.js'
import { formatLabel } from '../../../src/shared/media.js'
import { change, type Book, type Runtime, type Sort } from './runtime'
import { BookTile, Featured } from './Books'
import { SavedMatches, savedMatches } from './SavedMatches'
import { Popover } from './Popover'

const sources = [['all', 'All books'], ['own', 'Imported'], ['offline', 'Offline'], ['later', 'Read later'], ['demo', 'Catalogue']]
const statuses = [['', 'Any progress'], ['unread', 'Unread'], ['started', 'In progress'], ['finished', 'Completed']]
const orders: [Sort, string][] = [
  ['recent', 'Recently added'], ['opened', 'Last opened'], ['title', 'Title'], ['author', 'Author'], ['progress', 'Progress'],
]
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort()
const empty = { category: '', language: '', status: '', collection: '', filter: 'all', format: '' }
const batch = 24
const names = new Intl.DisplayNames('en', { type: 'language' })
function language(code: string) {
  if (code === 'unknown') return 'Unspecified'
  try { return names.of(code) || code } catch { return code }
}

export function Shelf({ runtime }: {runtime: Runtime}) {
  const { app, store, library } = runtime
  const { books, prefs } = store
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState({ ...empty, filter: library.selection.filter })
  const filters = { ...options, collection: library.selection.collection }
  const [limit, setLimit] = useState(batch)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
          document.querySelector('dialog[open], #reader:not([hidden])') ||
          (event.target as Element)?.closest('input, textarea, select, [contenteditable]')) return
      event.preventDefault()
      search.current?.focus()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])
  const refine = (key: keyof typeof empty, value: string) => {
    if (key === 'collection') {
      runtime.router.rememberCollection(value)
      runtime.render()
    } else setOptions({ ...options, [key]: value })
    setLimit(batch)
  }
  const active = (Object.keys(empty) as (keyof typeof empty)[]).filter(key => filters[key] !== empty[key])
  const byFormat = (book: Book) => !filters.format || formatLabel(book) === filters.format
  const scope = (text: string): Book[] => shelfBooks(books,
    { ...filters, query: text, view: app.view, sort: prefs.sort }, store.downloads).filter(byFormat)
  const visible = scope(query)
  const hits = query.trim() ? savedMatches(runtime, scope(''), query) : []
  const searching = !!(active.length || query)
  function reset() {
    runtime.router.rememberCollection('')
    library.resetFilters()
    runtime.render()
    document.querySelector<HTMLInputElement>('.find input')?.focus()
  }
  function select(key: keyof typeof empty, label: string, values: string[][]) {
    return <label>{label}
      <select value={filters[key]} onChange={event => refine(key, event.target.value)}>
        {values.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  }
  const pairs = (items: string[]) => unique(items).map(name => [name, name])
  return <>
    {!searching && app.view === 'library' && <Featured runtime={runtime} />}
    <div className="shelf-tools">
      <label className="find">
        <Search />
        <input aria-label="Search library" title="Search books, saved passages and words" placeholder="Search" type="search"
          ref={search} value={query} onChange={event => { setQuery(event.target.value); setLimit(batch) }} />
        {!query && <kbd>/</kbd>}
      </label>
      <Popover label="Filters" name="filter-menu" trigger={<><SlidersHorizontal /><span>Filters</span>{active.length || ''}</>}>
        {close => <>
          {select('filter', 'Source', sources)}
          {select('format', 'Format', [['', 'All formats'], ...pairs(books.map(formatLabel))])}
          {select('language', 'Language', [['', 'All languages'], ...unique(books.map(languageOf)).map(id => [id, language(id)])])}
          {select('category', 'Category', [['', 'All categories'], ...pairs(books.map(b => b.category ?? ''))])}
          {select('collection', 'Collection', [['', 'All collections'], ...pairs(books.map(b => b.collection ?? ''))])}
          {select('status', 'Progress', statuses)}
          <button onClick={reset}>Reset</button><button onClick={close}>Done</button>
        </>}
      </Popover>
      <Popover name="sort-menu" label="Sort books" trigger={<><ArrowDownWideNarrow />
        <span>{orders.find(([key]) => key === prefs.sort)?.[1]}</span></>}>
        {close => orders.map(([value, name]) => <button key={value} aria-pressed={prefs.sort === value}
          onClick={() => { close(); void change(runtime, prefs, 'sort', value) }}>
          {name}{prefs.sort === value && <Check />}</button>)}
      </Popover>
      <div className="layout-pick">
        <button aria-label="Grid view" aria-pressed={!prefs.list} onClick={() => change(runtime, prefs, 'list', false)}><LayoutGrid /></button>
        <button aria-label="List view" aria-pressed={prefs.list} onClick={() => change(runtime, prefs, 'list', true)}><List /></button>
      </div>
    </div>
    {hits.length > 0 && <SavedMatches hits={hits} key={query} />}
    <div className="shelf-label">
      <h2>{filters.collection || (searching ? 'Books' : app.view === 'library' ? 'All books' : 'Books')}</h2>
      <span role="status" aria-label="Book count">{visible.length}</span>
      {searching && <button onClick={reset}><X />Clear all</button>}
    </div>
    {visible.length ? <div className={'tiles' + (prefs.list ? ' rows' : '')}>
      {visible.slice(0, limit).map(book => <BookTile book={book} runtime={runtime} key={book.id} />)}
    </div> : hits.length ? null : <p className="vacant">{searching ? 'No matches. Try another search or clear the filters.' :
        app.view === 'favorites' ? 'Select the heart on a book to save it here.' :
        app.view === 'reading' ? 'Open a book and it will appear here.' :
        app.view === 'completed' ? 'Books you mark as completed will appear here.' : 'Import a book to get started.'}</p>}
    {limit < visible.length && <button className="load-more" onClick={event => {
      const first = visible[limit]
      setLimit(limit + batch)
      if (!event.detail && first) requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>('.tile[data-book-id="' + CSS.escape(first.id) + '"] .open-tile')?.focus()
      })
    }}>
      Show more books · {limit} of {visible.length}
    </button>}
  </>
}
