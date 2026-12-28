import { StrictMode, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import '@fontsource-variable/onest'
import '@fontsource-variable/unbounded'
import './store.css'
import './ads.css'
import { renewing } from '../lib/net'
import { ShopRoot, Off } from './App'

class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? renewing ? <div className="wait" role="status" aria-label="Yangilanmoqda"><i /></div> : <Off title="Sahifa ochilmadi" text="Qayta yuklab ko'ring. Savatingiz saqlangan."><button className="btn" onClick={() => location.reload()}>Qayta yuklash</button></Off> : this.props.children }
}
// Egasining telefon namunasida aylantirish chizig'i joy olmasin
if (window.self !== window.top) document.documentElement.classList.add('framed')
createRoot(document.getElementById('root')!).render(<StrictMode><Guard><BrowserRouter><Routes>
  <Route path="/shop/:slug/*" element={<ShopRoot />} />
  <Route path="*" element={<Off title="Do'kon topilmadi" text="Havolani do'kondan qayta so'rang." />} />
</Routes></BrowserRouter></Guard></StrictMode>)
