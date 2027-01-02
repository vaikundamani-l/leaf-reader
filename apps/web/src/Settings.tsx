import { useEffect, useState } from 'react'
import { BookOpen, ChevronRight, Flame, HardDrive, MonitorDown, RefreshCw, ShieldCheck, Type } from 'lucide-react'
import type { Runtime } from './runtime'
import { Backup } from './Backup'
import './settings.css'

type Controls = Runtime['settings']
type Estimate = Awaited<ReturnType<Controls['estimate']>>

function Installation({ controls }: { controls: Controls }) {
  const installed = controls.isInstalledApp()
  const [hint, setHint] = useState<string>()
  const [busy, setBusy] = useState(false)
  async function install() {
    setBusy(true)
    try {
      setHint(await controls.install())
    } catch {
      setHint('Could not start installation. Try your browser’s install menu.')
    } finally {
      setBusy(false)
    }
  }
  return <section>
    <h2><MonitorDown />{installed ? 'Leaf Reader is installed' : 'Install Leaf Reader'}</h2>
    {installed ? <p>Your library stays on this device.</p> : <>
      <p>Add Leaf Reader to your home screen or desktop for quick access.</p>
      <button disabled={busy} onClick={install}>Install app<ChevronRight /></button>
      {hint && <p role="status">{hint}</p>}
    </>}
  </section>
}

const size = (bytes: number) => bytes >= 2 ** 30
  ? (bytes / 2 ** 30).toFixed(1) + ' GiB'
  : (bytes / 2 ** 20).toFixed(1) + ' MiB'

function Storage({ controls, revision }: { controls: Controls; revision: number }) {
  const [estimate, setEstimate] = useState<Estimate>()
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    setEstimate(undefined)
    controls.estimate().then(value => { if (active) setEstimate(value) })
    return () => { active = false }
  }, [controls, refresh, revision])

  async function persist() {
    setBusy(true)
    try {
      setMessage(await controls.persist()
        ? 'Persistent storage enabled. Keep a separate backup too.'
        : 'Your browser manages storage automatically. Keep regular backups.')
    } catch {
      setMessage('Storage permission is unavailable. Keep a separate backup.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="device-space">
    <h2><HardDrive />Browser storage</h2>
    <div className="storage-reading">
      <div role="status">
        {estimate ? <><strong>{size(estimate.usage)} used</strong> · {size(estimate.available)} estimated available</>
          : estimate === null ? 'Storage estimates are unavailable in this browser.' : 'Checking browser storage…'}
      </div>
      <button aria-label="Refresh storage estimate" title="Refresh storage estimate"
        disabled={estimate === undefined} onClick={() => setRefresh(refresh + 1)}><RefreshCw /></button>
    </div>
    {estimate && <progress aria-label="Browser storage used" max={estimate.quota}
      value={estimate.usage} aria-valuetext={size(estimate.usage) + ' of ' + size(estimate.quota)} />}
    <p>Usage includes offline files and caches. Ask your browser to keep this site’s data when space runs low.</p>
    <button disabled={busy} onClick={persist}>Request persistent storage</button>
    {message && <p role="status">{message}</p>}
  </section>
}

export function Settings({ runtime, editGoal }: { runtime: Runtime; editGoal: () => void }) {
  const { settings, store, library } = runtime
  const [revision, setRevision] = useState(0)
  const imports = store.books.filter(book => !book.demo).length
  const downloads = store.books.filter(book => book.demo && store.downloads.has(book.id)).length

  return <div className="preferences">
    <h1>Settings</h1>
    <section className="reading-prefs" style={{
      backgroundImage: "linear-gradient(96deg, #12382ff7, #143d33d6 43%, #173e3024), url('assets/images/lake.webp')",
    }}>
      <h2>Reading preferences</h2>
      <p>Choose your typeface, page color and swipe gestures.</p>
      <div className="pref-actions">
        <button onClick={settings.appearance}><Type />Customize appearance</button>
        <button onClick={editGoal}><Flame />Daily goal · {store.prefs.goal} min</button>
      </div>
    </section>
    <div className="pref-columns">
      <div>
        <section className="offline-counts">
          <h2><BookOpen />Offline library</h2>
          <p><strong>{imports}</strong> {imports === 1 ? 'import' : 'imports'} · <strong>{downloads}</strong> saved catalogue {downloads === 1 ? 'book' : 'books'}</p>
          <p>Choose <b>Save offline</b> in a catalogue book’s menu before disconnecting.</p>
          <button onClick={library.showOffline}>View offline books<ChevronRight /></button>
        </section>
        <Backup runtime={runtime} onRestore={() => setRevision(value => value + 1)} />
      </div>
      <div>
        <Installation controls={settings} />
        <Storage controls={settings} revision={revision} />
      </div>
    </div>
    <p className="privacy-note"><ShieldCheck />Books and annotations stay in this browser. Dictionary and translation requests go online only when you ask.</p>
  </div>
}
