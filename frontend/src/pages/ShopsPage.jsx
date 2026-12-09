import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Download,
  Plus,
  Users,
  UserCheck,
  UserPlus,
  UserX,
  Search,
  Smartphone,
  ArrowUpDown,
  Eye,
  Pencil,
  MoreVertical,
  Power,
  Trash2,
  BookOpen,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatDate, formatINR } from '../utils/formatters';
import Modal from '../components/Modal';

const AVATAR_COLORS = [
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-700',
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
  'bg-indigo-100 text-indigo-700',
];

const getInitials = (name = '') => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'SH';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};

const getAvatarColor = (name = '') => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash += name.charCodeAt(i);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

export default function ShopsPage() {
  const { activeCompany } = useAuth();

  const [shops, setShops] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE' | 'NEW'
  const [cityFilter, setCityFilter] = useState('ALL');
  const [salesmanFilter, setSalesmanFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL'); // 'ALL' | 'APP'

  // Sorting & Pagination
  const [sortField, setSortField] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  // Menus & Modals
  const [exportOpen, setExportOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState(null);
  const exportRef = useRef(null);

  const [detailShop, setDetailShop] = useState(null);
  const [ledgerData, setLedgerData] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  useEffect(() => {
    const handleOutside = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
      setRowMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const loadShops = useCallback(async () => {
    setLoading(true);
    try {
      const [shopRes, smRes] = await Promise.all([
        api.get('/clients'),
        api.get('/masters/salesmen'),
      ]);
      setShops(shopRes.data.shops || []);
      setSalesmen(smRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  // Distinct cities/areas for dropdown
  const cityOptions = useMemo(() => {
    const set = new Set();
    for (const s of shops) {
      const label = (s.city || s.beatId?.name || '').trim();
      if (label) set.add(label);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [shops]);

  // KPI Metrics
  const kpis = useMemo(() => {
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();

    let activeCount = 0;
    let inactiveCount = 0;
    let newThisMonth = 0;

    for (const s of shops) {
      if (s.isActive === false) inactiveCount += 1;
      else activeCount += 1;
      if (s.createdAt) {
        const d = new Date(s.createdAt);
        if (d.getMonth() === curMonth && d.getFullYear() === curYear) {
          newThisMonth += 1;
        }
      }
    }

    const totalCount = shops.length;
    const activePct = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 0;

    return {
      totalCount,
      activeCount,
      inactiveCount,
      newThisMonth,
      activePct,
    };
  }, [shops]);

  // Filtering + Sorting
  const filteredShops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();

    const list = shops.filter((s) => {
      if (statusFilter === 'ACTIVE' && s.isActive === false) return false;
      if (statusFilter === 'INACTIVE' && s.isActive !== false) return false;
      if (statusFilter === 'NEW') {
        if (!s.createdAt) return false;
        const d = new Date(s.createdAt);
        if (d.getMonth() !== curMonth || d.getFullYear() !== curYear) return false;
      }

      if (cityFilter !== 'ALL') {
        const shopCity = (s.city || s.beatId?.name || '').trim();
        if (shopCity !== cityFilter) return false;
      }

      if (salesmanFilter === 'UNASSIGNED' && s.resolvedSalesmanId !== 'UNASSIGNED') return false;
      if (
        salesmanFilter !== 'ALL' &&
        salesmanFilter !== 'UNASSIGNED' &&
        s.resolvedSalesmanId !== salesmanFilter
      ) {
        return false;
      }

      if (sourceFilter === 'APP' && !s.addedByApp) return false;

      if (q) {
        const match =
          (s.name || '').toLowerCase().includes(q) ||
          (s.partyCode || '').toLowerCase().includes(q) ||
          (s.gstin || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q) ||
          (s.ownerName || '').toLowerCase().includes(q) ||
          (s.city || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });

    const getVal = (s) => {
      switch (sortField) {
        case 'partyCode':
          return (s.partyCode || '').toLowerCase();
        case 'gstin':
          return (s.gstin || '').toLowerCase();
        case 'contact':
          return (s.ownerName || s.phone || '').toLowerCase();
        case 'city':
          return (s.city || s.beatId?.name || '').toLowerCase();
        case 'status':
          return s.isActive === false ? 1 : 0;
        case 'name':
        default:
          return (s.name || '').toLowerCase();
      }
    };

    return [...list].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [shops, searchQuery, statusFilter, cityFilter, salesmanFilter, sourceFilter, sortField, sortDir]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds(new Set());
  }, [searchQuery, statusFilter, cityFilter, salesmanFilter, sourceFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredShops.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedShops = useMemo(
    () => filteredShops.slice(startIndex, startIndex + pageSize),
    [filteredShops, startIndex, pageSize]
  );

  const allOnPageSelected =
    paginatedShops.length > 0 && paginatedShops.every((s) => selectedIds.has(s._id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const s of paginatedShops) {
        if (allOnPageSelected) next.delete(s._id);
        else next.add(s._id);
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
    setStatusFilter('ALL');
    setCityFilter('ALL');
    setSalesmanFilter('ALL');
    setSourceFilter('ALL');
  };

  const handleExport = (onlySelected = false) => {
    const rows = onlySelected
      ? filteredShops.filter((s) => selectedIds.has(s._id))
      : filteredShops;
    downloadCSV(
      `Shops-${activeCompany?.invoicePrefix || 'List'}.csv`,
      [
        'Party Code',
        'Shop Name',
        'GSTIN',
        'Contact Person',
        'Phone',
        'Area / City',
        'Salesman',
        'Total Invoices',
        'Total Billed',
        'Credit Limit',
        'Live Balance',
        'Status',
      ],
      rows.map((s) => [
        s.partyCode || '',
        s.name,
        s.gstin || 'Unregistered',
        s.ownerName || '',
        s.phone || '',
        s.city || s.beatId?.name || '',
        s.salesmanName || 'Unassigned',
        s.totalInvoices || 0,
        Number(s.totalBilled || 0).toFixed(2),
        Number(s.creditLimit || 0).toFixed(2),
        Number(s.currentBalance || 0).toFixed(2),
        s.isActive === false ? 'Inactive' : 'Active',
      ])
    );
    setExportOpen(false);
  };

  const openShopDetail = async (shop) => {
    setDetailShop(shop);
    setLedgerLoading(true);
    try {
      const { data } = await api.get(`/clients/${shop._id}/ledger`);
      setLedgerData(data);
    } catch (err) {
      console.error(err);
      setLedgerData(null);
    } finally {
      setLedgerLoading(false);
    }
  };

  const handleToggleActive = async (shop) => {
    setRowMenuId(null);
    try {
      await api.put(`/clients/${shop._id}`, { isActive: shop.isActive === false });
      await loadShops();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update shop status');
    }
  };

  const handleDeleteShop = async (shop) => {
    setRowMenuId(null);
    if (!window.confirm(`Delete or archive "${shop.name}"?`)) return;
    try {
      await api.delete(`/clients/${shop._id}`);
      await loadShops();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete shop');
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

  const showingFrom = filteredShops.length === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + pageSize, filteredShops.length);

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
      {/* Page Header & Breadcrumb */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/" className="hover:text-slate-800">
              Dashboard
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">Shops</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Shops
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            The shops you deliver to, with their party codes and bills.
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
                  Export Filtered ({filteredShops.length}) CSV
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

          {/* + Add Shop Primary Button */}
          <Link
            to="/clients/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C]"
          >
            <Plus className="h-4 w-4" />
            Add Shop
          </Link>
        </div>
      </div>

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
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Clients</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.totalCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">All registered shops</p>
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
            <UserCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Active Clients</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.activeCount}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-600">
              {kpis.activePct}% active rate
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((cur) => (cur === 'NEW' ? 'ALL' : 'NEW'))}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-all hover:border-slate-300 sm:gap-4 sm:p-5 ${
            statusFilter === 'NEW' ? 'ring-2 ring-[#8B1D24]/40' : ''
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 sm:h-12 sm:w-12">
            <UserPlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">New Clients</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.newThisMonth}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-sky-600">this month</p>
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
            <UserX className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Inactive Clients</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {kpis.inactiveCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Archived or paused</p>
          </div>
        </button>
      </div>

      {/* Main Filter + Data Table Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        {/* Multi-Filter Bar */}
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, party code, GSTIN, phone…"
              className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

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

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter by city"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none"
          >
            <option value="ALL">All Cities</option>
            {cityOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={salesmanFilter}
            onChange={(e) => setSalesmanFilter(e.target.value)}
            aria-label="Filter by salesman"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none"
          >
            <option value="ALL">All Salesmen</option>
            <option value="UNASSIGNED">Unassigned</option>
            {salesmen.map((sm) => (
              <option key={sm._id} value={sm._id}>
                {sm.name}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none"
          >
            <option value="ALL">All Shops</option>
            <option value="APP">Added by app</option>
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
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all shops on page"
                    checked={allOnPageSelected}
                    disabled={paginatedShops.length === 0}
                    onChange={toggleSelectAllPage}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24] disabled:opacity-40"
                  />
                </th>
                <th className="px-3 py-3">
                  <SortButton field="partyCode">Party Code</SortButton>
                </th>
                <th className="px-3 py-3">
                  <SortButton field="name">Shop</SortButton>
                </th>
                <th className="px-3 py-3">
                  <SortButton field="gstin">GSTIN</SortButton>
                </th>
                <th className="px-3 py-3">
                  <SortButton field="contact">Contact</SortButton>
                </th>
                <th className="px-3 py-3">
                  <SortButton field="city">Area / City</SortButton>
                </th>
                <th className="px-3 py-3">Salesman</th>
                <th className="px-3 py-3 text-center">Total Invoices</th>
                <th className="px-3 py-3 text-right">Total Billed (₹)</th>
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
                    Loading shops...
                  </td>
                </tr>
              ) : paginatedShops.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-sm text-slate-400">
                    No shops match the current filters.
                  </td>
                </tr>
              ) : (
                paginatedShops.map((shop) => {
                  const isActive = shop.isActive !== false;
                  const areaCity = shop.city || shop.beatId?.name || '—';
                  const isChecked = selectedIds.has(shop._id);

                  return (
                    <tr key={shop._id} className="hover:bg-slate-50/70">
                      <td className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${shop.name}`}
                          checked={isChecked}
                          onChange={() => toggleSelectRow(shop._id)}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24]"
                        />
                      </td>

                      <td className="px-3 py-3 font-mono text-xs font-semibold text-slate-700">
                        {shop.partyCode || '—'}
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${getAvatarColor(
                              shop.name
                            )}`}
                          >
                            {getInitials(shop.name)}
                          </span>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openShopDetail(shop)}
                              className="block max-w-[200px] cursor-pointer truncate text-left font-semibold text-slate-900 hover:text-[#8B1D24]"
                            >
                              {shop.name}
                            </button>
                            {shop.addedByApp && (
                              <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-600/15">
                                <Smartphone className="h-2.5 w-2.5" />
                                Added by app
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 font-mono text-xs text-slate-600">
                        {shop.gstin || '—'}
                      </td>

                      <td className="px-3 py-3">
                        <p className="text-sm font-medium text-slate-800">
                          {shop.ownerName || '—'}
                        </p>
                        <p className="text-xs text-slate-500">{shop.phone || '—'}</p>
                      </td>

                      <td className="px-3 py-3">
                        <span className="block max-w-[200px] truncate text-slate-600" title={areaCity}>
                          {areaCity}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-slate-600">
                        {shop.salesmanName || 'Unassigned'}
                      </td>

                      <td className="px-3 py-3 text-center tabular-nums text-slate-700">
                        {shop.totalInvoices || 0}
                      </td>

                      <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                        {formatINR(shop.totalBilled || 0)}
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
                          <button
                            type="button"
                            onClick={() => openShopDetail(shop)}
                            title="View shop details"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <Link
                            to={`/clients/${shop._id}/edit`}
                            title="Edit shop"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                          <div className="relative" onMouseDown={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() =>
                                setRowMenuId((cur) => (cur === shop._id ? null : shop._id))
                              }
                              title="More actions"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                            {rowMenuId === shop._id && (
                              <div className="absolute right-0 z-30 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-lg">
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(shop)}
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  {isActive ? 'Mark Inactive' : 'Mark Active'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteShop(shop)}
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete Shop
                                </button>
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

        {/* Mobile Stacked Card List */}
        <div className="divide-y divide-slate-100 md:hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">Loading shops...</div>
          ) : paginatedShops.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No shops match the current filters.
            </div>
          ) : (
            paginatedShops.map((shop) => {
              const isActive = shop.isActive !== false;
              return (
                <div key={shop._id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${getAvatarColor(
                          shop.name
                        )}`}
                      >
                        {getInitials(shop.name)}
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openShopDetail(shop)}
                          className="truncate text-left text-sm font-semibold text-slate-900"
                        >
                          {shop.name}
                        </button>
                        <p className="text-xs text-slate-500">
                          {shop.partyCode ? `${shop.partyCode} · ` : ''}
                          {shop.city || shop.beatId?.name || '—'}
                        </p>
                      </div>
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

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {shop.totalInvoices || 0} bills · {shop.salesmanName || 'Unassigned'}
                    </span>
                    <span className="font-bold tabular-nums text-slate-900">
                      {formatINR(shop.totalBilled || 0)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openShopDetail(shop)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                    <Link
                      to={`/clients/${shop._id}/edit`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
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
              Showing {showingFrom} to {showingTo} of {filteredShops.length} entries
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

      {/* Shop Detail & Ledger Modal */}
      <Modal
        open={Boolean(detailShop)}
        onClose={() => {
          setDetailShop(null);
          setLedgerData(null);
        }}
        title={detailShop ? detailShop.name : ''}
        subtitle={
          detailShop
            ? `${detailShop.partyCode ? `${detailShop.partyCode} · ` : ''}${
                detailShop.gstin || 'Unregistered (B2C)'
              } · State ${detailShop.stateCode} (${detailShop.stateName || 'India'})`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {detailShop && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-400">Contact</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {detailShop.ownerName || '—'}
                </p>
                <p className="text-slate-500">{detailShop.phone || '—'}</p>
              </div>
              <div>
                <p className="text-slate-400">Area / Beat · Salesman</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {detailShop.city || detailShop.beatId?.name || 'Direct'}
                </p>
                <p className="text-slate-500">{detailShop.salesmanName || 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-slate-400">Total Billed ({detailShop.totalInvoices || 0} bills)</p>
                <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                  {formatINR(detailShop.totalBilled || 0)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Live Balance / Limit</p>
                <p className="mt-0.5 font-bold tabular-nums text-[#8B1D24]">
                  {formatINR(detailShop.currentBalance || 0)}
                </p>
                <p className="text-slate-500 tabular-nums">
                  Limit: {formatINR(detailShop.creditLimit || 0)}
                </p>
              </div>
            </div>

            {detailShop.address && (
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-700">Address:</span> {detailShop.address}
              </p>
            )}

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <BookOpen className="h-3.5 w-3.5" />
                Recent Ledger Activity
              </h3>
              <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Reference</th>
                      <th className="px-3 py-2 text-right">Debit</th>
                      <th className="px-3 py-2 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {ledgerLoading ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                          Loading ledger...
                        </td>
                      </tr>
                    ) : !ledgerData?.entries?.length ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                          No transactions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      ledgerData.entries.map((entry, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 text-slate-600">{formatDate(entry.date)}</td>
                          <td className="px-3 py-2 font-medium text-slate-700">{entry.type}</td>
                          <td className="px-3 py-2 text-slate-900">{entry.reference}</td>
                          <td className="px-3 py-2 text-right font-medium text-slate-900">
                            {entry.debit > 0 ? formatINR(entry.debit) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-emerald-700">
                            {entry.credit > 0 ? formatINR(entry.credit) : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <Link
                to="/shops/ledger"
                className="text-xs font-medium text-[#8B1D24] hover:underline"
              >
                Open Full Shop Ledger →
              </Link>
              <Link
                to={`/clients/${detailShop._id}/edit`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#8B1D24] px-4 text-xs font-medium text-white shadow-sm hover:bg-[#73161C]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Shop
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
