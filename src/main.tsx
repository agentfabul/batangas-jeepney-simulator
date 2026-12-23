import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/bungee/400.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './index.css'
import { startAccount } from './stores/account.ts'

startAccount()
createRoot(document.getElementById('root')!).render(<App />)
