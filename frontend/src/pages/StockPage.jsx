import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  Truck,
  Boxes,
  PackageX,
  IndianRupee,
  Search,
  SlidersHorizontal,
  X,
  ArrowUpRight,
  ArrowDownRight,
  History,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';

const formatCurrency = (val) =>
  `₹ ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatRelativeTime = (dateValue) => {
  if (!dateValue) return '';
  const ts = new Date(dateValue).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateShort = (dateValue) => {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const REASON_PRESETS = [
  'Count correction',
  'Opening stock',
  'Damage',
  'Expired / Leakage',
  'Sample / Promo',
];

export default function StockPage() {
  const { activeCompany, user } = useAuth();
  const canManageInventory = ['admin', 'manager', 'staff'].includes(user?.role);

  const [products, setProducts] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [summary, setSummary] = useState({
    totalSkus: 0,
    trackedCount: 0,
    outOfStockCount: 0,
    untrackedCount: 0,
    totalUnits: 0,
    totalSaleValue: 0,
    totalStockValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [principalId, setPrincipalId] = useState('');
  const [stockStatus, setStockStatus] = useState('all');

  // Adjust / Set stock modal
  const [adjustProduct, setAdjustProduct] = useState(null);
  const [adjustMode, setAdjustMode] = useState('SET');
  const [adjustCases, setAdjustCases] = useState('');
  const [adjustPcs, setAdjustPcs] = useState('');
  const [adjustReason, setAdjustReason] = useState('Count correction');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // Product stock ledger drawer
  const [ledgerProduct, setLedgerProduct] = useState(null);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 220);
    return () => clearTimeout(t);
  }, [search]);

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

  const loadStock = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const params = {
        status: stockStatus,
        filter: stockStatus,
      };
      if (activeCompany?._id) params._company = activeCompany._id;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (principalId) params.principalId = principalId;

      const res = await requestWithRetry(() => api.get('/stock', { params }));
      const rawList = Array.isArray(res.data)
        ? res.data
        : res.data?.items || res.data?.products || [];

      const normalizedList = rawList.map((item) => {
        const upc = Math.max(1, Number(item.unitsPerCase ?? item.pcsPerCase ?? 1));
        const qty = Math.max(0, Number(item.inStockPieces ?? item.stockQty ?? 0));
        const cases = item.cases !== undefined ? Number(item.cases) : Math.floor(qty / upc);
        const loose =
          item.loosePieces !== undefined
            ? Number(item.loosePieces)
            : item.looseUnits !== undefined
            ? Number(item.looseUnits)
            : qty % upc;
        const val = Number(item.saleValue ?? item.stockValue ?? qty * Number(item.rate || 0));
        const isTracked = item.isTracked !== undefined ? Boolean(item.isTracked) : qty > 0;
        return {
          ...item,
          unitsPerCase: upc,
          stockQty: qty,
          inStockPieces: qty,
          cases,
          looseUnits: loose,
          loosePieces: loose,
          saleValue: val,
          stockValue: val,
          isTracked,
        };
      });

      setProducts(normalizedList);

      if (Array.isArray(res.data?.principals)) {
        setPrincipals(res.data.principals);
      } else {
        const seen = new Map();
        for (const item of normalizedList) {
          if (item.principalId?._id && !seen.has(item.principalId._id)) {
            seen.set(item.principalId._id, item.principalId);
          }
        }
        if (seen.size > 0) setPrincipals(Array.from(seen.values()));
      }

      if (res.data?.summary) {
        const s = res.data.summary;
        setSummary({
          totalSkus: s.totalSkus ?? normalizedList.length,
          trackedCount: s.trackedCount ?? s.productsTracked ?? 0,
          outOfStockCount: s.outOfStockCount ?? s.outOfStock ?? 0,
          untrackedCount:
            s.untrackedCount ?? normalizedList.filter((p) => !p.isTracked).length,
          totalUnits:
            s.totalUnits ?? normalizedList.reduce((acc, p) => acc + p.stockQty, 0),
          totalSaleValue: s.totalSaleValue ?? s.totalValue ?? 0,
          totalStockValue: s.totalStockValue ?? s.totalValue ?? 0,
        });
      } else {
        const trackedCount = normalizedList.filter((p) => p.isTracked).length;
        const outOfStockCount = normalizedList.filter(
          (p) => p.isTracked && p.stockQty <= 0
        ).length;
        const totalSaleValue = normalizedList.reduce((acc, p) => acc + p.saleValue, 0);
        setSummary({
          totalSkus: normalizedList.length,
          trackedCount,
          outOfStockCount,
          untrackedCount: normalizedList.length - trackedCount,
          totalUnits: normalizedList.reduce((acc, p) => acc + p.stockQty, 0),
          totalSaleValue,
          totalStockValue: totalSaleValue,
        });
      }
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load stock inventory.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id, debouncedSearch, principalId, stockStatus, requestWithRetry]);

  useEffect(() => {
    setPrincipalId('');
  }, [activeCompany?._id]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const openLedgerDrawer = useCallback(
    async (product) => {
      setLedgerProduct(product);
      setLedgerEntries([]);
      setLedgerError('');
      setLedgerLoading(true);
      try {
        const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
        const res = await requestWithRetry(() =>
          api.get(`/stock/${product._id}/ledger`, { params })
        );
        if (res.data?.product) {
          setLedgerProduct((prev) => ({ ...prev, ...res.data.product }));
        }
        setLedgerEntries(res.data?.entries || []);
      } catch (err) {
        setLedgerError(err?.response?.data?.message || 'Failed to load product stock ledger.');
      } finally {
        setLedgerLoading(false);
      }
    },
    [activeCompany?._id, requestWithRetry]
  );

  const openAdjustModal = (product, e) => {
    if (e) e.stopPropagation();
    const upc = Math.max(1, Number(product.unitsPerCase || 1));
    const currentQty = Math.max(0, Number(product.stockQty || 0));
    setAdjustProduct(product);
    setAdjustMode('SET');
    if (product.isTracked) {
      setAdjustCases(String(Math.floor(currentQty / upc)));
      setAdjustPcs(String(currentQty % upc));
      setAdjustReason('Count correction');
    } else {
      setAdjustCases('0');
      setAdjustPcs('0');
      setAdjustReason('Opening stock');
    }
    setAdjustError('');
  };

  const closeAdjustModal = () => {
    setAdjustProduct(null);
    setAdjustError('');
  };

  const computePreviewQty = () => {
    if (!adjustProduct) return 0;
    const upc = Math.max(1, Number(adjustProduct.unitsPerCase || 1));
    const c = Math.max(0, Math.floor(Number(adjustCases || 0)));
    const p = Math.max(0, Math.floor(Number(adjustPcs || 0)));
    const delta = c * upc + p;
    const prev = Math.max(0, Number(adjustProduct.stockQty || 0));
    if (adjustMode === 'ADD') return prev + delta;
    if (adjustMode === 'SUBTRACT') return Math.max(0, prev - delta);
    return delta;
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustProduct) return;
    setAdjustSubmitting(true);
    setAdjustError('');
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      await api.post(
        '/stock/adjust',
        {
          productId: adjustProduct._id,
          mode: adjustMode,
          cases: Math.max(0, Math.floor(Number(adjustCases || 0))),
          looseUnits: Math.max(0, Math.floor(Number(adjustPcs || 0))),
          reason: adjustReason.trim() || 'Count correction',
        },
        { params }
      );
      const updatedName = adjustProduct.name;
      const wasLedgerOpen = ledgerProduct?._id === adjustProduct._id;
      const targetForLedger = adjustProduct;
      closeAdjustModal();
      setSuccessBanner(`Stock updated for ${updatedName}.`);
      setTimeout(() => setSuccessBanner(''), 3500);
      await loadStock();
      if (wasLedgerOpen) {
        openLedgerDrawer(targetForLedger);
      }
    } catch (err) {
      setAdjustError(err?.response?.data?.message || 'Failed to save stock adjustment.');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const toggleStatusFilter = (target) => {
    setStockStatus((prev) => (prev === target ? 'all' : target));
  };

  const adjustUpc = Math.max(1, Number(adjustProduct?.unitsPerCase || 1));
  const previewTotalQty = computePreviewQty();
  const previewCases = Math.floor(previewTotalQty / adjustUpc);
  const previewLoose = previewTotalQty % adjustUpc;

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-slate-800">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">Stock</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Stock
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Stock on hand, in cases–pieces. Bills take stock out, stock inward adds it; every change is in the product&apos;s ledger.
          </p>
        </div>
{canManageInventory && (
        <Link
          to="/stock-inward/new"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
        >
          <Truck className="h-4 w-4 text-slate-600" />
          Stock Inward
        </Link>
)}
      </div>

      {/* Banners */}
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
            onClick={loadStock}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3 KPI Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-3">
        <button
          type="button"
          onClick={() => toggleStatusFilter('tracked')}
          className={`rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex w-full items-center gap-3 p-4 text-left transition-all sm:gap-4 sm:p-5 ${
            stockStatus === 'tracked' ? 'ring-2 ring-[#8B1D24]/40' : 'hover:border-slate-300'
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <Boxes className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Products tracked</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {summary.trackedCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter('out')}
          className={`rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex w-full items-center gap-3 p-4 text-left transition-all sm:gap-4 sm:p-5 ${
            stockStatus === 'out' ? 'ring-2 ring-[#8B1D24]/40' : 'hover:border-slate-300'
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 sm:h-12 sm:w-12">
            <PackageX className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Out of stock</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {summary.outOfStockCount}
            </p>
          </div>
        </button>

        <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] col-span-2 flex w-full items-center gap-3 p-4 text-left xl:col-span-1 sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <IndianRupee className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Stock value (sale rate)</p>
            <p className="mt-0.5 truncate text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {formatCurrency(summary.totalSaleValue)}
            </p>
          </div>
        </div>
      </div>

      {/* Unified Filter Bar + Stock Data Table Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
        {/* 3-Column Filter Bar */}
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product name or code…"
              className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            />
          </div>

          <div className="relative">
            <select
              value={principalId}
              onChange={(e) => setPrincipalId(e.target.value)}
              aria-label="Filter by Principal"
              className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            >
              <option value="">All Principals</option>
              {principals.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value)}
              aria-label="Filter by Stock Status"
              className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            >
              <option value="all">All products</option>
              <option value="tracked">Tracked</option>
              <option value="out">Out of stock</option>
              <option value="untracked">Not tracked yet</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        {/* Stock Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80">
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 normal-case sm:px-5">
                  Code
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 normal-case">
                  Product
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 normal-case">
                  In stock
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 normal-case">
                  Value
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 normal-case">
                  Last change
                </th>
                <th className="w-28 px-4 py-3 text-right text-xs font-semibold text-slate-600 normal-case sm:px-5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    Loading stock inventory…
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <Boxes className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-700">
                      No products match your filters
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try clearing the search or status filter, or add products in Masters.
                    </p>
                  </td>
                </tr>
              ) : (
                products.map((prod) => {
                  const upc = Math.max(1, Number(prod.unitsPerCase || 1));
                  const principalName =
                    prod.principalId?.name || activeCompany?.name || 'General';
                  const hasStock = prod.isTracked && Number(prod.stockQty || 0) > 0;

                  return (
                    <tr
                      key={prod._id}
                      onClick={() => openLedgerDrawer(prod)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-700 sm:px-5">
                        {prod.sku || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-slate-900">{prod.name}</span>
                        <span className="block text-xs text-slate-500">
                          {principalName} · {upc}/case
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        {!prod.isTracked ? (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-500/15">
                            Not tracked
                          </span>
                        ) : hasStock ? (
                          <span className="font-semibold tabular-nums text-slate-900">
                            {prod.cases}-{prod.looseUnits}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/15">
                            Out of stock
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {hasStock ? formatCurrency(prod.saleValue) : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        {prod.lastChange ? (
                          <div>
                            <span className="text-sm text-slate-700">
                              {prod.lastChange.label}
                            </span>
                            <span className="block text-xs text-slate-400">
                              {formatRelativeTime(
                                prod.lastChange.date || prod.lastChange.createdAt
                              )}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="w-28 whitespace-nowrap px-4 py-3.5 text-right sm:px-5">
{canManageInventory && (
                        <button
                          type="button"
                          onClick={(e) => openAdjustModal(prod, e)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                          {prod.isTracked ? 'Adjust' : 'Set stock'}
                        </button>
)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust / Set Stock Modal */}
      <Modal
        open={Boolean(adjustProduct)}
        onClose={closeAdjustModal}
        title={adjustProduct?.isTracked ? 'Adjust Stock' : 'Set Initial Stock'}
      >
        {adjustProduct && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{adjustProduct.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Code: <span className="font-mono">{adjustProduct.sku || '—'}</span> ·{' '}
                    {adjustUpc} pcs/case
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    Current
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-slate-800">
                    {adjustProduct.isTracked
                      ? `${adjustProduct.cases}-${adjustProduct.looseUnits}`
                      : 'Not tracked'}
                  </p>
                </div>
              </div>
            </div>

            {adjustProduct.isTracked && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Adjustment Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'SET', label: 'Set exact' },
                    { key: 'ADD', label: 'Add (+)' },
                    { key: 'SUBTRACT', label: 'Remove (−)' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setAdjustMode(opt.key)}
                      className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                        adjustMode === opt.key
                          ? 'border-[#8B1D24] bg-[#8B1D24] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Cases</label>
                <input
                  type="number"
                  min="0"
                  value={adjustCases}
                  onChange={(e) => setAdjustCases(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Loose Pieces
                </label>
                <input
                  type="number"
                  min="0"
                  value={adjustPcs}
                  onChange={(e) => setAdjustPcs(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-500">Resulting stock on hand:</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {previewCases}-{previewLoose} ({previewTotalQty} pcs)
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reason</label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAdjustReason(preset)}
                    className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                      adjustReason === preset
                        ? 'bg-red-50 font-medium text-[#8B1D24] ring-1 ring-[#8B1D24]/30'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Reason for adjustment (e.g. Count correction)"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
              />
            </div>

            {adjustError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {adjustError}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={closeAdjustModal}
                className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjustSubmitting}
                className="h-10 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white hover:bg-[#74161c] disabled:opacity-60"
              >
                {adjustSubmitting
                  ? 'Saving…'
                  : adjustProduct.isTracked
                  ? 'Save Adjustment'
                  : 'Set Stock'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Product Stock Ledger Drawer */}
      {ledgerProduct && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setLedgerProduct(null)}
        >
          <div
            className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-[#8B1D24]">
                  <History className="h-3.5 w-3.5" />
                  <span>Product Stock Ledger</span>
                </div>
                <h2 className="mt-1 truncate text-lg font-bold text-slate-900">
                  {ledgerProduct.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Code:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {ledgerProduct.sku || '—'}
                  </span>{' '}
                  · {ledgerProduct.principalId?.name || activeCompany?.name || 'General'} ·{' '}
                  {Math.max(1, Number(ledgerProduct.unitsPerCase || 1))} pcs/case
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerProduct(null)}
                aria-label="Close ledger drawer"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
              <div className="flex items-center gap-6">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    On hand
                  </p>
                  <p className="text-base font-bold tabular-nums text-slate-900">
                    {ledgerProduct.isTracked
                      ? `${Math.floor(
                          Number(ledgerProduct.stockQty || 0) /
                            Math.max(1, Number(ledgerProduct.unitsPerCase || 1))
                        )}-${
                          Number(ledgerProduct.stockQty || 0) %
                          Math.max(1, Number(ledgerProduct.unitsPerCase || 1))
                        }`
                      : 'Not tracked'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Sale Value
                  </p>
                  <p className="text-base font-semibold tabular-nums text-slate-800">
                    {ledgerProduct.isTracked && Number(ledgerProduct.stockQty || 0) > 0
                      ? formatCurrency(
                          Number(ledgerProduct.stockQty || 0) * Number(ledgerProduct.rate || 0)
                        )
                      : '—'}
                  </p>
                </div>
              </div>
{canManageInventory && (
              <button
                type="button"
                onClick={(e) => openAdjustModal(ledgerProduct, e)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                {ledgerProduct.isTracked ? 'Adjust' : 'Set stock'}
              </button>
)}
            </div>

            {/* Ledger Entries */}
            <div className="flex-1 overflow-y-auto p-5">
              {ledgerLoading ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  Loading stock ledger…
                </p>
              ) : ledgerError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {ledgerError}
                </div>
              ) : ledgerEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <History className="mb-2.5 h-8 w-8 text-slate-300" />
                  <p className="text-sm font-medium text-slate-700">No stock movements yet</p>
                  <p className="mt-1 max-w-xs text-xs text-slate-500">
                    Bills, stock inward entries, and manual adjustments for this product will appear here chronologically.
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-3.5 py-2.5">Date</th>
                        <th className="px-3.5 py-2.5">Movement</th>
                        <th className="px-3.5 py-2.5 text-right">Change (pcs)</th>
                        <th className="px-3.5 py-2.5 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ledgerEntries.map((entry) => {
                        const upc = Math.max(1, Number(ledgerProduct.unitsPerCase || 1));
                        const delta = Number(entry.quantityChange ?? entry.quantity ?? 0);
                        const isPositive = delta > 0;
                        const bal = Number(entry.balanceAfter ?? 0);
                        const balCases = Math.floor(bal / upc);
                        const balLoose = bal % upc;

                        return (
                          <tr key={entry._id} className="hover:bg-slate-50/60">
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600">
                              {formatDateShort(entry.date || entry.createdAt)}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span className="font-medium text-slate-800">
                                {entry.type === 'OUTWARD'
                                  ? `Bill ${entry.referenceNumber || ''}`.trim()
                                  : entry.type === 'INWARD'
                                  ? `Inward ${entry.referenceNumber || ''}`.trim()
                                  : entry.type === 'RETURN'
                                  ? `Return ${entry.referenceNumber || ''}`.trim()
                                  : 'Adjustment'}
                              </span>
                              {entry.remarks && (
                                <span className="block text-[11px] text-slate-500">
                                  {entry.remarks}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold tabular-nums">
                              <span
                                className={`inline-flex items-center gap-0.5 ${
                                  delta === 0
                                    ? 'text-slate-500'
                                    : isPositive
                                    ? 'text-emerald-700'
                                    : 'text-red-600'
                                }`}
                              >
                                {delta > 0 && <ArrowUpRight className="h-3 w-3" />}
                                {delta < 0 && <ArrowDownRight className="h-3 w-3" />}
                                {delta > 0 ? `+${delta}` : delta}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-medium tabular-nums text-slate-800">
                              {balCases}-{balLoose}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
