import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { boot, type Runtime } from './runtime'
import { App } from './App'
import './app.css'

const root = createRoot(document.getElementById('main')!)
function draw(runtime?: Runtime) {
  // The engine binds the theme button at startup and restores focus after
  // reader exit. Complete these external renders before returning control.
  flushSync(() => root.render(<App runtime={runtime} />))
}

draw()
boot(draw).catch(error => {
  console.error(error)
  root.render(<section className="startup" role="alert">
    <h1>Leaf Reader could not open your library</h1>
    <p>Check that browser storage is enabled and try again.</p>
    <button className="primary" onClick={() => location.reload()}>Try again</button>
  </section>)
})
