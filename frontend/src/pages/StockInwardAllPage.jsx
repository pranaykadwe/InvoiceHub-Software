import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  Package,
  AlertTriangle,
  CheckCircle2,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';

const formatMoney = (val) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatEntryDate = (dateValue) => {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getPresetRange = (preset) => {
  const now = new Date();
  const todayStr = toInputDate(now);
  if (preset === 'today') {
    return { start: todayStr, end: todayStr, label: 'Today' };
  }
  if (preset === 'week') {
    const start = new Date(now);
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
    return { start: toInputDate(start), end: todayStr, label: 'This Week' };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toInputDate(start), end: todayStr, label: 'This Month' };
  }
  return { start: '', end: '', label: '' };
};

export default function StockInwardAllPage() {
  const { activeCompany, user } = useAuth();
  const canReverseInward = ['admin', 'manager', 'staff'].includes(user?.role);

  const [entries, setEntries] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');

  const [principalId, setPrincipalId] = useState('');
  const [productId, setProductId] = useState('');
  const [productOpen, setProductOpen] = useState(false);
  const [productQuery, setProductQuery] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Pagination
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  // Detail modal
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [modalError, setModalError] = useState('');

  const datePopoverRef = useRef(null);
  const productPopoverRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 220);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPrincipalId('');
    setProductId('');
    setCurrentPage(1);
  }, [activeCompany?._id]);

  useEffect(() => {
    setCurrentPage(1);
  }, [startDate, endDate, principalId, productId, debouncedSearch, pageSize]);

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

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const baseParams = activeCompany?._id ? { _company: activeCompany._id } : {};
      const inwardParams = {
        ...baseParams,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        principalId: principalId || undefined,
        productId: productId || undefined,
        search: debouncedSearch.trim() || undefined,
      };

      const [entRes, prinRes, prodRes] = await Promise.all([
        requestWithRetry(() => api.get('/stock-inward', { params: inwardParams })),
        requestWithRetry(() => api.get('/principals', { params: baseParams })),
        requestWithRetry(() => api.get('/products', { params: baseParams })),
      ]);

      const rawEntries = entRes?.data?.entries || [];
      const prinData = prinRes?.data;
      const prodData = prodRes?.data;

      const rawPrins = Array.isArray(prinData)
        ? prinData
        : prinData?.principals || prinData?.items || [];
      const rawProds = Array.isArray(prodData)
        ? prodData
        : prodData?.products || prodData?.items || [];

      setEntries(rawEntries);
      setPrincipals(rawPrins.filter((p) => p.isActive !== false));
      setProducts(rawProds.filter((p) => p.isActive !== false));
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load stock inward entries.');
    } finally {
      setLoading(false);
    }
  }, [
    activeCompany?._id,
    startDate,
    endDate,
    principalId,
    productId,
    debouncedSearch,
    requestWithRetry,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  const summaryTotals = useMemo(() => {
    let amount = 0;
    let billTotal = 0;
    for (const e of entries) {
      if (e.reversedAt) continue;
      amount += Number(e.subtotal || 0);
      billTotal += Number(e.totalAmount || 0);
    }
    return { amount, billTotal };
  }, [entries]);

  const totalCount = entries.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedEntries = entries.slice(startIdx, startIdx + pageSize);

  const pageNumbers = useMemo(() => {
    const pages = [];
    for (let i = 1; i <= totalPages; i += 1) {
      if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }
    return pages;
  }, [totalPages, safePage]);

  const applyPresetDate = (preset) => {
    const res = getPresetRange(preset);
    setStartDate(res.start);
    setEndDate(res.end);
    setDraftStart(res.start);
    setDraftEnd(res.end);
    setDateLabel(res.label);
    setDateOpen(false);
  };

  const applyCustomDate = () => {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    if (draftStart && draftEnd) {
      setDateLabel(`${formatEntryDate(draftStart)} – ${formatEntryDate(draftEnd)}`);
    } else if (draftStart) {
      setDateLabel(`From ${formatEntryDate(draftStart)}`);
    } else if (draftEnd) {
      setDateLabel(`Until ${formatEntryDate(draftEnd)}`);
    } else {
      setDateLabel('');
    }
    setDateOpen(false);
  };

  const handleOpenDetail = (entry) => {
    setSelectedEntry(entry);
    setConfirmDelete(false);
    setModalError('');
  };

  const handleDeleteEntry = async () => {
    if (!selectedEntry) return;
    setDeleting(true);
    setModalError('');
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      await api.delete(`/stock-inward/${selectedEntry._id}`, { params });
      const deletedLabel =
        selectedEntry.supplierInvoiceNumber || selectedEntry.inwardNumber || 'entry';
      setSelectedEntry(null);
      setConfirmDelete(false);
      setSuccessBanner(`Reversed stock inward ${deletedLabel}; history retained.`);
      setTimeout(() => setSuccessBanner(''), 3500);
      await loadData();
    } catch (err) {
      setModalError(err?.response?.data?.message || 'Failed to reverse stock inward entry.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <span className="font-medium text-slate-700">Stock Inward</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Stock Inward
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Goods received from principals. A separate register — it never changes billing.
          </p>
        </div>
        <Link
          to="/stock-inward/new"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#74161c]"
        >
          <Plus className="h-4 w-4" />
          New Entry
        </Link>
      </div>

      {successBanner && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successBanner}</span>
        </div>
      )}

      {errorBanner && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4-Column Filter Card */}
      <div className="card mb-5 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                <span className={`truncate ${dateLabel ? 'text-slate-900' : 'text-slate-400'}`}>
                  {dateLabel || 'All dates'}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {dateOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl">
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {[
                    { key: 'today', label: 'Today' },
                    { key: 'week', label: 'This Week' },
                    { key: 'month', label: 'This Month' },
                  ].map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => applyPresetDate(p.key)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#8B1D24]/40 hover:bg-red-50 hover:text-[#8B1D24]"
                    >
                      {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => applyPresetDate('clear')}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50"
                  >
                    Clear
                  </button>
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
                      onClick={applyCustomDate}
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

          {/* Search */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Supplier invoice no. or note"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stock Inward Data Table Card */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80">
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 sm:px-5">Date</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600">Principal</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600">Supplier Inv.</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Lines</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Pieces</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Free</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Amount</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                  Bill Total
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 sm:px-5">
                  Entered by
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">
                    Loading stock inward entries…
                  </td>
                </tr>
              ) : paginatedEntries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center">
                    <Package className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-700">
                      No stock inward entries found
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try clearing your filters or record a new inward entry.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedEntries.map((entry) => {
                  const prinName =
                    entry.principalId?.name || entry.supplierName || activeCompany?.name || '—';
                  const prinCode = entry.principalId?.code;
                  const linesCount = entry.totalItems ?? entry.items?.length ?? 0;
                  const piecesCount = Number(entry.totalUnits || 0);
                  const freeCount =
                    entry.totalFreePieces !== undefined
                      ? Number(entry.totalFreePieces)
                      : (entry.items || []).reduce(
                          (acc, it) => acc + Number(it.freePieces || 0),
                          0
                        );
                  const enteredBy =
                    entry.createdBy?.name ||
                    entry.createdBy?.fullName ||
                    entry.enteredByName ||
                    'Admin';

                  return (
                    <tr
                      key={entry._id}
                      onClick={() => handleOpenDetail(entry)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 sm:px-5">
                        {formatEntryDate(entry.inwardDate || entry.createdAt)} {entry.reversedAt && <span className="text-red-700"> · Reversed</span>}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        {prinName}
                        {prinCode && (
                          <span className="ml-1 text-xs font-normal text-slate-400">
                            ({prinCode})
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                        {entry.supplierInvoiceNumber || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {linesCount}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {piecesCount.toLocaleString('en-IN')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {freeCount > 0 ? freeCount.toLocaleString('en-IN') : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {formatMoney(entry.subtotal)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-700">
                        {formatMoney(entry.totalAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-500 sm:px-5">
                        {enteredBy}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {!loading && entries.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-900">
                  <td colSpan={6} className="px-4 py-3 text-sm sm:px-5">
                    Total ({entries.length} {entries.length === 1 ? 'entry' : 'entries'})
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatMoney(summaryTotals.amount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatMoney(summaryTotals.billTotal)}
                  </td>
                  <td className="px-4 py-3 sm:px-5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <span>Show</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-[#8B1D24] focus:outline-none"
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <span>entries</span>
            </div>
            <span className="text-slate-500">
              {totalCount === 0
                ? 'Showing 0 entries'
                : `Showing ${startIdx + 1} to ${Math.min(
                    startIdx + pageSize,
                    totalCount
                  )} of ${totalCount} entries`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pageNumbers.map((num, i) =>
              num === '...' ? (
                <span key={`ellipsis-${i}`} className="px-1.5 text-xs text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={num}
                  type="button"
                  onClick={() => setCurrentPage(num)}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors ${
                    safePage === num
                      ? 'bg-[#8B1D24] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {num}
                </button>
              )
            )}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Receipt Detail Modal */}
      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => {
          setSelectedEntry(null);
          setConfirmDelete(false);
          setModalError('');
        }}
        title={`Stock Inward · ${selectedEntry?.inwardNumber || ''}`}
        maxWidth="max-w-3xl"
      >
        {selectedEntry && (
          <div className="space-y-4">
            {/* Metadata Summary */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-400">Principal</p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {selectedEntry.principalId?.name || selectedEntry.supplierName || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Date Received</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {formatEntryDate(selectedEntry.inwardDate || selectedEntry.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Supplier Inv. No.</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {selectedEntry.supplierInvoiceNumber || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Entered By</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {selectedEntry.createdBy?.name ||
                    selectedEntry.createdBy?.fullName ||
                    selectedEntry.enteredByName ||
                    'Admin'}
                </p>
              </div>
            </div>

            {selectedEntry.remarks && (
              <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="font-medium text-slate-700">Note:</span> {selectedEntry.remarks}
              </div>
            )}

            {/* Line Items Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 font-semibold text-slate-600">
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-2.5 py-2.5 text-right">Cases</th>
                    <th className="px-2.5 py-2.5 text-right">Pcs</th>
                    <th className="px-2.5 py-2.5 text-right">Free</th>
                    <th className="px-2.5 py-2.5 text-right">Rate/pc</th>
                    <th className="px-2.5 py-2.5 text-right">GST %</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(selectedEntry.items || []).map((item, idx) => {
                    const billedPcs = Math.max(
                      0,
                      Number(item.totalUnits || 0) - Number(item.freePieces || 0)
                    );
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-slate-900">{item.productName}</span>
                          {item.sku && (
                            <span className="block font-mono text-[11px] text-slate-400">
                              {item.sku}
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-700">
                          {item.cases || 0}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-700">
                          {billedPcs}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-700">
                          {item.freePieces > 0 ? item.freePieces : '—'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-700">
                          {formatMoney(item.purchaseRate)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-600">
                          {item.gstRate ?? 0}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                          {formatMoney(item.lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals Breakdown */}
            <div className="flex justify-end">
              <div className="w-60 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Amount (before GST)</span>
                  <span className="tabular-nums">{formatMoney(selectedEntry.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST</span>
                  <span className="tabular-nums">{formatMoney(selectedEntry.totalTax)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-semibold text-slate-900">
                  <span>Bill Total</span>
                  <span className="tabular-nums">₹ {formatMoney(selectedEntry.totalAmount)}</span>
                </div>
              </div>
            </div>

            {modalError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{modalError}</p>
            )}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {!canReverseInward ? (
                <span className="text-xs text-slate-500">Your role cannot reverse stock inward.</span>
              ) : selectedEntry.reversedAt ? (
                <span className="text-xs font-medium text-red-700">Reversed — history retained</span>
              ) : !confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Reverse Entry
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-red-700">
                    Reverse stock? The record and history will be retained.
                  </span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteEntry}
                    className="h-8 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {deleting ? 'Reversing…' : 'Confirm Reversal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
