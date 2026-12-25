import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource-variable/jetbrains-mono'
import './styles/index.css'
import App from './App'

// Keep the skeleton outside React so the dashboard can settle behind it.
function StartupReveal() {
  React.useEffect(() => {
    const overlay = document.querySelector('.boot')
    const root = document.getElementById('root')
    if (!overlay) {
      root.inert = false
      return
    }
    const started = performance.getEntriesByName('skeleton-start')[0]?.startTime ?? performance.now()
    const remaining = Math.max(650, 2500 - (performance.now() - started))
    let fade
    const timer = setTimeout(() => {
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
      fade = overlay.animate([{opacity: 1}, {opacity: 0}], {
        duration, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards',
      })
      fade.onfinish = () => {
        overlay.remove()
        root.inert = false
      }
    }, remaining)
    return () => {
      clearTimeout(timer)
      fade?.cancel()
    }
  }, [])
  return null
}

// Let the primary font settle before the first layout, with a slow-network fallback.
async function mount() {
  if (document.fonts) {
    await Promise.race([
      document.fonts.load('500 16px "Figtree Variable"').catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 150)),
    ])
  }
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
      <StartupReveal />
    </React.StrictMode>,
  )
}

void mount()
