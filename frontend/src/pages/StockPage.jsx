import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackagePlus, Search, AlertTriangle } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function StockPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('inventory'); // 'inventory' | 'ledger'
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({});
  const [ledger, setLedger] = useState([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadStock = useCallback(async () => {
    setLoading(true);
    try {
      const [stockRes, ledgerRes] = await Promise.all([
        api.get('/stock', { params: { search: search || undefined, lowStockOnly } }),
        api.get('/stock/ledger'),
      ]);
      setProducts(stockRes.data.products || []);
      setSummary(stockRes.data.summary || {});
      setLedger(ledgerRes.data.entries || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [search, lowStockOnly, activeCompany?._id]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Warehouse Stock</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live inventory levels by Case & Loose Units + Stock movement ledger
          </p>
        </div>
        <button
          onClick={() => navigate('/stock-inward/new')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <PackagePlus className="w-4 h-4" />
          Purchase Stock Inward
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Total Active SKUs</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summary.totalSkus || 0}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Total Loose Units</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summary.totalUnits || 0}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Inventory Valuation</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatINR(summary.totalStockValue || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Low Stock SKUs</p>
          <p className="text-xl font-bold text-[#7F1D2E] mt-1 tabular-nums">{summary.lowStockCount || 0}</p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('inventory')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg ${
              tab === 'inventory' ? 'bg-[#7F1D2E] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Live Warehouse Stock
          </button>
          <button
            onClick={() => setTab('ledger')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg ${
              tab === 'ledger' ? 'bg-[#7F1D2E] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Stock Ledger History ({ledger.length})
          </button>
        </div>

        {tab === 'inventory' && (
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="rounded border-slate-300 text-[#7F1D2E] focus:ring-[#7F1D2E]"
              />
              Low stock only
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>
        )}
      </div>

      {tab === 'inventory' ? (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">HSN / GST</th>
                  <th className="px-4 py-3 font-semibold text-right">Cases + Loose</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Purchase Rate</th>
                  <th className="px-4 py-3 font-semibold text-right">Stock Value</th>
                  <th className="px-4 py-3 font-semibold">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Loading warehouse stock...
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {p.sku} · {p.unitsPerCase}/case
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {p.hsnCode} · {p.gstRate}%
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {p.cases}C + {p.looseUnits}U
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">{p.stockQty}</td>
                      <td className="px-4 py-3 text-right text-slate-600">{formatINR(p.purchaseRate)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatINR(p.stockValue)}
                      </td>
                      <td className="px-4 py-3">
                        {p.isLowStock ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            <AlertTriangle className="w-3 h-3" /> Low ({p.minStockLevel})
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Healthy
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold text-right">Qty Change</th>
                  <th className="px-4 py-3 font-semibold text-right">Balance After</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {ledger.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500">{formatDate(entry.date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {entry.productId?.name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={entry.type} />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{entry.referenceNumber || '—'}</td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        entry.quantityChange >= 0 ? 'text-emerald-700' : 'text-[#7F1D2E]'
                      }`}
                    >
                      {entry.quantityChange >= 0 ? `+${entry.quantityChange}` : entry.quantityChange}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{entry.balanceAfter}</td>
                    <td className="px-4 py-3 text-slate-500">{entry.remarks || entry.supplierName || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
