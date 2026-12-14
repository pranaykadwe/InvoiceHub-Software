import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Download,
  Plus,
  Box,
  Tag,
  Archive,
  Layers3,
  Search,
  ArrowUpDown,
  Pencil,
  MoreVertical,
  Eye,
  Power,
  Trash2,
  Upload,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatINR } from '../utils/formatters';
import Modal from '../components/Modal';
import SpreadsheetImportModal from '../components/SpreadsheetImportModal';

export default function ProductsPage() {
  const { activeCompany, user } = useAuth();
  const canManageInventory = ['admin', 'manager', 'staff'].includes(user?.role);

  const [products, setProducts] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [productStats, setProductStats] = useState({ totalCount: 0, activeCount: 0, inactiveCount: 0, principalsCount: 0 });
  const requestSequence = useRef(0);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [principalFilter, setPrincipalFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE'

  // Sorting & Pagination
  const [sortField, setSortField] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  // Menus & Modals
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importBanner, setImportBanner] = useState('');
  const [rowMenuId, setRowMenuId] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const exportRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
      setRowMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(searchQuery), 250); return () => clearTimeout(timer); }, [searchQuery]);

  const productParams = useMemo(() => ({
    search: debouncedSearch.trim() || undefined,
    principalId: principalFilter !== 'ALL' ? principalFilter : undefined,
    status: statusFilter !== 'ALL' ? statusFilter : undefined,
    sortBy: sortField,
    sortDir,
  }), [debouncedSearch, principalFilter, statusFilter, sortField, sortDir]);

  const loadProducts = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get('/products', { params: { ...productParams, page: currentPage, pageSize } });
      if (sequence !== requestSequence.current) return;
      if (!data.pagination || !data.stats) throw new Error('Product paging is unavailable. Update the backend before using this screen.');
      setProducts(data.products || []);
      setPrincipals(data.principals || []);
      setPagination(data.pagination || { total: 0, totalPages: 0 });
      setProductStats(data.stats || { totalCount: 0, activeCount: 0, inactiveCount: 0, principalsCount: 0 });
      const lastPage = Math.max(1, data.pagination?.totalPages || 1);
      if (currentPage > lastPage) setCurrentPage(lastPage);
    } catch (err) {
      if (sequence === requestSequence.current) setLoadError(err.response?.data?.message || err.message || 'Failed to load products.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [activeCompany?._id, productParams, currentPage, pageSize]);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  const kpis = useMemo(() => ({
    ...productStats,
    activePct: productStats.totalCount ? Math.round(productStats.activeCount / productStats.totalCount * 100) : 0,
  }), [productStats]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds(new Set());
  }, [searchQuery, principalFilter, statusFilter, pageSize, activeCompany?._id]);
  useEffect(() => { setCurrentPage(1); }, [sortField, sortDir]);

  const totalPages = Math.max(1, pagination.totalPages || 0);
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedProducts = products;

  const allOnPageSelected =
    paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedIds.has(p._id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const p of paginatedProducts) {
        if (allOnPageSelected) next.delete(p._id);
        else next.add(p._id);
      }
      return next;
    });
  };

  const toggleSelectRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setPrincipalFilter('ALL');
    setStatusFilter('ALL');
  };

  const handleExport = async (onlySelected = false) => {
    let rows;
    try {
      // Export is intentionally independent of the visible page.
      const { data } = await api.get('/products', { params: productParams });
      rows = onlySelected ? (data.products || []).filter((p) => selectedIds.has(p._id)) : (data.products || []);
      if (onlySelected && rows.length !== selectedIds.size) {
        alert('Some selected products no longer match the current filters. Refresh your selection before exporting.');
        return;
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to export products.');
      return;
    }
    downloadCSV(
      `Products-${activeCompany?.invoicePrefix || 'Catalog'}.csv`,
      ['Code', 'Product Name', 'HSN', 'Principal', 'MRP', 'Rate', 'GST %', 'Pcs/Case', 'Unit', 'Stock Qty', 'Status'],
      rows.map((p) => [
        p.sku,
        p.name,
        p.hsnCode,
        p.principalId?.name || 'Own / Unassigned',
        Number(p.mrp || 0).toFixed(2),
        Number(p.rate || 0).toFixed(2),
        p.gstRate,
        p.unitsPerCase,
        p.unit || 'PCS',
        p.stockQty ?? 0,
        p.isActive === false ? 'Inactive' : 'Active',
      ])
    );
    setExportOpen(false);
  };

  const handleToggleActive = async (prod) => {
    setRowMenuId(null);
    try {
      await api.put(`/products/${prod._id}`, { isActive: prod.isActive === false });
      await loadProducts();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update product status');
    }
  };

  const handleDeleteProduct = async (prod) => {
    setRowMenuId(null);
    if (!window.confirm(`Archive "${prod.name}"? It will remain in transaction history.`)) return;
    try {
      await api.delete(`/products/${prod._id}`);
      await loadProducts();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to archive product');
    }
  };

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

  const showingFrom = pagination.total === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + pageSize, pagination.total);

  const SortButton = ({ field, children }) => (
    <button
      type="button"
      onClick={() => handleSort(field)}
      className="inline-flex cursor-pointer items-center gap-1 font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-900"
    >
      <span>{children}</span>
      <ArrowUpDown
        className={`h-3 w-3 ${sortField === field ? 'text-[#8B1D24]' : 'text-slate-400'}`}
      />
    </button>
  );

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/" className="hover:text-slate-800">
              Dashboard
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <Link to="/products" className="hover:text-slate-800">
              Products
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">All Products</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Products / Services
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your products and services used in invoices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Export Dropdown */}
          <div className="relative" ref={exportRef}>
            <button
              type="button"
              onClick={() => setExportOpen((p) => !p)}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => handleExport(false)}
                  className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Export Filtered ({pagination.total}) CSV
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => handleExport(true)}
                  className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Export Selected ({selectedIds.size}) CSV
                </button>
              </div>
            )}
          </div>

          {canManageInventory && <>
          {/* Import Button */}
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Import
          </button>

          {/* + Add Product Primary Button */}
          <Link
            to="/products/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C]"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </Link>
          </>}
        </div>
      </div>

      {loadError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}

      {importBanner && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="font-medium">{importBanner}</span>
          <button
            type="button"
            onClick={() => setImportBanner('')}
            className="cursor-pointer text-xs font-medium opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-all hover:border-slate-300 sm:gap-4 sm:p-5 ${
            statusFilter === 'ALL' ? 'ring-2 ring-[#8B1D24]/40' : ''
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24] sm:h-12 sm:w-12">
            <Box className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Products</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.totalCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Catalog SKUs</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((cur) => (cur === 'ACTIVE' ? 'ALL' : 'ACTIVE'))}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-all hover:border-slate-300 sm:gap-4 sm:p-5 ${
            statusFilter === 'ACTIVE' ? 'ring-2 ring-[#8B1D24]/40' : ''
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 sm:h-12 sm:w-12">
            <Tag className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Active Products</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.activeCount}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-600">
              {kpis.activePct}% active in billing
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((cur) => (cur === 'INACTIVE' ? 'ALL' : 'INACTIVE'))}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-all hover:border-slate-300 sm:gap-4 sm:p-5 ${
            statusFilter === 'INACTIVE' ? 'ring-2 ring-[#8B1D24]/40' : ''
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 sm:h-12 sm:w-12">
            <Archive className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Inactive Products</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.inactiveCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Discontinued / paused</p>
          </div>
        </button>

        <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm sm:gap-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 sm:h-12 sm:w-12">
            <Layers3 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Principals</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.principalsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Active brands / suppliers</p>
          </div>
        </div>
      </div>

      {/* Filter Bar & Sortable Table Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        {/* Filter Bar */}
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by code, name or HSN…"
              className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <select
            value={principalFilter}
            onChange={(e) => setPrincipalFilter(e.target.value)}
            aria-label="Filter by principal"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none"
          >
            <option value="ALL">All Principals</option>
            {principals.map((pr) => (
              <option key={pr._id} value={pr._id}>
                {pr.name}
              </option>
            ))}
          </select>

          <div className="hidden lg:block" aria-hidden="true" />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <button
            type="button"
            onClick={handleResetFilters}
            className="h-12 cursor-pointer rounded-xl border border-slate-200 bg-white px-5 text-[15px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Reset
          </button>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all products on page"
                    checked={allOnPageSelected}
                    disabled={paginatedProducts.length === 0}
                    onChange={toggleSelectAllPage}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24] disabled:opacity-40"
                  />
                </th>
                <th className="w-10 px-2 py-3 text-slate-500">#</th>
                <th className="px-3 py-3">
                  <SortButton field="sku">Code</SortButton>
                </th>
                <th className="px-3 py-3">
                  <SortButton field="name">Product</SortButton>
                </th>
                <th className="px-3 py-3">Principal</th>
                <th className="px-3 py-3 text-right">
                  <SortButton field="mrp">MRP</SortButton>
                </th>
                <th className="px-3 py-3 text-right">
                  <SortButton field="rate">Rate (₹)</SortButton>
                </th>
                <th className="px-3 py-3 text-right">GST</th>
                <th className="px-3 py-3 text-right">Pcs/Case</th>
                <th className="px-3 py-3">
                  <SortButton field="status">Status</SortButton>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-sm text-slate-400">
                    Loading products...
                  </td>
                </tr>
              ) : paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-sm text-slate-400">
                    No products match the current filters.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((prod, idx) => {
                  const isActive = prod.isActive !== false;
                  const isChecked = selectedIds.has(prod._id);

                  return (
                    <tr key={prod._id} className="hover:bg-slate-50/70">
                      <td className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${prod.name}`}
                          checked={isChecked}
                          onChange={() => toggleSelectRow(prod._id)}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24]"
                        />
                      </td>

                      <td className="w-10 px-2 py-3 tabular-nums text-slate-500">
                        {startIndex + idx + 1}
                      </td>

                      <td className="px-3 py-3 font-mono text-xs font-semibold text-slate-700">
                        {prod.sku}
                      </td>

                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setDetailProduct(prod)}
                          className="block max-w-[300px] cursor-pointer truncate text-left font-medium text-slate-900 hover:text-[#8B1D24]"
                          title={prod.name}
                        >
                          {prod.name}
                        </button>
                        <p className="text-xs text-slate-500">HSN {prod.hsnCode}</p>
                      </td>

                      <td className="px-3 py-3">
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-500/15">
                          {prod.principalId?.name || 'Own / Unassigned'}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                        {Number(prod.mrp || 0).toFixed(2)}
                      </td>

                      <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                        {Number(prod.rate || 0).toFixed(2)}
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                        {prod.gstRate}%
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                        {prod.unitsPerCase}
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                              : 'bg-slate-100 text-slate-600 ring-slate-300'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="relative inline-flex items-center gap-1">
{canManageInventory && (
                          <Link
                            to={`/products/${prod._id}/edit`}
                            title="Edit product"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
)}

                          <div className="relative" onMouseDown={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() =>
                                setRowMenuId((cur) => (cur === prod._id ? null : prod._id))
                              }
                              title="More actions"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                            {rowMenuId === prod._id && (
                              <div className="absolute right-0 z-30 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-lg">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowMenuId(null);
                                    setDetailProduct(prod);
                                  }}
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View Details
                                </button>
{canManageInventory && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(prod)}
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  {isActive ? 'Mark Inactive' : 'Mark Active'}
                                </button>
)}
{canManageInventory && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(prod)}
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Archive
                                </button>
)}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List */}
        <div className="divide-y divide-slate-100 md:hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">Loading products...</div>
          ) : paginatedProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No products match the current filters.
            </div>
          ) : (
            paginatedProducts.map((prod) => {
              const isActive = prod.isActive !== false;
              return (
                <div key={prod._id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setDetailProduct(prod)}
                        className="truncate text-left text-sm font-semibold text-slate-900"
                      >
                        {prod.name}
                      </button>
                      <p className="text-xs text-slate-500 font-mono">
                        {prod.sku} · HSN {prod.hsnCode}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                          : 'bg-slate-100 text-slate-600 ring-slate-300'
                      }`}
                    >
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {prod.principalId?.name || 'Own'} · GST {prod.gstRate}% · {prod.unitsPerCase}/case
                    </span>
                    <span className="font-bold tabular-nums text-slate-900">
                      Rate {formatINR(prod.rate)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
{canManageInventory && (
                    <Link
                      to={`/products/${prod._id}/edit`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
)}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/40 px-4 py-3 text-xs text-slate-600 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <span>Show</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-[#8B1D24] focus:outline-none"
              >
                {[10, 25, 50, 100].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
              <span>entries</span>
            </label>
            <span className="text-slate-500">
              Showing {showingFrom} to {showingTo} of {pagination.total} entries
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pageNumbers.map((p, idx) =>
              p === '...' ? (
                <span key={`dots-${idx}`} className="px-2 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className={`inline-flex h-8 min-w-[32px] cursor-pointer items-center justify-center rounded-lg border px-2 text-xs font-medium tabular-nums ${
                    safePage === p
                      ? 'border-[#8B1D24] bg-[#8B1D24] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              aria-label="Next page"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Product Detail Modal */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct ? detailProduct.name : ''}
        subtitle={
          detailProduct
            ? `Code: ${detailProduct.sku} · HSN ${detailProduct.hsnCode} · ${
                detailProduct.principalId?.name || 'Own / Unassigned'
              }`
            : ''
        }
        maxWidth="max-w-lg"
      >
        {detailProduct && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-slate-400">Rate (₹)</dt>
                <dd className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                  {formatINR(detailProduct.rate)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">MRP</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
                  {formatINR(detailProduct.mrp || 0)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Purchase Rate</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-slate-700">
                  {formatINR(detailProduct.purchaseRate || 0)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">GST %</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {detailProduct.gstRate}%
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Pcs / Case</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {detailProduct.unitsPerCase} {detailProduct.unit || 'PCS'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Stock on Hand</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {detailProduct.stockQty ?? 0} {detailProduct.unit || 'PCS'}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
{canManageInventory && (
              <Link
                to={`/products/${detailProduct._id}/edit`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#8B1D24] px-4 text-xs font-medium text-white shadow-sm hover:bg-[#73161C]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Product
              </Link>
)}
            </div>
          </div>
        )}
      </Modal>

      <SpreadsheetImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Products from CSV / Excel"
        subtitle="Bulk add or update products scoped to your active company."
        sampleFileName="products_sample.csv"
        sampleCsvContent={
          'code,name,hsnCode,principalCode,mrp,rate,gstRate,pcsPerCase,inStockPieces\n' +
          'SKU-001,Sample Biscuit Pack,1905,001,20,16.50,18,24,120\n' +
          'SKU-002,Sample Mango Drink 200ml,2202,001,15,12.00,12,30,60\n'
        }
        columns={[
          { key: 'code', label: 'Code', mono: true },
          { key: 'name', label: 'Name' },
          { key: 'hsnCode', label: 'HSN', mono: true },
          { key: 'principalCode', label: 'Principal' },
          { key: 'mrp', label: 'MRP', align: 'right' },
          { key: 'rate', label: 'Rate', align: 'right' },
          { key: 'gstRate', label: 'GST %', align: 'right' },
          { key: 'pcsPerCase', label: 'Pcs/Case', align: 'right' },
          { key: 'inStockPieces', label: 'Stock', align: 'right' },
        ]}
        parseRow={(raw) => {
          const code = String(raw.code || raw.sku || '').trim().toUpperCase();
          const name = String(raw.name || raw.productname || '').trim();
          const hsnCode = String(raw.hsncode || raw.hsn || '').trim();
          const principalCode = String(raw.principalcode || raw.principal || '').trim();
          const mrp = raw.mrp === '' || raw.mrp === undefined ? 0 : Number(raw.mrp);
          const rate = raw.rate === '' || raw.rate === undefined ? mrp : Number(raw.rate);
          const gstRate = raw.gstrate === '' || raw.gstrate === undefined ? 18 : Number(raw.gstrate);
          const pcsRaw = raw.pcspercase ?? raw.unitspercase;
          const pcsPerCase =
            pcsRaw === '' || pcsRaw === undefined ? 12 : Math.max(1, Math.round(Number(pcsRaw) || 12));
          const hasStock = raw.instockpieces !== '' && raw.instockpieces !== undefined;
          const inStockPieces = hasStock ? Math.max(0, Math.round(Number(raw.instockpieces) || 0)) : '';

          const errors = [];
          const warnings = [];
          if (!code) errors.push('Missing code');
          if (!name) errors.push('Missing name');
          if (!hsnCode) errors.push('Missing hsnCode');
          if (![0, 5, 12, 18, 28].includes(gstRate)) errors.push('Invalid GST %');
          if (!Number.isFinite(mrp) || mrp < 0 || !Number.isFinite(rate) || rate < 0) {
            errors.push('Invalid MRP/rate');
          }

          if (principalCode && principals.length > 0) {
            const matched = principals.some(
              (p) =>
                (p.code && p.code.toUpperCase() === principalCode.toUpperCase()) ||
                (p.name && p.name.toLowerCase() === principalCode.toLowerCase())
            );
            if (!matched) warnings.push('Unmatched principal → default');
          }

          return {
            valid: errors.length === 0,
            errors,
            warnings,
            preview: {
              code: code || '—',
              name: name || '—',
              hsnCode: hsnCode || '—',
              principalCode: principalCode || 'Default',
              mrp: Number.isFinite(mrp) ? mrp.toFixed(2) : '—',
              rate: Number.isFinite(rate) ? rate.toFixed(2) : '—',
              gstRate: Number.isFinite(gstRate) ? `${gstRate}%` : '—',
              pcsPerCase,
              inStockPieces: hasStock ? inStockPieces : '—',
            },
            payload: {
              code,
              name,
              hsnCode,
              principalCode,
              mrp,
              rate,
              gstRate,
              pcsPerCase,
              ...(hasStock ? { inStockPieces } : {}),
            },
          };
        }}
        confirmLabel={(count) => `Confirm Import (${count} products)`}
        onConfirm={async (rows) => {
          const { data } = await api.post('/products/import', { rows });
          setImportBanner(
            `Products import complete: ${data.imported || 0} imported, ${data.updated || 0} updated, ${data.skipped || 0} skipped.`
          );
          await loadProducts();
        }}
      />
    </div>
  );
}
