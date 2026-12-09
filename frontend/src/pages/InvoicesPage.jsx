import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Download,
  Plus,
  FileText,
  CheckCircle2,
  Clock,
  XCircle,
  IndianRupee,
  Filter,
  Search,
  Printer,
  Eye,
  MoreVertical,
  Columns,
  Trash2,
  Check,
  Ban,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatCompactINR, formatDate, formatINR, toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';
import InvoicePrintView from '../components/InvoicePrintView';

const STATUS_BADGE = {
  Paid: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  Pending: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  'Partially Paid': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  Overdue: 'bg-rose-50 text-[#8B1D24] ring-1 ring-inset ring-[#8B1D24]/25',
  Cancelled: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-300',
};

const PAYMENT_BADGE = {
  Paid: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  Partial: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  Pending: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-300',
  Refunded: 'bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-600/20',
};

const DEFAULT_FILTERS = {
  search: '',
  dateRange: 'ALL',
  startDate: '',
  endDate: '',
  principalId: '',
  shopSearch: '',
  beatId: '',
  invoiceNo: '',
  status: 'ALL',
  paymentStatus: 'ALL',
  minAmount: '',
  maxAmount: '',
  supplyType: 'ALL',
  salesmanId: '',
};

const getNormalizedStatus = (inv) => {
  if (inv.status === 'CANCELLED') return 'Cancelled';
  if (inv.status === 'PAID') return 'Paid';
  const now = new Date();
  const isOverdue =
    inv.status === 'OVERDUE' ||
    ((inv.status === 'UNPAID' || inv.status === 'PARTIAL') &&
      inv.dueDate &&
      new Date(inv.dueDate) < now);
  if (isOverdue) return 'Overdue';
  if (inv.status === 'PARTIAL') return 'Partially Paid';
  return 'Pending';
};

const getPaymentBadgeLabel = (inv) => {
  if (inv.status === 'CANCELLED' && inv.amountPaid > 0) return 'Refunded';
  if (inv.status === 'PAID' || inv.balanceDue <= 0) return 'Paid';
  if (inv.amountPaid > 0) return 'Partial';
  return 'Pending';
};

export default function InvoicesPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const { id: routeInvoiceId } = useParams();
  const [searchParams] = useSearchParams();

  const [invoices, setInvoices] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [shops, setShops] = useState([]);
  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [loading, setLoading] = useState(true);

  const filterStorageKey = activeCompany?._id ? `invoicehub_inv_filter_${activeCompany._id}` : null;

  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    search: searchParams.get('search') || '',
  }));
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [activeKpiFilter, setActiveKpiFilter] = useState('ALL'); // 'ALL' | 'PAID' | 'PENDING' | 'OVERDUE'
  const [savedNotice, setSavedNotice] = useState('');

  // Selection, Sorting, Pagination, Columns
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [sortBy, setSortBy] = useState('newest');
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState({
    principal: true,
    beat: true,
    payment: true,
  });

  // Menus & Modals
  const [exportOpen, setExportOpen] = useState(false);
  const [moreToolbarOpen, setMoreToolbarOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState(null);
  const [shopDropOpen, setShopDropOpen] = useState(false);

  const [printInvoicesList, setPrintInvoicesList] = useState([]);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  const exportRef = useRef(null);
  const moreRef = useRef(null);
  const colRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreToolbarOpen(false);
      if (colRef.current && !colRef.current.contains(e.target)) setColumnsOpen(false);
      setRowMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!filterStorageKey) return;
    try {
      const saved = localStorage.getItem(filterStorageKey);
      if (saved && !searchParams.get('search')) {
        setFilters({ ...DEFAULT_FILTERS, ...JSON.parse(saved) });
      }
    } catch {
      // ignore invalid saved filter
    }
  }, [filterStorageKey, searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, prinRes, shopRes, beatRes, smRes] = await Promise.all([
        api.get('/invoices'),
        api.get('/masters/principals'),
        api.get('/shops'),
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
      ]);
      setInvoices(invRes.data.invoices || []);
      setPrincipals(prinRes.data.items || []);
      setShops(shopRes.data.shops || []);
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Compute Summary KPI metrics across all company invoices
  const kpiStats = useMemo(() => {
    let paidCount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    let overdueCount = 0;
    let overdueAmount = 0;
    let totalRevenue = 0;

    for (const inv of invoices) {
      const norm = getNormalizedStatus(inv);
      if (norm !== 'Cancelled') {
        totalRevenue += inv.grandTotal || 0;
      }
      if (norm === 'Paid') {
        paidCount += 1;
      } else if (norm === 'Overdue') {
        overdueCount += 1;
        overdueAmount += inv.balanceDue || 0;
      } else if (norm === 'Pending' || norm === 'Partially Paid') {
        pendingCount += 1;
        pendingAmount += inv.balanceDue || 0;
      }
    }

    return {
      totalCount: invoices.length,
      paidCount,
      pendingCount,
      pendingAmount,
      overdueCount,
      overdueAmount,
      totalRevenue,
    };
  }, [invoices]);

  // Apply Filters & Sort
  const filteredInvoices = useMemo(() => {
    const now = new Date();
    const q = filters.search.trim().toLowerCase();
    const invNoQ = filters.invoiceNo.trim().toLowerCase();
    const shopQ = filters.shopSearch.trim().toLowerCase();

    let startD = filters.startDate ? new Date(filters.startDate) : null;
    let endD = filters.endDate ? new Date(filters.endDate) : null;
    if (filters.dateRange === 'TODAY') {
      startD = new Date(now);
      endD = new Date(now);
    } else if (filters.dateRange === '7D') {
      startD = new Date(now);
      startD.setDate(startD.getDate() - 7);
      endD = new Date(now);
    } else if (filters.dateRange === '30D') {
      startD = new Date(now);
      startD.setDate(startD.getDate() - 30);
      endD = new Date(now);
    } else if (filters.dateRange === 'MONTH') {
      startD = new Date(now.getFullYear(), now.getMonth(), 1);
      endD = new Date(now);
    }
    if (startD) startD.setHours(0, 0, 0, 0);
    if (endD) endD.setHours(23, 59, 59, 999);

    const list = invoices.filter((inv) => {
      const normStatus = getNormalizedStatus(inv);
      const payStatus = getPaymentBadgeLabel(inv);

      // KPI quick filter
      if (activeKpiFilter === 'PAID' && normStatus !== 'Paid') return false;
      if (activeKpiFilter === 'PENDING' && normStatus !== 'Pending' && normStatus !== 'Partially Paid')
        return false;
      if (activeKpiFilter === 'OVERDUE' && normStatus !== 'Overdue') return false;

      if (q) {
        const hay = `${inv.invoiceNumber} ${inv.shopName} ${inv.shopGstin || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (invNoQ && !inv.invoiceNumber?.toLowerCase().includes(invNoQ)) return false;
      if (shopQ && !inv.shopName?.toLowerCase().includes(shopQ)) return false;
      if (filters.principalId && inv.resolvedPrincipalId !== filters.principalId) return false;
      if (filters.beatId && (inv.beatId?._id || inv.beatId) !== filters.beatId) return false;
      if (filters.salesmanId && (inv.salesmanId?._id || inv.salesmanId) !== filters.salesmanId)
        return false;
      if (filters.supplyType !== 'ALL' && inv.supplyType !== filters.supplyType) return false;

      if (startD || endD) {
        const d = new Date(inv.invoiceDate);
        if (startD && d < startD) return false;
        if (endD && d > endD) return false;
      }

      if (filters.status !== 'ALL') {
        if (filters.status === 'PENDING_OR_PARTIAL') {
          if (normStatus !== 'Pending' && normStatus !== 'Partially Paid') return false;
        } else if (normStatus !== filters.status) {
          return false;
        }
      }

      if (filters.paymentStatus !== 'ALL' && payStatus !== filters.paymentStatus) return false;

      if (filters.minAmount !== '' && inv.grandTotal < Number(filters.minAmount)) return false;
      if (filters.maxAmount !== '' && inv.grandTotal > Number(filters.maxAmount)) return false;

      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.invoiceDate) - new Date(b.invoiceDate);
      if (sortBy === 'amt_desc') return (b.grandTotal || 0) - (a.grandTotal || 0);
      if (sortBy === 'amt_asc') return (a.grandTotal || 0) - (b.grandTotal || 0);
      if (sortBy === 'due_date') return new Date(a.dueDate || 0) - new Date(b.dueDate || 0);
      if (sortBy === 'inv_desc') return (b.invoiceNumber || '').localeCompare(a.invoiceNumber || '');
      if (sortBy === 'shop_az') return (a.shopName || '').localeCompare(b.shopName || '');
      return new Date(b.invoiceDate) - new Date(a.invoiceDate);
    });

    return sorted;
  }, [invoices, filters, activeKpiFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, activeKpiFilter, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedInvoices = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredInvoices.slice(start, start + pageSize);
  }, [filteredInvoices, safePage, pageSize]);

  const handleKpiClick = (target) => {
    setActiveKpiFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const handleSaveFilter = () => {
    if (filterStorageKey) {
      localStorage.setItem(filterStorageKey, JSON.stringify(filters));
      setSavedNotice('Filter saved');
      setTimeout(() => setSavedNotice(''), 2000);
    }
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setActiveKpiFilter('ALL');
    if (filterStorageKey) localStorage.removeItem(filterStorageKey);
  };

  const toggleSelectRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const allChecked =
      paginatedInvoices.length > 0 && paginatedInvoices.every((i) => selectedIds.has(i._id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const inv of paginatedInvoices) {
        if (allChecked) next.delete(inv._id);
        else next.add(inv._id);
      }
      return next;
    });
  };

  const handleExport = (onlySelected = false) => {
    const rows = onlySelected
      ? filteredInvoices.filter((i) => selectedIds.has(i._id))
      : filteredInvoices;
    downloadCSV(
      `Invoices-${activeCompany?.invoicePrefix || 'Export'}-${toInputDate()}.csv`,
      ['Invoice No.', 'Date', 'Shop', 'GSTIN', 'Principal', 'Beat', 'Taxable', 'GST', 'Amount', 'Balance Due', 'Status', 'Payment'],
      rows.map((inv) => [
        inv.invoiceNumber,
        formatDate(inv.invoiceDate),
        inv.shopName,
        inv.shopGstin || 'B2C',
        inv.principalName || '—',
        inv.beatId?.name || 'Direct',
        inv.subtotal,
        inv.totalTax,
        inv.grandTotal,
        inv.balanceDue,
        getNormalizedStatus(inv),
        getPaymentBadgeLabel(inv),
      ])
    );
    setExportOpen(false);
    setMoreToolbarOpen(false);
  };

  const openPrintForIds = async (ids) => {
    if (!ids.length) return;
    try {
      const responses = await Promise.all(ids.map((id) => api.get(`/invoices/${id}`)));
      setPrintInvoicesList(responses.map((r) => r.data.invoice));
      setPrintModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (routeInvoiceId) {
      openPrintForIds([routeInvoiceId]);
    }
  }, [routeInvoiceId]);

  const handlePrintTodaysBills = () => {
    const todayStr = toInputDate();
    const todayIds = invoices
      .filter((inv) => toInputDate(inv.invoiceDate) === todayStr)
      .map((inv) => inv._id);
    if (todayIds.length === 0) {
      alert('No bills generated today.');
      return;
    }
    openPrintForIds(todayIds);
  };

  const handleMarkPaid = async (invId) => {
    try {
      await api.patch(`/invoices/${invId}`, { status: 'PAID', mode: 'Cash' });
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update invoice');
    }
  };

  const handleCancelInvoice = async (invId) => {
    if (!window.confirm('Cancel this invoice and restore stock?')) return;
    try {
      await api.patch(`/invoices/${invId}`, { status: 'CANCELLED' });
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel invoice');
    }
  };

  const handleDeleteInvoice = async (invId) => {
    if (!window.confirm('Permanently delete this invoice and restore stock?')) return;
    try {
      await api.delete(`/invoices/${invId}`);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(invId);
        return next;
      });
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete invoice');
    }
  };

  const handleBulkMarkPaid = async () => {
    const ids = Array.from(selectedIds);
    for (const id of ids) {
      await api.patch(`/invoices/${id}`, { status: 'PAID', mode: 'Cash' }).catch(() => {});
    }
    setMoreToolbarOpen(false);
    setSelectedIds(new Set());
    await loadData();
  };

  // Pagination range numbers
  const pageNumbers = useMemo(() => {
    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || Math.abs(p - safePage) <= 1) {
        pages.push(p);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }
    return pages;
  }, [totalPages, safePage]);

  const startIndex = filteredInvoices.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, filteredInvoices.length);

  return (
    <div className="space-y-0">
      {/* 1. Page Header & Breadcrumb */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
            <Link to="/" className="hover:text-[#8B1D24] font-medium">
              Dashboard
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-700 font-medium">Invoices</span>
          </nav>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-slate-900 leading-tight">
            Invoices
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            View, search and manage all your invoices
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Export Dropdown */}
          <div className="relative" ref={exportRef}>
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              className="inline-flex items-center gap-2 border border-slate-200 bg-white hover:bg-slate-50 h-10 px-4 rounded-lg text-xs font-semibold text-slate-700 shadow-sm transition-colors"
            >
              <Download className="w-4 h-4 text-slate-500" />
              Export
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => handleExport(false)}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-700"
                >
                  Export CSV ({filteredInvoices.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleExport(false)}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-700"
                >
                  Export Excel (.csv)
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/invoices/new')}
            className="inline-flex items-center gap-1.5 bg-[#8B1D24] hover:bg-[#73161C] text-white h-10 px-4 rounded-lg text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* 2. 5 Summary KPI Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-6 2xl:grid-cols-5">
        {/* 1. Total Invoices */}
        <button
          type="button"
          onClick={() => handleKpiClick('ALL')}
          className={`md:col-span-2 2xl:col-span-1 text-left bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm transition-all flex items-start justify-between gap-2 ${
            activeKpiFilter === 'ALL' ? 'ring-2 ring-[#8B1D24]/40' : 'hover:border-slate-300'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Invoices</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{kpiStats.totalCount}</p>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">All issued bills</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#8B1D24]/10 text-[#8B1D24] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </button>

        {/* 2. Paid */}
        <button
          type="button"
          onClick={() => handleKpiClick('PAID')}
          className={`md:col-span-2 2xl:col-span-1 text-left bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm transition-all flex items-start justify-between gap-2 ${
            activeKpiFilter === 'PAID' ? 'ring-2 ring-[#8B1D24]/40' : 'hover:border-slate-300'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Paid</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{kpiStats.paidCount}</p>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">
              {kpiStats.totalCount > 0
                ? `${Math.round((kpiStats.paidCount / kpiStats.totalCount) * 100)}% settled`
                : '0% settled'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>

        {/* 3. Pending */}
        <button
          type="button"
          onClick={() => handleKpiClick('PENDING')}
          className={`md:col-span-2 2xl:col-span-1 text-left bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm transition-all flex items-start justify-between gap-2 ${
            activeKpiFilter === 'PENDING' ? 'ring-2 ring-[#8B1D24]/40' : 'hover:border-slate-300'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Pending</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{kpiStats.pendingCount}</p>
            <p className="text-[11px] text-amber-700 font-medium mt-1 tabular-nums truncate">
              {formatINR(kpiStats.pendingAmount)} due
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </button>

        {/* 4. Overdue */}
        <button
          type="button"
          onClick={() => handleKpiClick('OVERDUE')}
          className={`md:col-span-3 2xl:col-span-1 text-left bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm transition-all flex items-start justify-between gap-2 ${
            activeKpiFilter === 'OVERDUE' ? 'ring-2 ring-[#8B1D24]/40' : 'hover:border-slate-300'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Overdue</p>
            <p className="text-2xl font-bold text-[#8B1D24] mt-1 tabular-nums">{kpiStats.overdueCount}</p>
            <p className="text-[11px] text-[#8B1D24] font-medium mt-1 tabular-nums truncate">
              {formatINR(kpiStats.overdueAmount)} overdue
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#8B1D24] flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
        </button>

        {/* 5. Total Revenue */}
        <div
          onClick={() => handleKpiClick('ALL')}
          className="col-span-2 md:col-span-3 2xl:col-span-1 cursor-pointer bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm hover:border-slate-300 transition-all flex items-start justify-between gap-2"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Total Revenue</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums truncate">
              {formatCompactINR(kpiStats.totalRevenue)}
            </p>
            <p className="text-[11px] text-violet-700 font-medium mt-1 tabular-nums truncate">
              {formatINR(kpiStats.totalRevenue)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Collapsible Multi-Field Filters Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm mb-5 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500" />
            <span className="text-sm font-semibold text-slate-900">Filters</span>
            {savedNotice && (
              <span className="text-[11px] font-medium text-emerald-600 ml-2">{savedNotice}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveFilter}
              className="px-2.5 py-1 rounded-md text-xs font-semibold text-[#8B1D24] hover:bg-rose-50 transition-colors"
            >
              Save Filter
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-label="Toggle filters"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              {filtersOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {filtersOpen && (
          <div className="grid gap-4 border-t border-slate-100 px-4 pb-5 pt-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
            {/* Search */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Search</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                  placeholder="Invoice no, shop, party code, GSTIN…"
                  className="w-full h-10 pl-8 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                />
              </div>
            </div>

            {/* Date Range */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Date Range</label>
              <select
                value={filters.dateRange}
                onChange={(e) => setFilters({ ...filters, dateRange: e.target.value })}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
              >
                <option value="ALL">All dates</option>
                <option value="TODAY">Today</option>
                <option value="7D">Last 7 Days</option>
                <option value="MONTH">This Month</option>
                <option value="30D">Last 30 Days</option>
                <option value="CUSTOM">Custom Range</option>
              </select>
            </div>

            {/* Principal */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Principal</label>
              <select
                value={filters.principalId}
                onChange={(e) => setFilters({ ...filters, principalId: e.target.value })}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
              >
                <option value="">All principals</option>
                {principals.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Shop (Searchable) */}
            <div className="relative">
              <label className="block text-xs font-medium text-slate-600 mb-1">Shop</label>
              <input
                type="text"
                value={filters.shopSearch}
                onFocus={() => setShopDropOpen(true)}
                onBlur={() => setTimeout(() => setShopDropOpen(false), 150)}
                onChange={(e) => {
                  setFilters({ ...filters, shopSearch: e.target.value });
                  setShopDropOpen(true);
                }}
                placeholder="Search shop…"
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
              />
              {shopDropOpen && shops.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto z-30 py-1">
                  {shops
                    .filter((s) =>
                      s.name.toLowerCase().includes(filters.shopSearch.trim().toLowerCase())
                    )
                    .slice(0, 8)
                    .map((s) => (
                      <button
                        key={s._id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setFilters({ ...filters, shopSearch: s.name });
                          setShopDropOpen(false);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 text-slate-800"
                      >
                        {s.name}
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Beat */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Beat</label>
              <select
                value={filters.beatId}
                onChange={(e) => setFilters({ ...filters, beatId: e.target.value })}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
              >
                <option value="">All beats</option>
                {beats.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Invoice No. */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Invoice No.</label>
              <input
                type="text"
                value={filters.invoiceNo}
                onChange={(e) => setFilters({ ...filters, invoiceNo: e.target.value })}
                placeholder="Enter invoice number…"
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
              />
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
              <select
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
              >
                <option value="ALL">All Status</option>
                <option value="Pending">Pending</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
                <option value="Cancelled">Cancelled</option>
                <option value="PENDING_OR_PARTIAL">Pending + Partially Paid</option>
              </select>
            </div>

            {/* Payment Status */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Payment Status</label>
              <select
                value={filters.paymentStatus}
                onChange={(e) => setFilters({ ...filters, paymentStatus: e.target.value })}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
              >
                <option value="ALL">All Payment Status</option>
                <option value="Pending">Pending</option>
                <option value="Partial">Partial</option>
                <option value="Paid">Paid</option>
                <option value="Refunded">Refunded</option>
              </select>
            </div>

            {/* Amount Range (₹) */}
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Amount Range (₹)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  value={filters.minAmount}
                  onChange={(e) => setFilters({ ...filters, minAmount: e.target.value })}
                  placeholder="Min"
                  className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#8B1D24]"
                />
                <span className="text-slate-400">–</span>
                <input
                  type="number"
                  min="0"
                  value={filters.maxAmount}
                  onChange={(e) => setFilters({ ...filters, maxAmount: e.target.value })}
                  placeholder="Max"
                  className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#8B1D24]"
                />
              </div>
            </div>

            {filters.dateRange === 'CUSTOM' && (
              <div className="lg:col-span-1 grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">From</label>
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                    className="w-full h-10 px-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">To</label>
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                    className="w-full h-10 px-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* More Filters button */}
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setMoreFiltersOpen((o) => !o)}
                className="h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 w-full text-xs font-semibold text-slate-700 transition-colors"
              >
                {moreFiltersOpen ? 'Hide Extra Filters' : 'More Filters'}
              </button>
            </div>

            {moreFiltersOpen && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">GST Supply Type</label>
                  <select
                    value={filters.supplyType}
                    onChange={(e) => setFilters({ ...filters, supplyType: e.target.value })}
                    className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="ALL">All Supply Types</option>
                    <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                    <option value="INTER_STATE">Inter-State (IGST)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Salesman</label>
                  <select
                    value={filters.salesmanId}
                    onChange={(e) => setFilters({ ...filters, salesmanId: e.target.value })}
                    className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">All Salesmen</option>
                    {salesmen.map((sm) => (
                      <option key={sm._id} value={sm._id}>
                        {sm.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* 4. Invoices Data Table & Bulk Actions Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Toolbar Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 tabular-nums">
            Invoices ({filteredInvoices.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintTodaysBills}
              className="inline-flex items-center gap-1.5 bg-[#8B1D24] hover:bg-[#73161C] text-white h-8 px-3 text-xs font-semibold rounded-lg shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print today&apos;s bills
            </button>

            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => openPrintForIds(Array.from(selectedIds))}
              className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-semibold text-slate-700 rounded-lg disabled:opacity-45"
            >
              Print selected ({selectedIds.size})
            </button>

            {/* More Dropdown */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreToolbarOpen((o) => !o)}
                className="inline-flex items-center gap-1 border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-semibold text-slate-700 rounded-lg"
              >
                More
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
              {moreToolbarOpen && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 text-xs">
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={handleBulkMarkPaid}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-700 disabled:opacity-45"
                  >
                    Mark Selected Paid
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={() => handleExport(true)}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 font-medium text-slate-700 disabled:opacity-45"
                  >
                    Export Selected CSV
                  </button>
                </div>
              )}
            </div>

            {/* Columns Toggle */}
            <div className="relative" ref={colRef}>
              <button
                type="button"
                onClick={() => setColumnsOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-semibold text-slate-700 rounded-lg"
              >
                <Columns className="w-3.5 h-3.5 text-slate-500" />
                Columns
              </button>
              {columnsOpen && (
                <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl p-2.5 z-40 text-xs space-y-1.5">
                  {[
                    { key: 'principal', label: 'Principal' },
                    { key: 'beat', label: 'Beat' },
                    { key: 'payment', label: 'Payment' },
                  ].map((col) => (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={visibleCols[col.key]}
                        onChange={() =>
                          setVisibleCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                        }
                        className="accent-[#8B1D24]"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-8 px-2.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-[#8B1D24]"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amt_desc">Amount: High to Low</option>
              <option value="amt_asc">Amount: Low to High</option>
              <option value="due_date">Due Date</option>
              <option value="inv_desc">Invoice No. (desc)</option>
              <option value="shop_az">Shop (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={
                      paginatedInvoices.length > 0 &&
                      paginatedInvoices.every((i) => selectedIds.has(i._id))
                    }
                    onChange={toggleSelectAllOnPage}
                    className="accent-[#8B1D24]"
                  />
                </th>
                <th className="px-3 py-3 font-semibold">Invoice No.</th>
                <th className="px-3 py-3 font-semibold">Date</th>
                <th className="px-3 py-3 font-semibold">Shop</th>
                {visibleCols.principal && <th className="px-3 py-3 font-semibold">Principal</th>}
                {visibleCols.beat && <th className="px-3 py-3 font-semibold">Beat</th>}
                <th className="px-3 py-3 font-semibold text-right">Amount (₹)</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                {visibleCols.payment && <th className="px-3 py-3 font-semibold">Payment</th>}
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : paginatedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    No invoices match your filters.
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => {
                  const normStatus = getNormalizedStatus(inv);
                  const payStatus = getPaymentBadgeLabel(inv);
                  return (
                    <tr key={inv._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(inv._id)}
                          onChange={() => toggleSelectRow(inv._id)}
                          className="accent-[#8B1D24]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/invoices/${inv._id}`)}
                          className="font-semibold text-sky-800 hover:text-[#8B1D24] hover:underline"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="px-3 py-3 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900">{inv.shopName}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {inv.shopGstin || 'B2C Unregistered'}
                        </p>
                      </td>
                      {visibleCols.principal && (
                        <td className="px-3 py-3 text-slate-700">{inv.principalName || '—'}</td>
                      )}
                      {visibleCols.beat && (
                        <td className="px-3 py-3 text-slate-600">{inv.beatId?.name || 'Direct'}</td>
                      )}
                      <td className="px-3 py-3 text-right font-bold text-slate-900">
                        {formatINR(inv.grandTotal)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            STATUS_BADGE[normStatus] || STATUS_BADGE.Pending
                          }`}
                        >
                          {normStatus}
                        </span>
                      </td>
                      {visibleCols.payment && (
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              PAYMENT_BADGE[payStatus] || PAYMENT_BADGE.Pending
                            }`}
                          >
                            {payStatus}
                          </span>
                        </td>
                      )}
                      <td className="px-4 py-3 text-right relative">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openPrintForIds([inv._id])}
                            title="View Invoice"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrintForIds([inv._id])}
                            title="Print PDF"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#8B1D24] hover:bg-rose-50"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRowMenuId((cur) => (cur === inv._id ? null : inv._id));
                            }}
                            title="More actions"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {rowMenuId === inv._id && (
                          <div
                            onMouseDown={(e) => e.stopPropagation()}
                            className="absolute right-4 mt-1 w-40 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-40 text-left text-xs"
                          >
                            {normStatus !== 'Paid' && normStatus !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRowMenuId(null);
                                  handleMarkPaid(inv._id);
                                }}
                                className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-emerald-700 font-medium"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Mark Paid
                              </button>
                            )}
                            {normStatus !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRowMenuId(null);
                                  handleCancelInvoice(inv._id);
                                }}
                                className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Cancel Bill
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRowMenuId(null);
                                handleDeleteInvoice(inv._id);
                              }}
                              className="w-full px-3 py-2 hover:bg-rose-50 flex items-center gap-2 text-[#8B1D24] font-medium"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List (md:hidden) */}
        <div className="md:hidden divide-y divide-slate-100">
          {paginatedInvoices.map((inv) => {
            const normStatus = getNormalizedStatus(inv);
            return (
              <div key={inv._id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(inv._id)}
                      onChange={() => toggleSelectRow(inv._id)}
                      className="mt-1 accent-[#8B1D24]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{inv.shopName}</p>
                      <p className="text-[11px] text-slate-500">
                        {inv.invoiceNumber} · {formatDate(inv.invoiceDate)} · {inv.principalName}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                    {formatINR(inv.grandTotal)}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      STATUS_BADGE[normStatus] || STATUS_BADGE.Pending
                    }`}
                  >
                    {normStatus}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openPrintForIds([inv._id])}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openPrintForIds([inv._id])}
                      className="p-1.5 rounded-lg border border-slate-200 text-[#8B1D24]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pagination Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span>Show</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 px-2 border border-slate-200 rounded-lg bg-white text-xs font-semibold text-slate-800"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span>invoices</span>
            </div>
            <span className="text-slate-400">·</span>
            <span className="tabular-nums">
              Showing {startIndex} to {endIndex} of {filteredInvoices.length} invoices
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {pageNumbers.map((p, i) =>
              p === '...' ? (
                <span key={`dots-${i}`} className="px-2 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className={`h-8 min-w-[32px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                    p === safePage
                      ? 'bg-[#8B1D24] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              )
            )}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Print / Preview Modal (Single or Multi-Select) */}
      <Modal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={
          printInvoicesList.length > 1
            ? `Print ${printInvoicesList.length} Invoices`
            : `Invoice ${printInvoicesList[0]?.invoiceNumber || ''}`
        }
        subtitle="Preview or print A4 Tax Invoice / 80mm Thermal Slip"
        maxWidth="max-w-4xl"
      >
        <div className="space-y-8">
          {printInvoicesList.map((inv, idx) => (
            <div key={inv._id} className={idx > 0 ? 'pt-6 border-t border-dashed border-slate-300' : ''}>
              <InvoicePrintView invoice={inv} company={activeCompany} />
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
