import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { restoreSessions, verifySessions, installApiFetch } from './session'

// Backend isteklerine oturum çerezini ekle
installApiFetch()
// "Beni hatırla" ile kaydedilmiş oturumları geri yükle, sonra sunucuyla doğrula
restoreSessions()
verifySessions()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
