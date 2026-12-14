import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ChevronRight,
  Printer,
  Banknote,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../utils/formatters';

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

export default function SettleBillsPage() {
  const { activeCompany, user } = useAuth();
  const canRecordPayments = ['admin', 'manager', 'staff', 'accountant'].includes(user?.role);
  const location = useLocation();

  const [billDate, setBillDate] = useState(() => toLocalYMD());
  const [beatId, setBeatId] = useState('');
  const [salesmanId, setSalesmanId] = useState('');

  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [bills, setBills] = useState([]);
  // { [invoiceId]: { cash: string, cheque: string, online: string, touched: boolean } }
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadMasters = useCallback(async () => {
    try {
      const [beatRes, smRes] = await Promise.all([
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
      ]);
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);
    } catch (err) {
      console.error(err);
    }
  }, [activeCompany?._id]);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/daily-reports/settle', {
        params: {
          date: billDate || undefined,
          beatId: beatId || undefined,
          salesmanId: salesmanId || undefined,
        },
      });
      const list = data.bills || [];
      setBills(list);
      const initDrafts = {};
      for (const b of list) {
        initDrafts[b._id] = {
          cash: '',
          cheque: '',
          online: '',
          touched: false,
        };
      }
      setDrafts(initDrafts);
    } catch (err) {
      console.error(err);
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load bills for settlement.',
      });
    } finally {
      setLoading(false);
    }
  }, [billDate, beatId, salesmanId, activeCompany?._id]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const handleToday = () => setBillDate(toLocalYMD());

  const handleYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    setBillDate(toLocalYMD(d));
  };

  const updateField = (id, field, val) => {
    if (val !== '' && Number(val) < 0) return;
    setDrafts((prev) => {
      const cur = prev[id] || { cash: '', cheque: '', online: '', touched: false };
      const next = { ...cur, [field]: val };
      const hasValue =
        Number(next.cash || 0) > 0 ||
        Number(next.cheque || 0) > 0 ||
        Number(next.online || 0) > 0;
      next.touched = hasValue;
      return { ...prev, [id]: next };
    });
  };

  const handleFillCashRow = (bill) => {
    const due = Number(bill.balanceDue ?? bill.grandTotal ?? 0);
    setDrafts((prev) => ({
      ...prev,
      [bill._id]: {
        cash: due > 0 ? String(due) : '0',
        cheque: '',
        online: '',
        touched: true,
      },
    }));
  };

  const handleFillCreditRow = (bill) => {
    if (bill.shopId && Number(bill.shopId.creditLimit) === 0) {
      setBanner({
        type: 'error',
        text: `${bill.shopName} has ₹0 credit limit (trusted shops only).`,
      });
      return;
    }
    setDrafts((prev) => ({
      ...prev,
      [bill._id]: {
        cash: '',
        cheque: '',
        online: '',
        touched: true,
      },
    }));
  };

  const handleRestAsCash = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const bill of bills) {
        if (bill.isSettled) continue;
        const cur = next[bill._id];
        if (cur?.touched) continue;
        const due = Number(bill.balanceDue ?? bill.grandTotal ?? 0);
        next[bill._id] = {
          cash: due > 0 ? String(due) : '0',
          cheque: '',
          online: '',
          touched: true,
        };
      }
      return next;
    });
  };

  const unsettledCount = useMemo(
    () => bills.filter((b) => !b.isSettled).length,
    [bills]
  );
  const settledCount = useMemo(
    () => bills.filter((b) => b.isSettled).length,
    [bills]
  );

  const modifiedSettlements = useMemo(() => {
    return bills
      .filter((b) => !b.isSettled && drafts[b._id]?.touched)
      .map((b) => {
        const d = drafts[b._id] || {};
        const cash = Number(d.cash || 0);
        const cheque = Number(d.cheque || 0);
        const online = Number(d.online || 0);
        const due = Number(b.balanceDue ?? b.grandTotal ?? 0);
        const credit = Math.max(0, due - (cash + cheque + online));
        return {
          invoiceId: b._id,
          cash,
          cheque,
          online,
          credit,
        };
      });
  }, [bills, drafts]);

  const handleSettleSubmit = async () => {
    if (modifiedSettlements.length === 0) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const { data } = await api.post('/daily-reports/settle', {
        paymentDate: billDate || toLocalYMD(),
        settlements: modifiedSettlements,
      });
      setBanner({
        type: 'success',
        text: `${data.message} · Collected: ${formatINR(data.totalCollected || 0)}${
          data.totalCredit > 0 ? ` · On Credit: ${formatINR(data.totalCredit)}` : ''
        }`,
      });
      await loadBills();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to settle bills.',
      });
    } finally {
      setSubmitting(false);
    }
  };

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
            <span className="font-medium text-slate-700">Settle Bills</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Settle Bills
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter what the delivery person collected for each bill. Whatever is not received goes on the shop&apos;s credit — trusted shops only.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          Print sheet
        </button>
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

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm no-print ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Card & Status Counter */}
      <div className="mb-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 no-print">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div>
            <label htmlFor="sb-date" className="mb-1.5 block text-xs font-medium text-slate-700">
              Bill date
            </label>
            <input
              id="sb-date"
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sb-beat" className="mb-1.5 block text-xs font-medium text-slate-700">
              Beat
            </label>
            <select
              id="sb-beat"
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
            <label htmlFor="sb-salesman" className="mb-1.5 block text-xs font-medium text-slate-700">
              Salesman
            </label>
            <select
              id="sb-salesman"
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

          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={handleToday}
              className="h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleYesterday}
              className="h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Yesterday
            </button>
          </div>
        </div>

        {/* Status Line */}
        <p className="mt-3 text-sm text-slate-600">
          Bills of {formatDDMMYYYY(billDate)}:{' '}
          <span className="font-semibold text-amber-700">{unsettledCount} to settle</span>
          {' · '}
          <span className="font-semibold text-emerald-700">{settledCount} settled</span>
        </p>
      </div>

      {/* Print-Only Sheet Header */}
      <div className="mb-3 hidden border-b border-slate-300 pb-2 print:block">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{activeCompany?.name || 'InvoiceHub'}</h2>
            <p className="text-xs text-slate-600">
              Settle Bills Sheet · Date: {formatDDMMYYYY(billDate)}
            </p>
          </div>
          <p className="text-xs text-slate-600">
            {unsettledCount} to settle · {settledCount} settled
          </p>
        </div>
      </div>

      {/* Interactive Settle Bills Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm print:rounded-none print:border-slate-300 print:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-24 px-4 py-3">Bill</th>
                <th className="px-4 py-3">Shop</th>
                <th className="px-4 py-3 text-right">Bill Amt</th>
                <th className="px-4 py-3 text-right">Cash</th>
                <th className="px-4 py-3 text-right">Cheque</th>
                <th className="px-4 py-3 text-right">Online</th>
                <th className="px-4 py-3 text-right">Credit</th>
                <th className="w-40 px-4 py-3 text-right no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-400">
                    Loading bills...
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-400">
                    No bills found for {formatDDMMYYYY(billDate)}.
                  </td>
                </tr>
              ) : (
                bills.map((bill) => {
                  const dueAmt = Number(bill.balanceDue ?? bill.grandTotal ?? 0);
                  const d = drafts[bill._id] || { cash: '', cheque: '', online: '', touched: false };
                  const cashVal = Number(d.cash || 0);
                  const chequeVal = Number(d.cheque || 0);
                  const onlineVal = Number(d.online || 0);
                  const remainingCredit = Math.max(0, dueAmt - (cashVal + chequeVal + onlineVal));
                  const isTrusted = !bill.shopId || Number(bill.shopId.creditLimit) > 0;

                  return (
                    <tr
                      key={bill._id}
                      className={bill.isSettled ? 'bg-slate-50/40' : 'hover:bg-slate-50/60'}
                    >
                      <td className="w-24 px-4 py-3 align-middle whitespace-nowrap">
                        <Link
                          to={`/invoices/${bill._id}`}
                          className="font-medium text-[#8B1D24] hover:underline"
                        >
                          {bill.invoiceNumber}
                        </Link>
                      </td>

                      <td className="px-4 py-3 align-middle">
                        <p className="font-medium text-slate-900">{bill.shopName || bill.shopId?.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{bill.beatId?.name || 'Direct'}</span>
                          {bill.salesmanId?.name && <span>· {bill.salesmanId.name}</span>}
                          {isTrusted ? (
                            <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                              Trusted
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              No credit
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right align-middle font-medium tabular-nums text-slate-900">
                        <div>{formatAmt(bill.grandTotal)}</div>
                        {!bill.isSettled && bill.amountPaid > 0 && bill.balanceDue > 0 && (
                          <div className="text-[11px] font-normal text-amber-700">
                            Due: {formatAmt(bill.balanceDue)}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        {bill.isSettled ? (
                          <span className="tabular-nums text-slate-700">
                            {bill.cashPaid > 0 ? formatAmt(bill.cashPaid) : '0'}
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={d.cash}
                            onChange={(e) => updateField(bill._id, 'cash', e.target.value)}
                            className="h-9 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-right text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                          />
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        {bill.isSettled ? (
                          <span className="tabular-nums text-slate-700">
                            {bill.chequePaid > 0 ? formatAmt(bill.chequePaid) : '0'}
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={d.cheque}
                            onChange={(e) => updateField(bill._id, 'cheque', e.target.value)}
                            className="h-9 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-right text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                          />
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        {bill.isSettled ? (
                          <span className="tabular-nums text-slate-700">
                            {bill.onlinePaid > 0 ? formatAmt(bill.onlinePaid) : '0'}
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={d.online}
                            onChange={(e) => updateField(bill._id, 'online', e.target.value)}
                            className="h-9 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-right text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                          />
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-middle font-medium tabular-nums">
                        {bill.isSettled ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            {bill.balanceDue > 0 ? `${formatAmt(bill.balanceDue)} Cr` : 'Settled'}
                          </span>
                        ) : d.touched ? (
                          <span className={remainingCredit > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                            {formatAmt(remainingCredit)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="w-40 px-4 py-3 text-right align-middle no-print">
                        {bill.isSettled ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            Settled
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFillCashRow(bill)}
                              title="Paid in full, in cash"
                              className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              Cash
                            </button>
                            <button
                              type="button"
                              disabled={!isTrusted}
                              onClick={() => handleFillCreditRow(bill)}
                              title={isTrusted ? 'Put remaining balance on shop credit' : 'Trusted shops only'}
                              className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Credit
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Sticky/Bottom Settlement Action Bar */}
        <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 no-print">
          <p className="text-sm text-slate-500">
            Type the amounts, or use Cash / Credit on a row.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRestAsCash}
              disabled={unsettledCount === 0}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Banknote className="h-4 w-4" />
              Rest as cash
            </button>
            <button
              type="button"
              onClick={handleSettleSubmit}
              disabled={!canRecordPayments || modifiedSettlements.length === 0 || submitting}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Settling...' : `Settle ${modifiedSettlements.length} bills`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
