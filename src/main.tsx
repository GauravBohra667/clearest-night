import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/handjet'
import '@fontsource/chakra-petch/400.css'
import '@fontsource/chakra-petch/600.css'
import './styles.css'
import { App } from './ui/App'
import { startRedMode } from './ui/redMode'

startRedMode()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
