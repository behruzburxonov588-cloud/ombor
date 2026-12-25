import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSession } from './session'
import { useKind } from './lib/kind'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Onboarding } from './pages/Onboarding'
import { DeviceLimit } from './pages/DeviceLimit'
import { Sale } from './pages/Sale'
import { ScaleSale } from './pages/ScaleSale'
import { Receipts } from './pages/Receipts'
import { Products } from './pages/Products'
import { Labels } from './pages/Labels'
import { Receive } from './pages/Receive'
import { Debts } from './pages/Debts'
import { Settings } from './pages/Settings'
import { useShop } from './session'
import { v2On, v3On } from './lib/plan'
import { Shift } from './v2/Shift'
import { Home } from './pages/Home'
import { Menu } from './pages/Menu'

// Kassa, tovar va qarz darhol ochiladi, qolgan sahifalar birinchi kirilganda yuklanadi
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })))
const History = lazy(() => import('./pages/History').then((m) => ({ default: m.History })))
const Profit = lazy(() => import('./pages/Profit').then((m) => ({ default: m.Profit })))
const ReceiptsIn = lazy(() => import('./pages/ReceiptsIn').then((m) => ({ default: m.ReceiptsIn })))
const Analysis = lazy(() => import('./pages/Analysis').then((m) => ({ default: m.Analysis })))
const Customers = lazy(() => import('./v2/Customers').then((m) => ({ default: m.Customers })))
const Import = lazy(() => import('./v2/Import').then((m) => ({ default: m.Import })))
const Count = lazy(() => import('./v2/Count').then((m) => ({ default: m.Count })))
const Staff = lazy(() => import('./v2/Staff').then((m) => ({ default: m.Staff })))
const Branches = lazy(() => import('./v2/Branches').then((m) => ({ default: m.Branches })))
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

function Shell() {
  const kind = useKind()
  const { shop } = useShop()
  const v2 = v2On(shop)
  return (
    <Layout>
      <Suspense fallback={<Wait />}><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/menyu" element={<Menu />} />
        <Route path="/menyu/printerlar" element={<Printers />} />
        <Route path="/hisobot" element={<Reports />} />
        <Route path="/daromad" element={<Income />} />
        <Route path="/xarajat" element={<Expenses />} />
        <Route path="/faoliyat" element={<Activity />} />
        <Route path="/zaxira" element={<Backup />} />
        <Route path="/profil" element={<Profile />} />
        <Route path="/yordam" element={<Help />} />
        <Route path="/mahsulotlar/chiqim" element={<StockOutPage />} />
        <Route path="/mahsulotlar/kategoriyalar" element={<CategoriesPage />} />
        <Route path="/mahsulotlar/qoldiq" element={<StockPage />} />
        <Route path="/mahsulotlar/yetkazib" element={<SuppliersPage />} />
        <Route path="/savdo" element={<Sale />} />
        <Route path="/savdo/tarozi" element={kind.scale ? <ScaleSale /> : <Navigate to="/savdo" replace />} />
        <Route path="/savdo/cheklar" element={<Receipts />} />
        <Route path="/mahsulotlar" element={<Products />} />
        <Route path="/mahsulotlar/tahlil" element={<Analysis />} />
        <Route path="/mahsulotlar/kirimlar" element={<ReceiptsIn />} />
        <Route path="/mahsulotlar/qabul" element={<Receive />} />
        <Route path="/mahsulotlar/etiketka" element={<Labels />} />
        <Route path="/tarix" element={<History />} />
        <Route path="/qarzlar" element={<Debts />} />
        <Route path="/foyda" element={<Profit />} />
        <Route path="/sozlamalar" element={<Settings />} />
        {v2 && <>
          <Route path="/savdo/smena" element={<Shift />} />
          <Route path="/mijozlar" element={<Customers />} />
          <Route path="/mahsulotlar/import" element={<Import />} />
          <Route path="/mahsulotlar/sanash" element={<Count />} />
          <Route path="/foyda/xodimlar" element={<Staff />} />
        </>}
        {v3On(shop) && <Route path="/filiallar" element={<Branches />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
    </Layout>
  )
}
