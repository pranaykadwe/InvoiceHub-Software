import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Download, Printer } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatINR } from '../utils/formatters';
import Modal from '../components/Modal';
import InvoicePrintView from '../components/InvoicePrintView';

const toLocalYMD = (dateObj = new Date()) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDDMMYYYY = (dateInput) => {
  if (!dateInput) return '—';
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [y, m, d] = dateInput.split('-');
    return `${d}-${m}-${y}`;
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const formatAmt = (val) =>
  new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));

const SUB_TABS = [
  {
    label: 'Daily Sales Bills',
    to: '/daily-reports/sales',
    matchPaths: ['/daily-reports/sales', '/daily-reports/sales-bills'],
  },
  {
    label: 'Sale Summary',
    to: '/daily-reports/summary',
    matchPaths: ['/daily-reports/summary', '/daily-reports/sale-summary'],
  },
  {
    label: 'Settle Bills',
    to: '/daily-reports/settle',
    matchPaths: ['/daily-reports/settle', '/daily-reports/settle-bills'],
  },
];

export default function DailySalesBillsPage() {
  const { activeCompany } = useAuth();
  const location = useLocation();

  const [fromDate, setFromDate] = useState(() => toLocalYMD());
  const [toDate, setToDate] = useState(() => toLocalYMD());
  const [principalId, setPrincipalId] = useState('');
  const [beatId, setBeatId] = useState('');
  const [salesmanId, setSalesmanId] = useState('');
  const [vehicleId, setVehicleId] = useState('');

  const [principals, setPrincipals] = useState([]);
  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [previewPayments, setPreviewPayments] = useState([]);

  const loadMasters = useCallback(async () => {
    try {
      const [prRes, beatRes, smRes, vehRes] = await Promise.all([
        api.get('/masters/principals'),
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
        api.get('/masters/vehicles'),
      ]);
      setPrincipals(prRes.data.items || []);
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);
      setVehicles(vehRes.data.items || []);
    } catch (err) {
      console.error(err);
    }
  }, [activeCompany?._id]);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/reports/daily-sales', {
        params: {
          startDate: fromDate || undefined,
          endDate: toDate || undefined,
          principalId: principalId || undefined,
          beatId: beatId || undefined,
          salesmanId: salesmanId || undefined,
          vehicleId: vehicleId || undefined,
        },
      });
      setBills(data.bills || []);
      setSummary(data.summary || {});
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, principalId, beatId, salesmanId, vehicleId, activeCompany?._id]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const handleToday = () => {
    const today = toLocalYMD();
    setFromDate(today);
    setToDate(today);
  };

  const handleYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yest = toLocalYMD(d);
    setFromDate(yest);
    setToDate(yest);
  };

  const handleOpenBill = async (bill) => {
    try {
      const { data } = await api.get(`/invoices/${bill._id}`);
      setPreviewInvoice(data.invoice);
      setPreviewPayments(data.payments || []);
    } catch {
      setPreviewInvoice(bill);
      setPreviewPayments([]);
    }
  };

  const handleExportCSV = () => {
    downloadCSV(
      `Daily-Sales-Bills-${fromDate}-to-${toDate}.csv`,
      ['Sr', 'Bill No', 'Date', 'Client Name', 'Beat', 'Salesman', 'Bill Amt', 'Cash', 'Cheque', 'Online', 'Credit', 'Balance'],
      bills.map((b, idx) => [
        `${idx + 1}.`,
        b.invoiceNumber,
        formatDDMMYYYY(b.invoiceDate),
        b.shopName || b.shopId?.name || '',
        b.beatId?.name || 'Direct',
        b.salesmanId?.name || 'Direct',
        Number(b.grandTotal || 0).toFixed(2),
        b.cashPaid > 0 ? Number(b.cashPaid).toFixed(2) : '',
        b.chequePaid > 0 ? Number(b.chequePaid).toFixed(2) : '',
        b.onlinePaid > 0 ? Number(b.onlinePaid).toFixed(2) : '',
        '',
        Number(b.balanceDue || 0).toFixed(2),
      ])
    );
  };

  const istPeriodText = useMemo(() => {
    const startLabel = formatDDMMYYYY(fromDate);
    const endLabel = formatDDMMYYYY(toDate);
    return `${startLabel} 00:00:00 to ${endLabel} 23:59:59 IST`;
  }, [fromDate, toDate]);

  const grossTotal = Number(summary.grossTotal ?? summary.taxableTotal ?? 0);
  const schemeTotal = Number(summary.schemeTotal ?? 0);
  const discountTotal = Number(summary.discountTotal ?? 0);
  const gstTotal = Number(summary.gstTotal ?? 0);
  const roundOffTotal = Number(summary.roundOffTotal ?? 0);
  const grandTotal = Number(summary.grandTotal ?? 0);
  const cashTotal = Number(summary.cashTotal ?? 0);
  const chequeTotal = Number(summary.chequeTotal ?? 0);
  const onlineTotal = Number(summary.onlineTotal ?? 0);
  const creditTotal = Number(summary.creditTotal ?? 0);
  const balanceDueTotal = Number(summary.balanceDueTotal ?? 0);

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4 no-print">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/daily-reports/sales" className="hover:text-slate-800">
              Daily Reports
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">Daily Sales Bills</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Daily Sales Bills
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Every bill in the period — print it for the delivery person to write what each shop paid.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={bills.length === 0}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C]"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
        </div>
      </div>

      {/* Daily Reports Sub-Navigation Tabs */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200 no-print">
        {SUB_TABS.map((tab) => {
          const isActive = tab.matchPaths.includes(location.pathname);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-[#8B1D24] text-[#8B1D24]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* 6-Column Filter Card */}
      <div className="mb-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 no-print">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="dsb-from" className="mb-1.5 block text-xs font-medium text-slate-700">
              From
            </label>
            <input
              id="dsb-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="dsb-to" className="mb-1.5 block text-xs font-medium text-slate-700">
              To
            </label>
            <input
              id="dsb-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="dsb-principal" className="mb-1.5 block text-xs font-medium text-slate-700">
              Principal
            </label>
            <select
              id="dsb-principal"
              value={principalId}
              onChange={(e) => setPrincipalId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All principals</option>
              {principals.map((pr) => (
                <option key={pr._id} value={pr._id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dsb-beat" className="mb-1.5 block text-xs font-medium text-slate-700">
              Beat
            </label>
            <select
              id="dsb-beat"
              value={beatId}
              onChange={(e) => setBeatId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dsb-salesman" className="mb-1.5 block text-xs font-medium text-slate-700">
              Salesman
            </label>
            <select
              id="dsb-salesman"
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dsb-vehicle" className="mb-1.5 block text-xs font-medium text-slate-700">
              Vehicle
            </label>
            <select
              id="dsb-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Date Bar */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={handleToday}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={handleYesterday}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Yesterday
          </button>
          <span className="ml-1 tabular-nums">{istPeriodText}</span>
        </div>
      </div>

      {/* Print-Only Sheet Header */}
      <div className="mb-3 hidden border-b border-slate-300 pb-2 print:block">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{activeCompany?.name || 'InvoiceHub'}</h2>
            <p className="text-xs text-slate-600">
              Daily Sales Bills · {istPeriodText}
            </p>
          </div>
          {activeCompany?.gstin && (
            <p className="text-xs font-mono text-slate-600">GSTIN: {activeCompany.gstin}</p>
          )}
        </div>
      </div>

      {/* Printable Delivery Bills Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm print:rounded-none print:border-slate-300 print:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-14 px-3 py-3 text-right">Sr</th>
                <th className="px-3 py-3">Bill No</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Client Name</th>
                <th className="px-3 py-3">Beat · Salesman</th>
                <th className="px-3 py-3 text-right">Bill Amt</th>
                <th className="w-24 px-3 py-3 text-right">Cash</th>
                <th className="w-24 px-3 py-3 text-right">Cheque</th>
                <th className="w-24 px-3 py-3 text-right">Online</th>
                <th className="w-24 px-3 py-3 text-right">Credit</th>
                <th className="px-3 py-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-400">
                    Loading daily sales bills...
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-400">
                    No bills found for the selected period and filters.
                  </td>
                </tr>
              ) : (
                bills.map((bill, idx) => (
                  <tr key={bill._id} className="hover:bg-slate-50/70">
                    <td className="w-14 px-3 py-3 text-right tabular-nums text-slate-500">
                      {idx + 1}.
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenBill(bill)}
                        className="cursor-pointer font-medium text-[#8B1D24] hover:underline"
                      >
                        {bill.invoiceNumber}
                      </button>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums text-slate-700">
                      {formatDDMMYYYY(bill.invoiceDate)}
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-900">
                      {bill.shopName || bill.shopId?.name || '—'}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-500">
                      {bill.beatId?.name || 'Direct'} · {bill.salesmanId?.name || 'Direct'}
                    </td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums text-slate-900">
                      {formatAmt(bill.grandTotal)}
                    </td>
                    <td className="w-24 px-3 py-3 text-right tabular-nums text-slate-700">
                      {bill.cashPaid > 0 ? formatAmt(bill.cashPaid) : ''}
                    </td>
                    <td className="w-24 px-3 py-3 text-right tabular-nums text-slate-700">
                      {bill.chequePaid > 0 ? formatAmt(bill.chequePaid) : ''}
                    </td>
                    <td className="w-24 px-3 py-3 text-right tabular-nums text-slate-700">
                      {bill.onlinePaid > 0 ? formatAmt(bill.onlinePaid) : ''}
                    </td>
                    <td className="w-24 px-3 py-3 text-right tabular-nums text-slate-700">
                      {bill.creditPaid > 0 ? formatAmt(bill.creditPaid) : ''}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-900">
                      {formatAmt(bill.balanceDue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td colSpan={5} className="px-3 py-3">
                  Grand Total ({bills.length} {bills.length === 1 ? 'bill' : 'bills'})
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{formatAmt(grandTotal)}</td>
                <td className="w-24 px-3 py-3 text-right tabular-nums">
                  {cashTotal > 0 ? formatAmt(cashTotal) : ''}
                </td>
                <td className="w-24 px-3 py-3 text-right tabular-nums">
                  {chequeTotal > 0 ? formatAmt(chequeTotal) : ''}
                </td>
                <td className="w-24 px-3 py-3 text-right tabular-nums">
                  {onlineTotal > 0 ? formatAmt(onlineTotal) : ''}
                </td>
                <td className="w-24 px-3 py-3 text-right tabular-nums">
                  {creditTotal > 0 ? formatAmt(creditTotal) : ''}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{formatAmt(balanceDueTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Bottom Summary Report Card */}
      <div className="mt-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 print:rounded-none print:border-slate-300 print:shadow-none">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          SUMMARY REPORT
        </h2>
        <dl className="max-w-sm space-y-1.5 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Sale for the period</dt>
            <dd className="tabular-nums text-slate-900">{formatINR(grossTotal)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Scheme Amount</dt>
            <dd className="tabular-nums text-slate-900">{formatAmt(schemeTotal)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Distributor Discount</dt>
            <dd className="tabular-nums text-slate-900">{formatAmt(discountTotal)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">G.S.T. Amount</dt>
            <dd className="tabular-nums text-slate-900">{formatINR(gstTotal)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Rounding (-/+)</dt>
            <dd className="tabular-nums text-slate-900">
              {roundOffTotal >= 0 ? `+${formatAmt(roundOffTotal)}` : formatAmt(roundOffTotal)}
            </dd>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
            <dt>Net Sale</dt>
            <dd className="tabular-nums">{formatINR(grandTotal)}</dd>
          </div>

          <div className="flex items-center justify-between pt-1">
            <dt className="text-slate-600">Cash</dt>
            <dd className={cashTotal > 0 ? 'tabular-nums text-slate-900' : 'text-slate-400'}>
              {cashTotal > 0 ? formatINR(cashTotal) : 'filled by hand'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Cheque</dt>
            <dd className={chequeTotal > 0 ? 'tabular-nums text-slate-900' : 'text-slate-400'}>
              {chequeTotal > 0 ? formatINR(chequeTotal) : 'filled by hand'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Online</dt>
            <dd className={onlineTotal > 0 ? 'tabular-nums text-slate-900' : 'text-slate-400'}>
              {onlineTotal > 0 ? formatINR(onlineTotal) : 'filled by hand'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Credit</dt>
            <dd className={creditTotal > 0 ? 'tabular-nums text-slate-900' : 'text-slate-400'}>
              {creditTotal > 0 ? formatINR(creditTotal) : 'filled by hand'}
            </dd>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
            <dt>Pending</dt>
            <dd className="tabular-nums">{formatINR(balanceDueTotal)}</dd>
          </div>
        </dl>
      </div>

      {/* Invoice Quick View / Print Modal */}
      <Modal
        open={Boolean(previewInvoice)}
        onClose={() => {
          setPreviewInvoice(null);
          setPreviewPayments([]);
        }}
        title={previewInvoice ? `Invoice ${previewInvoice.invoiceNumber}` : ''}
        subtitle={previewInvoice ? `${previewInvoice.shopName} · ${formatDDMMYYYY(previewInvoice.invoiceDate)}` : ''}
        maxWidth="max-w-4xl"
      >
        {previewInvoice && (
          <InvoicePrintView
            invoice={previewInvoice}
            company={activeCompany}
            payments={previewPayments}
            onClose={() => setPreviewInvoice(null)}
          />
        )}
      </Modal>
    </div>
  );
}
