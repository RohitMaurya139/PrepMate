import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import {BrowserRouter} from 'react-router-dom'
import { Provider } from 'react-redux'
import { store } from './redux/store.js'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import { reloadOnce } from './utils/chunkReload.js'

// Vite reports a page file that fails to preload -- usually one a deploy has
// removed -- before React sees it. Reload once to pick up the new build; if that
// already happened moments ago, let the error through to AppErrorBoundary.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnce()) event.preventDefault()
})

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
  <Provider store={store}>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
    </Provider>
    </BrowserRouter>

)
