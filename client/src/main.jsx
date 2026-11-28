import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import StatusPage from './components/StatusPage.jsx'
import './style.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {location.pathname === '/status' ? <StatusPage /> : <App />}
  </StrictMode>,
)
