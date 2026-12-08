import { useState, useEffect, useCallback } from 'react';
import { Wallet, IndianRupee, CheckCircle2, CreditCard } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR, toInputDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

const PAYMENT_MODES = ['Cash', 'UPI', 'Bank', 'Cheque'];

export default function CreditPage() {
  const { activeCompany } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' | 'shops' | 'receipts'

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('UPI');
  const [paymentDate, setPaymentDate] = useState(toInputDate());
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadCredit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/payments/credit-summary');
      setData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadCredit();
  }, [loadCredit]);

  const openPaymentModal = (inv) => {
    setSelectedInvoice(inv);
    setAmount(String(inv.balanceDue));
    setMode('UPI');
    setPaymentDate(toInputDate());
    setReferenceNumber('');
    setNotes('');
    setError('');
    setPayModalOpen(true);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/payments', {
        invoiceId: selectedInvoice._id,
        amount: Number(amount),
        mode,
        paymentDate,
        referenceNumber,
        notes,
      });
      setPayModalOpen(false);
      await loadCredit();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const totals = data?.totals || {};
  const openInvoices = data?.openInvoices || [];
  const shopTrackers = data?.shopTrackers || [];
  const recentPayments = data?.recentPayments || [];

  // Live progress calculation inside Record Payment modal
  const enteredAmount = Math.max(0, Number(amount || 0));
  const invTotal = selectedInvoice?.grandTotal || 0;
  const alreadyPaid = selectedInvoice?.amountPaid || 0;
  const currentDue = selectedInvoice?.balanceDue || 0;
  const projectedPaid = Math.min(invTotal, alreadyPaid + enteredAmount);
  const projectedDue = Math.max(0, invTotal - projectedPaid);
  const paidPct = invTotal > 0 ? Math.min(100, Math.round((projectedPaid / invTotal) * 100)) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Credit & Outstanding Tracker</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track shop balances and record partial or full invoice settlements
          </p>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Total Outstanding</p>
          <p className="text-2xl font-bold text-[#7F1D2E] mt-1 tabular-nums">
            {formatINR(totals.totalOutstanding || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Shops with Credit Due</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {totals.shopsWithBalance || 0}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Open Unpaid / Partial Bills</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {totals.openInvoicesCount || 0}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        {[
          { id: 'invoices', label: `Open Invoices (${openInvoices.length})` },
          { id: 'shops', label: `Shop-wise Balances (${shopTrackers.length})` },
          { id: 'receipts', label: `Payment Receipts (${recentPayments.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-[#7F1D2E] text-[#7F1D2E]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Open Invoices Tab */}
      {activeTab === 'invoices' && (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Shop</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Invoice Total</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold text-right">Balance Due</th>
                  <th className="px-4 py-3 font-semibold w-36">Collection</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Loading credit invoices...
                    </td>
                  </tr>
                ) : openInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-emerald-700 font-medium">
                      <CheckCircle2 className="w-6 h-6 mx-auto mb-1 text-emerald-500" />
                      All invoices are fully settled!
                    </td>
                  </tr>
                ) : (
                  openInvoices.map((inv) => {
                    const pct = inv.grandTotal > 0 ? Math.round((inv.amountPaid / inv.grandTotal) * 100) : 0;
                    return (
                      <tr key={inv._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">{inv.invoiceNumber}</td>
                        <td className="px-4 py-3 font-medium text-slate-800">{inv.shopName}</td>
                        <td className="px-4 py-3 text-slate-500">{formatDate(inv.dueDate)}</td>
                        <td className="px-4 py-3 text-right font-medium">{formatINR(inv.grandTotal)}</td>
                        <td className="px-4 py-3 text-right text-emerald-700">{formatINR(inv.amountPaid)}</td>
                        <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">
                          {formatINR(inv.balanceDue)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#7F1D2E] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-slate-400">{pct}% paid</span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={inv.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => openPaymentModal(inv)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
                          >
                            <IndianRupee className="w-3.5 h-3.5" />
                            Record Payment
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shop-wise Balances Tab */}
      {activeTab === 'shops' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shopTrackers.map((shop) => {
            const utilPct =
              shop.creditLimit > 0
                ? Math.min(100, Math.round((shop.currentBalance / shop.creditLimit) * 100))
                : 0;
            return (
              <div
                key={shop._id}
                className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{shop.name}</h3>
                      <p className="text-[11px] text-slate-500">
                        {shop.beat?.name || 'No Beat'} · {shop.phone || '—'}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-600">
                      {shop.pendingInvoiceCount} open
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Current Balance</span>
                      <span className="font-bold text-[#7F1D2E]">{formatINR(shop.currentBalance)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Credit Limit</span>
                      <span className="font-medium text-slate-700">{formatINR(shop.creditLimit)}</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
                      <div
                        className={`h-full rounded-full ${utilPct > 85 ? 'bg-[#7F1D2E]' : 'bg-emerald-500'}`}
                        style={{ width: `${utilPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {shop.pendingInvoices?.[0] && (
                  <button
                    onClick={() => openPaymentModal(shop.pendingInvoices[0])}
                    className="mt-4 w-full py-2 rounded-lg border border-[#7F1D2E]/30 text-[#7F1D2E] hover:bg-[#7F1D2E]/5 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Collect Against {shop.pendingInvoices[0].invoiceNumber}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Payment Receipts Tab */}
      {activeTab === 'receipts' && (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Receipt #</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Shop</th>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Mode</th>
                  <th className="px-4 py-3 font-semibold">Ref #</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {recentPayments.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.receiptNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(p.paymentDate)}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{p.shopId?.name || '—'}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{p.invoiceId?.invoiceNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {p.mode}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">{p.referenceNumber || '—'}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={`Record Payment · ${selectedInvoice?.invoiceNumber || ''}`}
        subtitle={selectedInvoice?.shopName}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-[#7F1D2E] font-medium">
              {error}
            </div>
          )}

          {/* Invoice Total, Payment Recorded, Progress Bar, Balance Due */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 tabular-nums">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[11px] text-slate-500">Invoice Total</p>
                <p className="text-sm font-bold text-slate-900">{formatINR(invTotal)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Payment Recorded</p>
                <p className="text-sm font-bold text-emerald-700">{formatINR(projectedPaid)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Balance Due</p>
                <p className="text-sm font-bold text-[#7F1D2E]">{formatINR(projectedDue)}</p>
              </div>
            </div>
            <div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#7F1D2E] transition-all duration-200 rounded-full"
                  style={{ width: `${paidPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                <span>Prior paid: {formatINR(alreadyPaid)}</span>
                <span>{paidPct}% settled</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={currentDue}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#7F1D2E]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payment Mode *</label>
            <div className="grid grid-cols-4 gap-2">
              {PAYMENT_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors flex items-center justify-center gap-1 ${
                    mode === m
                      ? 'bg-[#7F1D2E] text-white border-[#7F1D2E]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <CreditCard className="w-3 h-3" />
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reference / UTR / Cheque #</label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Optional ref"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Collected by..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Payment Receipt'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
