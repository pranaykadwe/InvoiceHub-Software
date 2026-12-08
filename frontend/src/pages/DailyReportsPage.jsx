import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Printer, Truck, Wallet, FileText } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatINR, toInputDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function DailyReportsPage({ view = 'sales' }) {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [date, setDate] = useState(toInputDate());
  const [beatId, setBeatId] = useState('');
  const [vehicleId, setVehicleId] = useState('');

  const [beats, setBeats] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, beatRes, vehRes] = await Promise.all([
        api.get('/reports/daily', {
          params: { date, beatId: beatId || undefined, vehicleId: vehicleId || undefined },
        }),
        api.get('/masters/beats'),
        api.get('/masters/vehicles'),
      ]);
      setReport(repRes.data);
      setBeats(beatRes.data.items || []);
      setVehicles(vehRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [date, beatId, vehicleId, activeCompany?._id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const summary = report?.summary || {};
  const byMode = report?.collectionSummary?.byMode || {};
  const isLoadingListView = view === 'loading-list';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isLoadingListView ? 'Van Loading List' : 'Daily Sales & Collection'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLoadingListView
              ? 'Consolidated Case / Loose Unit warehouse pick-list by Beat & Delivery Vehicle'
              : 'Daily Sales Bills register and Cash / UPI / Bank / Cheque collection summary'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => navigate('/daily-reports/sales')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                !isLoadingListView ? 'bg-[#7F1D2E] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sales & Collection
            </button>
            <button
              type="button"
              onClick={() => navigate('/daily-reports/loading-list')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                isLoadingListView ? 'bg-[#7F1D2E] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Van Loading List
            </button>
          </div>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          />
          <select
            value={beatId}
            onChange={(e) => setBeatId(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Beats</option>
            {beats.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Vehicles</option>
            {vehicles.map((v) => (
              <option key={v._id} value={v._id}>
                {v.vehicleNumber}
              </option>
            ))}
          </select>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Daily KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#7F1D2E]" /> Daily Sales Bills
          </p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summary.billCount || 0}</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Value: {formatINR(summary.totalSalesValue || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" /> Total Collected
          </p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatINR(summary.totalCollected || 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Cash: {formatINR(byMode.Cash || 0)} · UPI: {formatINR(byMode.UPI || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-blue-600" /> Van Load Volume
          </p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {summary.totalCasesToLoad || 0} Cases + {summary.totalLooseToLoad || 0} Units
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {(report?.vanLoadingList || []).length} distinct SKUs to load
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Bank & Cheque Collection</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR((byMode.Bank || 0) + (byMode.Cheque || 0))}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Bank: {formatINR(byMode.Bank || 0)} · Cheque: {formatINR(byMode.Cheque || 0)}
          </p>
        </div>
      </div>

      {isLoadingListView ? (
        /* Focused Van Loading List View */
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Van Loading List (Case / Unit)</h2>
              <p className="text-xs text-slate-500">Consolidated warehouse pick-list for {date}</p>
            </div>
            <Truck className="w-4 h-4 text-[#7F1D2E]" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">HSN</th>
                  <th className="px-4 py-3 font-semibold text-right">Bills</th>
                  <th className="px-4 py-3 font-semibold text-right">Cases</th>
                  <th className="px-4 py-3 font-semibold text-right">Loose Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Load Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Loading...
                    </td>
                  </tr>
                ) : (report?.vanLoadingList || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No dispatch items for {date}.
                    </td>
                  </tr>
                ) : (
                  report.vanLoadingList.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{item.productName}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {item.sku} · {item.unitsPerCase}/case
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">{item.hsnCode}</td>
                      <td className="px-4 py-3 text-right text-slate-600">{item.invoiceCount}</td>
                      <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">{item.cases}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {item.looseUnits}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {item.totalUnits}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatINR(item.totalValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Daily Sales & Collection View */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Daily Sales Bills Register</h2>
              <p className="text-xs text-slate-500">All GST invoices generated on {date}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Bill #</th>
                    <th className="px-4 py-2.5 font-semibold">Shop</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Paid</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        Loading bills...
                      </td>
                    </tr>
                  ) : (report?.bills || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No bills recorded on {date}.
                      </td>
                    </tr>
                  ) : (
                    report.bills.map((b) => (
                      <tr key={b._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{b.invoiceNumber}</td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-800">{b.shopName}</p>
                          <p className="text-[10px] text-slate-400">
                            {b.vehicleId?.vehicleNumber || 'Counter'} · {b.salesmanId?.name || 'Direct'}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                          {formatINR(b.grandTotal)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-emerald-700">{formatINR(b.amountPaid)}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={b.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Daily Collections ({date})</h2>
              <p className="text-xs text-slate-500">Receipts recorded by payment mode</p>
            </div>
            <div className="p-4 space-y-2.5">
              {(report?.collections || []).length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">No receipts recorded on {date}.</p>
              ) : (
                report.collections.map((c) => (
                  <div
                    key={c._id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200/70 flex items-center justify-between text-xs tabular-nums"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{c.shopId?.name || 'Shop'}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {c.receiptNumber} · {c.invoiceId?.invoiceNumber || '—'} · {c.mode}
                      </p>
                    </div>
                    <span className="font-bold text-emerald-700">{formatINR(c.amount)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
