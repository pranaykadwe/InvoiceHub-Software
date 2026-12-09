import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  Save,
  Building2,
  FileCog,
  Users,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/formatters';

const getInitials = (name) => {
  if (!name) return 'C';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const EMPTY_FORM = {
  legalName: '',
  tradeName: '',
  gstin: '',
  pan: '',
  fssai: '',
  phone: '',
  email: '',
  website: '',
  address: '',
  addressLine2: '',
  city: '',
  stateCode: '27',
  stateName: 'Maharashtra',
  pincode: '',
  country: 'India',
  invoicePrefix: 'INV',
  invoiceHeaderNote: '',
  invoiceFooterNote: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  signatoryLabel: 'Authorized Signatory',
  paperSize: 'A4',
  copyLabel: 'Original for Recipient',
  isActive: true,
};

const ROLE_LABELS = {
  admin: 'Admin',
  manager: 'Manager',
  accountant: 'Accountant',
  staff: 'Staff',
  salesman: 'Salesman',
};

const ROLE_BADGE_CLASSES = {
  admin: 'bg-red-50 text-[#8B1D24] ring-red-600/15',
  staff: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  salesman: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  manager: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  accountant: 'bg-amber-50 text-amber-700 ring-amber-600/15',
};

export default function CompanySettingsPage() {
  const { id } = useParams();
  const { refreshCompanies } = useAuth();

  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'print' | 'users'
  const [form, setForm] = useState(EMPTY_FORM);
  const [stats, setStats] = useState({
    invoices: 0,
    shops: 0,
    products: 0,
    users: 1,
  });
  const [companyUsers, setCompanyUsers] = useState([]);
  const [displayName, setDisplayName] = useState('Company Settings');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Invite/Assign user form
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('staff');
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviteErr, setInviteErr] = useState('');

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

  const loadCompany = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorBanner('');
    try {
      const res = await requestWithRetry(() => api.get(`/companies/${id}`));
      const comp = res.data?.company;
      const users = res.data?.users || [];
      if (comp) {
        setDisplayName(comp.tradeName || comp.name || comp.legalName || 'Company');
        setForm({
          legalName: comp.legalName || comp.name || '',
          tradeName: comp.tradeName || (comp.name !== comp.legalName ? comp.name : '') || '',
          gstin: comp.gstin || '',
          pan: comp.pan || (comp.gstin?.length >= 12 ? comp.gstin.slice(2, 12) : ''),
          fssai: comp.fssai || '',
          phone: comp.phone || '',
          email: comp.email || '',
          website: comp.website || '',
          address: comp.address || '',
          addressLine2: comp.addressLine2 || '',
          city: comp.city || '',
          stateCode: comp.stateCode || '27',
          stateName: comp.stateName || 'Maharashtra',
          pincode: comp.pincode || '',
          country: comp.country || 'India',
          invoicePrefix: comp.invoicePrefix || 'INV',
          invoiceHeaderNote: comp.invoiceHeaderNote || '',
          invoiceFooterNote: comp.invoiceFooterNote || '',
          bankName: comp.bankName || '',
          accountNumber: comp.accountNumber || '',
          ifscCode: comp.ifscCode || '',
          upiId: comp.upiId || '',
          signatoryLabel: comp.signatoryLabel || 'Authorized Signatory',
          paperSize: comp.paperSize || 'A4',
          copyLabel: comp.copyLabel || 'Original for Recipient',
          isActive: comp.isActive !== false,
        });
        setStats({
          invoices: comp.invoicesCount || 0,
          shops: comp.shopsCount || 0,
          products: comp.productsCount || 0,
          users: comp.usersCount || users.length || 1,
        });
        setCompanyUsers(users);
      }
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load company settings.');
    } finally {
      setLoading(false);
    }
  }, [id, requestWithRetry]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany]);

  const handleGstinChange = (rawVal) => {
    const clean = rawVal.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
    setForm((prev) => {
      const next = { ...prev, gstin: clean };
      if (clean.length === 15) {
        const stateCodePrefix = clean.slice(0, 2);
        const panSlice = clean.slice(2, 12);
        next.pan = panSlice;
        const matchedState = INDIAN_STATES.find((s) => s.code === stateCodePrefix);
        if (matchedState) {
          next.stateCode = matchedState.code;
          next.stateName = matchedState.name;
        }
      }
      return next;
    });
  };

  const handleStateChange = (code) => {
    const matched = INDIAN_STATES.find((s) => s.code === code);
    setForm((prev) => ({
      ...prev,
      stateCode: code,
      stateName: matched ? matched.name : prev.stateName,
    }));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!form.legalName.trim()) {
      setActiveTab('profile');
      setErrorBanner('Legal Name is required.');
      return;
    }

    setSaving(true);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const nextDisplayName = form.tradeName.trim() || form.legalName.trim();
      const res = await api.put(`/companies/${id}`, {
        ...form,
        name: nextDisplayName,
        legalName: form.legalName.trim(),
        tradeName: form.tradeName.trim(),
      });
      const updated = res.data?.company;
      if (updated) {
        setDisplayName(updated.tradeName || updated.name || updated.legalName);
      }
      await refreshCompanies();
      setSuccessBanner('Company settings saved.');
      setTimeout(() => setSuccessBanner(''), 3500);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to save company settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignUser = async (e) => {
    e.preventDefault();
    setInviting(true);
    setInviteMsg('');
    setInviteErr('');
    try {
      const res = await api.post(`/companies/${id}/users`, {
        name: inviteName.trim(),
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteMsg(
        res.data?.assigned
          ? `${res.data.user.name} assigned to company.`
          : `Created & assigned ${res.data.user.name}.`
      );
      setInviteName('');
      setInviteEmail('');
      await loadCompany();
    } catch (err) {
      setInviteErr(err?.response?.data?.message || 'Failed to assign user.');
    } finally {
      setInviting(false);
    }
  };

  const summaryName = form.tradeName.trim() || form.legalName.trim() || displayName;

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/companies" className="hover:text-slate-800">
          Company
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">{summaryName}</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            {summaryName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            The seller details printed on every invoice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/companies"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4 text-slate-500" />
            Back
          </Link>
          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSave}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#74161c] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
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
            onClick={loadCompany}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2-Column Grid */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left Card */}
        <div className="card overflow-hidden">
          {/* 3 Underline Tabs */}
          <div className="flex gap-6 overflow-x-auto border-b border-slate-200 px-4 sm:px-6">
            {[
              { key: 'profile', label: 'Profile', icon: Building2 },
              { key: 'print', label: 'Invoice Print', icon: FileCog },
              { key: 'users', label: 'Users', icon: Users },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-1 py-3.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-[#8B1D24] text-[#8B1D24]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading company settings…
            </div>
          ) : activeTab === 'profile' ? (
            <form
              onSubmit={handleSave}
              className="grid gap-x-6 gap-y-4 p-4 sm:p-6 md:grid-cols-2"
            >
              {/* 1. Legal Name */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Legal Name<span className="text-red-600">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={form.legalName}
                  onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                  placeholder="As registered"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Printed large at the top of the invoice
                </p>
              </div>

              {/* 2. Trade Name */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Trade Name
                </label>
                <input
                  type="text"
                  value={form.tradeName}
                  onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
                  placeholder="Brand name (optional)"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 3. GSTIN */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">GSTIN</label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.gstin}
                  onChange={(e) => handleGstinChange(e.target.value)}
                  placeholder="15-character GSTIN"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Fills state and PAN automatically
                </p>
              </div>

              {/* 4. PAN */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">PAN</label>
                <input
                  type="text"
                  maxLength={10}
                  value={form.pan}
                  onChange={(e) =>
                    setForm({ ...form, pan: e.target.value.toUpperCase().slice(0, 10) })
                  }
                  placeholder="10-character PAN"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 5. FSSAI No. */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  FSSAI No.
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={14}
                  value={form.fssai}
                  onChange={(e) =>
                    setForm({ ...form, fssai: e.target.value.replace(/\D/g, '').slice(0, 14) })
                  }
                  placeholder="14-digit FSSAI license (optional)"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 6. Phone(s) */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Phone(s)</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="Phone numbers"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  As printed, e.g. 90000 00000 / 90000 00001
                </p>
              </div>

              {/* 7. Email */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="billing@company.com"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 8. Website */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Website</label>
                <input
                  type="text"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="example.com"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 9. Address Line 1 */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Address Line 1
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Plot / building / street"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 10. Address Line 2 */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Address Line 2
                </label>
                <input
                  type="text"
                  value={form.addressLine2}
                  onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                  placeholder="Area / landmark (optional)"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 11. City / Area */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  City / Area
                </label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="City"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 12. State* */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  State<span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <select
                    value={form.stateCode}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-800 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.code} - {st.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Decides intra- vs inter-state GST on invoices
                </p>
              </div>

              {/* 13. Pincode */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Pincode</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value.slice(0, 10) })}
                  placeholder="e.g. 400001"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              {/* 14. Country */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Country</label>
                <input
                  type="text"
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder="India"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>
            </form>
          ) : activeTab === 'print' ? (
            <form
              onSubmit={handleSave}
              className="grid gap-x-6 gap-y-4 p-4 sm:p-6 md:grid-cols-2"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={form.invoicePrefix}
                  onChange={(e) =>
                    setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })
                  }
                  placeholder="INV"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Paper Size</label>
                <div className="relative">
                  <select
                    value={form.paperSize}
                    onChange={(e) => setForm({ ...form, paperSize: e.target.value })}
                    className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-800 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                  >
                    <option value="A4">A4 Standard Tax Invoice</option>
                    <option value="A5">A5 Half-Page Bill</option>
                    <option value="THERMAL_80MM">80mm Thermal Receipt</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Default Copy Label
                </label>
                <input
                  type="text"
                  value={form.copyLabel}
                  onChange={(e) => setForm({ ...form, copyLabel: e.target.value })}
                  placeholder="Original for Recipient"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Authorized Signatory Label
                </label>
                <input
                  type="text"
                  value={form.signatoryLabel}
                  onChange={(e) => setForm({ ...form, signatoryLabel: e.target.value })}
                  placeholder="Authorized Signatory"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div className="md:col-span-2 mt-2 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Bank &amp; Payment Details
                </h3>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Bank Name</label>
                <input
                  type="text"
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Account Number
                </label>
                <input
                  type="text"
                  value={form.accountNumber}
                  onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                  placeholder="Bank A/C No."
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">IFSC Code</label>
                <input
                  type="text"
                  value={form.ifscCode}
                  onChange={(e) =>
                    setForm({ ...form, ifscCode: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. HDFC0001234"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">UPI ID</label>
                <input
                  type="text"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                  placeholder="merchant@upi"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Invoice Header Note
                </label>
                <textarea
                  rows={2}
                  value={form.invoiceHeaderNote}
                  onChange={(e) => setForm({ ...form, invoiceHeaderNote: e.target.value })}
                  placeholder="Optional text printed below seller header"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Invoice Footer / Declaration Note
                </label>
                <textarea
                  rows={2}
                  value={form.invoiceFooterNote}
                  onChange={(e) => setForm({ ...form, invoiceFooterNote: e.target.value })}
                  placeholder="Subject to local jurisdiction. Goods once sold will not be taken back."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>
            </form>
          ) : (
            <div className="space-y-5 p-4 sm:p-6">
              {/* Assign / Invite Form */}
              <form
                onSubmit={handleAssignUser}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <UserPlus className="h-3.5 w-3.5 text-[#8B1D24]" />
                  Assign or Invite User
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-[1fr_1.2fr_140px_auto]">
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Full name"
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none"
                  />
                  <input
                    required
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="user@company.com"
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none"
                  />
                  <div className="relative">
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm focus:border-[#8B1D24] focus:outline-none"
                    >
                      <option value="admin">Admin</option>
                      <option value="staff">Staff</option>
                      <option value="salesman">Salesman</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>
                  <button
                    type="submit"
                    disabled={inviting}
                    className="h-10 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white hover:bg-[#74161c] disabled:opacity-60"
                  >
                    {inviting ? 'Saving…' : 'Assign'}
                  </button>
                </div>
                {inviteMsg && (
                  <p className="mt-2 text-xs font-medium text-emerald-700">{inviteMsg}</p>
                )}
                {inviteErr && <p className="mt-2 text-xs text-red-600">{inviteErr}</p>}
              </form>

              {/* Users List */}
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {companyUsers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                          No users assigned yet.
                        </td>
                      </tr>
                    ) : (
                      companyUsers.map((u) => {
                        const rKey = String(u.role || 'admin').toLowerCase();
                        return (
                          <tr key={u._id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                            <td className="px-4 py-3 text-slate-600">{u.email}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                                  ROLE_BADGE_CLASSES[rKey] || ROLE_BADGE_CLASSES.staff
                                }`}
                              >
                                {ROLE_LABELS[rKey] || u.role}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                                {u.isActive !== false ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Summary Card */}
        <aside className="card p-4 sm:p-5 xl:sticky xl:top-24 xl:self-start">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
              <Building2 className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">Summary</h2>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#8B1D24]/10 text-xl font-bold text-[#8B1D24]">
              {getInitials(summaryName)}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{summaryName}</p>
              <p className="truncate text-xs text-slate-500">
                {form.gstin ? `GSTIN: ${form.gstin}` : 'GSTIN not set'}
              </p>
              <span
                className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                  form.isActive
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                    : 'bg-slate-100 text-slate-600 ring-slate-500/15'
                }`}
              >
                {form.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
            {[
              { label: 'invoices', value: stats.invoices },
              { label: 'shops', value: stats.shops },
              { label: 'products', value: stats.products },
              { label: 'users', value: stats.users },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[11px] capitalize text-slate-500">{item.label}</p>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {Number(item.value || 0).toLocaleString('en-IN')}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Changes apply to invoices issued or edited from now on. Existing invoices keep their
            saved copy.
          </p>
        </aside>
      </div>
    </div>
  );
}
