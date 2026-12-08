import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Store, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../utils/formatters';

export default function AddShopPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [beats, setBeats] = useState([]);
  const [form, setForm] = useState({
    name: '',
    ownerName: '',
    gstin: '',
    stateCode: activeCompany?.stateCode || '27',
    stateName: activeCompany?.stateName || 'Maharashtra',
    phone: '',
    address: '',
    city: '',
    beatId: '',
    creditLimit: 50000,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadBeats = async () => {
      try {
        const { data } = await api.get('/masters/beats');
        const list = data.items || [];
        setBeats(list);
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, beatId: prev.beatId || list[0]._id }));
        }
      } catch (err) {
        console.error(err);
      }
    };
    loadBeats();
  }, [activeCompany?._id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/shops', { ...form, beatId: form.beatId || null });
      navigate('/shops');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add shop');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/shops')}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Add New Retailer Shop</h1>
            <p className="text-xs text-slate-500">
              Onboard a retailer with GSTIN, Beat assignment, State Code, and Credit Limit
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Saving Shop...' : 'Create Retailer Shop'}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-[#7F1D2E] font-medium">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <Store className="w-4 h-4 text-[#7F1D2E]" />
          <h2 className="text-sm font-semibold text-slate-900">Retailer Profile & Tax Details</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Mahalaxmi Super Market"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Owner / Contact Person</label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              placeholder="e.g. Prakash Jain"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              GSTIN (Leave blank for B2C)
            </label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              placeholder="27AABCM4512R1Z9"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State (Place of Supply) *</label>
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
            <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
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
