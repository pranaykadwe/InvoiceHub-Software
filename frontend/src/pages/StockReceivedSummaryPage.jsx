import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  CalendarDays,
  ChevronDown,
  Search,
  Package,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { toInputDate } from '../utils/formatters';

const formatMoney = (val) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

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

const getDefaultMonthRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: toInputDate(start),
    end: toInputDate(now),
  };
};

const getPresetRange = (preset) => {
  const now = new Date();
  const todayStr = toInputDate(now);
  if (preset === 'today') {
    return { start: todayStr, end: todayStr };
  }
  if (preset === 'week') {
    const start = new Date(now);
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
    return { start: toInputDate(start), end: todayStr };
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
  return { start: '', end: '' };
};

export default function StockReceivedSummaryPage() {
  const { activeCompany } = useAuth();
  const initialRange = useMemo(() => getDefaultMonthRange(), []);

  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [dateOpen, setDateOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(initialRange.start);
  const [draftEnd, setDraftEnd] = useState(initialRange.end);

  const [principalId, setPrincipalId] = useState('');
  const [productId, setProductId] = useState('');
  const [productOpen, setProductOpen] = useState(false);
  const [productQuery, setProductQuery] = useState('');

  const [principals, setPrincipals] = useState([]);
  const [products, setProducts] = useState([]);
  const [productSummary, setProductSummary] = useState([]);
  const [totals, setTotals] = useState({
    totalPaidPieces: 0,
    totalFreePieces: 0,
    subtotal: 0,
    totalTax: 0,
    totalPurchaseValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');

  const datePopoverRef = useRef(null);
  const productPopoverRef = useRef(null);

  useEffect(() => {
    setPrincipalId('');
    setProductId('');
  }, [activeCompany?._id]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (datePopoverRef.current && !datePopoverRef.current.contains(e.target)) {
        setDateOpen(false);
      }
      if (productPopoverRef.current && !productPopoverRef.current.contains(e.target)) {
        setProductOpen(false);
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
      const baseParams = activeCompany?._id ? { _company: activeCompany._id } : {};
      const summaryParams = {
        ...baseParams,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        principalId: principalId || undefined,
        productId: productId || undefined,
      };

      const [sumRes, prinRes, prodRes] = await Promise.all([
        requestWithRetry(() => api.get('/stock-inward/summary', { params: summaryParams })),
        requestWithRetry(() => api.get('/principals', { params: baseParams })),
        requestWithRetry(() => api.get('/products', { params: baseParams })),
      ]);

      setProductSummary(sumRes?.data?.productSummary || []);
      if (sumRes?.data?.totals) {
        setTotals(sumRes.data.totals);
      }

      const prinData = prinRes?.data;
      const prodData = prodRes?.data;
      const rawPrins = Array.isArray(prinData)
        ? prinData
        : prinData?.principals || prinData?.items || [];
      const rawProds = Array.isArray(prodData)
        ? prodData
        : prodData?.products || prodData?.items || [];

      setPrincipals(rawPrins.filter((p) => p.isActive !== false));
      setProducts(rawProds.filter((p) => p.isActive !== false));
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load received summary.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id, startDate, endDate, principalId, productId, requestWithRetry]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const dateDisplayText = useMemo(() => {
    if (startDate && endDate) {
      return `${formatDisplayDate(startDate)} - ${formatDisplayDate(endDate)}`;
    }
    if (startDate) return `From ${formatDisplayDate(startDate)}`;
    if (endDate) return `Until ${formatDisplayDate(endDate)}`;
    return 'All dates';
  }, [startDate, endDate]);

  const filteredProductOptions = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const code = String(p.sku || '').toLowerCase();
      const name = String(p.name || '').toLowerCase();
      return code.includes(q) || name.includes(q);
    });
  }, [products, productQuery]);

  const selectedProductObj = useMemo(
    () => products.find((p) => p._id === productId) || null,
    [products, productId]
  );

  const applyPreset = (preset) => {
    const res = getPresetRange(preset);
    setStartDate(res.start);
    setEndDate(res.end);
    setDraftStart(res.start);
    setDraftEnd(res.end);
    setDateOpen(false);
  };

  const applyCustomRange = () => {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    setDateOpen(false);
  };

  const totalPaid =
    totals.totalPaidPieces !== undefined
      ? Number(totals.totalPaidPieces)
      : productSummary.reduce((acc, r) => acc + Number(r.paidPieces ?? r.totalUnitsAdded ?? 0), 0);
  const totalFree =
    totals.totalFreePieces !== undefined
      ? Number(totals.totalFreePieces)
      : productSummary.reduce((acc, r) => acc + Number(r.freePieces || 0), 0);

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/stock-inward" className="hover:text-slate-800">
          Stock Inward
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">Received Summary</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
          Received Summary
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          How much of each product came in over the period.
        </p>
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

      {/* 3-Column Filter Card */}
      <div className="card mb-5 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          {/* Date Range */}
          <div className="relative" ref={datePopoverRef}>
            <label className="mb-1 block text-xs font-medium text-slate-600">Date Range</label>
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
                <span className={`truncate ${startDate || endDate ? 'text-slate-900' : 'text-slate-400'}`}>
                  {dateDisplayText}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {dateOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl">
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {[
                    { key: 'thisMonth', label: 'This Month' },
                    { key: 'lastMonth', label: 'Last Month' },
                    { key: 'today', label: 'Today' },
                    { key: 'week', label: 'This Week' },
                    { key: 'all', label: 'All Dates' },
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

          {/* Principal */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Principal</label>
            <div className="relative">
              <select
                value={principalId}
                onChange={(e) => setPrincipalId(e.target.value)}
                aria-label="Filter by Principal"
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
              >
                <option value="">All principals</option>
                {principals.map((pr) => (
                  <option key={pr._id} value={pr._id}>
                    {pr.name}
                    {pr.code ? ` (${pr.code})` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          {/* Product Searchable Filter */}
          <div className="relative" ref={productPopoverRef}>
            <label className="mb-1 block text-xs font-medium text-slate-600">Product</label>
            <button
              type="button"
              onClick={() => setProductOpen((o) => !o)}
              className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            >
              <span
                className={`truncate ${selectedProductObj ? 'text-slate-900' : 'text-slate-400'}`}
              >
                {selectedProductObj
                  ? `${selectedProductObj.sku ? `${selectedProductObj.sku} · ` : ''}${selectedProductObj.name}`
                  : 'All products'}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {productOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Search code or product…"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#8B1D24] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto py-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProductId('');
                      setProductOpen(false);
                      setProductQuery('');
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs ${
                      !productId
                        ? 'bg-red-50 font-semibold text-[#8B1D24]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>All products</span>
                  </button>
                  {filteredProductOptions.map((prod) => (
                    <button
                      key={prod._id}
                      type="button"
                      onClick={() => {
                        setProductId(prod._id);
                        setProductOpen(false);
                        setProductQuery('');
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs ${
                        productId === prod._id
                          ? 'bg-red-50 font-semibold text-[#8B1D24]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{prod.name}</span>
                      {prod.sku && (
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          {prod.sku}
                        </span>
                      )}
                    </button>
                  ))}
                  {filteredProductOptions.length === 0 && (
                    <p className="px-2.5 py-3 text-center text-xs text-slate-400">
                      No matching products
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Received Summary Data Table Card */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80">
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 sm:px-5">Code</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600">Product</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  Cas/Pcs
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Pieces</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Free</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  Entries
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Amount</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">GST</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 sm:px-5">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">
                    Loading received summary…
                  </td>
                </tr>
              ) : productSummary.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center">
                    <Package className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-700">
                      No stock received in this period
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try expanding the date range or clearing the principal/product filters.
                    </p>
                  </td>
                </tr>
              ) : (
                productSummary.map((row) => {
                  const upc = Math.max(1, Number(row.unitsPerCase || 1));
                  const totalUnits = Number(row.totalUnitsAdded || 0);
                  const cases =
                    row.cases !== undefined ? row.cases : Math.floor(totalUnits / upc);
                  const loosePieces =
                    row.loosePieces !== undefined ? row.loosePieces : totalUnits % upc;
                  const paidPcs = Number(row.paidPieces ?? totalUnits);
                  const freePcs = Number(row.freePieces || 0);

                  return (
                    <tr key={row.productId} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-500 sm:px-5">
                        {row.sku || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{row.productName}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {cases}-{loosePieces}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {paidPcs.toLocaleString('en-IN')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {freePcs > 0 ? freePcs.toLocaleString('en-IN') : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {row.entryCount ?? 0}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {formatMoney(row.subtotal)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {formatMoney(row.taxAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-900 sm:px-5">
                        {formatMoney(row.totalPurchaseValue)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {!loading && productSummary.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-900">
                  <td colSpan={3} className="px-4 py-3 text-sm sm:px-5">
                    Total
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {totalPaid.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {totalFree.toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3" />
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatMoney(totals.subtotal)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatMoney(totals.totalTax)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums sm:px-5">
                    {formatMoney(totals.totalPurchaseValue)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
