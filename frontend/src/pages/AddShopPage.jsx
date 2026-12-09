import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronRight,
  ArrowLeft,
  Store,
  Hash,
  Phone,
  Mail,
  MapPin,
  Settings2,
  Save,
  Eye,
  FileText,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

const ALL_GST_STATES = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
  { code: '96', name: 'Foreign Country' },
  { code: '97', name: 'Other Territory' },
];

const PAYMENT_TERMS_OPTIONS = [
  { value: 'COMPANY_DEFAULT', label: 'Company default' },
  { value: '0', label: 'Due on Receipt' },
  { value: '7', label: 'Net 7 Days' },
  { value: '15', label: 'Net 15 Days' },
  { value: '30', label: 'Net 30 Days' },
  { value: '45', label: 'Net 45 Days' },
  { value: '60', label: 'Net 60 Days' },
  { value: '90', label: 'Net 90 Days' },
];

const getInitials = (name = '') => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'SH';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};

export default function AddShopPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEditing = Boolean(editId);

  const [salesmen, setSalesmen] = useState([]);
  const [form, setForm] = useState({
    partyCode: '',
    name: '',
    ownerName: '',
    phone: '',
    gstin: '',
    pan: '',
    fssaiNo: '',
    email: '',
    address: '',
    addressLine2: '',
    city: '',
    pincode: '',
    stateCode: activeCompany?.stateCode || '27',
    stateName: activeCompany?.stateName || 'Maharashtra',
    isTrusted: true,
    paymentTerms: 'COMPANY_DEFAULT',
    creditLimit: 50000,
    salesmanId: '',
    status: 'ACTIVE',
    notes: '',
  });

  const [loadingShop, setLoadingShop] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        const [smRes, shopRes] = await Promise.all([
          api.get('/masters/salesmen'),
          editId ? api.get(`/clients/${editId}`) : Promise.resolve(null),
        ]);
        setSalesmen(smRes.data.items || []);

        if (shopRes?.data?.shop) {
          const s = shopRes.data.shop;
          const matchedState =
            ALL_GST_STATES.find((st) => st.code === s.stateCode) || {
              code: s.stateCode || '27',
              name: s.stateName || 'Maharashtra',
            };
          setForm({
            partyCode: s.partyCode || '',
            name: s.name || '',
            ownerName: s.ownerName || '',
            phone: s.phone || '',
            gstin: s.gstin || '',
            pan: s.pan || '',
            fssaiNo: s.fssaiNo || '',
            email: s.email || '',
            address: s.address || '',
            addressLine2: s.addressLine2 || '',
            city: s.city || '',
            pincode: s.pincode || '',
            stateCode: matchedState.code,
            stateName: matchedState.name,
            isTrusted: s.isTrusted !== false,
            paymentTerms: s.paymentTerms || 'COMPANY_DEFAULT',
            creditLimit: s.creditLimit ?? 50000,
            salesmanId: s.salesmanId?._id || s.salesmanId || '',
            status: s.isActive === false ? 'INACTIVE' : 'ACTIVE',
            notes: s.notes || '',
          });
        }
      } catch (err) {
        console.error(err);
        if (editId) setError('Failed to load shop details.');
      } finally {
        setLoadingShop(false);
      }
    };
    loadData();
  }, [activeCompany?._id, editId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Shop Name is required.');
      return;
    }
    if (!form.stateCode) {
      setError('State is required.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedState = ALL_GST_STATES.find((s) => s.code === form.stateCode);
      const payload = {
        partyCode: form.partyCode.trim().toUpperCase(),
        name: form.name.trim(),
        ownerName: form.ownerName.trim(),
        phone: form.phone.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        fssaiNo: form.fssaiNo.trim(),
        email: form.email.trim().toLowerCase(),
        address: form.address.trim(),
        addressLine2: form.addressLine2.trim(),
        city: form.city.trim(),
        pincode: form.pincode.trim(),
        stateCode: form.stateCode,
        stateName: selectedState?.name || form.stateName || '',
        isTrusted: Boolean(form.isTrusted),
        paymentTerms: form.paymentTerms,
        creditLimit: Math.max(0, Number(form.creditLimit || 0)),
        salesmanId: form.salesmanId || null,
        isActive: form.status === 'ACTIVE',
        notes: form.notes.trim(),
      };

      if (isEditing) {
        await api.put(`/clients/${editId}`, payload);
        setToast('Shop updated successfully.');
      } else {
        await api.post('/clients', payload);
        setToast('Shop created successfully.');
      }

      setTimeout(() => navigate('/clients'), 450);
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${isEditing ? 'update' : 'save'} shop.`);
      setSubmitting(false);
    }
  };

  const formattedAddress = useMemo(() => {
    const parts = [
      form.address.trim(),
      form.addressLine2.trim(),
      form.city.trim(),
      form.pincode.trim(),
    ].filter(Boolean);
    const stateLabel = `${form.stateCode} - ${form.stateName}`;
    return parts.length > 0 ? `${parts.join(', ')}, ${stateLabel}` : stateLabel;
  }, [form.address, form.addressLine2, form.city, form.pincode, form.stateCode, form.stateName]);

  if (loadingShop) {
    return (
      <div className="mx-auto max-w-[1600px] py-12 text-center text-sm text-slate-500">
        Loading shop details...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/clients" className="hover:text-slate-800">
              Shops
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">{isEditing ? 'Edit Shop' : 'Add Shop'}</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            {isEditing ? 'Edit Shop' : 'Add Shop'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            A shop you deliver to. One shop is billed by every principal.
          </p>
        </div>

        <Link
          to="/clients"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Shops
        </Link>
      </div>

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* 2-Column Form Layout */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]"
      >
        {/* Left Main Form Card */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
          {/* Section 1 — Shop */}
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Shop</h2>
              <p className="text-xs text-slate-500">Printed in the party block of every invoice.</p>
            </div>
          </div>

          {/* Row 1: Party Code + Shop Name */}
          <div className="grid gap-x-6 gap-y-4 md:grid-cols-[180px_minmax(0,1fr)]">
            <div>
              <label htmlFor="shop-party-code" className="mb-1.5 block text-xs font-medium text-slate-700">
                Party Code
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Hash className="h-4 w-4" />
                </span>
                <input
                  id="shop-party-code"
                  type="text"
                  maxLength={20}
                  value={form.partyCode}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, partyCode: e.target.value.toUpperCase() }))
                  }
                  placeholder="e.g. 08091"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 font-mono text-sm uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Your code — keep the old one or make a new one
              </p>
            </div>

            <div>
              <label htmlFor="shop-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                Shop Name <span className="text-[#8B1D24]">*</span>
              </label>
              <input
                id="shop-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="As printed on the bill"
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>
          </div>

          {/* Row 2: Contact, Phone, GSTIN, PAN, FSSAI, Email */}
          <div className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-2">
            <div>
              <label htmlFor="shop-contact" className="mb-1.5 block text-xs font-medium text-slate-700">
                Contact Person
              </label>
              <input
                id="shop-contact"
                type="text"
                value={form.ownerName}
                onChange={(e) => setForm((prev) => ({ ...prev, ownerName: e.target.value }))}
                placeholder="Owner / manager (optional)"
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="shop-phone" className="mb-1.5 block text-xs font-medium text-slate-700">
                Phone
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Phone className="h-4 w-4" />
                </span>
                <input
                  id="shop-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="+91 98200 00000"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="shop-gstin" className="mb-1.5 block text-xs font-medium text-slate-700">
                GSTIN
              </label>
              <input
                id="shop-gstin"
                type="text"
                maxLength={15}
                value={form.gstin}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, gstin: e.target.value.toUpperCase() }))
                }
                placeholder="27AABCU9603R1ZM"
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">Leave blank for unregistered shops</p>
            </div>

            <div>
              <label htmlFor="shop-pan" className="mb-1.5 block text-xs font-medium text-slate-700">
                PAN
              </label>
              <input
                id="shop-pan"
                type="text"
                maxLength={10}
                value={form.pan}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, pan: e.target.value.toUpperCase() }))
                }
                placeholder="AABCU9603R"
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="shop-fssai" className="mb-1.5 block text-xs font-medium text-slate-700">
                FSSAI No.
              </label>
              <input
                id="shop-fssai"
                type="text"
                inputMode="numeric"
                maxLength={14}
                value={form.fssaiNo}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fssaiNo: e.target.value.replace(/\D/g, '') }))
                }
                placeholder="14-digit FSSAI license no."
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="shop-email" className="mb-1.5 block text-xs font-medium text-slate-700">
                Email
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <Mail className="h-4 w-4" />
                </span>
                <input
                  id="shop-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="accounts@shopname.in"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2 — Address */}
          <div className="mt-8 border-t border-slate-100 pt-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
                <MapPin className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Address</h2>
            </div>

            <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
              <div>
                <label htmlFor="shop-addr1" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Address Line 1
                </label>
                <input
                  id="shop-addr1"
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  placeholder="Shop no., building, road"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="shop-addr2" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Address Line 2 / Area
                </label>
                <input
                  id="shop-addr2"
                  type="text"
                  value={form.addressLine2}
                  onChange={(e) => setForm((prev) => ({ ...prev, addressLine2: e.target.value }))}
                  placeholder="Area, landmark (optional)"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="shop-city" className="mb-1.5 block text-xs font-medium text-slate-700">
                  City
                </label>
                <input
                  id="shop-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                  placeholder="City"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="shop-pincode" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Pincode
                </label>
                <input
                  id="shop-pincode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, pincode: e.target.value.replace(/\D/g, '') }))
                  }
                  placeholder="400001"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="shop-state" className="mb-1.5 block text-xs font-medium text-slate-700">
                  State <span className="text-[#8B1D24]">*</span>
                </label>
                <select
                  id="shop-state"
                  required
                  value={form.stateCode}
                  onChange={(e) => {
                    const st = ALL_GST_STATES.find((item) => item.code === e.target.value);
                    setForm((prev) => ({
                      ...prev,
                      stateCode: e.target.value,
                      stateName: st?.name || '',
                    }));
                  }}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                >
                  {ALL_GST_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} - {st.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  A shop in another state is billed IGST
                </p>
              </div>
            </div>
          </div>

          {/* Section 3 — Other */}
          <div className="mt-8 border-t border-slate-100 pt-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
                <Settings2 className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Other</h2>
            </div>

            {/* Full-width Trusted Credit Toggle Switch */}
            <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Trusted — allow credit</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Only trusted shops can take goods on credit. Others must pay each bill in full.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.isTrusted}
                onClick={() => setForm((prev) => ({ ...prev, isTrusted: !prev.isTrusted }))}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/30 ${
                  form.isTrusted ? 'bg-[#8B1D24]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    form.isTrusted ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* 4-column grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="shop-terms" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Payment Terms
                </label>
                <select
                  id="shop-terms"
                  value={form.paymentTerms}
                  onChange={(e) => setForm((prev) => ({ ...prev, paymentTerms: e.target.value }))}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                >
                  {PAYMENT_TERMS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="shop-credit-limit" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Credit Limit (₹)
                </label>
                <input
                  id="shop-credit-limit"
                  type="number"
                  min="0"
                  value={form.creditLimit}
                  onChange={(e) => setForm((prev) => ({ ...prev, creditLimit: e.target.value }))}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="shop-salesman" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Salesman
                </label>
                <select
                  id="shop-salesman"
                  value={form.salesmanId}
                  onChange={(e) => setForm((prev) => ({ ...prev, salesmanId: e.target.value }))}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {salesmen.map((sm) => (
                    <option key={sm._id} value={sm._id}>
                      {sm.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Only this salesman&apos;s app shows the shop
                </p>
              </div>

              <div>
                <label htmlFor="shop-status" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  id="shop-status"
                  value={form.status}
                  onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>

            {/* Internal Notes */}
            <div className="mt-4">
              <label htmlFor="shop-notes" className="mb-1.5 block text-xs font-medium text-slate-700">
                Internal Notes
              </label>
              <textarea
                id="shop-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Visible only to your team, never printed"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-between">
            <Link
              to="/clients"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-[15px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#8B1D24] px-5 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {submitting ? 'Saving...' : 'Save Shop'}
            </button>
          </div>
        </div>

        {/* Right Sticky Live Preview Card */}
        <aside className="xl:sticky xl:top-[100px] xl:self-start">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
                <Eye className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">As printed on the invoice</h2>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-lg font-semibold text-teal-700">
                  {getInitials(form.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold uppercase tracking-tight text-slate-900 break-words">
                    {form.name.trim() || 'Shop name'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {form.partyCode.trim() && (
                      <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        #{form.partyCode.trim().toUpperCase()}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                        form.status === 'ACTIVE'
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                          : 'bg-slate-100 text-slate-600 ring-slate-300'
                      }`}
                    >
                      {form.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>

              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span className="text-xs leading-relaxed text-slate-600">
                    {formattedAddress}
                  </span>
                </li>

                {form.phone.trim() && (
                  <li className="flex items-center gap-2">
                    <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="text-xs text-slate-700">{form.phone.trim()}</span>
                  </li>
                )}

                {form.gstin.trim() && (
                  <li className="flex items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="font-mono text-xs uppercase text-slate-700">
                      GSTIN: {form.gstin.trim().toUpperCase()}
                    </span>
                  </li>
                )}

                {form.isTrusted && (
                  <li className="pt-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Trusted Credit Allowed
                    </span>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
