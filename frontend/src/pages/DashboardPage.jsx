import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  IndianRupee,
  Store,
  Package,
  Plus,
  ArrowUpRight,
  AlertTriangle,
  ClipboardList,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCompactINR, formatDate, formatINR } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hoveredBar, setHoveredBar] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get('/dashboard');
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
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200/80 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 bg-white border border-slate-200/80 rounded-xl" />
          <div className="h-80 bg-white border border-slate-200/80 rounded-xl" />
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const trend = data?.invoiceTrend || [];
  const maxTrendAmount = Math.max(...trend.map((t) => t.amount), 1);

  const statusItems = data?.invoiceStatus || [];
  const totalStatusCount = statusItems.reduce((sum, s) => sum + s.count, 0);

  // Compute SVG donut arc dasharrays
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const kpiCards = [
    {
      title: 'Total Invoices',
      value: kpis.totalInvoices ?? 0,
      sub: `${kpis.pendingOrders || 0} pending sales orders`,
      icon: FileText,
      accent: 'bg-[#7F1D2E]/10 text-[#7F1D2E]',
    },
    {
      title: 'Sales Value',
      value: formatCompactINR(kpis.salesValue || 0),
      sub: `Collected: ${formatCompactINR(kpis.totalCollected || 0)}`,
      icon: IndianRupee,
      accent: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: 'Active Shops',
      value: kpis.activeShops ?? 0,
      sub: `Outstanding: ${formatCompactINR(kpis.totalOutstanding || 0)}`,
      icon: Store,
      accent: 'bg-blue-50 text-blue-700',
    },
    {
      title: 'Total Products',
      value: kpis.totalProducts ?? 0,
      sub: `${data?.lowStockProducts?.length || 0} low stock alerts`,
      icon: Package,
      accent: 'bg-amber-50 text-amber-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeCompany?.name} · GSTIN {activeCompany?.gstin} · State {activeCompany?.stateCode} (
            {activeCompany?.stateName})
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/sales-orders')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Sales Orders
          </button>
          <button
            onClick={() => navigate('/invoices/new')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            New GST Invoice
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 flex items-start justify-between"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{card.title}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{card.value}</p>
                <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">{card.sub}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row: Invoice Trend (Burgundy Bar Chart) + Invoice Status (Donut Chart) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Invoice Trend Burgundy Bar Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Invoice Trend</h2>
              <p className="text-xs text-slate-500">Monthly billed sales value (last 6 months)</p>
            </div>
            <span className="text-xs font-medium text-[#7F1D2E] bg-[#7F1D2E]/10 px-2.5 py-1 rounded-full">
              INR (₹)
            </span>
          </div>

          <div className="h-60 flex items-end justify-between gap-3 sm:gap-5 pt-6 pb-2 border-b border-slate-100 relative">
            {trend.map((month, idx) => {
              const pct = Math.max(4, Math.round((month.amount / maxTrendAmount) * 100));
              const isHovered = hoveredBar === idx;
              return (
                <div
                  key={month.key}
                  onMouseEnter={() => setHoveredBar(idx)}
                  onMouseLeave={() => setHoveredBar(null)}
                  className="flex-1 h-full flex flex-col justify-end items-center relative group cursor-pointer"
                >
                  {isHovered && (
                    <div className="absolute -top-9 bg-[#161920] text-white text-[11px] px-2.5 py-1 rounded-md shadow-md whitespace-nowrap z-10 tabular-nums">
                      {formatINR(month.amount)} ({month.count} bills)
                    </div>
                  )}
                  <span className="text-[10px] font-medium text-slate-500 mb-1.5 tabular-nums">
                    {month.amount > 0 ? formatCompactINR(month.amount).replace('₹', '₹') : '₹0'}
                  </span>
                  <div className="w-full max-w-[44px] h-[165px] flex items-end">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-[#7F1D2E] to-[#9E2440] group-hover:from-[#6A1625] group-hover:to-[#8C1D38] transition-all duration-300 shadow-sm"
                      style={{ height: `${month.amount > 0 ? pct : 3}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-between gap-3 sm:gap-5 pt-2.5">
            {trend.map((month) => (
              <div key={month.key} className="flex-1 text-center">
                <p className="text-xs font-medium text-slate-600">{month.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Invoice Status Donut Chart */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Invoice Status</h2>
            <p className="text-xs text-slate-500">Breakdown by collection state</p>
          </div>

          <div className="flex items-center justify-center my-4 relative">
            <svg width="160" height="160" viewBox="0 0 160 160" className="-rotate-90">
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="transparent"
                stroke="#F1F5F9"
                strokeWidth="22"
              />
              {totalStatusCount > 0 &&
                statusItems.map((seg) => {
                  const segLength = (seg.count / totalStatusCount) * circumference;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += segLength;
                  if (seg.count === 0) return null;
                  return (
                    <circle
                      key={seg.label}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="22"
                      strokeDasharray={`${segLength} ${circumference}`}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="butt"
                    />
                  );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">{totalStatusCount}</span>
              <span className="text-[11px] text-slate-500 font-medium">Invoices</span>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            {statusItems.map((seg) => {
              const pct = totalStatusCount > 0 ? Math.round((seg.count / totalStatusCount) * 100) : 0;
              return (
                <div key={seg.label} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                    <span className="font-medium text-slate-700">{seg.label}</span>
                  </div>
                  <span className="text-slate-600 tabular-nums font-medium">
                    {seg.count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Invoices & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Invoices</h2>
            <button
              onClick={() => navigate('/invoices')}
              className="text-xs font-medium text-[#7F1D2E] hover:underline flex items-center gap-1"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3 font-medium">Invoice #</th>
                  <th className="px-5 py-3 font-medium">Shop</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Supply</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentInvoices || []).map((inv) => (
                  <tr
                    key={inv._id}
                    onClick={() => navigate('/invoices')}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3 font-semibold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="px-5 py-3 text-slate-700">{inv.shopName}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={inv.supplyType} />
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={inv.status} />
                    </td>
                  </tr>
                ))}
                {(data?.recentInvoices || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                      No invoices yet for this company.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Low Stock Watchlist
            </h2>
            <button
              onClick={() => navigate('/stock-inward/new')}
              className="text-xs font-medium text-[#7F1D2E] hover:underline"
            >
              + Stock Inward
            </button>
          </div>
          <div className="space-y-3">
            {(data?.lowStockProducts || []).map((p) => (
              <div
                key={p._id}
                className="p-3 rounded-lg bg-amber-50/60 border border-amber-200/70 flex items-center justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{p.sku}</p>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <p className="text-xs font-bold text-[#7F1D2E] tabular-nums">{p.stockQty} units</p>
                  <p className="text-[10px] text-slate-500">Min: {p.minStockLevel}</p>
                </div>
              </div>
            ))}
            {(data?.lowStockProducts || []).length === 0 && (
              <div className="p-6 text-center rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-500">All SKUs are above minimum stock levels.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
