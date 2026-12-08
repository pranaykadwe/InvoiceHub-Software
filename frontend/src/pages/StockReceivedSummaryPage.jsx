import { useState, useEffect, useCallback } from 'react';
import { Printer, Download, Package, Award } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatINR } from '../utils/formatters';

export default function StockReceivedSummaryPage() {
  const { activeCompany } = useAuth();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [principalId, setPrincipalId] = useState('');
  const [activeView, setActiveView] = useState('product'); // 'product' | 'principal'

  const [principals, setPrincipals] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, prinRes] = await Promise.all([
        api.get('/stock-inward/summary', {
          params: {
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            principalId: principalId || undefined,
          },
        }),
        api.get('/masters/principals'),
      ]);
      setData(sumRes.data);
      setPrincipals(prinRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, principalId, activeCompany?._id]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const totals = data?.totals || {};
  const productSummary = data?.productSummary || [];
  const principalSummary = data?.principalSummary || [];

  const handleExportCSV = () => {
    if (activeView === 'product') {
      downloadCSV(
        'Stock-Received-Summary-Products.csv',
        ['Product Name', 'SKU', 'HSN', 'Principal', 'Total Cases Received', 'Total Loose Units', 'Total Units Added', 'Total Purchase Value'],
        productSummary.map((r) => [
          r.productName,
          r.sku,
          r.hsnCode,
          r.principalName,
          r.totalCasesReceived,
          r.totalLooseUnits,
          r.totalUnitsAdded,
          r.totalPurchaseValue,
        ])
      );
    } else {
      downloadCSV(
        'Stock-Received-Summary-Principals.csv',
        ['Principal', 'Inward Bills', 'Total Cases', 'Total Loose Units', 'Total Units Added', 'Total Purchase Value'],
        principalSummary.map((r) => [
          r.principalName,
          r.entryCount,
          r.totalCases,
          r.totalLooseUnits,
          r.totalUnits,
          r.totalPurchaseValue,
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Stock Received Summary</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Aggregated product-wise and principal-wise stock inward quantities & purchase values
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Summary
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl">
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
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Inward Bills</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{totals.entryCount || 0}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Total Cases & Loose</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {totals.totalCases || 0}C + {totals.totalLooseUnits || 0}U
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Total Units Added</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            +{totals.totalUnits || 0}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Total Purchase Value</p>
          <p className="text-xl font-bold text-[#7F1D2E] mt-1 tabular-nums">
            {formatINR(totals.totalPurchaseValue || 0)}
          </p>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 no-print">
        <button
          type="button"
          onClick={() => setActiveView('product')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeView === 'product'
              ? 'border-[#7F1D2E] text-[#7F1D2E]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Product-wise Summary ({productSummary.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveView('principal')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeView === 'principal'
              ? 'border-[#7F1D2E] text-[#7F1D2E]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          Principal-wise Summary ({principalSummary.length})
        </button>
      </div>

      {activeView === 'product' ? (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product Name</th>
                  <th className="px-4 py-3 font-semibold">HSN</th>
                  <th className="px-4 py-3 font-semibold">Principal</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Cases Received</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Loose Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Units Added</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Purchase Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Aggregating stock received...
                    </td>
                  </tr>
                ) : productSummary.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No inward stock received in the selected range.
                    </td>
                  </tr>
                ) : (
                  productSummary.map((row) => (
                    <tr key={row.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{row.productName}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{row.sku}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">{row.hsnCode}</td>
                      <td className="px-4 py-3 text-slate-700">{row.principalName}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {row.totalCasesReceived}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700">{row.totalLooseUnits}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">
                        +{row.totalUnitsAdded}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatINR(row.totalPurchaseValue)}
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
                  <th className="px-4 py-3 font-semibold">Principal / Supplier</th>
                  <th className="px-4 py-3 font-semibold text-right">Inward Bills</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Cases</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Loose Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Units Added</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Purchase Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {principalSummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No principal inward records in the selected range.
                    </td>
                  </tr>
                ) : (
                  principalSummary.map((row) => (
                    <tr key={row.principalKey} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{row.principalName}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{row.entryCount}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">{row.totalCases}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{row.totalLooseUnits}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">+{row.totalUnits}</td>
                      <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">
                        {formatINR(row.totalPurchaseValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
