import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, MapPin, Award, Store, ArrowUpRight } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCompactINR, formatINR } from '../utils/formatters';

export default function AnalyticsOverviewPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get('/reports/analytics-overview');
        if (active) setData(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [activeCompany?._id]);

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200/80 rounded-xl" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200/80 rounded-xl" />
      </div>
    );
  }

  const summary = data?.summary || {};
  const trend = data?.monthlyTrend || [];
  const maxTrend = Math.max(...trend.map((t) => Math.max(t.sales, t.collected)), 1);
  const beats = data?.beatPerformance || [];
  const brands = data?.brandPerformance || [];
  const topShops = data?.topShops || [];
  const maxBrand = Math.max(...brands.map((b) => b.totalValue), 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Analytics Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Sales vs collections trends, beat-wise coverage, and brand-wise revenue for {activeCompany?.name}
          </p>
        </div>
        <button
          onClick={() => navigate('/analytics/gst-summary')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          View GST Summary <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Gross Sales Revenue</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatCompactINR(summary.totalSales || 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {summary.invoiceCount || 0} invoices · Avg {formatINR(summary.avgInvoiceValue || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Total Collections</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatCompactINR(summary.totalCollected || 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Outstanding: {formatCompactINR(summary.totalOutstanding || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Intra-State vs Inter-State</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {formatCompactINR(summary.intraSales || 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Inter-State (IGST): {formatCompactINR(summary.interSales || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <p className="text-xs text-slate-500 font-medium">Total GST Collected</p>
          <p className="text-2xl font-bold text-[#7F1D2E] mt-1 tabular-nums">
            {formatCompactINR(summary.totalTax || 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Synced to GSTR-1 & GSTR-3B</p>
        </div>
      </div>

      {/* Monthly Sales vs Collection Trend */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#7F1D2E]" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Sales vs Collection Trend (6 Months)</h2>
              <p className="text-xs text-slate-500">Burgundy: Billed Sales · Emerald: Payments Collected</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#7F1D2E]" /> Sales
            </span>
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Collected
            </span>
          </div>
        </div>

        <div className="h-56 flex items-end justify-between gap-4 pt-6 pb-2 border-b border-slate-100">
          {trend.map((m) => {
            const sPct = Math.max(3, Math.round((m.sales / maxTrend) * 100));
            const cPct = Math.max(3, Math.round((m.collected / maxTrend) * 100));
            return (
              <div key={m.key} className="flex-1 h-full flex flex-col justify-end items-center">
                <div className="flex items-end gap-1.5 h-[170px] w-full justify-center">
                  <div
                    title={`Sales: ${formatINR(m.sales)}`}
                    className="w-5 sm:w-7 rounded-t bg-[#7F1D2E] transition-all"
                    style={{ height: `${m.sales > 0 ? sPct : 3}%` }}
                  />
                  <div
                    title={`Collected: ${formatINR(m.collected)}`}
                    className="w-5 sm:w-7 rounded-t bg-emerald-500 transition-all"
                    style={{ height: `${m.collected > 0 ? cPct : 3}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between gap-4 pt-2.5">
          {trend.map((m) => (
            <div key={m.key} className="flex-1 text-center">
              <p className="text-xs font-semibold text-slate-700">{m.label}</p>
              <p className="text-[10px] text-slate-400 tabular-nums">{formatCompactINR(m.sales)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Beat-wise & Brand-wise Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Beat-wise Performance */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#7F1D2E]" />
            <h2 className="text-sm font-semibold text-slate-900">Beat-wise Performance</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Beat / Route</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Bills</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Sales Value</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {beats.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No beat sales recorded yet.
                    </td>
                  </tr>
                ) : (
                  beats.map((b) => (
                    <tr key={b.beatId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{b.beatName}</td>
                      <td className="px-4 py-3 text-right text-slate-600">{b.invoiceCount}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatINR(b.salesValue)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[#7F1D2E]">
                        {formatINR(b.outstanding)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Brand / Principal-wise Performance */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-[#7F1D2E]" />
            <h2 className="text-sm font-semibold text-slate-900">Brand / Principal Performance</h2>
          </div>
          <div className="space-y-3.5">
            {brands.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No brand sales data yet.</p>
            ) : (
              brands.map((br) => {
                const pct = Math.max(4, Math.round((br.totalValue / maxBrand) * 100));
                return (
                  <div key={br.principalId} className="space-y-1.5">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span className="font-semibold text-slate-800">{br.brandName}</span>
                      <span className="text-slate-600">
                        {br.unitsSold} units · <strong className="text-slate-900">{formatINR(br.totalValue)}</strong>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#7F1D2E] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {topShops.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-100">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5" /> Top Shops by Revenue
              </h3>
              <div className="space-y-1.5 text-xs tabular-nums">
                {topShops.map((s) => (
                  <div key={s.shopId} className="flex justify-between">
                    <span className="text-slate-700 font-medium">{s.shopName}</span>
                    <span className="font-semibold text-slate-900">{formatINR(s.salesValue)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
