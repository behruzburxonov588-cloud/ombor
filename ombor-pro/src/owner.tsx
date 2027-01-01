import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import './styles.css'
import './ui.css'
import './uy.css'
import { applyTheme } from './lib/theme'
applyTheme()
import { App } from './App'
import { SessionProvider } from './session'
import { ToastProvider } from './components/Toast'
import { AskHost } from './components/Ask'
import { Intro } from './components/Intro'
import { Crash } from './components/Crash'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash><BrowserRouter>
      <ToastProvider>
        <SessionProvider>
          <App />
          <Intro />
          <AskHost />
        </SessionProvider>
      </ToastProvider>
    </BrowserRouter></Crash>
  </StrictMode>,
)
