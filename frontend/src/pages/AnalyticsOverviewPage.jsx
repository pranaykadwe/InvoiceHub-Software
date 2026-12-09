import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  CalendarDays,
  Download,
  FileText,
  IndianRupee,
  Users,
  Box,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, toInputDate } from '../utils/formatters';

const formatMoney = (val) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatCurrencyFull = (val) =>
  `₹ ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatAxisINR = (val) => {
  const n = Number(val || 0);
  if (n === 0) return '₹ 0';
  if (n >= 10000000) return `₹ ${(n / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (n >= 100000) return `₹ ${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (n >= 1000) return `₹ ${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return `₹ ${n}`;
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getDefaultFiscalRange = () => {
  const now = new Date();
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    start: `${fyStartYear}-04-01`,
    end: toInputDate(now),
  };
};

const getPresetRange = (preset) => {
  const now = new Date();
  const todayStr = toInputDate(now);
  if (preset === 'fy') {
    return getDefaultFiscalRange();
  }
  if (preset === 'thisMonth') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toInputDate(start), end: todayStr };
  }
  if (preset === 'lastMonth') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start: toInputDate(start), end: toInputDate(end) };
  }
  if (preset === 'last30') {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    return { start: toInputDate(start), end: todayStr };
  }
  return getDefaultFiscalRange();
};

export default function AnalyticsOverviewPage() {
  const { activeCompany } = useAuth();
  const initialRange = useMemo(() => getDefaultFiscalRange(), []);

  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [dateOpen, setDateOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(initialRange.start);
  const [draftEnd, setDraftEnd] = useState(initialRange.end);

  const [groupBy, setGroupBy] = useState('monthly');
  const [chartMetric, setChartMetric] = useState('value'); // 'value' | 'count'

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');

  const datePopoverRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (datePopoverRef.current && !datePopoverRef.current.contains(e.target)) {
        setDateOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const requestWithRetry = useCallback(async (fn, retries = 8, delayMs = 1000) => {
    for (let attempt = 0; attempt < retries; attempt += 1) {
      try {
        return await fn();
      } catch (err) {
        const status = err?.response?.status;
        const isTransient = !err?.response || status >= 500;
        if (!isTransient || attempt === retries - 1) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    return null;
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const params = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        groupBy,
      };
      if (activeCompany?._id) params._company = activeCompany._id;
      const res = await requestWithRetry(() => api.get('/reports/overview', { params }));
      setData(res.data);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load analytics overview.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id, startDate, endDate, groupBy, requestWithRetry]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const kpis = data?.kpis || {
    totalInvoices: 0,
    totalInvoicesSubtext: '',
    salesValue: 0,
    salesValueSubtext: '',
    activeShops: 0,
    activeShopsSubtext: '',
    totalProducts: 0,
    totalProductsSubtext: '',
  };
  const salesChart = data?.salesChart || [];
  const statusDistribution = data?.statusDistribution || [];
  const allPeriodInvoicesCount = data?.allPeriodInvoicesCount ?? 0;
  const topShops = data?.topShops || [];
  const topProducts = data?.topProducts || [];
  const principalsBreakdown = data?.principalsBreakdown || [];

  const nonZeroPieData = useMemo(() => {
    const active = statusDistribution.filter((s) => s.count > 0);
    return active.length > 0
      ? active
      : [{ status: 'None', count: 1, percentage: 0, color: '#e2e8f0' }];
  }, [statusDistribution]);

  const dateDisplayText = useMemo(() => {
    if (startDate && endDate) {
      return `${formatDisplayDate(startDate)} - ${formatDisplayDate(endDate)}`;
    }
    if (startDate) return `From ${formatDisplayDate(startDate)}`;
    if (endDate) return `Until ${formatDisplayDate(endDate)}`;
    return 'All dates';
  }, [startDate, endDate]);

  const applyPreset = (preset) => {
    const r = getPresetRange(preset);
    setStartDate(r.start);
    setEndDate(r.end);
    setDraftStart(r.start);
    setDraftEnd(r.end);
    setDateOpen(false);
  };

  const applyCustomRange = () => {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    setDateOpen(false);
  };

  const handleDownloadReport = () => {
    const rows = [
      ['Period', `${startDate || 'All'} to ${endDate || 'All'}`],
      ['Total Invoices', kpis.totalInvoices],
      ['Sales Value (INR)', kpis.salesValue],
      ['Active Shops', kpis.activeShops],
      ['Total Products', kpis.totalProducts],
      [],
      ['Top Shops', 'Invoices', 'Amount (INR)'],
      ...topShops.map((s) => [s.shopName, s.invoiceCount, s.amount]),
      [],
      ['Top Products', 'Qty', 'Value (INR)'],
      ...topProducts.map((p) => [p.productName, p.qty, p.value]),
      [],
      ['Principal', 'Share (%)', 'Sales (INR)'],
      ...principalsBreakdown.map((pr) => [pr.name, `${pr.share}%`, pr.sales]),
    ];

    downloadCSV(
      `InvoiceHub-Analytics-${startDate || 'all'}-${endDate || 'all'}.csv`,
      ['Section / Name', 'Metric 1', 'Metric 2'],
      rows
    );
  };

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-slate-800">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <Link to="/reports" className="hover:text-slate-800">
          Analytics
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">Overview</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sales, shops, products and principals over a period.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Picker */}
          <div className="relative w-full sm:w-[290px]" ref={datePopoverRef}>
            <button
              type="button"
              onClick={() => {
                setDraftStart(startDate);
                setDraftEnd(endDate);
                setDateOpen((o) => !o);
              }}
              className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            >
              <span className="flex min-w-0 items-center gap-2">
                <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate text-slate-800">{dateDisplayText}</span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {dateOpen && (
              <div className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl">
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {[
                    { key: 'fy', label: 'This Fiscal Year' },
                    { key: 'thisMonth', label: 'This Month' },
                    { key: 'lastMonth', label: 'Last Month' },
                    { key: 'last30', label: 'Last 30 Days' },
                  ].map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => applyPreset(p.key)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#8B1D24]/40 hover:bg-red-50 hover:text-[#8B1D24]"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Custom Range
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">From</label>
                      <input
                        type="date"
                        value={draftStart}
                        onChange={(e) => setDraftStart(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-200 px-2 text-xs text-slate-800 focus:border-[#8B1D24] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">To</label>
                      <input
                        type="date"
                        value={draftEnd}
                        onChange={(e) => setDraftEnd(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-200 px-2 text-xs text-slate-800 focus:border-[#8B1D24] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDateOpen(false)}
                      className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={applyCustomRange}
                      className="h-8 rounded-lg bg-[#8B1D24] px-3 text-xs font-medium text-white hover:bg-[#74161c]"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Download Report */}
          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={loading || !data}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#74161c] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            Download Report
          </button>
        </div>
      </div>

      {/* Mobile Sub-Nav */}
      <div className="mb-5 flex gap-1 lg:hidden">
        <NavLink
          to="/reports"
          className={({ isActive }) =>
            `rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              isActive || window.location.pathname.startsWith('/analytics/overview')
                ? 'bg-[#8B1D24] text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`
          }
        >
          Overview
        </NavLink>
        <NavLink
          to="/reports/tax"
          className={({ isActive }) =>
            `rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              isActive
                ? 'bg-[#8B1D24] text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            }`
          }
        >
          GST Summary
        </NavLink>
      </div>

      {errorBanner && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="mb-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <FileText className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Invoices</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : kpis.totalInvoices.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {kpis.totalInvoicesSubtext || 'Non-cancelled in period'}
            </p>
          </div>
        </div>

        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 sm:h-12 sm:w-12">
            <IndianRupee className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Sales Value</p>
            <p className="mt-0.5 truncate text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : formatCurrencyFull(kpis.salesValue)}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {kpis.salesValueSubtext || 'Gross billed value'}
            </p>
          </div>
        </div>

        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 sm:h-12 sm:w-12">
            <Users className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Active Shops</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : kpis.activeShops.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {kpis.activeShopsSubtext || 'Billed in period'}
            </p>
          </div>
        </div>

        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 sm:h-12 sm:w-12">
            <Box className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Products</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : kpis.totalProducts.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {kpis.totalProductsSubtext || 'Active catalog'}
            </p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        {/* Sales Overview Bar Chart */}
        <div className="card p-4 sm:p-5 xl:col-span-2">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Sales Overview</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Invoice value and count for the selected period.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <select
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value)}
                  aria-label="Group by"
                  className="h-9 w-32 appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-xs font-medium text-slate-700 focus:border-[#8B1D24] focus:outline-none"
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                  <option value="daily">Daily</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setChartMetric('value')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    chartMetric === 'value'
                      ? 'bg-[#8B1D24] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Invoice Value (₹)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('count')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    chartMetric === 'count'
                      ? 'bg-[#8B1D24] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Invoice Count
                </button>
              </div>
            </div>
          </div>

          <div className="h-[300px] w-full">
            {salesChart.length === 0 && !loading ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No invoice data for the selected period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={salesChart} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke="#eef0f3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => (chartMetric === 'value' ? formatAxisINR(v) : v)}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    formatter={(val) =>
                      chartMetric === 'value'
                        ? [formatCurrencyFull(val), 'Sales Value']
                        : [val, 'Invoices']
                    }
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey={chartMetric === 'value' ? 'value' : 'count'}
                    fill="#8B1D24"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Invoice Status Distribution Donut Card */}
        <div className="card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Invoice Status Distribution
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">Breakdown of invoices by status.</p>
          </div>

          <div className="my-auto flex flex-col items-center gap-5 py-4 sm:flex-row xl:flex-col 2xl:flex-row">
            <div className="relative flex h-[170px] w-[170px] shrink-0 items-center justify-center">
              <PieChart width={170} height={170}>
                <Pie
                  data={nonZeroPieData}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={80}
                  paddingAngle={allPeriodInvoicesCount > 0 ? 2 : 0}
                  stroke="none"
                >
                  {nonZeroPieData.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tabular-nums text-slate-900">
                  {allPeriodInvoicesCount}
                </span>
                <span className="text-[11px] font-medium text-slate-500">Total Invoices</span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-2.5">
              {statusDistribution.map((item) => (
                <div
                  key={item.status}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-slate-700">{item.status}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold tabular-nums text-slate-900">
                      {item.count}
                    </span>
                    <span className="w-12 text-right tabular-nums text-slate-400">
                      {item.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 3 Ranking Cards */}
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {/* Card 1: Top Shops */}
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-semibold text-slate-900">Top Shops</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Shops with the highest sales value.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 font-semibold text-slate-600">
                  <th className="w-8 px-4 py-2.5">#</th>
                  <th className="px-3 py-2.5">Shop</th>
                  <th className="px-3 py-2.5 text-right">Inv.</th>
                  <th className="px-4 py-2.5 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topShops.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No shop sales in period
                    </td>
                  </tr>
                ) : (
                  topShops.map((shop, idx) => (
                    <tr key={shop.shopId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 tabular-nums text-slate-400">{idx + 1}</td>
                      <td className="max-w-[150px] truncate px-3 py-2.5 font-medium text-slate-800">
                        {shop.shopName}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                        {shop.invoiceCount}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(shop.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Card 2: Top Products */}
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-semibold text-slate-900">Top Products</h2>
            <p className="mt-0.5 text-xs text-slate-500">Highest value in this period.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 font-semibold text-slate-600">
                  <th className="w-8 px-4 py-2.5">#</th>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Value (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No product sales in period
                    </td>
                  </tr>
                ) : (
                  topProducts.map((prod, idx) => (
                    <tr key={prod.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 tabular-nums text-slate-400">{idx + 1}</td>
                      <td className="max-w-[150px] truncate px-3 py-2.5 font-medium text-slate-800">
                        {prod.productName}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                        {prod.qty.toLocaleString('en-IN')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(prod.value)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Card 3: Principals */}
        <div className="card overflow-hidden lg:col-span-2 xl:col-span-1">
          <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-semibold text-slate-900">Principals</h2>
            <p className="mt-0.5 text-xs text-slate-500">Sales value per principal.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Principal</th>
                  <th className="px-3 py-2.5 text-right">Share</th>
                  <th className="px-4 py-2.5 text-right">Sales (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {principalsBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                      No principal sales in period
                    </td>
                  </tr>
                ) : (
                  principalsBreakdown.map((pr) => (
                    <tr key={pr.principalId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {pr.name}
                        {pr.code && (
                          <span className="ml-1 font-normal text-slate-400">({pr.code})</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                        {Number(pr.share || 0).toFixed(1)}%
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(pr.sales)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
