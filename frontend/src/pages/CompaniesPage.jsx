import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  Search,
  MoreVertical,
  FileText,
  IndianRupee,
  Users,
  Package,
  Pencil,
  ArrowLeft,
  Save,
  Power,
  ArrowRightCircle,
  CheckCircle2,
  AlertTriangle,
  Building2,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/formatters';

const formatCurrency = (val) =>
  `₹ ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getInitials = (name) => {
  if (!name) return 'C';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const EMPTY_COMPANY = {
  name: '',
  legalName: '',
  gstin: '',
  stateCode: '27',
  stateName: 'Maharashtra',
  address: '',
  city: '',
  pincode: '',
  phone: '',
  email: '',
  invoicePrefix: 'INV',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  isActive: true,
};

export default function CompaniesPage() {
  const { id: settingsCompanyId } = useParams();
  const navigate = useNavigate();
  const { activeCompany, switchCompany, refreshCompanies } = useAuth();

  const [companies, setCompanies] = useState([]);
  const [totals, setTotals] = useState({
    companiesCount: 0,
    totalInvoices: 0,
    totalBilled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [menuOpenId, setMenuOpenId] = useState(null);

  // Settings view state (/companies/:id)
  const [settingsForm, setSettingsForm] = useState(EMPTY_COMPANY);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);

  useEffect(() => {
    const handleOutside = () => setMenuOpenId(null);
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

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const res = await requestWithRetry(() => api.get('/companies'));
      const list = res.data?.companies || [];
      setCompanies(list);
      if (res.data?.totals) {
        setTotals(res.data.totals);
      } else {
        setTotals({
          companiesCount: list.length,
          totalInvoices: list.reduce((sum, c) => sum + Number(c.invoicesCount || 0), 0),
          totalBilled: list.reduce((sum, c) => sum + Number(c.billedAmount || 0), 0),
        });
      }
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load companies.');
    } finally {
      setLoading(false);
    }
  }, [requestWithRetry]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    if (!settingsCompanyId) return;
    let mounted = true;
    const loadDetail = async () => {
      setSettingsLoading(true);
      setErrorBanner('');
      try {
        const res = await requestWithRetry(() => api.get(`/companies/${settingsCompanyId}`));
        const comp = res.data?.company;
        if (mounted && comp) {
          setSettingsForm({
            name: comp.name || '',
            legalName: comp.legalName || '',
            gstin: comp.gstin || '',
            stateCode: comp.stateCode || '27',
            stateName: comp.stateName || 'Maharashtra',
            address: comp.address || '',
            city: comp.city || '',
            pincode: comp.pincode || '',
            phone: comp.phone || '',
            email: comp.email || '',
            invoicePrefix: comp.invoicePrefix || 'INV',
            bankName: comp.bankName || '',
            accountNumber: comp.accountNumber || '',
            ifscCode: comp.ifscCode || '',
            isActive: comp.isActive !== false,
          });
        }
      } catch (err) {
        if (mounted) {
          setErrorBanner(err?.response?.data?.message || 'Failed to load company settings.');
        }
      } finally {
        if (mounted) setSettingsLoading(false);
      }
    };
    loadDetail();
    return () => {
      mounted = false;
    };
  }, [settingsCompanyId, requestWithRetry]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      const isAct = c.isActive !== false;
      if (statusFilter === 'ACTIVE' && !isAct) return false;
      if (statusFilter === 'INACTIVE' && isAct) return false;
      if (!q) return true;
      return (
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.gstin || '').toLowerCase().includes(q) ||
        String(c.city || '').toLowerCase().includes(q) ||
        String(c.stateName || '').toLowerCase().includes(q)
      );
    });
  }, [companies, search, statusFilter]);

  const handleToggleActive = async (comp) => {
    setMenuOpenId(null);
    const nextActive = comp.isActive === false;
    try {
      await api.put(`/companies/${comp._id}`, { isActive: nextActive });
      await Promise.all([loadCompanies(), refreshCompanies()]);
      setSuccessBanner(`${comp.name} marked ${nextActive ? 'Active' : 'Inactive'}.`);
      setTimeout(() => setSuccessBanner(''), 3000);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to update company status.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settingsCompanyId) return;
    setSettingsSaving(true);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      await api.put(`/companies/${settingsCompanyId}`, settingsForm);
      await Promise.all([loadCompanies(), refreshCompanies()]);
      setSuccessBanner('Company settings saved.');
      setTimeout(() => setSuccessBanner(''), 3000);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to save company settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleStateChange = (code) => {
    const found = INDIAN_STATES.find((s) => s.code === code);
    setSettingsForm((prev) => ({
      ...prev,
      stateCode: code,
      stateName: found ? found.name : prev.stateName,
    }));
  };

  // Company Settings Detail View (/companies/:id)
  if (settingsCompanyId) {
    return (
      <div className="mx-auto max-w-[1200px]">
        <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link to="/" className="hover:text-slate-800">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <Link to="/companies" className="hover:text-slate-800">
            Companies
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium text-slate-700">
            {settingsForm.name || 'Company Settings'}
          </span>
        </nav>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
              Company Settings
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Billing profile, GSTIN, address and invoice numbering for{' '}
              {settingsForm.name || 'this company'}.
            </p>
          </div>
          <Link
            to="/companies"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Companies
          </Link>
        </div>

        {successBanner && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successBanner}</span>
          </div>
        )}
        {errorBanner && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="card p-5 sm:p-6">
          {settingsLoading ? (
            <p className="py-12 text-center text-sm text-slate-500">Loading company settings…</p>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Company Name<span className="text-red-600">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={settingsForm.name}
                    onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Legal / Registered Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.legalName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, legalName: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    GSTIN<span className="text-red-600">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={15}
                    value={settingsForm.gstin}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, gstin: e.target.value.toUpperCase() })
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    State<span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={settingsForm.stateCode}
                      onChange={(e) => handleStateChange(e.target.value)}
                      className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.code} - {st.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">City</label>
                  <input
                    type="text"
                    value={settingsForm.city}
                    onChange={(e) => setSettingsForm({ ...settingsForm, city: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Pincode</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={settingsForm.pincode}
                    onChange={(e) => setSettingsForm({ ...settingsForm, pincode: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Address</label>
                  <input
                    type="text"
                    value={settingsForm.address}
                    onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={settingsForm.phone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={settingsForm.email}
                    onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Invoice Prefix
                  </label>
                  <input
                    type="text"
                    value={settingsForm.invoicePrefix}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        invoicePrefix: e.target.value.toUpperCase(),
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                  <div className="relative">
                    <select
                      value={settingsForm.isActive ? 'ACTIVE' : 'INACTIVE'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, isActive: e.target.value === 'ACTIVE' })
                      }
                      className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Bank Name</label>
                  <input
                    type="text"
                    value={settingsForm.bankName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankName: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={settingsForm.accountNumber}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, accountNumber: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">IFSC Code</label>
                  <input
                    type="text"
                    value={settingsForm.ifscCode}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, ifscCode: e.target.value.toUpperCase() })
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => navigate('/companies')}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settingsSaving}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white hover:bg-[#74161c] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {settingsSaving ? 'Saving…' : 'Save Settings'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-slate-800">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">Companies</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
          Companies
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {totals.companiesCount} {totals.companiesCount === 1 ? 'company' : 'companies'} ·{' '}
          {totals.totalInvoices.toLocaleString('en-IN')} invoices ·{' '}
          {formatCurrency(totals.totalBilled)} billed
        </p>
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
            onClick={loadCompanies}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, GSTIN or city…"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
          />
        </div>

        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-700 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15 sm:w-48"
          >
            <option value="">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>
      </div>

      {/* Company Cards Grid */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card h-64 animate-pulse bg-white p-5" />
          ))}
        </div>
      ) : filteredCompanies.length === 0 ? (
        <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
          <Building2 className="mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No companies match your filters</p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing the search query or status filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCompanies.map((comp) => {
            const isCurrent = comp._id === activeCompany?._id;
            const isActive = comp.isActive !== false;
            const locationText = [comp.city, comp.stateName].filter(Boolean).join(', ');
            const usersCount = Number(comp.usersCount ?? 1);

            return (
              <article
                key={comp._id}
                className={`card flex flex-col p-5 transition-all ${
                  isCurrent ? 'ring-1 ring-[#8B1D24]' : ''
                }`}
              >
                {/* Top Header */}
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#8B1D24]/10 text-xl font-bold text-[#8B1D24]">
                    {getInitials(comp.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold leading-snug text-slate-900">
                      {comp.name}
                    </h2>
                    <p className="mt-0.5 truncate text-sm text-slate-500">
                      GSTIN: {comp.gstin || '—'}
                    </p>
                    {locationText && (
                      <p className="truncate text-xs text-slate-500">{locationText}</p>
                    )}
                    <span
                      className={`mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                          : 'bg-slate-100 text-slate-600 ring-slate-500/15'
                      }`}
                    >
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div
                    className="relative"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label="Company actions"
                      onClick={() =>
                        setMenuOpenId((prev) => (prev === comp._id ? null : comp._id))
                      }
                      className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>

                    {menuOpenId === comp._id && (
                      <div className="absolute right-0 top-full z-30 mt-1 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                        <Link
                          to={`/companies/${comp._id}`}
                          onClick={() => setMenuOpenId(null)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-400" />
                          Company Settings
                        </Link>
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => {
                              switchCompany(comp._id);
                              setMenuOpenId(null);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5 text-slate-400" />
                            Switch to Company
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleActive(comp)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                        >
                          <Power className="h-3.5 w-3.5 text-slate-400" />
                          {isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2x2 Metrics Grid */}
                <div className="mt-5 grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Invoices</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {Number(comp.invoicesCount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <IndianRupee className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Billed</span>
                      <span className="block truncate font-semibold tabular-nums text-slate-900">
                        {formatCurrency(comp.billedAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <Users className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Shops</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {Number(comp.shopsCount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <Package className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Products</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {Number(comp.productsCount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Users Count */}
                <p className="mt-3 text-xs text-slate-500">
                  {usersCount} {usersCount === 1 ? 'user' : 'users'} assigned
                </p>

                {/* Bottom 2-Button Row */}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Link
                    to={`/companies/${comp._id}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5 text-slate-500" />
                    Settings
                  </Link>

                  {isCurrent ? (
                    <button
                      type="button"
                      className="inline-flex h-10 items-center justify-center rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white"
                    >
                      Current
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchCompany(comp._id)}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
                    >
                      Switch
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
