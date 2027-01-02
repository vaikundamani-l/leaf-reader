import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  BarChart3, BookCheck, BookMarked, BookOpen, ChevronRight, Flame,
  FolderClosed, Heart, LibraryBig, LockKeyhole, Menu, NotebookPen, Settings2, X,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import { GoalEditor } from './GoalEditor'
import { Insights } from './Insights'
import { useReaderDialog } from './useReaderDialog'
import { useLocalDay } from './useLocalDay'
import { readingReport, type Report } from './readingReport'
import { Collections } from './Collections'
import { CollectionProvider } from './CollectionDialog'
import { Import } from './Import'
import { Notebook } from './Notebook'
import { Vocabulary } from './Vocabulary'
import { Settings } from './Settings'
import { Shelf } from './Shelf'
import type { Runtime, View } from './runtime'

const groups = [
  ['Library', [
    ['library', 'My library', LibraryBig], ['reading', 'Reading', BookOpen],
    ['favorites', 'Favorites', Heart], ['completed', 'Completed', BookCheck],
    ['collections', 'Collections', FolderClosed],
  ]],
  ['Study', [
    ['annotations', 'Notebook', NotebookPen], ['vocabulary', 'Vocabulary', BookMarked],
    ['statistics', 'Reading insights', BarChart3],
  ]],
] as const

function Navigation({ runtime, report, close }: {runtime: Runtime; report: Report; close?: () => void}) {
  const { store, router, app, privateLibrary } = runtime
  const { today, streak } = report
  function visit(view: View) {
    close?.()
    router.showShelf(view)
  }
  return <>
    <div className="rail-logo">
      <button onClick={() => visit('library')}><Brand /></button>
      {close && <button aria-label="Close navigation" onClick={close}><X /></button>}
    </div>
    {groups.map(([heading, links]) => <div className="rail-group" key={heading}>
      <h2>{heading}</h2>
      {links.map(([view, label, Icon]) => <button key={view} onClick={() => visit(view)}
        aria-current={app.view === view ? 'page' : undefined}>
        <Icon />{label}{view === 'library' && <small>{store.books.length}</small>}
      </button>)}
    </div>)}
    <div className="rail-group account">
      <button onClick={() => { close?.(); privateLibrary.prompt() }}><LockKeyhole />Private Library</button>
      <button aria-current={app.view === 'settings' ? 'page' : undefined}
        onClick={() => visit('settings')}><Settings2 />Settings</button>
    </div>
    <button className="daily" onClick={() => visit('statistics')}>
      <span><Flame />Daily goal<ChevronRight /></span>
      <progress aria-label="Daily reading goal" max={store.prefs.goal * 60} value={today} />
      <span>{Math.floor(today / 60)} of {store.prefs.goal} min{streak > 0 && ' · ' + streak + 'd streak'}</span>
    </button>
  </>
}

function Brand() {
  return <span className="wordmark">
    <svg viewBox="0 0 38 38" fill="currentColor" aria-hidden="true">
      <path d="M18 33C8 32 2 26 3 12c9 1 15 7 15 15zM20 25C12 14 22 4 36 3c0 13-3 23-15 26 1-7 4-12 10-19-6 4-9 9-11 15Z"/>
    </svg>Leaf Reader
  </span>
}

function Content({ runtime, report }: { runtime: Runtime; report: Report }) {
  const { app, library } = runtime
  const [dialog, show] = useReaderDialog<number>(runtime)
  const editGoal = useCallback(() => show('Daily reading goal', runtime.store.prefs.goal), [show, runtime])
  switch (app.view) {
    case 'collections': return <Collections runtime={runtime} />
    case 'annotations': return <Notebook runtime={runtime} />
    case 'vocabulary': return <Vocabulary runtime={runtime} today={report.day} />
    case 'statistics':
    case 'settings': return <>
      {app.view === 'settings'
        ? <Settings runtime={runtime} editGoal={editGoal} />
        : <Insights runtime={runtime} report={report} editGoal={editGoal} />}
      {dialog && createPortal(<GoalEditor runtime={runtime} dialog={dialog} />, dialog.host)}
    </>
    default: return <Shelf runtime={runtime} key={[app.view, library.revision, library.selection.filter].join('/')} />
  }
}

export function App({ runtime }: {runtime?: Runtime}) {
  const drawer = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const [showNav, setShowNav] = useState(false)
  useLayoutEffect(() => {
    if (!showNav) return
    drawer.current?.showModal()
    drawer.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus()
  }, [showNav])
  const day = useLocalDay()
  const report = runtime && readingReport(runtime.store, day)
  const view = runtime?.app.view ?? 'library'
  const lastView = useRef(view)
  useLayoutEffect(() => {
    if (lastView.current !== view && !document.querySelector('dialog[open], #reader:not([hidden])')) {
      main.current?.focus({ preventScroll: true })
    }
    lastView.current = view
  }, [view])
  const ownHeading = view === 'annotations'
  const section = groups.flatMap(([, links]) => [...links]).find(([id]) => id === view)?.[1] ?? 'Settings'
  return <div className="workspace">
    <button className="skip-link" onClick={() => main.current?.focus()}>Skip to content</button>
    {runtime && report && <nav className="rail" aria-label="Navigation">
      <Navigation report={report} runtime={runtime} />
    </nav>}
    <dialog id="library-navigation" className="drawer" ref={drawer} aria-label="Navigation" onClose={() => setShowNav(false)}
      onClick={event => { if (event.target === drawer.current) drawer.current.close() }}>
      <div>{runtime && report && showNav && <Navigation report={report} runtime={runtime} close={() => drawer.current?.close()} />}</div>
    </dialog>
    <div className="desk" role="main" ref={main} aria-label={section} tabIndex={-1}>
      <div className="desk-head">
        <button aria-label="Open navigation" aria-haspopup="dialog" aria-expanded={showNav}
          aria-controls="library-navigation" className="hamburger" onClick={() => setShowNav(true)}><Menu /></button>
        <div className="mobile-name"><Brand /></div>
        {ownHeading ? <div className="section-name">{section}</div> : <h1>{section}</h1>}
        <div className="desk-actions">
          <button id="theme-toggle" type="button" aria-label="Change theme" />
          {runtime && <Import runtime={runtime} />}
        </div>
      </div>
      {runtime && report ? <CollectionProvider runtime={runtime}>
        <Content runtime={runtime} report={report} />
      </CollectionProvider>
        : <p role="status" className="startup">Opening your library…</p>}
    </div>
  </div>
}
