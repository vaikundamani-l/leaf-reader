import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FolderInput, Search, Trash2 } from 'lucide-react'
import { collectionChanges, collectionGroups, saveMemberships } from '../../../src/library/collections.js'
import { searchFor } from '../../../src/library/filters.js'
import type { Book, Runtime } from './runtime'

type Request = { previous: string; onSaved: (name: string) => void } | { book: Book }
type Editor = { request: Request; host: HTMLElement; modal: HTMLDialogElement }
const DialogContext = createContext<((request: Request) => void) | null>(null)

export function useCollectionDialog() {
  const open = useContext(DialogContext)
  if (!open) throw Error('Missing collection dialog provider')
  return open
}

// The existing router owns the history entry, Escape handling and focus return.
// Give React a separate host so the other reader dialogs can safely reuse the modal.
export function CollectionProvider({ runtime, children }: { runtime: Runtime; children: ReactNode }) {
  const [editor, setEditor] = useState<Editor>()
  function open(request: Request) {
    const title = 'book' in request ? 'Set collection' : request.previous ? 'Edit collection' : 'New collection'
    const body = runtime.router.dialog(title)
    body.className = ''
    const host = document.createElement('div')
    body.append(host)
    const modal = body.closest('dialog')!
    modal.addEventListener('close', () => {
      host.remove()
      setEditor(current => current?.host === host ? undefined : current)
    }, { once: true })
    setEditor({ host, request, modal })
  }
  return <DialogContext.Provider value={open}>
    {children}
    {editor && createPortal(<EditorForm runtime={runtime} editor={editor} />, editor.host)}
  </DialogContext.Provider>
}

type Confirmation = 'move' | 'remove'
function EditorForm({runtime, editor}: {runtime: Runtime; editor: Editor}) {
  const { request, modal, host } = editor
  const { store } = runtime
  const single = 'book' in request ? request.book : undefined
  const previous = 'previous' in request ? request.previous : ''
  const groups: [string, Book[]][] = collectionGroups(store.books)
  const [name, setName] = useState(previous)
  const [target, setTarget] = useState(single?.collection ?? '')
  const [selected, setSelected] = useState(() => new Set(
    groups.find(([title]) => title === previous)?.[1].map(book => book.id) ?? []
  ))
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const moves = store.books.filter(b => selected.has(b.id) && b.collection && b.collection !== previous)
  const value = name.trim().normalize()
  const existing = groups.find(([title]) => title.normalize().toLowerCase() === value.toLowerCase())?.[0]

  useLayoutEffect(() => {
    form.current?.querySelector<HTMLElement>(confirmation ? '[data-cancel]' : 'select, input')?.focus()
  }, [confirmation])

  async function save(remove = false) {
    if (busy) return
    const destination = single ? existing || value || target : remove ? '' : value
    const changes = single ? [[single, destination]] :
      collectionChanges(store.books, previous, destination, remove ? new Set() : selected)
    setBusy(true)
    setError('')
    try {
      await saveMemberships(store, changes)
    } catch {
      setError('Could not save your changes. Check browser storage and try again.')
      setBusy(false)
      return
    }
    if (host.isConnected && modal.open) {
      modal.close()
      if ('onSaved' in request) request.onSaved(destination)
    }
    runtime.render()
  }

  function submit() {
    if (busy) return
    if (confirmation) return void save(confirmation === 'remove')
    if (single) return void save()
    if (!value || (existing && existing !== previous)) {
      setError(value ? 'A collection with this name already exists.' : 'Enter a collection name.')
      form.current?.querySelector('input')?.focus()
      return
    }
    if (!selected.size) return
    if (moves.length) setConfirmation('move')
    else void save()
  }

  return <form className="group-editor" ref={form} aria-busy={busy}
    onSubmit={event => { event.preventDefault(); submit() }}>
    <fieldset disabled={busy} hidden={!!confirmation}>
      {single && <>
        <strong>{single.title}</strong>
        <label>Collection
          <select value={target} onChange={event => { setTarget(event.target.value); setName('') }}>
            <option value="">No collection</option>
            {groups.map(([title]) => <option key={title}>{title}</option>)}
          </select>
        </label>
      </>}
      <label>{single ? 'Or create a new collection' : 'Collection name'}
        <input maxLength={100} placeholder="Weekend reading" value={name}
          onChange={event => { setName(event.target.value); setError('') }} />
      </label>
      {!single && <Picker books={store.books} previous={previous} selected={selected} setSelected={setSelected} />}
    </fieldset>
    {confirmation && <div className="group-review">
      {confirmation === 'remove' ? <>
        <Trash2 /><h3>Delete “{previous}”?</h3>
        <p>All books, notes, bookmarks and reading positions will stay in your library.</p>
      </> : <>
        <FolderInput /><h3>Move {moves.length === 1 ? '1 book' : moves.length + ' books'} to “{value}”?</h3>
        <p>Each book belongs to one collection. These books will leave their current collections.</p>
        <ul>{moves.map(book => <li key={book.id}>{book.title} · {book.collection}</li>)}</ul>
      </>}
    </div>}
    {error && <p role="alert">{error}</p>}
    <div className="group-actions">
      {confirmation ? <button type="button" data-cancel disabled={busy}
        onClick={() => { setError(''); setConfirmation(undefined) }}>Go back</button> :
        previous && <button type="button" className="group-remove" disabled={busy}
          onClick={() => { setConfirmation('remove'); setError('') }}><Trash2 />Delete collection</button>}
      <button type="submit" className={confirmation === 'remove' ? 'confirm-remove' : 'primary'}
        disabled={busy || (!single && !selected.size && confirmation !== 'remove')}>
        {busy ? 'Saving…' : confirmation === 'remove' ? 'Confirm deletion' :
          confirmation === 'move' ? 'Move and save' : single ? 'Save' : 'Save collection'}
      </button>
    </div>
  </form>
}

type PickerProps = {
  books: Book[]
  previous: string
  selected: Set<string>
  setSelected: (selection: Set<string>) => void
}

function Picker({books, previous, selected, setSelected}: PickerProps) {
  const [query, setQuery] = useState('')
  const [onlySelected, setOnlySelected] = useState(false)
  const [limit, setLimit] = useState(40)
  const list = useRef<HTMLDivElement>(null)
  const match = searchFor(query)
  const results = books.filter(book => (!onlySelected || selected.has(book.id)) &&
    match([book.title, book.author, book.collection, book.category]))
  if (previous) results.sort((a,b) => Number(b.collection === previous) - Number(a.collection === previous))
  const every = results.length > 0 && results.every(book => selected.has(book.id))
  function toggle(members: Book[], include: boolean) {
    const next = new Set(selected)
    for (const member of members) {
      if (include) next.add(member.id)
      else next.delete(member.id)
    }
    setSelected(next)
  }
  useLayoutEffect(() => {
    list.current?.scrollTo(0, 0)
  }, [query, onlySelected])
  return <>
    <label className="group-find"><Search />
      <input type="search" value={query} aria-label="Find books to add" placeholder="Search books and authors"
        onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }}
        onChange={event => { setQuery(event.target.value); setLimit(40) }} />
    </label>
    <div className="group-bulk">
      <button type="button" aria-label="Show selected books only" aria-pressed={onlySelected}
        aria-describedby="group-chosen"
        onClick={() => { setOnlySelected(!onlySelected); setLimit(40) }}>
        <span id="group-chosen" aria-live="polite">{selected.size} selected</span>
      </button>
      <button type="button" disabled={!results.length} onClick={() => toggle(results, !every)}>
        {every ? 'Deselect' : 'Select'} {results.length === 1 ? '1 result' : results.length + ' results'}
      </button>
    </div>
    <div className="group-books" ref={list}>
      {!results.length && <p>{onlySelected && !selected.size ? 'No selected books.' : 'No matching books.'}</p>}
      {results.slice(0, limit).map(book => <label key={book.id}>
        <input type="checkbox" checked={selected.has(book.id)} onChange={event => toggle([book], event.target.checked)} />
        <span>{book.title}<small>{[book.author, book.collection].filter(Boolean).join(' · ')}</small></span>
      </label>)}
      {results.length > limit && <button type="button" onClick={() => setLimit(limit + 40)}>Show more books</button>}
    </div>
  </>
}
