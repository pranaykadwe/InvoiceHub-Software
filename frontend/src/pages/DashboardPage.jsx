import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  IndianRupee,
  Store,
  Package,
  Calendar,
  ChevronDown,
  Plus,
  BarChart3,
  FileSpreadsheet,
  UserPlus,
  PackagePlus,
  ListChecks,
  Eye,
  Printer,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCompactINR, formatDate, formatINR, toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';
import InvoicePrintView from '../components/InvoicePrintView';

const STATUS_BADGE_MAP = {
  PAID: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  PARTIAL: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  UNPAID: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  OVERDUE: 'bg-rose-50 text-[#8B1D24] ring-1 ring-inset ring-[#8B1D24]/25',
};

const PRESET_RANGES = [
  { id: 'all', label: 'All Time' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'month', label: 'This Month' },
  { id: '6m', label: 'Last 6 Months' },
];

export default function DashboardPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trendMode, setTrendMode] = useState('value'); // 'value' | 'count'
  const [hoveredBar, setHoveredBar] = useState(null);

  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeLabel, setRangeLabel] = useState('All Time');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const rangeRef = useRef(null);

  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (rangeRef.current && !rangeRef.current.contains(e.target)) setRangeOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const params = {};
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;
        const res = await api.get('/dashboard', { params });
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
  }, [activeCompany?._id, startDate, endDate]);

  const applyPreset = (preset) => {
    const now = new Date();
    setRangeLabel(preset.label);
    if (preset.id === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset.id === '30d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 30);
      setStartDate(toInputDate(s));
      setEndDate(toInputDate(now));
    } else if (preset.id === 'month') {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toInputDate(s));
      setEndDate(toInputDate(now));
    } else if (preset.id === '6m') {
      const s = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      setStartDate(toInputDate(s));
      setEndDate(toInputDate(now));
    }
    setRangeOpen(false);
  };

  const openInvoicePreview = async (invId) => {
    try {
      const res = await api.get(`/invoices/${invId}`);
      setSelectedInvoice(res.data.invoice);
      setPrintModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-72 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200/80 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-3">
          <div className="xl:col-span-2 h-80 bg-white border border-slate-200/80 rounded-xl" />
          <div className="h-80 bg-white border border-slate-200/80 rounded-xl" />
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const trend = data?.invoiceTrend || [];
  const maxMetric = Math.max(
    ...trend.map((t) => (trendMode === 'value' ? t.amount : t.count)),
    1
  );

  const statusItems = data?.invoiceStatus || [
    { label: 'Paid', count: 0, color: '#10B981' },
    { label: 'Pending', count: 0, color: '#F59E0B' },
    { label: 'Overdue', count: 0, color: '#8B1D24' },
    { label: 'Cancelled', count: 0, color: '#94A3B8' },
    { label: 'Draft', count: 0, color: '#CBD5E1' },
  ];
  const totalStatusCount = statusItems.reduce((sum, s) => sum + s.count, 0);

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const kpiCards = [
    {
      title: 'Total Invoices',
      value: Number(kpis.totalInvoices || 0).toLocaleString('en-IN'),
      sub: `${kpis.pendingOrders || 0} pending sales orders`,
      icon: FileText,
      iconCls: 'bg-[#8B1D24]/10 text-[#8B1D24]',
    },
    {
      title: 'Sales Value',
      value: formatINR(kpis.salesValue || 0),
      sub: `Collected: ${formatCompactINR(kpis.totalCollected || 0)}`,
      icon: IndianRupee,
      iconCls: 'bg-emerald-50 text-emerald-600',
    },
    {
      title: 'Active Shops',
      value: Number(kpis.activeShops || 0).toLocaleString('en-IN'),
      sub: `${(data?.topShops || []).length} billed this period`,
      icon: Store,
      iconCls: 'bg-sky-50 text-sky-600',
    },
    {
      title: 'Total Products',
      value: Number(kpis.totalProducts || 0).toLocaleString('en-IN'),
      sub: `${(data?.lowStockProducts || []).length} low stock alerts`,
      icon: Package,
      iconCls: 'bg-violet-50 text-violet-600',
    },
  ];

  const recentInvoices = data?.recentInvoices || [];
  const topShops = data?.topShops || [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Sales overview · Today: {kpis.todayInvoicesCount || 0} invoices (
            {formatINR(kpis.todaySalesValue || 0)})
          </p>
        </div>

        {/* Date-Range Picker Button (w-[300px] h-10 rounded-lg) */}
        <div className="relative" ref={rangeRef}>
          <button
            type="button"
            onClick={() => setRangeOpen((o) => !o)}
            className="w-[300px] h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between text-xs font-medium text-slate-700 shadow-sm transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">
                {startDate || endDate
                  ? `${startDate || 'Start'} → ${endDate || 'Today'}`
                  : rangeLabel}
              </span>
            </span>
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {rangeOpen && (
            <div className="absolute right-0 mt-2 w-[300px] bg-white border border-slate-200 rounded-xl shadow-xl p-3.5 z-40 space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {PRESET_RANGES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors ${
                      rangeLabel === p.label && !startDate && p.id === 'all'
                        ? 'bg-[#8B1D24] text-white'
                        : rangeLabel === p.label
                        ? 'bg-[#8B1D24]/10 text-[#8B1D24]'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                    From
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setRangeLabel('Custom Range');
                    }}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                    To
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setRangeLabel('Custom Range');
                    }}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{card.title}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums truncate">
                  {card.value}
                </p>
                <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums truncate">{card.sub}</p>
              </div>
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconCls}`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-5 xl:grid-cols-3">
        {/* Left (xl:col-span-2): Invoice Trend */}
        <div className="xl:col-span-2 bg-white border border-slate-200/80 rounded-xl shadow-sm p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">Invoice Trend</h2>
              <p className="text-xs text-slate-500 mt-0.5">Last 6 months · issued invoices</p>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setTrendMode('value')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  trendMode === 'value'
                    ? 'bg-[#8B1D24] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Invoice Value (₹)
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('count')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  trendMode === 'count'
                    ? 'bg-[#8B1D24] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Invoice Count
              </button>
            </div>
          </div>

          <div className="h-64 flex items-end justify-between gap-3 sm:gap-6 pt-8 pb-2 border-b border-slate-100">
            {trend.map((month, idx) => {
              const rawVal = trendMode === 'value' ? month.amount : month.count;
              const pct = rawVal > 0 ? Math.max(6, Math.round((rawVal / maxMetric) * 100)) : 3;
              const isHovered = hoveredBar === idx;
              return (
                <div
                  key={month.key}
                  onMouseEnter={() => setHoveredBar(idx)}
                  onMouseLeave={() => setHoveredBar(null)}
                  className="flex-1 h-full flex flex-col justify-end items-center relative group cursor-pointer"
                >
                  {isHovered && (
                    <div className="absolute -top-9 bg-[#12161f] text-white text-[11px] px-2.5 py-1 rounded-md shadow-lg whitespace-nowrap z-10 tabular-nums">
                      {formatINR(month.amount)} · {month.count} bills
                    </div>
                  )}
                  <span className="text-[11px] font-medium text-slate-500 mb-2 tabular-nums">
                    {trendMode === 'value'
                      ? month.amount > 0
                        ? formatCompactINR(month.amount)
                        : '₹0'
                      : `${month.count}`}
                  </span>
                  <div className="w-full max-w-[46px] h-[175px] flex items-end">
                    <div
                      className="w-full rounded-t-lg bg-[#8B1D24] group-hover:bg-[#73161C] transition-all duration-300 shadow-sm"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-between gap-3 sm:gap-6 pt-3">
            {trend.map((month) => (
              <div key={month.key} className="flex-1 text-center">
                <p className="text-xs font-medium text-slate-600">{month.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right (xl:col-span-1): Two Stacked Cards (Invoice Status + Quick Actions) */}
        <div className="xl:col-span-1 space-y-5">
          {/* Card 1: Invoice Status */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
            <div className="mb-3">
              <h2 className="text-base font-bold text-slate-900">Invoice Status</h2>
              <p className="text-xs text-slate-500">Distribution across issued bills</p>
            </div>

            <div className="flex items-center gap-5 my-3">
              <div className="relative shrink-0">
                <svg width="136" height="136" viewBox="0 0 160 160" className="-rotate-90">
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
                  <span className="text-xl font-bold text-slate-900 tabular-nums">
                    {totalStatusCount}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">Total</span>
                </div>
              </div>

              <div className="flex-1 space-y-1.5">
                {statusItems.map((seg) => {
                  const pct =
                    totalStatusCount > 0 ? Math.round((seg.count / totalStatusCount) * 100) : 0;
                  return (
                    <div key={seg.label} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        {seg.label}
                      </span>
                      <span className="text-slate-600 font-semibold tabular-nums">
                        {seg.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Amber Outstanding Receivables Banner */}
            <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                Outstanding receivables
              </span>
              <span className="text-xs font-bold text-amber-900 tabular-nums">
                {formatINR(kpis.totalOutstanding || 0)}
              </span>
            </div>
          </div>

          {/* Card 2: Quick Actions */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Quick Actions</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/invoices/new')}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#8B1D24] hover:bg-[#73161C] text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Invoice
              </button>
              <button
                type="button"
                onClick={() => navigate('/daily-reports/sales')}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
                Daily Sales Bills
              </button>
              <button
                type="button"
                onClick={() => navigate('/daily-reports/summary')}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                Sale Summary
              </button>
              <button
                type="button"
                onClick={() => navigate('/clients/new')}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5 text-slate-500" />
                Add Shop
              </button>
              <button
                type="button"
                onClick={() => navigate('/products/new')}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <PackagePlus className="w-3.5 h-3.5 text-slate-500" />
                Add Product
              </button>
              <button
                type="button"
                onClick={() => navigate('/invoices')}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <ListChecks className="w-3.5 h-3.5 text-slate-500" />
                All Invoices
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid gap-5 xl:grid-cols-3">
        {/* Left (xl:col-span-2): Recent Invoices */}
        <div className="xl:col-span-2 bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent Invoices</h2>
              <p className="text-xs text-slate-500">Latest billing activity</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/invoices')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1D24] hover:underline"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-100">
                <tr>
                  <th className="px-5 py-3 font-semibold">Invoice No.</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Shop</th>
                  <th className="px-4 py-3 font-semibold">Principal</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {recentInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                      No invoices yet for {activeCompany?.name || 'this company'}. Click{' '}
                      <button
                        type="button"
                        onClick={() => navigate('/invoices/new')}
                        className="text-[#8B1D24] font-semibold hover:underline"
                      >
                        New Invoice
                      </button>{' '}
                      to create your first bill.
                    </td>
                  </tr>
                ) : (
                  recentInvoices.map((inv) => {
                    const badgeCls = STATUS_BADGE_MAP[inv.status] || STATUS_BADGE_MAP.UNPAID;
                    const label =
                      inv.status === 'PAID'
                        ? 'Paid'
                        : inv.status === 'OVERDUE'
                        ? 'Overdue'
                        : inv.status === 'PARTIAL'
                        ? 'Partial'
                        : 'Pending';
                    return (
                      <tr key={inv._id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3 font-semibold text-slate-900">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                        <td className="px-4 py-3 font-medium text-slate-800">{inv.shopName}</td>
                        <td className="px-4 py-3 text-slate-600">{inv.principalName || '—'}</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {formatINR(inv.grandTotal)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}`}
                          >
                            {label}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => openInvoicePreview(inv._id)}
                            title="View Invoice"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openInvoicePreview(inv._id)}
                            title="Print Invoice"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#8B1D24] hover:bg-rose-50"
                          >
                            <Printer className="w-3.5 h-3.5" />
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

        {/* Right (xl:col-span-1): Top Shops */}
        <div className="xl:col-span-1 bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Top Shops</h2>
              <p className="text-xs text-slate-500">By sales value in this period</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/shops')}
              className="text-xs font-semibold text-[#8B1D24] hover:underline"
            >
              All Shops
            </button>
          </div>

          {topShops.length === 0 ? (
            <div className="py-10 text-center rounded-xl bg-slate-50 border border-slate-100">
              <Store className="w-6 h-6 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500">No shop sales recorded in this period.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {topShops.map((shop, idx) => {
                const initial = shop.shopName?.trim()?.charAt(0)?.toUpperCase() || 'S';
                return (
                  <div
                    key={shop.shopId}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-xs font-bold text-slate-400 tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <div className="w-9 h-9 rounded-full bg-[#8B1D24]/10 text-[#8B1D24] flex items-center justify-center text-xs font-bold shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {shop.shopName}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {shop.invoiceCount} {shop.invoiceCount === 1 ? 'invoice' : 'invoices'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-900 tabular-nums shrink-0">
                      {formatINR(shop.salesValue)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Print / View Invoice Modal */}
      <Modal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={`Invoice ${selectedInvoice?.invoiceNumber || ''}`}
        subtitle="Preview or print A4 Tax Invoice / 80mm Thermal Slip"
        maxWidth="max-w-4xl"
      >
        <InvoicePrintView invoice={selectedInvoice} company={activeCompany} />
      </Modal>
    </div>
  );
}
