import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppLayout from './components/AppLayout';
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const DemoRegisterPage = lazy(() => import('./pages/DemoAccountPages').then(m => ({ default: m.DemoRegisterPage })));
const DemoRecoveryPage = lazy(() => import('./pages/DemoAccountPages').then(m => ({ default: m.DemoRecoveryPage })) );
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const InvoicesPage = lazy(() => import('./pages/InvoicesPage'));
const NewInvoicePage = lazy(() => import('./pages/NewInvoicePage'));
const InvoiceDetailPage = lazy(() => import('./pages/InvoiceDetailPage'));
const SalesOrdersPage = lazy(() => import('./pages/SalesOrdersPage'));
const DailySalesBillsPage = lazy(() => import('./pages/DailySalesBillsPage'));
const SaleSummaryPage = lazy(() => import('./pages/SaleSummaryPage'));
const SettleBillsPage = lazy(() => import('./pages/SettleBillsPage'));
const CreditPage = lazy(() => import('./pages/CreditPage'));
const ShopsPage = lazy(() => import('./pages/ShopsPage'));
const AddShopPage = lazy(() => import('./pages/AddShopPage'));
const ShopLedgerPage = lazy(() => import('./pages/ShopLedgerPage'));
const MastersPage = lazy(() => import('./pages/MastersPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const AddProductPage = lazy(() => import('./pages/AddProductPage'));
const PrincipalsPage = lazy(() => import('./pages/PrincipalsPage'));
const LogisticsMastersPage = lazy(() => import('./pages/LogisticsMastersPage'));
const StockPage = lazy(() => import('./pages/StockPage'));
const StockInwardPage = lazy(() => import('./pages/StockInwardPage'));
const StockInwardAllPage = lazy(() => import('./pages/StockInwardAllPage'));
const StockReceivedSummaryPage = lazy(() => import('./pages/StockReceivedSummaryPage'));
const AnalyticsOverviewPage = lazy(() => import('./pages/AnalyticsOverviewPage'));
const GstSummaryPage = lazy(() => import('./pages/GstSummaryPage'));
const CompaniesPage = lazy(() => import('./pages/CompaniesPage'));
const CompanySettingsPage = lazy(() => import('./pages/CompanySettingsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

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
        <Suspense fallback={<div role="status" className="p-8 text-center text-slate-600">Loading...</div>}>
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
                  {__INVOICEHUB_DEMO__ ? <DemoRegisterPage /> : <RegisterPage />}
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/forgot-password"
              element={
                <PublicOnlyRoute>
                  {__INVOICEHUB_DEMO__ ? <DemoRecoveryPage /> : <ForgotPasswordPage />}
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
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
