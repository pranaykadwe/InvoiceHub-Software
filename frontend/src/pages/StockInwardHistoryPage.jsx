import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackagePlus, Search } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function StockInwardHistoryPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [entries, setEntries] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/stock/inward', {
        params: { search: search.trim() || undefined },
      });
      setEntries(data.entries || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [search, activeCompany?._id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Stock Inward History</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Purchase GRNs and warehouse stock additions by Cases & Loose Units
          </p>
        </div>
        <button
          onClick={() => navigate('/stock-inward/new')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <PackagePlus className="w-4 h-4" />
          New Stock Inward
        </button>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-3.5 max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search GRN #, supplier, or remarks..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">GRN / Ref #</th>
                <th className="px-4 py-3 font-semibold">Supplier / Source</th>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold text-right">Cases + Loose</th>
                <th className="px-4 py-3 font-semibold text-right">Units Added</th>
                <th className="px-4 py-3 font-semibold text-right">Unit Cost</th>
                <th className="px-4 py-3 font-semibold text-right">Stock After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Loading inward history...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No inward records found.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500">{formatDate(entry.date)}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-slate-900">
                        {entry.referenceNumber || '—'}
                      </span>
                      <span className="ml-2">
                        <StatusBadge status="INWARD" label={entry.referenceType} />
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{entry.supplierName || '—'}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{entry.productId?.name || '—'}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{entry.productId?.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {entry.cases}C + {entry.looseUnits}U
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      +{entry.quantity}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">{formatINR(entry.unitCost)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {entry.balanceAfter}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
