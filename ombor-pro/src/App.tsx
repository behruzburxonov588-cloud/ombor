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
import { Receive } from './pages/Receive'
import { Debts } from './pages/Debts'
import { Settings } from './pages/Settings'
import { Admin } from './pages/Admin'
import { History } from './pages/History'
import { Profit } from './pages/Profit'
import { ReceiptsIn } from './pages/ReceiptsIn'
import { Analysis } from './pages/Analysis'
import { useShop } from './session'
import { v2On } from './lib/plan'
import { Shift } from './v2/Shift'
import { Customers } from './v2/Customers'
import { Import } from './v2/Import'
import { Count } from './v2/Count'
import { Staff } from './v2/Staff'

export function App() {
  const s = useSession()
  const loc = useLocation()
  if (s.loading) return <div className="center-page"><div className="muted">Yuklanmoqda…</div></div>
  if (!s.user) return <Login />
  if (s.isAdmin && loc.pathname.startsWith('/admin')) return <Admin />
  if (!s.membership) return <Onboarding />
  if (s.deviceOk === false) return <DeviceLimit />
  return <Shell />
}

function Shell() {
  const kind = useKind()
  const { shop } = useShop()
  const v2 = v2On(shop)
  const start = kind.scale && localStorage.getItem('ombor-start-scale') === '1' ? '/savdo/tarozi' : '/savdo'
  return (
    <Layout>
      <Routes>
        <Route path="/savdo" element={<Sale />} />
        <Route path="/savdo/tarozi" element={kind.scale ? <ScaleSale /> : <Navigate to="/savdo" replace />} />
        <Route path="/savdo/cheklar" element={<Receipts />} />
        <Route path="/mahsulotlar" element={<Products />} />
        <Route path="/mahsulotlar/tahlil" element={<Analysis />} />
        <Route path="/mahsulotlar/kirimlar" element={<ReceiptsIn />} />
        <Route path="/mahsulotlar/qabul" element={<Receive />} />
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
        <Route path="*" element={<Navigate to={start} replace />} />
      </Routes>
    </Layout>
  )
}
