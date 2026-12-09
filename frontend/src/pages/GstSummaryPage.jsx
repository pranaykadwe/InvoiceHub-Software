import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  CalendarDays,
  Download,
  IndianRupee,
  Percent,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, toInputDate } from '../utils/formatters';

const formatCurrency = (val) =>
  `₹ ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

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
  if (preset === 'lastQuarter') {
    const currentQuarter = Math.floor(now.getMonth() / 3);
    const prevQStartMonth = currentQuarter * 3 - 3;
    const start = new Date(now.getFullYear(), prevQStartMonth, 1);
    const end = new Date(now.getFullYear(), prevQStartMonth + 3, 0);
    return { start: toInputDate(start), end: toInputDate(end) };
  }
  return getDefaultFiscalRange();
};

export default function GstSummaryPage() {
  const { activeCompany } = useAuth();
  const location = useLocation();
  const initialRange = useMemo(() => getDefaultFiscalRange(), []);

  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [dateOpen, setDateOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(initialRange.start);
  const [draftEnd, setDraftEnd] = useState(initialRange.end);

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

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const params = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      if (activeCompany?._id) params._company = activeCompany._id;
      const res = await requestWithRetry(() => api.get('/reports/gst', { params }));
      setData(res.data);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load GST summary.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, activeCompany?._id, requestWithRetry]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const summary = data?.summary || {
    taxableValue: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    totalTax: 0,
  };
  const issuedInvoicesCount = data?.issuedInvoicesCount ?? 0;
  const byRate = data?.byRate || [];
  const hsnSummary = data?.hsnSummary || [];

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
      ['GSTR-3B / Summary', `${startDate || 'All'} to ${endDate || 'All'}`, '', '', '', ''],
      ['Issued Invoices', issuedInvoicesCount, '', '', '', ''],
      ['Taxable Value', summary.taxableValue, 'CGST', summary.cgst, 'SGST', summary.sgst],
      ['IGST', summary.igst, 'Total Tax', summary.totalTax, '', ''],
      [],
      ['GST by Rate', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total Tax'],
      ...byRate.map((r) => [
        `${r.gstRate}%`,
        r.taxableValue,
        r.cgst,
        r.sgst,
        r.igst,
        r.totalTax,
      ]),
      [],
      ['HSN / SAC', 'GST Rate (%)', 'Quantity', 'Taxable Value', 'Tax', ''],
      ...hsnSummary.map((h) => [
        h.hsnCode || '—',
        `${h.gstRate}%`,
        h.quantity,
        h.taxableValue,
        h.tax,
        '',
      ]),
    ];

    const prefix = activeCompany?.invoicePrefix || 'InvoiceHub';
    downloadCSV(
      `${prefix}-GST-Summary-${startDate || 'all'}-${endDate || 'all'}.csv`,
      ['Column 1', 'Column 2', 'Column 3', 'Column 4', 'Column 5', 'Column 6'],
      rows
    );
  };

  const isTaxRoute =
    location.pathname.includes('/tax') || location.pathname.includes('/gst');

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
        <span className="font-medium text-slate-700">GST Summary</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            GST Summary
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            GST summary by rate and HSN/SAC — useful for GSTR-1 and GSTR-3B.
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
                    { key: 'lastQuarter', label: 'Last Quarter' },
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
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            !isTaxRoute
              ? 'bg-[#8B1D24] text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          Overview
        </NavLink>
        <NavLink
          to="/reports/tax"
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            isTaxRoute
              ? 'bg-[#8B1D24] text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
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
            onClick={loadSummary}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Tax KPI Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 sm:h-12 sm:w-12">
            <IndianRupee className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Taxable Value</p>
            <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : formatCurrency(summary.taxableValue)}
            </p>
          </div>
        </div>

        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <Percent className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">CGST</p>
            <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : formatCurrency(summary.cgst)}
            </p>
          </div>
        </div>

        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <Percent className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">SGST</p>
            <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : formatCurrency(summary.sgst)}
            </p>
          </div>
        </div>

        <div className="card flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 sm:h-12 sm:w-12">
            <Percent className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">IGST</p>
            <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">
              {loading ? '—' : formatCurrency(summary.igst)}
            </p>
          </div>
        </div>
      </div>

      {/* Table 1: GST by Rate */}
      <div className="card mb-5 overflow-hidden">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-slate-900">GST by Rate</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {issuedInvoicesCount} issued {issuedInvoicesCount === 1 ? 'invoice' : 'invoices'} ·
            total tax {formatCurrency(summary.totalTax)}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80">
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 sm:px-5">
                  GST Rate
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  Taxable
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  CGST
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  SGST
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  IGST
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 sm:px-5">
                  Total Tax
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading GST breakdown…
                  </td>
                </tr>
              ) : byRate.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                    No issued invoices in this period.
                  </td>
                </tr>
              ) : (
                byRate.map((row) => (
                  <tr key={row.gstRate} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800 sm:px-5">
                      {row.gstRate}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {formatCurrency(row.taxableValue)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {formatCurrency(row.cgst)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {formatCurrency(row.sgst)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {formatCurrency(row.igst)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 sm:px-5">
                      {formatCurrency(row.totalTax)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table 2: HSN / SAC Summary */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-slate-900">HSN / SAC Summary</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Item lines only; charges are included in the rate summary above.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80">
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 sm:px-5">
                  HSN / SAC
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  GST Rate
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  Quantity
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  Taxable Value
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 sm:px-5">
                  Tax
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading HSN summary…
                  </td>
                </tr>
              ) : hsnSummary.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">
                    No item lines in this period.
                  </td>
                </tr>
              ) : (
                hsnSummary.map((row, idx) => (
                  <tr key={`${row.hsnCode}-${row.gstRate}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-medium text-slate-800 sm:px-5">
                      {row.hsnCode || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {row.gstRate}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {Number(row.quantity || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {formatCurrency(row.taxableValue)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-900 sm:px-5">
                      {formatCurrency(row.tax)}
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
