import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import NotConfigured from './pages/NotConfigured'
import { mustRedirect, notConfigured, OFFICIAL_URL } from './lib/config'

if (mustRedirect) window.location.replace(`${OFFICIAL_URL}/${window.location.hash}`)
else createRoot(document.getElementById('root')!).render(<StrictMode>{notConfigured ? <NotConfigured /> : <App />}</StrictMode>)
