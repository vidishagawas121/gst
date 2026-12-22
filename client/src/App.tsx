import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CatalogSubMasterPage, CompanyMasterPage, PartyMasterPage, ProductMasterPage } from './pages/MastersPage';
import { InvoiceDetailPage, SalesInvoiceFormPage, SalesRegisterPage } from './pages/SalesBillingPage';
import { SalesDocDetailPage, SalesDocFormPage, SalesDocsPage, SalesReturnsPage } from './pages/SalesDocsPage';
import { PurchaseFormPage, PurchaseRegisterPage, PurchaseReturnsPage } from './pages/PurchasesPage';
import { InventoryOverviewPage, StockAdjustmentPage, StockLedgerPage, WarehousesPage } from './pages/InventoryPage';
import {
  ExpensesPage,
  FinancialStatementsPage,
  OutstandingBillsPage,
  PartyLedgerPage,
  PaymentReceiptFormPage,
  PaymentReceiptRegisterPage,
  TrialBalancePage,
  VouchersPage,
} from './pages/AccountsPage';
import { GstModulePage, ReportsModulePage } from './pages/GstReportsPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import {
  AuditLogsPage,
  BackupsPage,
  DataImportExportPage,
  SettingsPage,
  UsersRolesPage,
} from './pages/UtilitiesSettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading ERP...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/superadmin"
              element={
                <ProtectedRoute>
                  <SuperAdminPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />

              {/* Masters */}
              <Route path="masters/companies" element={<CompanyMasterPage />} />
              <Route path="masters/customers" element={<PartyMasterPage mode="customers" />} />
              <Route path="masters/suppliers" element={<PartyMasterPage mode="suppliers" />} />
              <Route path="masters/products" element={<ProductMasterPage />} />
              <Route path="masters/brands" element={<CatalogSubMasterPage kind="brands" />} />
              <Route path="masters/types" element={<CatalogSubMasterPage kind="types" />} />
              <Route path="masters/sizes" element={<CatalogSubMasterPage kind="sizes" />} />
              <Route path="masters/units" element={<CatalogSubMasterPage kind="units" />} />

              {/* Sales */}
              <Route path="sales" element={<SalesRegisterPage />} />
              <Route path="sales/new" element={<SalesInvoiceFormPage />} />
              <Route path="sales/returns" element={<SalesReturnsPage />} />
              <Route path="sales/quotations" element={<SalesDocsPage kind="quotations" />} />
              <Route path="sales/quotations/new" element={<SalesDocFormPage kind="quotations" />} />
              <Route path="sales/quotations/:id" element={<SalesDocDetailPage kind="quotations" />} />
              <Route path="sales/estimates" element={<SalesDocsPage kind="estimates" />} />
              <Route path="sales/estimates/new" element={<SalesDocFormPage kind="estimates" />} />
              <Route path="sales/estimates/:id" element={<SalesDocDetailPage kind="estimates" />} />
              <Route path="sales/:id" element={<InvoiceDetailPage />} />

              {/* Purchases */}
              <Route path="purchases" element={<PurchaseRegisterPage />} />
              <Route path="purchases/new" element={<PurchaseFormPage />} />
              <Route path="purchases/returns" element={<PurchaseReturnsPage />} />

              {/* Inventory */}
              <Route path="inventory" element={<InventoryOverviewPage />} />
              <Route path="inventory/ledger" element={<StockLedgerPage title="Stock Ledger" />} />
              <Route path="inventory/movements" element={<StockLedgerPage title="Stock Movements" />} />
              <Route path="inventory/godowns" element={<WarehousesPage focusType="GODOWN" />} />
              <Route path="inventory/racks" element={<WarehousesPage focusType="RACK" />} />
              <Route path="inventory/alerts" element={<InventoryOverviewPage alertsOnly />} />
              <Route path="inventory/adjustments" element={<StockAdjustmentPage />} />

              {/* Accounts */}
              <Route path="accounts/customer-ledger" element={<PartyLedgerPage kind="customer" />} />
              <Route path="accounts/supplier-ledger" element={<PartyLedgerPage kind="supplier" />} />
              <Route path="accounts/payments/new" element={<PaymentReceiptFormPage mode="payment" />} />
              <Route path="accounts/receipts/new" element={<PaymentReceiptFormPage mode="receipt" />} />
              <Route path="accounts/outstanding" element={<OutstandingBillsPage />} />
              <Route path="accounts/payments" element={<PaymentReceiptRegisterPage mode="payments" />} />
              <Route path="accounts/receipts" element={<PaymentReceiptRegisterPage mode="receipts" />} />
              <Route path="accounts/expenses" element={<ExpensesPage />} />
              <Route path="accounts/vouchers" element={<VouchersPage />} />
              <Route path="accounts/trial-balance" element={<TrialBalancePage />} />
              <Route path="accounts/profit-loss" element={<FinancialStatementsPage mode="pl" />} />
              <Route path="accounts/balance-sheet" element={<FinancialStatementsPage mode="bs" />} />

              {/* GST & Tax */}
              <Route path="gst" element={<GstModulePage section="dashboard" />} />
              <Route path="gst/gstr3b" element={<GstModulePage section="gstr3b" />} />
              <Route path="gst/b2b" element={<GstModulePage section="b2b" />} />
              <Route path="gst/b2c" element={<GstModulePage section="b2c" />} />
              <Route path="gst/hsn" element={<GstModulePage section="hsn" />} />
              <Route path="gst/sales" element={<GstModulePage section="sales" />} />
              <Route path="gst/purchases" element={<GstModulePage section="purchases" />} />
              <Route path="gst/slabs" element={<GstModulePage section="slabs" />} />

              {/* Reports */}
              <Route path="reports/sales" element={<ReportsModulePage reportType="sales" />} />
              <Route path="reports/purchases" element={<ReportsModulePage reportType="purchases" />} />
              <Route path="reports/stock" element={<ReportsModulePage reportType="stock" />} />
              <Route path="reports/customers" element={<PartyMasterPage mode="customers" />} />
              <Route path="reports/suppliers" element={<PartyMasterPage mode="suppliers" />} />
              <Route path="reports/profit" element={<ReportsModulePage reportType="profit" />} />
              <Route path="reports/site-wise" element={<ReportsModulePage reportType="site-wise" />} />
              <Route path="reports/outstanding" element={<OutstandingBillsPage />} />
              <Route path="reports/vouchers" element={<ReportsModulePage reportType="vouchers" />} />

              {/* Utilities */}
              <Route path="utilities/import" element={<DataImportExportPage mode="import" />} />
              <Route path="utilities/export" element={<DataImportExportPage mode="export" />} />
              <Route path="utilities/backups" element={<BackupsPage />} />
              <Route path="utilities/restore" element={<BackupsPage restoreFocus />} />
              <Route path="utilities/audit-logs" element={<AuditLogsPage />} />

              {/* Settings */}
              <Route path="settings/users" element={<UsersRolesPage mode="users" />} />
              <Route path="settings/roles" element={<UsersRolesPage mode="roles" />} />
              <Route path="settings/company" element={<SettingsPage section="company" />} />
              <Route path="settings/invoice" element={<SettingsPage section="invoice" />} />
              <Route path="settings/gst" element={<SettingsPage section="gst" />} />
              <Route path="settings/print" element={<SettingsPage section="print" />} />
              <Route path="settings/notifications" element={<SettingsPage section="notifications" />} />
              <Route path="settings/activities" element={<AuditLogsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
