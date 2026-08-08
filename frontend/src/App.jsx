import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/layout/ProtectedRoute'
import AppLayout from './components/layout/AppLayout'

import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import Bom from './pages/Bom'
import ManufacturingOrders from './pages/ManufacturingOrders'
import MoDetails from './pages/MoDetails'
import StockLedger from './pages/StockLedger'
import Profile from './pages/Profile'
import ComingSoon from './pages/ComingSoon'
import WorkOrders from './pages/WorkOrders'
import WorkOrderDetails from './pages/WorkOrderDetails'
import WorkCenters from './pages/WorkCenters'
import Operators from './pages/Operators'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/manufacturing-orders" element={<ManufacturingOrders />} />
        <Route path="/manufacturing-orders/:id" element={<MoDetails />} />
        <Route path="/products" element={<Products />} />
        <Route path="/bom" element={<Bom />} />
        <Route path="/stock-ledger" element={<StockLedger />} />
        <Route path="/work-orders" element={<WorkOrders />} />
        <Route path="/work-orders/:id" element={<WorkOrderDetails />} />
        <Route path="/work-centers" element={<WorkCenters />} />
        <Route path="/operators" element={<Operators />} />
        <Route path="/reports" element={<ComingSoon title="Reports" />} />
        <Route path="/profile" element={<Profile />} />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
