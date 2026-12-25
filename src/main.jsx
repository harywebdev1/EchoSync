import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource-variable/jetbrains-mono'
import './styles/index.css'
import App from './App'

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
    </React.StrictMode>,
  )
}

void mount()
