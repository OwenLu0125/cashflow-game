import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Revenge } from './ui/revenge/Revenge'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Revenge exit={() => window.location.assign(import.meta.env.BASE_URL)} />
  </StrictMode>,
)
