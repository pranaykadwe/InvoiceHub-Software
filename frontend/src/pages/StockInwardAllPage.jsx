import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackagePlus, Search, Eye } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR } from '../utils/formatters';
import Modal from '../components/Modal';

export default function StockInwardAllPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [entries, setEntries] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [principalId, setPrincipalId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedEntry, setSelectedEntry] = useState(null);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const [entRes, prinRes] = await Promise.all([
        api.get('/stock-inward', {
          params: {
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            principalId: principalId || undefined,
            search: search.trim() || undefined,
          },
        }),
        api.get('/masters/principals'),
      ]);
      setEntries(entRes.data.entries || []);
      setPrincipals(prinRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, principalId, search, activeCompany?._id]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const totalPurchaseAmount = entries.reduce((sum, e) => sum + (e.totalAmount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">All Stock Inward Entries</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {entries.length} inward bills · Total Purchase Value: {formatINR(totalPurchaseAmount)}
          </p>
        </div>
        <button
          onClick={() => navigate('/stock-inward/new')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <PackagePlus className="w-4 h-4" />
          New Entry
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Principal / Supplier</label>
            <select
              value={principalId}
              onChange={(e) => setPrincipalId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">All Principals</option>
              {principals.map((pr) => (
                <option key={pr._id} value={pr._id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Search Bill # / GRN #</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="GRN # or Supplier Invoice #..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Inward # / Supplier Bill #</th>
                <th className="px-4 py-3 font-semibold">Principal / Supplier</th>
                <th className="px-4 py-3 font-semibold text-right">Total Items</th>
                <th className="px-4 py-3 font-semibold text-right">Total Cases / Units</th>
                <th className="px-4 py-3 font-semibold text-right">Total Amount</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading stock inward entries...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No stock inward entries found.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500">{formatDate(entry.inwardDate)}</td>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-slate-900">{entry.inwardNumber}</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        Bill: {entry.supplierInvoiceNumber || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {entry.principalId?.name || entry.supplierName || '—'}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">{entry.totalItems} SKUs</td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-semibold text-emerald-700">
                        {entry.totalCases}C + {entry.totalLooseUnits}U
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">({entry.totalUnits} U)</span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatINR(entry.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Details Modal */}
      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={`Stock Inward · ${selectedEntry?.inwardNumber || ''}`}
        subtitle={`${selectedEntry?.principalId?.name || selectedEntry?.supplierName || ''} · Supplier Bill: ${
          selectedEntry?.supplierInvoiceNumber || '—'
        } · ${formatDate(selectedEntry?.inwardDate)}`}
        maxWidth="max-w-4xl"
      >
        {selectedEntry && (
          <div className="space-y-4">
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5">HSN</th>
                    <th className="px-3 py-2.5">Batch / Notes</th>
                    <th className="px-3 py-2.5 text-right">Cases + Loose</th>
                    <th className="px-3 py-2.5 text-right">Units</th>
                    <th className="px-3 py-2.5 text-right">Rate</th>
                    <th className="px-3 py-2.5 text-right">GST %</th>
                    <th className="px-3 py-2.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {selectedEntry.items?.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{item.productName}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">{item.hsnCode}</td>
                      <td className="px-3 py-2.5 text-slate-500">{item.batchNotes || '—'}</td>
                      <td className="px-3 py-2.5 text-right">
                        {item.cases}C + {item.looseUnits}U
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                        +{item.totalUnits}
                      </td>
                      <td className="px-3 py-2.5 text-right">{formatINR(item.purchaseRate)}</td>
                      <td className="px-3 py-2.5 text-right">{item.gstRate}%</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                        {formatINR(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap justify-between items-center bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs tabular-nums">
              <span className="text-slate-600">
                Remarks: <strong className="text-slate-800">{selectedEntry.remarks || '—'}</strong>
              </span>
              <div className="flex gap-5">
                <span>Taxable: <strong>{formatINR(selectedEntry.subtotal)}</strong></span>
                <span>GST: <strong>{formatINR(selectedEntry.totalTax)}</strong></span>
                <span className="text-[#7F1D2E] font-bold">
                  Total: {formatINR(selectedEntry.totalAmount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
