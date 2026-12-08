import { useState, useEffect, useCallback, useMemo } from 'react';
import { CheckCircle2, Wallet, CheckSquare } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR, toInputDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

const MODES = ['Cash', 'UPI', 'Bank', 'Cheque'];

export default function SettleBillsPage() {
  const { activeCompany } = useAuth();

  const [date, setDate] = useState(''); // Blank = all open unsettled bills; user can pick a specific route date
  const [beatId, setBeatId] = useState('');
  const [salesmanId, setSalesmanId] = useState('');
  const [settlementDate, setSettlementDate] = useState(toInputDate());

  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [bills, setBills] = useState([]);
  const [entries, setEntries] = useState({}); // { [invoiceId]: { selected, amount, mode, referenceNumber } }
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const [billsRes, beatRes, smRes] = await Promise.all([
        api.get('/reports/settle-bills', {
          params: {
            date: date || undefined,
            beatId: beatId || undefined,
            salesmanId: salesmanId || undefined,
          },
        }),
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
      ]);
      const list = billsRes.data.bills || [];
      setBills(list);
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);

      const initMap = {};
      for (const b of list) {
        initMap[b._id] = {
          selected: false,
          amount: String(b.balanceDue),
          mode: 'Cash',
          referenceNumber: '',
        };
      }
      setEntries(initMap);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [date, beatId, salesmanId, activeCompany?._id]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const toggleSelect = (id) => {
    setEntries((prev) => ({
      ...prev,
      [id]: { ...prev[id], selected: !prev[id]?.selected },
    }));
  };

  const toggleSelectAll = () => {
    const allSelected = bills.length > 0 && bills.every((b) => entries[b._id]?.selected);
    setEntries((prev) => {
      const next = { ...prev };
      for (const b of bills) {
        next[b._id] = { ...next[b._id], selected: !allSelected };
      }
      return next;
    });
  };

  const updateEntry = (id, field, val) => {
    setEntries((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: val,
        selected: field === 'amount' && Number(val) > 0 ? true : prev[id]?.selected,
      },
    }));
  };

  const selectedRows = useMemo(
    () =>
      bills
        .filter((b) => entries[b._id]?.selected && Number(entries[b._id]?.amount) > 0)
        .map((b) => ({
          invoiceId: b._id,
          invoiceNumber: b.invoiceNumber,
          balanceDue: b.balanceDue,
          amount: Number(entries[b._id].amount),
          mode: entries[b._id].mode || 'Cash',
          referenceNumber: entries[b._id].referenceNumber || '',
        })),
    [bills, entries]
  );

  const totalSelectedCollection = useMemo(
    () => selectedRows.reduce((sum, r) => sum + r.amount, 0),
    [selectedRows]
  );

  const totalOpenBalance = useMemo(
    () => bills.reduce((sum, b) => sum + (b.balanceDue || 0), 0),
    [bills]
  );

  const handleBulkSettle = async () => {
    if (selectedRows.length === 0) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const { data } = await api.post('/payments/bulk-settle', {
        paymentDate: settlementDate,
        settlements: selectedRows.map((r) => ({
          invoiceId: r.invoiceId,
          amount: r.amount,
          mode: r.mode,
          referenceNumber: r.referenceNumber,
        })),
      });
      setBanner({
        type: 'success',
        text: `${data.message} · Total Collected: ${formatINR(data.totalCollected)}`,
      });
      await loadBills();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to settle selected bills',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Settle Bills (End-of-Day Collection)</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Record Cash, UPI, Bank, or Cheque settlements across multiple open route bills in one batch
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] text-slate-500">Selected Batch ({selectedRows.length} bills)</p>
            <p className="text-sm font-bold text-[#7F1D2E] tabular-nums">
              {formatINR(totalSelectedCollection)}
            </p>
          </div>
          <button
            type="button"
            disabled={selectedRows.length === 0 || submitting}
            onClick={handleBulkSettle}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm disabled:opacity-50"
          >
            <Wallet className="w-4 h-4" />
            {submitting ? 'Settling...' : `Settle ${selectedRows.length || ''} Selected Bills`}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-[#7F1D2E]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner.text}</span>
        </div>
      )}

      {/* Summary & Filter Controls */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Filter by Bill Date (Optional)
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Beat</label>
            <select
              value={beatId}
              onChange={(e) => setBeatId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">All Beats</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Salesman</label>
            <select
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">All Salesmen</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name} {sm.employeeCode || sm.code ? `(${sm.employeeCode || sm.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Settlement Receipt Date
            </label>
            <input
              type="date"
              value={settlementDate}
              onChange={(e) => setSettlementDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70 text-right tabular-nums">
            <p className="text-[10px] uppercase font-semibold text-slate-400">
              Open Due ({bills.length} bills)
            </p>
            <p className="text-sm font-bold text-slate-900">{formatINR(totalOpenBalance)}</p>
          </div>
        </div>
      </div>

      {/* Bulk Settlement Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#7F1D2E]"
          >
            <CheckSquare className="w-4 h-4" />
            {bills.length > 0 && bills.every((b) => entries[b._id]?.selected)
              ? 'Deselect All Bills'
              : 'Select All Open Bills'}
          </button>
          {date && (
            <button
              type="button"
              onClick={() => setDate('')}
              className="text-xs font-medium text-[#7F1D2E] hover:underline"
            >
              Show All Open Dates
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 w-10 text-center">Pick</th>
                <th className="px-3 py-3 font-semibold">Invoice #</th>
                <th className="px-3 py-3 font-semibold">Shop / Beat</th>
                <th className="px-3 py-3 font-semibold text-right">Bill Total</th>
                <th className="px-3 py-3 font-semibold text-right">Balance Due</th>
                <th className="px-3 py-3 font-semibold w-32 text-right">Amount Collected</th>
                <th className="px-3 py-3 font-semibold w-28">Payment Mode</th>
                <th className="px-3 py-3 font-semibold w-32">Ref / UTR</th>
                <th className="px-3 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Loading open bills...
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-emerald-700 font-medium">
                    <CheckCircle2 className="w-6 h-6 mx-auto mb-1 text-emerald-500" />
                    No unsettled bills matching the selected filters!
                  </td>
                </tr>
              ) : (
                bills.map((b) => {
                  const row = entries[b._id] || {};
                  const entered = Number(row.amount || 0);
                  const remainingAfter = Math.max(0, b.balanceDue - (row.selected ? entered : 0));
                  return (
                    <tr
                      key={b._id}
                      className={row.selected ? 'bg-[#7F1D2E]/[0.03]' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(row.selected)}
                          onChange={() => toggleSelect(b._id)}
                          className="rounded border-slate-300 text-[#7F1D2E] focus:ring-[#7F1D2E]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900">{b.invoiceNumber}</p>
                        <p className="text-[10px] text-slate-400">{formatDate(b.invoiceDate)}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-900">{b.shopName}</p>
                        <p className="text-[10px] text-slate-400">
                          {b.beatId?.name || 'Direct'} · {b.salesmanId?.name || 'Counter'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right text-slate-600">{formatINR(b.grandTotal)}</td>
                      <td className="px-3 py-3 text-right">
                        <p className="font-bold text-[#7F1D2E]">{formatINR(b.balanceDue)}</p>
                        {row.selected && (
                          <p className="text-[10px] text-slate-400">After: {formatINR(remainingAfter)}</p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={b.balanceDue}
                          value={row.amount ?? ''}
                          onChange={(e) => updateEntry(b._id, 'amount', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-semibold text-right border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={row.mode || 'Cash'}
                          onChange={(e) => updateEntry(b._id, 'mode', e.target.value)}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          {MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="text"
                          value={row.referenceNumber || ''}
                          onChange={(e) => updateEntry(b._id, 'referenceNumber', e.target.value)}
                          placeholder="Optional"
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
