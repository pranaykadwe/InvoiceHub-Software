import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import DashboardPage from './pages/DashboardPage';
import InvoicesPage from './pages/InvoicesPage';
import NewInvoicePage from './pages/NewInvoicePage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import SalesOrdersPage from './pages/SalesOrdersPage';
import DailySalesBillsPage from './pages/DailySalesBillsPage';
import SaleSummaryPage from './pages/SaleSummaryPage';
import SettleBillsPage from './pages/SettleBillsPage';
import CreditPage from './pages/CreditPage';
import ShopsPage from './pages/ShopsPage';
import AddShopPage from './pages/AddShopPage';
import ShopLedgerPage from './pages/ShopLedgerPage';
import MastersPage from './pages/MastersPage';
import ProductsPage from './pages/ProductsPage';
import AddProductPage from './pages/AddProductPage';
import PrincipalsPage from './pages/PrincipalsPage';
import LogisticsMastersPage from './pages/LogisticsMastersPage';
import StockPage from './pages/StockPage';
import StockInwardPage from './pages/StockInwardPage';
import StockInwardAllPage from './pages/StockInwardAllPage';
import StockReceivedSummaryPage from './pages/StockReceivedSummaryPage';
import AnalyticsOverviewPage from './pages/AnalyticsOverviewPage';
import GstSummaryPage from './pages/GstSummaryPage';
import CompaniesPage from './pages/CompaniesPage';
import CompanySettingsPage from './pages/CompanySettingsPage';
import ProfilePage from './pages/ProfilePage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7F1D2E] text-white flex items-center justify-center font-bold animate-pulse">
            IH
          </div>
          <p className="text-xs text-slate-500 font-medium">Loading InvoiceHub workspace...</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicOnlyRoute>
                <ForgotPasswordPage />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />

            {/* Invoices */}
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="invoices/new" element={<NewInvoicePage />} />
            <Route path="invoices/:id/edit" element={<NewInvoicePage />} />
            <Route path="invoices/:id" element={<InvoiceDetailPage />} />

            {/* Sales Orders */}
            <Route path="sales-orders" element={<SalesOrdersPage />} />
            <Route path="orders" element={<SalesOrdersPage />} />

            {/* Daily Reports */}
            <Route path="daily-reports" element={<Navigate to="/daily-reports/sales-bills" replace />} />
            <Route path="daily-reports/sales-bills" element={<DailySalesBillsPage />} />
            <Route path="daily-reports/sales" element={<DailySalesBillsPage />} />
            <Route path="daily-reports/sale-summary" element={<SaleSummaryPage />} />
            <Route path="daily-reports/summary" element={<SaleSummaryPage />} />
            <Route path="daily-reports/settle-bills" element={<SettleBillsPage />} />
            <Route path="daily-reports/settle" element={<SettleBillsPage />} />

            {/* Credit */}
            <Route path="credit" element={<CreditPage />} />

            {/* Shops */}
            <Route path="shops" element={<ShopsPage />} />
            <Route path="clients" element={<ShopsPage />} />
            <Route path="shops/new" element={<AddShopPage />} />
            <Route path="clients/new" element={<AddShopPage />} />
            <Route path="shops/:id/edit" element={<AddShopPage />} />
            <Route path="clients/:id/edit" element={<AddShopPage />} />
            <Route path="shops/ledger" element={<ShopLedgerPage />} />

            {/* Masters & Products */}
            <Route path="masters" element={<MastersPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="masters/products" element={<ProductsPage />} />
            <Route path="products/new" element={<AddProductPage />} />
            <Route path="products/:id/edit" element={<AddProductPage />} />
            <Route path="principals" element={<PrincipalsPage />} />
            <Route path="masters/principals" element={<PrincipalsPage />} />
            <Route path="masters/logistics" element={<LogisticsMastersPage />} />
            <Route path="masters/salesmen-beats-vehicles" element={<LogisticsMastersPage />} />
            <Route path="salesmen-beats-vehicles" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="masters/salesmen" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="salesmen" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="masters/beats" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="beats" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="masters/vehicles" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="vehicles" element={<Navigate to="/masters/salesmen-beats-vehicles" replace />} />
            <Route path="masters/:tab" element={<MastersPage />} />

            {/* Stock & Stock Inward */}
            <Route path="stock" element={<StockPage />} />
            <Route path="stock-inward" element={<Navigate to="/stock-inward/all" replace />} />
            <Route path="stock-inward/new" element={<StockInwardPage />} />
            <Route path="stock-inward/all" element={<StockInwardAllPage />} />
            <Route path="stock-inward/received-summary" element={<StockReceivedSummaryPage />} />
            <Route path="stock-inward/summary" element={<StockReceivedSummaryPage />} />

            {/* Analytics & Reports */}
            <Route path="analytics" element={<Navigate to="/analytics/overview" replace />} />
            <Route path="analytics/overview" element={<AnalyticsOverviewPage />} />
            <Route path="analytics/gst-summary" element={<GstSummaryPage />} />
            <Route path="analytics/gst" element={<GstSummaryPage />} />
            <Route path="reports" element={<AnalyticsOverviewPage />} />
            <Route path="reports/tax" element={<GstSummaryPage />} />
            <Route path="gst-summary" element={<Navigate to="/analytics/gst-summary" replace />} />

            {/* Company & Profile */}
            <Route path="company" element={<CompaniesPage />} />
            <Route path="companies" element={<CompaniesPage />} />
            <Route path="companies/:id" element={<CompanySettingsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
