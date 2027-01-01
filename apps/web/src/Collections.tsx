import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, FolderOpen, Pencil, Plus, Search } from 'lucide-react'
import { collectionGroups } from '../../../src/library/collections.js'
import { searchFor } from '../../../src/library/filters.js'
import { Cover } from './Books'
import { useCollectionDialog } from './CollectionDialog'
import type { Book, Runtime } from './runtime'
import './collections.css'

export function Collections({ runtime }: { runtime: Runtime }) {
  const [query, setQuery] = useState('')
  const openDialog = useCollectionDialog()
  const [focusName, setFocusName] = useState<string>()
  const afterSave = useRef<HTMLButtonElement>(null)
  function edit(previous: string) {
    openDialog({ previous, onSaved(name) {
      setQuery('')
      setFocusName(name)
    } })
  }
  // Renaming or deleting can remove the button that opened the dialog.
  useLayoutEffect(() => {
    if (focusName === undefined) return
    afterSave.current?.focus()
    setFocusName(undefined)
  }, [focusName])
  const groups: [string, Book[]][] = collectionGroups(runtime.store.books)
  const match = searchFor(query)
  const shown = groups.filter(([name, members]) => match([name]) ||
    members.some(book => match([name, book.title, book.author])))
  const create = <button className="primary" disabled={!runtime.store.books.length}
    ref={focusName === '' ? afterSave : null} onClick={() => edit('')}><Plus />New collection</button>
  return <section className="groups-page" aria-label="Collections">
    <h1>Collections</h1>
    {groups.length > 0 ? <>
      <div className="group-toolbar">
        <label className="find"><Search />
          <input type="search" value={query} aria-label="Search collections" placeholder="Search collections or books"
            onChange={event => setQuery(event.target.value)} />
        </label>
        {create}
      </div>
      <div className="group-cards">
        {shown.map(([name, members]) => {
          const finished = members.filter(b => b.completed).length
          return <article key={name}>
            <button className="group-open" ref={focusName === name ? afterSave : null}
              aria-label={'Open collection ' + name}
              onClick={() => runtime.router.showShelf('library', name)}>
              <span className="group-preview">
                {members.slice(0, 3).map(book => <Cover key={book.id} book={book} />)}
                <ArrowUpRight />
              </span>
              <strong>{name}</strong>
              <small>{members.length === 1 ? '1 book' : members.length + ' books'}{finished > 0 && ' · ' + finished + ' completed'}</small>
            </button>
            <button className="group-edit" aria-label={'Edit ' + name} onClick={() => edit(name)}>
              <Pencil />Edit
            </button>
          </article>
        })}
      </div>
      {!shown.length && <p className="vacant" role="status">No matching collections.</p>}
    </> : <div className="groups-empty">
      <FolderOpen />
      <h2>Bring books together</h2>
      <p>{runtime.store.books.length ? 'Group your books by topic, course or reading list.' :
        'Import a book to start a collection.'}</p>
      {create}
    </div>}
  </section>
}
