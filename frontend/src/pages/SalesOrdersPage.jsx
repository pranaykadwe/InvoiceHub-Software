import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCheck,
  Search,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Ban,
  ArrowRightLeft,
  Package,
  FileText,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR, toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';

const STATUS_TABS = [
  { key: 'WAITING', label: 'Waiting' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'ALL', label: 'All' },
];

const DATE_PRESETS = [
  { key: 'ALL', label: 'All dates' },
  { key: 'TODAY', label: 'Today' },
  { key: 'LAST_7', label: 'Last 7 days' },
  { key: 'THIS_MONTH', label: 'This month' },
  { key: 'LAST_MONTH', label: 'Last month' },
  { key: 'CUSTOM', label: 'Custom range' },
];

const getUiStatus = (status) => {
  if (status === 'CONVERTED' || status === 'APPROVED') return 'APPROVED';
  if (status === 'REJECTED') return 'REJECTED';
  if (status === 'CANCELLED') return 'CANCELLED';
  return 'WAITING';
};

const STATUS_BADGE_MAP = {
  WAITING: {
    label: 'Waiting',
    classes: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  },
  APPROVED: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
  },
};

const formatRelativeTime = (dateStr) => {
  if (!dateStr) return '';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  if (diffMs < 0) return 'just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
};

const getPresetRange = (presetKey) => {
  const now = new Date();
  const todayStr = toInputDate(now);
  if (presetKey === 'TODAY') {
    return { start: todayStr, end: todayStr };
  }
  if (presetKey === 'LAST_7') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { start: toInputDate(start), end: todayStr };
  }
  if (presetKey === 'THIS_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toInputDate(start), end: todayStr };
  }
  if (presetKey === 'LAST_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start: toInputDate(start), end: toInputDate(end) };
  }
  return { start: '', end: '' };
};

export default function SalesOrdersPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [beats, setBeats] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('WAITING');
  const [datePreset, setDatePreset] = useState('ALL');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const dateMenuRef = useRef(null);

  const [salesmanFilter, setSalesmanFilter] = useState('');
  const [beatFilter, setBeatFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedIds, setSelectedIds] = useState([]);
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const [approvingAll, setApprovingAll] = useState(false);
  const [approvingSelected, setApprovingSelected] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [banner, setBanner] = useState(null); // { type: 'success' | 'warning' | 'error', title, details? }
  const [detailOrder, setDetailOrder] = useState(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dateMenuRef.current && !dateMenuRef.current.contains(e.target)) {
        setDateMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordRes, smRes, beatRes] = await Promise.all([
        api.get('/orders'),
        api.get('/masters/salesmen'),
        api.get('/masters/beats'),
      ]);
      setOrders(ordRes.data.orders || []);
      setSalesmen(smRes.data.items || []);
      setBeats(beatRes.data.items || []);
    } catch (err) {
      console.error(err);
      setBanner({
        type: 'error',
        title: err.response?.data?.message || 'Failed to load sales orders.',
      });
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Compute active date boundaries
  const activeDates = useMemo(() => {
    if (datePreset === 'ALL') return { start: '', end: '' };
    if (datePreset === 'CUSTOM') return { start: customStart, end: customEnd };
    return getPresetRange(datePreset);
  }, [datePreset, customStart, customEnd]);

  const dateLabel = useMemo(() => {
    if (datePreset === 'CUSTOM' && (customStart || customEnd)) {
      return `${customStart || 'Start'} → ${customEnd || 'End'}`;
    }
    return DATE_PRESETS.find((p) => p.key === datePreset)?.label || 'All dates';
  }, [datePreset, customStart, customEnd]);

  // Apply the 4 filter controls first so tab counts stay accurate
  const baseFilteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const startMs = activeDates.start ? new Date(activeDates.start).setHours(0, 0, 0, 0) : null;
    const endMs = activeDates.end ? new Date(activeDates.end).setHours(23, 59, 59, 999) : null;

    return orders.filter((ord) => {
      if (salesmanFilter && String(ord.salesmanId?._id || ord.salesmanId || '') !== salesmanFilter) {
        return false;
      }
      if (beatFilter && String(ord.beatId?._id || ord.beatId || '') !== beatFilter) {
        return false;
      }
      if (startMs || endMs) {
        const t = new Date(ord.orderDate || ord.createdAt).getTime();
        if (startMs && t < startMs) return false;
        if (endMs && t > endMs) return false;
      }
      if (q) {
        const orderNo = (ord.orderNumber || '').toLowerCase();
        const shopName = (ord.shopId?.name || '').toLowerCase();
        const partyCode = (ord.shopId?.partyCode || '').toLowerCase();
        if (!orderNo.includes(q) && !shopName.includes(q) && !partyCode.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [orders, salesmanFilter, beatFilter, activeDates, searchQuery]);

  // Status counts (based on all orders for header waiting button, and baseFiltered for tabs)
  const totalWaitingCount = useMemo(
    () => orders.filter((o) => getUiStatus(o.status) === 'WAITING').length,
    [orders]
  );

  const tabCounts = useMemo(() => {
    const counts = { WAITING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0, ALL: baseFilteredOrders.length };
    for (const o of baseFilteredOrders) {
      const uiSt = getUiStatus(o.status);
      if (counts[uiSt] !== undefined) counts[uiSt] += 1;
    }
    return counts;
  }, [baseFilteredOrders]);

  const filteredOrders = useMemo(() => {
    if (activeTab === 'ALL') return baseFilteredOrders;
    return baseFilteredOrders.filter((o) => getUiStatus(o.status) === activeTab);
  }, [baseFilteredOrders, activeTab]);

  // Reset pagination & selections cleanly on filter changes
  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [activeTab, salesmanFilter, beatFilter, datePreset, customStart, customEnd, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedOrders = useMemo(
    () => filteredOrders.slice(startIndex, startIndex + pageSize),
    [filteredOrders, startIndex, pageSize]
  );

  const selectableOnPage = useMemo(
    () => paginatedOrders.filter((o) => getUiStatus(o.status) === 'WAITING').map((o) => o._id),
    [paginatedOrders]
  );
  const allPageWaitingSelected =
    selectableOnPage.length > 0 && selectableOnPage.every((id) => selectedIds.includes(id));

  const toggleSelectAllPage = () => {
    if (allPageWaitingSelected) {
      setSelectedIds((prev) => prev.filter((id) => !selectableOnPage.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...selectableOnPage])));
    }
  };

  const toggleSelectRow = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleApproveAllWaiting = async () => {
    if (totalWaitingCount === 0) return;
    setApprovingAll(true);
    setBanner(null);
    try {
      const { data } = await api.post('/orders/approve-all', {});
      const { approvedCount = 0, skipped = [] } = data;
      if (approvedCount > 0 && skipped.length === 0) {
        setBanner({
          type: 'success',
          title: `Converted ${approvedCount} waiting order${approvedCount === 1 ? '' : 's'} into invoices.`,
        });
      } else if (approvedCount > 0 && skipped.length > 0) {
        setBanner({
          type: 'warning',
          title: `Converted ${approvedCount} order${approvedCount === 1 ? '' : 's'}; ${skipped.length} waiting due to insufficient stock.`,
          details: skipped.map((s) => `${s.orderNumber}: ${s.reason}`),
        });
      } else {
        setBanner({
          type: 'warning',
          title: 'Could not approve waiting orders due to stock shortages.',
          details: skipped.map((s) => `${s.orderNumber}: ${s.reason}`),
        });
      }
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        title: err.response?.data?.message || 'Failed to approve waiting orders.',
      });
    } finally {
      setApprovingAll(false);
    }
  };

  const handleApproveSelected = async () => {
    if (selectedIds.length === 0) return;
    setApprovingSelected(true);
    setBanner(null);
    try {
      const { data } = await api.post('/orders/approve-all', { orderIds: selectedIds });
      const { approvedCount = 0, skipped = [] } = data;
      if (approvedCount > 0 && skipped.length === 0) {
        setBanner({
          type: 'success',
          title: `Approved ${approvedCount} selected order${approvedCount === 1 ? '' : 's'} into invoices.`,
        });
      } else if (approvedCount > 0 && skipped.length > 0) {
        setBanner({
          type: 'warning',
          title: `Approved ${approvedCount} order${approvedCount === 1 ? '' : 's'}; ${skipped.length} skipped due to insufficient stock.`,
          details: skipped.map((s) => `${s.orderNumber}: ${s.reason}`),
        });
      } else {
        setBanner({
          type: 'warning',
          title: 'Selected orders could not be approved due to insufficient stock.',
          details: skipped.map((s) => `${s.orderNumber}: ${s.reason}`),
        });
      }
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        title: err.response?.data?.message || 'Failed to approve selected orders.',
      });
    } finally {
      setApprovingSelected(false);
    }
  };

  const handleApproveSingle = async (order) => {
    setActionId(order._id);
    setBanner(null);
    try {
      const { data } = await api.post(`/orders/${order._id}/approve`, {});
      setBanner({
        type: 'success',
        title: `Order ${order.orderNumber} converted to Invoice ${data.invoice?.invoiceNumber || ''} (${formatINR(
          data.invoice?.grandTotal || 0
        )}).`,
      });
      setDetailOrder(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'warning',
        title: `${order.orderNumber}: ${err.response?.data?.message || 'Could not approve order.'}`,
      });
    } finally {
      setActionId(null);
    }
  };

  const handleUpdateStatus = async (order, nextStatus) => {
    setActionId(order._id);
    setBanner(null);
    try {
      await api.patch(`/orders/${order._id}/status`, { status: nextStatus });
      setBanner({
        type: 'success',
        title: `Order ${order.orderNumber} marked as ${
          nextStatus === 'REJECTED' ? 'Rejected' : nextStatus === 'CANCELLED' ? 'Cancelled' : nextStatus
        }.`,
      });
      setDetailOrder(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        title: err.response?.data?.message || 'Failed to update order status.',
      });
    } finally {
      setActionId(null);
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

  const showingFrom = filteredOrders.length === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + pageSize, filteredOrders.length);

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <span className="font-medium text-slate-700">Sales Orders</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Sales Orders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            App orders become invoices automatically. Orders that could not be billed wait here.
          </p>
        </div>

        <button
          type="button"
          onClick={handleApproveAllWaiting}
          disabled={approvingAll || totalWaitingCount === 0}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4" />
          {approvingAll ? 'Approving...' : `Approve all waiting (${totalWaitingCount})`}
        </button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`mb-4 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : banner.type === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : banner.type === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <div>
              <p className="font-medium">{banner.title}</p>
              {banner.details?.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs opacity-90">
                  {banner.details.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {banner.type === 'success' && (
              <button
                type="button"
                onClick={() => navigate('/invoices')}
                className="text-xs font-semibold underline hover:no-underline"
              >
                View Invoices
              </button>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-medium opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 5 Status Pill Filter Tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = tabCounts[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-[#8B1D24] bg-[#8B1D24] text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4-Column Filter Card */}
      <div className="mb-5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Order Date */}
          <div className="relative" ref={dateMenuRef}>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Order date</label>
            <button
              type="button"
              onClick={() => setDateMenuOpen((prev) => !prev)}
              className="flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 focus:border-[#8B1D24] focus:outline-none"
            >
              <span className="flex items-center gap-2 truncate">
                <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{dateLabel}</span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {dateMenuOpen && (
              <div className="absolute left-0 z-30 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                <div className="space-y-0.5">
                  {DATE_PRESETS.filter((p) => p.key !== 'CUSTOM').map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => {
                        setDatePreset(preset.key);
                        setDateMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs font-medium ${
                        datePreset === preset.key
                          ? 'bg-[#8B1D24]/10 text-[#8B1D24]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Custom range
                  </p>
                  <div className="space-y-1.5 px-1">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => {
                        setCustomStart(e.target.value);
                        setDatePreset('CUSTOM');
                      }}
                      className="h-8 w-full rounded-md border border-slate-200 px-2 text-xs text-slate-700"
                    />
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => {
                        setCustomEnd(e.target.value);
                        setDatePreset('CUSTOM');
                      }}
                      className="h-8 w-full rounded-md border border-slate-200 px-2 text-xs text-slate-700"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Salesman */}
          <div>
            <label htmlFor="so-salesman" className="mb-1.5 block text-xs font-medium text-slate-700">
              Salesman
            </label>
            <select
              id="so-salesman"
              value={salesmanFilter}
              onChange={(e) => setSalesmanFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All salesmen</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name}
                </option>
              ))}
            </select>
          </div>

          {/* Beat */}
          <div>
            <label htmlFor="so-beat" className="mb-1.5 block text-xs font-medium text-slate-700">
              Beat
            </label>
            <select
              id="so-beat"
              value={beatFilter}
              onChange={(e) => setBeatFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All beats</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div>
            <label htmlFor="so-search" className="mb-1.5 block text-xs font-medium text-slate-700">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="so-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Shop, party code or SO-ref"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#8B1D24] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Orders Table & Bulk Selection Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        {/* Table Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:px-5">
          <h2 className="text-base font-semibold text-slate-900">
            Orders ({filteredOrders.length})
          </h2>
          <button
            type="button"
            onClick={handleApproveSelected}
            disabled={selectedIds.length === 0 || approvingSelected}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#8B1D24] px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            {approvingSelected
              ? 'Approving...'
              : selectedIds.length > 0
              ? `Approve selected (${selectedIds.length})`
              : 'Approve selected'}
          </button>
        </div>

        {/* Desktop Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all waiting orders on page"
                    checked={allPageWaitingSelected}
                    disabled={selectableOnPage.length === 0}
                    onChange={toggleSelectAllPage}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24] disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Shop</th>
                <th className="px-4 py-3">Salesman</th>
                <th className="px-4 py-3">Principals</th>
                <th className="px-4 py-3 text-right">Lines</th>
                <th className="px-4 py-3 text-right">Pieces</th>
                <th className="px-4 py-3 text-right" title="Pre-tax, at today's rates">
                  Approx. value
                </th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-400">
                    Loading sales orders...
                  </td>
                </tr>
              ) : paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-1.5">
                      <Package className="h-8 w-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-700">No orders found</p>
                      <p className="text-xs text-slate-400">
                        {activeTab === 'WAITING'
                          ? 'All field orders have been processed into invoices.'
                          : 'Try adjusting your status tab or search filters.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((ord) => {
                  const uiStatus = getUiStatus(ord.status);
                  const badge = STATUS_BADGE_MAP[uiStatus] || STATUS_BADGE_MAP.WAITING;
                  const isWaiting = uiStatus === 'WAITING';
                  const isChecked = selectedIds.includes(ord._id);
                  const principalsLabel =
                    ord.principalNames && ord.principalNames !== '—'
                      ? ord.principalNames
                      : activeCompany?.name || '—';

                  return (
                    <tr
                      key={ord._id}
                      onClick={() => setDetailOrder(ord)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td
                        className="w-10 px-4 py-3.5 align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select order ${ord.orderNumber}`}
                          checked={isChecked}
                          disabled={!isWaiting}
                          onChange={() => toggleSelectRow(ord._id)}
                          className="mt-0.5 h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24] disabled:cursor-not-allowed disabled:opacity-35"
                        />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-mono text-sm font-semibold text-slate-900">
                          {ord.orderNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {formatDate(ord.orderDate)} · {formatRelativeTime(ord.orderDate || ord.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-slate-900">{ord.shopId?.name || '—'}</p>
                        {ord.beatId?.name && (
                          <p className="mt-0.5 text-xs text-slate-400">{ord.beatId.name}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-slate-700">
                        {ord.salesmanId?.name || 'Direct'}
                      </td>
                      <td className="px-4 py-3.5 align-top text-slate-600">{principalsLabel}</td>
                      <td className="px-4 py-3.5 text-right align-top tabular-nums text-slate-700">
                        {ord.items?.length || 0}
                      </td>
                      <td className="px-4 py-3.5 text-right align-top tabular-nums text-slate-700">
                        {ord.totalPieces ??
                          (ord.items || []).reduce((sum, i) => sum + Number(i.totalUnits || 0), 0)}
                      </td>
                      <td
                        className="px-4 py-3.5 text-right align-top font-medium tabular-nums text-slate-900"
                        title="Pre-tax, at today's rates"
                      >
                        {formatINR(ord.approxValue ?? ord.subtotal ?? 0)}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        {isWaiting && ord.stockWarnings?.length > 0 && (
                          <div className="mt-1.5 space-y-0.5">
                            {ord.stockWarnings.slice(0, 2).map((w, idx) => (
                              <p key={idx} className="text-xs leading-snug text-red-600">
                                {w.message}
                              </p>
                            ))}
                            {ord.stockWarnings.length > 2 && (
                              <p className="text-[11px] font-medium text-red-500">
                                +{ord.stockWarnings.length - 2} more stock shortage
                                {ord.stockWarnings.length - 2 === 1 ? '' : 's'}
                              </p>
                            )}
                          </div>
                        )}
                        {uiStatus === 'APPROVED' && ord.convertedInvoiceId?.invoiceNumber && (
                          <p className="mt-1 font-mono text-xs text-emerald-700">
                            → {ord.convertedInvoiceId.invoiceNumber}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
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
              <span>orders</span>
            </label>
            <span className="text-slate-500">
              Showing {showingFrom} to {showingTo} of {filteredOrders.length} orders
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Previous page"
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
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Order Detail Modal / Drawer */}
      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `Order ${detailOrder.orderNumber}` : ''}
        subtitle={
          detailOrder
            ? `${detailOrder.shopId?.name || 'Shop'} · ${formatDate(detailOrder.orderDate)}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {detailOrder && (
          <div className="space-y-4">
            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-400">Status</p>
                <span
                  className={`mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    (STATUS_BADGE_MAP[getUiStatus(detailOrder.status)] || STATUS_BADGE_MAP.WAITING).classes
                  }`}
                >
                  {(STATUS_BADGE_MAP[getUiStatus(detailOrder.status)] || STATUS_BADGE_MAP.WAITING).label}
                </span>
              </div>
              <div>
                <p className="text-slate-400">Salesman</p>
                <p className="mt-1 font-medium text-slate-900">
                  {detailOrder.salesmanId?.name || 'Direct'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Beat</p>
                <p className="mt-1 font-medium text-slate-900">
                  {detailOrder.beatId?.name || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Principals</p>
                <p className="mt-1 font-medium text-slate-900">
                  {detailOrder.principalNames && detailOrder.principalNames !== '—'
                    ? detailOrder.principalNames
                    : activeCompany?.name || '—'}
                </p>
              </div>
            </div>

            {/* Stock Shortage Alert */}
            {getUiStatus(detailOrder.status) === 'WAITING' && detailOrder.stockWarnings?.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-red-600" />
                  Stock shortage prevents automatic billing
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {detailOrder.stockWarnings.map((w, idx) => (
                    <li key={idx}>{w.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Line Items Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Cases</th>
                    <th className="px-3 py-2.5 text-right">Pcs</th>
                    <th className="px-3 py-2.5 text-right">Total Pcs</th>
                    <th className="px-3 py-2.5 text-right">Stock</th>
                    <th className="px-3 py-2.5 text-right">Rate</th>
                    <th className="px-3 py-2.5 text-right">GST</th>
                    <th className="px-3 py-2.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailOrder.items || []).map((item, idx) => {
                    const lowStock =
                      getUiStatus(detailOrder.status) === 'WAITING' &&
                      item.availableStock !== undefined &&
                      item.availableStock < item.totalUnits;
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2.5 text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-900">{item.productName}</p>
                          <p className="text-[11px] text-slate-400">HSN {item.hsnCode}</p>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{item.cases}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{item.looseUnits}</td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                          {item.totalUnits}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-medium tabular-nums ${
                            lowStock ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {item.availableStock ?? '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatINR(item.rate)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{item.gstRate}%</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                          {formatINR(item.lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {detailOrder.notes && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">Notes:</span> {detailOrder.notes}
              </p>
            )}

            {/* Totals & Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center gap-5 text-xs">
                <div>
                  <span className="text-slate-500">Pre-tax value: </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatINR(detailOrder.approxValue ?? detailOrder.subtotal ?? 0)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Est. GST: </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatINR(detailOrder.taxAmount ?? 0)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Est. Total: </span>
                  <span className="font-bold text-[#8B1D24] tabular-nums">
                    {formatINR(detailOrder.totalAmount ?? 0)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {getUiStatus(detailOrder.status) === 'WAITING' ? (
                  <>
                    <button
                      type="button"
                      disabled={actionId === detailOrder._id}
                      onClick={() => handleUpdateStatus(detailOrder, 'REJECTED')}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={actionId === detailOrder._id}
                      onClick={() => handleApproveSingle(detailOrder)}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#8B1D24] px-3.5 text-xs font-medium text-white shadow-sm hover:bg-[#73161C] disabled:opacity-50"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      {actionId === detailOrder._id ? 'Approving...' : 'Approve / Convert to Invoice'}
                    </button>
                  </>
                ) : detailOrder.convertedInvoiceId?.invoiceNumber ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/invoices?search=${detailOrder.convertedInvoiceId.invoiceNumber}`)}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#8B1D24] px-3.5 text-xs font-medium text-white shadow-sm hover:bg-[#73161C]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    View Invoice ({detailOrder.convertedInvoiceId.invoiceNumber})
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
