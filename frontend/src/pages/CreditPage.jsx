import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  IndianRupee,
  Store,
  AlertTriangle,
  CalendarClock,
  Search,
  Wallet,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR, toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';

const MODES = ['Cash', 'Cheque', 'Online'];

export default function CreditPage() {
  const { activeCompany, user } = useAuth();
  const canRecordPayments = ['admin', 'manager', 'staff', 'accountant'].includes(user?.role);

  const [kpis, setKpis] = useState({
    totalOutstanding: 0,
    shopsOwing: 0,
    overCreditLimit: 0,
    owingOver30Days: 0,
  });
  const [shops, setShops] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [salesmanFilter, setSalesmanFilter] = useState('ALL');
  const [banner, setBanner] = useState(null);

  // FIFO Receive Payment modal
  const [payShop, setPayShop] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('Cash');
  const [payDate, setPayDate] = useState(() => toInputDate());
  const [payNotes, setPayNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');

  // Ledger breakdown modal
  const [ledgerShop, setLedgerShop] = useState(null);

  const loadCredit = useCallback(async () => {
    setLoading(true);
    const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const { data } = await api.get('/credit', { params });
        setKpis(
          data?.kpis || {
            totalOutstanding: data?.totalOutstanding || 0,
            shopsOwing: data?.shopsOwingCount || 0,
            overCreditLimit: data?.overLimitCount || 0,
            owingOver30Days: data?.over30DaysCount || 0,
          }
        );
        setShops(data?.shops || []);
        setSalesmen(data?.salesmen || []);
        setBanner((prev) => (prev?.type === 'error' ? null : prev));
        setLoading(false);
        return;
      } catch (err) {
        const status = err.response?.status;
        const isTransient = !status || status >= 500;
        if (isTransient && attempt < 4) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        console.error(err);
        setShops([]);
        setBanner({
          type: 'error',
          text: err.response?.data?.message || 'Failed to load credit ledger.',
        });
      }
    }
    setLoading(false);
  }, [activeCompany?._id]);

  useEffect(() => {
    loadCredit();
  }, [loadCredit]);

  const filteredShops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shops.filter((s) => {
      if (salesmanFilter === 'UNASSIGNED' && s.salesmanId !== 'UNASSIGNED') {
        return false;
      }
      if (salesmanFilter !== 'ALL' && salesmanFilter !== 'UNASSIGNED' && s.salesmanId !== salesmanFilter) {
        return false;
      }
      if (q) {
        const nameMatch = (s.name || '').toLowerCase().includes(q);
        const codeMatch = (s.partyCode || '').toLowerCase().includes(q);
        const phoneMatch = (s.phone || '').toLowerCase().includes(q);
        if (!nameMatch && !codeMatch && !phoneMatch) return false;
      }
      return true;
    });
  }, [shops, searchQuery, salesmanFilter]);

  const openReceiveModal = (shop) => {
    setPayShop(shop);
    setPayAmount(String(shop.outstanding));
    setPayMode('Cash');
    setPayDate(toInputDate());
    setPayNotes('');
    setPayError('');
  };

  // Live FIFO bill allocation preview inside Receive Payment modal
  const fifoPreview = useMemo(() => {
    if (!payShop) return [];
    let remaining = Math.max(0, Number(payAmount || 0));
    return (payShop.pendingInvoices || []).map((inv) => {
      const due = Number(inv.balanceDue || 0);
      const allocated = Math.min(remaining, due);
      const nextDue = Math.max(0, due - allocated);
      remaining = Math.max(0, remaining - allocated);
      return {
        ...inv,
        allocated,
        nextDue,
        nextStatus: nextDue <= 0 ? 'PAID' : allocated > 0 ? 'PARTIAL' : inv.status,
      };
    });
  }, [payShop, payAmount]);

  const handleReceivePayment = async (e) => {
    e.preventDefault();
    if (!payShop) return;
    setPayError('');
    setSubmitting(true);
    try {
      const { data } = await api.post(`/credit/${payShop._id}/receive-payment`, {
        amount: Number(payAmount),
        mode: payMode,
        paymentDate: payDate,
        notes: payNotes,
      });
      setBanner({
        type: 'success',
        text: `${data.message}${data.receipts?.length ? ` · Receipts: ${data.receipts.join(', ')}` : ''}`,
      });
      setPayShop(null);
      await loadCredit();
    } catch (err) {
      setPayError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-5">
        <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-800">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium text-slate-700">Credit</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
          Credit
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          What trusted shops owe. Payments you receive clear their oldest bills first.
        </p>
      </div>

      {banner && (
        <div
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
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

      {/* 4 KPI Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <IndianRupee className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total outstanding</p>
            <p className="mt-0.5 truncate text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {formatINR(kpis.totalOutstanding || 0)}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Shops owing</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.shopsOwing || 0}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Over credit limit</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.overCreditLimit || 0}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Owing over 30 days</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.owingOver30Days || 0}
            </p>
          </div>
        </div>
      </div>

      {/* Search, Filter & Credit Ledger Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        {/* Filter Bar */}
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-[minmax(0,1fr)_240px] sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search shop name or party code…"
              className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div className="relative">
            <select
              value={salesmanFilter}
              onChange={(e) => setSalesmanFilter(e.target.value)}
              aria-label="Filter by salesman"
              className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="ALL">All Salesmen</option>
              <option value="UNASSIGNED">Unassigned</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        {/* Content: Loading, Empty State, or Populated Credit Ledger Table */}
        {loading ? (
          <div className="px-6 py-14 text-center text-sm text-slate-400">
            Loading credit ledger...
          </div>
        ) : filteredShops.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Wallet className="h-7 w-7" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">No shop owes anything</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Bills left unpaid on Settle Bills show up here for trusted shops.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 sm:px-5">Shop</th>
                  <th className="px-4 py-3">Beat · Salesman</th>
                  <th className="px-4 py-3">Unpaid Bills</th>
                  <th className="px-4 py-3 text-right">Credit Limit</th>
                  <th className="px-4 py-3 text-right">Outstanding (₹)</th>
                  <th className="px-4 py-3 text-right sm:px-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShops.map((shop) => (
                  <tr key={shop._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 sm:px-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{shop.name}</span>
                        {shop.isOverLimit && (
                          <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-inset ring-red-200">
                            Over limit
                          </span>
                        )}
                      </div>
                      {(shop.partyCode || shop.phone) && (
                        <p className="mt-0.5 text-xs text-slate-400">
                          {[shop.partyCode, shop.phone].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-slate-600">
                      <p>{shop.beatName}</p>
                      <p className="text-xs text-slate-400">{shop.salesmanName}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-800">
                          {shop.unpaidBillsCount} {shop.unpaidBillsCount === 1 ? 'bill' : 'bills'}
                        </span>
                        <span className="text-xs text-slate-500">
                          · Oldest {shop.oldestAgeDays}d
                        </span>
                        {shop.isOver30Days && (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                            &gt;30d
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">
                      {shop.creditLimit > 0 ? formatINR(shop.creditLimit) : '—'}
                    </td>

                    <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#8B1D24]">
                      {formatINR(shop.outstanding)}
                    </td>

                    <td className="px-4 py-3.5 text-right sm:px-5">
                      <div className="inline-flex items-center gap-2">
{canRecordPayments && (
                        <button
                          type="button"
                          onClick={() => openReceiveModal(shop)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#8B1D24] px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#73161C]"
                        >
                          Receive Payment
                        </button>
)}
                        <button
                          type="button"
                          onClick={() => setLedgerShop(shop)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Ledger
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* FIFO Receive Payment Modal */}
      <Modal
        open={Boolean(payShop)}
        onClose={() => setPayShop(null)}
        title={payShop ? `Receive Payment · ${payShop.name}` : ''}
        subtitle={
          payShop
            ? `Total Outstanding: ${formatINR(payShop.outstanding)} · Oldest bills clear first (FIFO)`
            : ''
        }
        maxWidth="max-w-xl"
      >
        {payShop && (
          <form onSubmit={handleReceivePayment} className="space-y-4">
            {payError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {payError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="fifo-amt" className="text-xs font-medium text-slate-700">
                    Amount Received (₹) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(payShop.outstanding))}
                    className="text-[11px] font-semibold text-[#8B1D24] hover:underline"
                  >
                    Full ({formatINR(payShop.outstanding)})
                  </button>
                </div>
                <input
                  id="fifo-amt"
                  type="number"
                  step="any"
                  min="0.01"
                  max={payShop.outstanding}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="fifo-mode" className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Mode *
                </label>
                <select
                  id="fifo-mode"
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                >
                  {MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="fifo-date" className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Date
                </label>
                <input
                  id="fifo-date"
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="fifo-notes" className="mb-1 block text-xs font-medium text-slate-700">
                  Notes / Reference
                </label>
                <input
                  id="fifo-notes"
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional reference or remarks"
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>
            </div>

            {/* Live FIFO Allocation Preview */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                FIFO Bill Clearance Preview (Oldest First)
              </p>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/70 text-xs">
                {fifoPreview.map((bill) => (
                  <div key={bill._id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold text-slate-900">{bill.invoiceNumber}</span>
                      <span className="ml-2 text-slate-500">{formatDate(bill.invoiceDate)}</span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-slate-500">Due: {formatINR(bill.balanceDue)}</span>
                      <span
                        className={`font-semibold ${
                          bill.allocated > 0 ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        −{formatINR(bill.allocated)}
                      </span>
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          bill.nextStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : bill.nextStatus === 'PARTIAL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {bill.nextStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setPayShop(null)}
                className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 cursor-pointer rounded-lg bg-[#8B1D24] px-4 text-xs font-medium text-white shadow-sm hover:bg-[#73161C] disabled:opacity-50"
              >
                {submitting ? 'Recording...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Shop Ledger Modal */}
      <Modal
        open={Boolean(ledgerShop)}
        onClose={() => setLedgerShop(null)}
        title={ledgerShop ? `${ledgerShop.name} · Unpaid Bills` : ''}
        subtitle={
          ledgerShop
            ? `${ledgerShop.beatName} · Outstanding ${formatINR(ledgerShop.outstanding)}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {ledgerShop && (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Invoice</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5 text-right">Bill Total</th>
                    <th className="px-3 py-2.5 text-right">Paid</th>
                    <th className="px-3 py-2.5 text-right">Balance Due</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(ledgerShop.pendingInvoices || []).map((inv) => (
                    <tr key={inv._id}>
                      <td className="px-3 py-2.5 font-medium text-[#8B1D24]">
                        <Link to={`/invoices/${inv._id}`} className="hover:underline">
                          {inv.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{formatDate(inv.invoiceDate)}</td>
                      <td className="px-3 py-2.5 text-right">{formatINR(inv.grandTotal)}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-700">
                        {formatINR(inv.amountPaid)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                        {formatINR(inv.balanceDue)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Link
                to="/shops/ledger"
                className="text-xs font-medium text-[#8B1D24] hover:underline"
              >
                Open Full Shop Ledger →
              </Link>
{canRecordPayments && (
              <button
                type="button"
                onClick={() => {
                  const target = ledgerShop;
                  setLedgerShop(null);
                  openReceiveModal(target);
                }}
                className="h-9 cursor-pointer rounded-lg bg-[#8B1D24] px-4 text-xs font-medium text-white shadow-sm hover:bg-[#73161C]"
              >
                Receive Payment
              </button>
)}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
