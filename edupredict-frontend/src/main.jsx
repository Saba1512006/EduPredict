import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles/tokens.css'
import './styles/reset.css'
import './styles/typography.css'
import './styles/components.css'
import './styles/animations.css'

const savedTheme = localStorage.getItem('edu_theme')
let initialTheme = savedTheme === 'dark' ? 'dark' : 'light'

const isDashboardPath = window.location.pathname.startsWith('/admin') || 
                        window.location.pathname.startsWith('/teacher') || 
                        window.location.pathname.startsWith('/student') || 
                        window.location.pathname.startsWith('/analyst')

if (!isDashboardPath) {
  initialTheme = 'light'
}

document.documentElement.setAttribute('data-theme', initialTheme)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
