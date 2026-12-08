import { useState, useEffect } from 'react';
import { Building2, Plus, Check, Pencil, ArrowRightCircle, Save } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/formatters';
import Modal from '../components/Modal';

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
};

export default function CompaniesPage() {
  const { companies, activeCompany, switchCompany, refreshCompanies } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_COMPANY);
  const [activeProfile, setActiveProfile] = useState(EMPTY_COMPANY);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeCompany) {
      setActiveProfile({
        name: activeCompany.name || '',
        legalName: activeCompany.legalName || '',
        gstin: activeCompany.gstin || '',
        stateCode: activeCompany.stateCode || '27',
        stateName: activeCompany.stateName || 'Maharashtra',
        address: activeCompany.address || '',
        city: activeCompany.city || '',
        pincode: activeCompany.pincode || '',
        phone: activeCompany.phone || '',
        email: activeCompany.email || '',
        invoicePrefix: activeCompany.invoicePrefix || 'INV',
        bankName: activeCompany.bankName || '',
        accountNumber: activeCompany.accountNumber || '',
        ifscCode: activeCompany.ifscCode || '',
      });
    }
  }, [activeCompany]);

  const handleSaveActiveProfile = async (e) => {
    e.preventDefault();
    if (!activeCompany?._id) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      await api.put(`/companies/${activeCompany._id}`, activeProfile);
      await refreshCompanies();
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update active company profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_COMPANY);
    setModalOpen(true);
  };

  const openEdit = (comp) => {
    setEditingId(comp._id);
    setForm({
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
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let saved;
      if (editingId) {
        const res = await api.put(`/companies/${editingId}`, form);
        saved = res.data.company;
      } else {
        const res = await api.post('/companies', form);
        saved = res.data.company;
      }
      await refreshCompanies();
      if (!editingId && saved?._id) {
        switchCompany(saved._id);
      }
      setModalOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save company');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Company Profile & Multi-GSTIN Switcher</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure your active firm&apos;s GSTIN, state code, invoice prefix, or switch between isolated companies
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add New Company
        </button>
      </div>

      {/* Active Firm Profile Editor */}
      {activeCompany && (
        <form
          onSubmit={handleSaveActiveProfile}
          className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#7F1D2E] text-white flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Active Firm Profile: {activeCompany.name}
                </h2>
                <p className="text-[11px] text-slate-500 font-mono">
                  Next Invoice: {activeCompany.invoicePrefix}-{activeCompany.nextInvoiceSeq} · State Code{' '}
                  {activeCompany.stateCode}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {profileSaved && (
                <span className="text-xs font-medium text-emerald-700">Saved!</span>
              )}
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingProfile ? 'Saving...' : 'Save Active Profile'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name</label>
              <input
                required
                value={activeProfile.name}
                onChange={(e) => setActiveProfile({ ...activeProfile, name: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
              <input
                required
                value={activeProfile.gstin}
                onChange={(e) =>
                  setActiveProfile({ ...activeProfile, gstin: e.target.value.toUpperCase() })
                }
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
              <select
                value={activeProfile.stateCode}
                onChange={(e) => {
                  const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                  setActiveProfile({
                    ...activeProfile,
                    stateCode: e.target.value,
                    stateName: st?.name || '',
                  });
                }}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Prefix</label>
              <input
                value={activeProfile.invoicePrefix}
                onChange={(e) =>
                  setActiveProfile({ ...activeProfile, invoicePrefix: e.target.value.toUpperCase() })
                }
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registered Address</label>
              <input
                value={activeProfile.address}
                onChange={(e) => setActiveProfile({ ...activeProfile, address: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bank & Account #</label>
              <input
                value={activeProfile.bankName}
                onChange={(e) => setActiveProfile({ ...activeProfile, bankName: e.target.value })}
                placeholder="Bank Name"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">IFSC Code</label>
              <input
                value={activeProfile.ifscCode}
                onChange={(e) =>
                  setActiveProfile({ ...activeProfile, ifscCode: e.target.value.toUpperCase() })
                }
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </form>
      )}

      {/* Multi-Company Switcher Cards */}
      <div>
        <h2 className="text-sm font-semibold text-slate-800 mb-3">All Connected GSTIN Companies</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {companies.map((comp) => {
            const isActive = comp._id === activeCompany?._id;
            return (
              <div
                key={comp._id}
                className={`bg-white rounded-xl shadow-sm p-5 border transition-all flex flex-col justify-between ${
                  isActive ? 'border-[#7F1D2E] ring-2 ring-[#7F1D2E]/10' : 'border-slate-200/80'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                          isActive ? 'bg-[#7F1D2E] text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{comp.name}</h3>
                        <p className="text-[11px] text-slate-500">{comp.legalName}</p>
                      </div>
                    </div>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#7F1D2E]/10 text-[#7F1D2E]">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs bg-slate-50 rounded-lg p-3 border border-slate-100">
                    <div className="flex justify-between">
                      <span className="text-slate-500">GSTIN</span>
                      <span className="font-mono font-semibold text-slate-900">{comp.gstin}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">State Code</span>
                      <span className="font-medium text-slate-800">
                        {comp.stateCode} · {comp.stateName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Invoice Series</span>
                      <span className="font-mono text-slate-800">
                        {comp.invoicePrefix}-{comp.nextInvoiceSeq}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">City</span>
                      <span className="text-slate-700">{comp.city || '—'}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => openEdit(comp)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  {!isActive && (
                    <button
                      onClick={() => switchCompany(comp._id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold"
                    >
                      Switch Active <ArrowRightCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Company Profile' : 'Add GSTIN Company'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Sunrise Distributors"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Legal Entity Name</label>
              <input
                value={form.legalName}
                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN *</label>
              <input
                required
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="27AABCD1234E1Z5"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
              <select
                value={form.stateCode}
                onChange={(e) => {
                  const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                  setForm({ ...form, stateCode: e.target.value, stateName: st?.name || '' });
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Prefix</label>
              <input
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Registered Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
              <input
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account #</label>
              <input
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">IFSC Code</label>
              <input
                value={form.ifscCode}
                onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editingId ? 'Update Company' : 'Create Company'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
