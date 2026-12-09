import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Store, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/formatters';

export default function AddShopPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEditing = Boolean(editId);

  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [form, setForm] = useState({
    partyCode: '',
    name: '',
    ownerName: '',
    gstin: '',
    stateCode: activeCompany?.stateCode || '27',
    stateName: activeCompany?.stateName || 'Maharashtra',
    phone: '',
    address: '',
    city: '',
    beatId: '',
    salesmanId: '',
    creditLimit: 50000,
  });
  const [loadingShop, setLoadingShop] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        const [beatRes, smRes, shopRes] = await Promise.all([
          api.get('/masters/beats'),
          api.get('/masters/salesmen'),
          editId ? api.get(`/clients/${editId}`) : Promise.resolve(null),
        ]);
        const beatList = beatRes.data.items || [];
        setBeats(beatList);
        setSalesmen(smRes.data.items || []);

        if (shopRes?.data?.shop) {
          const s = shopRes.data.shop;
          setForm({
            partyCode: s.partyCode || '',
            name: s.name || '',
            ownerName: s.ownerName || '',
            gstin: s.gstin || '',
            stateCode: s.stateCode || activeCompany?.stateCode || '27',
            stateName: s.stateName || activeCompany?.stateName || 'Maharashtra',
            phone: s.phone || '',
            address: s.address || '',
            city: s.city || '',
            beatId: s.beatId?._id || s.beatId || '',
            salesmanId: s.salesmanId?._id || s.salesmanId || '',
            creditLimit: s.creditLimit ?? 50000,
          });
        } else if (beatList.length > 0) {
          setForm((prev) => ({ ...prev, beatId: prev.beatId || beatList[0]._id }));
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
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        partyCode: form.partyCode.trim().toUpperCase(),
        beatId: form.beatId || null,
        salesmanId: form.salesmanId || null,
      };
      if (isEditing) {
        await api.put(`/clients/${editId}`, payload);
      } else {
        await api.post('/clients', payload);
      }
      navigate('/clients');
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${isEditing ? 'update' : 'add'} shop`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingShop) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading shop details...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/clients')}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isEditing ? 'Edit Retailer Shop' : 'Add New Retailer Shop'}
            </h1>
            <p className="text-xs text-slate-500">
              Onboard a retailer with Party Code, GSTIN, Beat & Salesman assignment, and Credit Limit
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8B1D24] hover:bg-[#73161C] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Saving Shop...' : isEditing ? 'Save Changes' : 'Create Retailer Shop'}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-[#8B1D24] font-medium">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <Store className="w-4 h-4 text-[#8B1D24]" />
          <h2 className="text-sm font-semibold text-slate-900">Retailer Profile & Tax Details</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Party Code</label>
            <input
              type="text"
              value={form.partyCode}
              onChange={(e) => setForm({ ...form, partyCode: e.target.value.toUpperCase() })}
              placeholder="e.g. RT-0142"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Mahalaxmi Super Market"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Owner / Contact Person</label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              placeholder="e.g. Prakash Jain"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              GSTIN (Blank for B2C)
            </label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              placeholder="27AABCM4512R1Z9"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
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
            <label className="block text-xs font-medium text-slate-700 mb-1">Beat / Route</label>
            <select
              value={form.beatId}
              onChange={(e) => setForm({ ...form, beatId: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">No Beat Assigned</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Salesman</label>
            <select
              value={form.salesmanId}
              onChange={(e) => setForm({ ...form, salesmanId: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">From Beat / Unassigned</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="9820112233"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">City / Area</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="Mumbai"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Credit Limit (₹)</label>
            <input
              type="number"
              min="0"
              value={form.creditLimit}
              onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Street Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Shop No., Market / Road"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
      </div>
    </form>
  );
}
