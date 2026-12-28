import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSession } from './session'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Onboarding } from './pages/Onboarding'
import { DeviceLimit } from './pages/DeviceLimit'
import { Sale } from './pages/Sale'
import { Receipts } from './pages/Receipts'
import { Products } from './pages/Products'
import { Labels } from './pages/Labels'
import { Receive } from './pages/Receive'
import { Debts } from './pages/Debts'
import { Settings } from './pages/Settings'
import { useShop } from './session'
import { v2On } from './lib/plan'
import { NoPerm, PickBranch } from './net/Switch'
import type { Perm } from './net/types'
import { Shift } from './v2/Shift'
import { Home } from './pages/Home'
import { Menu } from './pages/Menu'

// Kassa, tovar va qarz darhol ochiladi, qolgan sahifalar birinchi kirilganda yuklanadi
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })))
const History = lazy(() => import('./pages/History').then((m) => ({ default: m.History })))
const Profit = lazy(() => import('./pages/Profit').then((m) => ({ default: m.Profit })))
const ReceiptsIn = lazy(() => import('./pages/ReceiptsIn').then((m) => ({ default: m.ReceiptsIn })))
const Analysis = lazy(() => import('./pages/Analysis').then((m) => ({ default: m.Analysis })))
const Import = lazy(() => import('./v2/Import').then((m) => ({ default: m.Import })))
const Count = lazy(() => import('./v2/Count').then((m) => ({ default: m.Count })))
const Staff = lazy(() => import('./v2/Staff').then((m) => ({ default: m.Staff })))
const Branches = lazy(() => import('./net/Branches').then((m) => ({ default: m.Branches })))
const Team = lazy(() => import('./net/Team').then((m) => ({ default: m.Team })))
const Customers = lazy(() => import('./net/Customers').then((m) => ({ default: m.Customers })))
const Moves = lazy(() => import('./net/Moves').then((m) => ({ default: m.Moves })))
const Income = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Income })))
const Reports = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Reports })))
const CategoriesPage = lazy(() => import('./pages/Stock').then((m) => ({ default: m.CategoriesPage })))
const StockOutPage = lazy(() => import('./pages/Stock').then((m) => ({ default: m.StockOutPage })))
const StockPage = lazy(() => import('./pages/Stock').then((m) => ({ default: m.StockPage })))
const SuppliersPage = lazy(() => import('./pages/Stock').then((m) => ({ default: m.SuppliersPage })))
const Activity = lazy(() => import('./pages/Office').then((m) => ({ default: m.Activity })))
const Backup = lazy(() => import('./pages/Office').then((m) => ({ default: m.Backup })))
const Expenses = lazy(() => import('./pages/Office').then((m) => ({ default: m.Expenses })))
const Help = lazy(() => import('./pages/Office').then((m) => ({ default: m.Help })))
const Profile = lazy(() => import('./pages/Office').then((m) => ({ default: m.Profile })))
const Online = lazy(() => import('./online/Online').then((m) => ({ default: m.Online })))
const OnlineOrders = lazy(() => import('./online/Orders').then((m) => ({ default: m.OnlineOrders })))
const Printers = lazy(() => import('./pages/Printers').then((m) => ({ default: m.Printers })))
const Wait = () => <div className="muted" role="status" style={{ padding: 24 }}>Yuklanmoqda…</div>

export function App() {
  const s = useSession()
  const loc = useLocation()
  if (s.loading) return <div className="center-page"><div className="muted">Yuklanmoqda…</div></div>
  if (!s.user) return <Login />
  if (s.isAdmin && loc.pathname.startsWith('/admin')) return <Suspense fallback={<Wait />}><Admin /></Suspense>
  if (!s.membership) return <Onboarding />
  if (s.deviceOk === false) return <DeviceLimit />
  return <Shell />
}

/** Savdo, ombor va pul ishi bitta filialda va ruxsat bo'lsa ochiladi. Server ham xuddi shuni tekshiradi */
function Need({ k, what, any, children }: { k?: Perm | Perm[]; what: string; any?: boolean; children: ReactNode }) {
  const { all, can } = useShop()
  if (all && !any) return <PickBranch what={what} />
  return k && ![k].flat().some(can) ? <NoPerm what={what} /> : children
}

function Shell() {
  const { shop } = useShop()
  const v2 = v2On(shop)
  return (
    <Layout>
      <Suspense fallback={<Wait />}><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/menyu" element={<Menu />} />
        <Route path="/menyu/printerlar" element={<Printers />} />
        <Route path="/onlayn" element={<Need what="Onlayn do'kon"><Online /></Need>} />
        <Route path="/savdo/onlayn" element={<Need what="Onlayn buyurtmalar"><OnlineOrders /></Need>} />
        <Route path="/hisobot" element={<Need k="report" what="Hisobotlar" any><Reports /></Need>} />
        <Route path="/daromad" element={<Need k="report" what="Daromadlar" any><Income /></Need>} />
        <Route path="/xarajat" element={<Need k="profit" what="Xarajatlar"><Expenses /></Need>} />
        <Route path="/faoliyat" element={<Need what="Faoliyat tarixi" any><Activity /></Need>} />
        <Route path="/zaxira" element={<Need what="Zaxira nusxa"><Backup /></Need>} />
        <Route path="/profil" element={<Profile />} />
        <Route path="/yordam" element={<Help />} />
        <Route path="/mahsulotlar/chiqim" element={<Need k="stock" what="Chiqim"><StockOutPage /></Need>} />
        <Route path="/mahsulotlar/kategoriyalar" element={<Need k="stock" what="Kategoriyalar"><CategoriesPage /></Need>} />
        <Route path="/mahsulotlar/qoldiq" element={<Need what="Qoldiq"><StockPage /></Need>} />
        <Route path="/mahsulotlar/yetkazib" element={<Need k="stock" what="Yetkazib beruvchilar"><SuppliersPage /></Need>} />
        <Route path="/savdo" element={<Need k="sell" what="Kassa"><Sale /></Need>} />
        <Route path="/savdo/tarozi" element={<Navigate to="/savdo" replace />} />
        <Route path="/savdo/cheklar" element={<Need k={['sell', 'report', 'return']} what="Cheklar"><Receipts /></Need>} />
        <Route path="/mahsulotlar" element={<Need what="Ombor"><Products /></Need>} />
        <Route path="/mahsulotlar/tahlil" element={<Need k="report" what="Mahsulotlar tahlili"><Analysis /></Need>} />
        <Route path="/mahsulotlar/kirimlar" element={<Need k="stock" what="Kirimlar"><ReceiptsIn /></Need>} />
        <Route path="/mahsulotlar/qabul" element={<Need k="stock" what="Tovar kirimi"><Receive /></Need>} />
        <Route path="/mahsulotlar/etiketka" element={<Need what="Etiketkalar"><Labels /></Need>} />
        <Route path="/tarix" element={<Need k="report" what="Kunlik tarix"><History /></Need>} />
        <Route path="/mijozlar" element={<Need k={['debt', 'sell', 'report']} what="Mijozlar" any><Customers /></Need>} />
        <Route path="/qarzlar" element={<Need k="debt" what="Qarzlar" any><Debts /></Need>} />
        <Route path="/foyda" element={<Need k="profit" what="Foyda"><Profit /></Need>} />
        <Route path="/sozlamalar" element={<Settings />} />
        {v2 && <>
          <Route path="/savdo/smena" element={<Need k="sell" what="Smena"><Shift /></Need>} />
          <Route path="/mahsulotlar/import" element={<Need k="price" what="Excel'dan kiritish"><Import /></Need>} />
          <Route path="/mahsulotlar/sanash" element={<Need k="price" what="Inventarizatsiya"><Count /></Need>} />
          <Route path="/foyda/xodimlar" element={<Staff />} />
        </>}
        <Route path="/xodimlar" element={<Need k="staff" what="Xodimlar" any><Team /></Need>} />
        <Route path="/otkazma" element={<Need k="transfer" what="O'tkazma" any><Moves /></Need>} />
        <Route path="/filiallar" element={<Branches />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
    </Layout>
  )
}
