import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { initI18n } from './i18n/index.ts'
import { usePreferencesStore } from './store/preferencesStore.ts'
import './index.css'

initI18n(usePreferencesStore.getState().language)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
