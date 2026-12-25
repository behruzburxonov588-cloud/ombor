import { Component, type ReactNode } from 'react'

// Kutilmagan xatoda oq ekran o'rniga tushunarli xabar
export class Crash extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    if (!this.state.bad) return this.props.children
    return (
      <div className="center-page"><div className="card pad" style={{ maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center' }}>
        <h1>Xatolik yuz berdi</h1>
        <p className="muted" style={{ margin: 0 }}>Saqlangan ma'lumotlaringiz joyida. Sahifani yangilang.</p>
        <button className="btn big" onClick={() => window.location.assign('/')}>Yangilash</button>
      </div></div>
    )
  }
}
