import '@fontsource-variable/inter'
import { createRoot } from 'react-dom/client'
import { USE_FIXTURES } from './api'
import { App } from './App'
import { registerServiceWorker } from './push'
import { seedIfFresh } from './state'
import { startSync } from './sync'
import './styles.css'

async function start() {
  // SF Pro only exists on Apple platforms; elsewhere Inter renders and needs tighter tracking.
  if (!/Mac|iPhone|iPad|iPod/.test(navigator.userAgent)) document.documentElement.classList.add('font-inter')
  if (USE_FIXTURES) seedIfFresh((await import('./fixtures')).fixtureSeed())
  startSync()
  registerServiceWorker()
  createRoot(document.getElementById('root')!).render(<App />)
}

void start()
