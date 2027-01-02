import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Archive, Download, Upload } from 'lucide-react'
import { useReaderDialog, type ReaderDialog } from './useReaderDialog'
import type { RestorePlan, Runtime } from './runtime'

function problem(error: unknown) {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Storage is full. Free some space and try again.'
  }
  return error instanceof Error ? error.message : 'Could not finish. Please try again.'
}

function Review({ dialog, done }: { dialog: ReaderDialog<RestorePlan>; done: () => void }) {
  const { request, modal, host } = dialog
  const { summary } = request
  const [preferences, setPreferences] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancel = useRef<HTMLButtonElement>(null)
  const [controller] = useState(() => new AbortController())
  useLayoutEffect(() => {
    cancel.current?.focus()
    const stop = () => controller.abort()
    modal.addEventListener('close', stop)
    return () => {
      modal.removeEventListener('close', stop)
      stop()
    }
  }, [modal, controller])

  const alert = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (error) alert.current?.focus()
  }, [error])

  async function restore() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await request.restore(preferences, controller.signal)
      if (host.isConnected && modal.open) modal.close()
      done()
    } catch (reason) {
      if (controller.signal.aborted) return
      setError(problem(reason))
      setBusy(false)
    }
  }

  return <div className="restore-review" aria-busy={busy}>
    <p>Existing books and saved entries are kept. Matching imports are skipped.</p>
    <dl>
      <div><dt>New imports</dt><dd>{summary.imports}</dd></div>
      <div><dt>Matching imports</dt><dd>{summary.duplicates}</dd></div>
      <div><dt>New annotations</dt><dd>{summary.annotations}</dd></div>
      <div><dt>New words</dt><dd>{summary.words}</dd></div>
      <div><dt>New reading sessions</dt><dd>{summary.sessions}</dd></div>
    </dl>
    <label><input type="checkbox" checked={preferences} disabled={busy}
      onChange={event => setPreferences(event.target.checked)} />Use settings and daily goal from this backup</label>
    {error && <p tabIndex={-1} ref={alert} role="alert">{error}</p>}
    <div className="pref-actions">
      <button ref={cancel} disabled={busy} onClick={() => modal.close()}>Cancel</button>
      <button className="primary" disabled={busy} onClick={restore}>{busy ? 'Restoring…' : 'Merge backup'}</button>
    </div>
  </div>
}

export function Backup({ runtime, onRestore }: { runtime: Runtime; onRestore: () => void }) {
  const [dialog, show] = useReaderDialog<RestorePlan>(runtime)
  const picker = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(file?: File) {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus(file ? 'Checking backup…' : 'Preparing backup…')
    try {
      if (file) {
        const plan = await runtime.settings.reviewBackup(file)
        setStatus('')
        // Do not replace another dialog if the user left while reading the ZIP.
        if (!picker.current || document.querySelector('dialog[open]')) return
        // Restore focus after the file picker so Back and Escape return to this control.
        trigger.current?.focus({ preventScroll: true })
        show('Review backup', plan)
      } else {
        await runtime.settings.exportLibrary()
        setStatus('Backup ready. Keep the ZIP file somewhere safe.')
      }
    } catch (reason) {
      setError(problem(reason))
      setStatus('')
    } finally {
      setBusy(false)
    }
  }
  return <section className="library-backup" aria-busy={busy}>
    <h2><Archive />Backup and restore</h2>
    <p>Save your imports, reading positions, notes, vocabulary, history and settings in a ZIP file.</p>
    <p><strong>Private Library is excluded.</strong> Download offline catalogue copies again after restoring.</p>
    <div className="pref-actions">
      <button className="primary" disabled={busy} onClick={() => run()}><Download />Export full backup</button>
      <button ref={trigger} aria-disabled={busy} onClick={() => { if (!busy) picker.current?.click() }}>
        <Upload />Restore backup
      </button>
      <input type="file" ref={picker} hidden accept=".zip,application/zip" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(file)
      }} />
    </div>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {dialog && createPortal(<Review dialog={dialog} done={() => {
      setStatus('Backup restored.')
      onRestore()
    }} />, dialog.host)}
  </section>
}
