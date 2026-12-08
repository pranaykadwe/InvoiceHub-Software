import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, BookOpen, Pencil, Store } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR, INDIAN_STATES } from '../utils/formatters';
import Modal from '../components/Modal';

const EMPTY_SHOP = {
  name: '',
  ownerName: '',
  gstin: '',
  stateCode: '27',
  stateName: 'Maharashtra',
  phone: '',
  address: '',
  city: '',
  beatId: '',
  creditLimit: 50000,
};

export default function ShopsPage() {
  const { activeCompany } = useAuth();
  const [shops, setShops] = useState([]);
  const [beats, setBeats] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_SHOP);

  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [ledgerData, setLedgerData] = useState(null);

  const loadShops = useCallback(async () => {
    setLoading(true);
    try {
      const [shopRes, beatRes] = await Promise.all([
        api.get('/shops', { params: { search: search || undefined } }),
        api.get('/masters/beats'),
      ]);
      setShops(shopRes.data.shops || []);
      setBeats(beatRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [search, activeCompany?._id]);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_SHOP,
      stateCode: activeCompany?.stateCode || '27',
      stateName: activeCompany?.stateName || 'Maharashtra',
      beatId: beats[0]?._id || '',
    });
    setModalOpen(true);
  };

  const openEdit = (shop) => {
    setEditingId(shop._id);
    setForm({
      name: shop.name,
      ownerName: shop.ownerName || '',
      gstin: shop.gstin || '',
      stateCode: shop.stateCode,
      stateName: shop.stateName || '',
      phone: shop.phone || '',
      address: shop.address || '',
      city: shop.city || '',
      beatId: shop.beatId?._id || '',
      creditLimit: shop.creditLimit ?? 50000,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, beatId: form.beatId || null };
      if (editingId) {
        await api.put(`/shops/${editingId}`, payload);
      } else {
        await api.post('/shops', payload);
      }
      setModalOpen(false);
      await loadShops();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save shop');
    }
  };

  const openLedger = async (shopId) => {
    try {
      const { data } = await api.get(`/shops/${shopId}/ledger`);
      setLedgerData(data);
      setLedgerModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Retailer Shops Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage retailer GSTINs, Beat mapping, credit limits, and live ledger balances
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add Retailer Shop
        </button>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-3.5 max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shop name, GSTIN, city, phone..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Shop Name</th>
                <th className="px-4 py-3 font-semibold">GSTIN & State</th>
                <th className="px-4 py-3 font-semibold">Beat</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold text-right">Credit Limit</th>
                <th className="px-4 py-3 font-semibold text-right">Live Balance</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading shops...
                  </td>
                </tr>
              ) : shops.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No shops found.
                  </td>
                </tr>
              ) : (
                shops.map((shop) => (
                  <tr key={shop._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                          <Store className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{shop.name}</p>
                          <p className="text-[11px] text-slate-400">{shop.city || shop.ownerName || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-slate-700">{shop.gstin || 'Unregistered (B2C)'}</p>
                      <p className="text-[11px] text-slate-400">
                        State {shop.stateCode} · {shop.stateName}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {shop.beatId ? (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          {shop.beatId.name}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{shop.phone || '—'}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{formatINR(shop.creditLimit)}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">
                      {formatINR(shop.currentBalance)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        onClick={() => openLedger(shop._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                      >
                        <BookOpen className="w-3 h-3" />
                        Ledger
                      </button>
                      <button
                        onClick={() => openEdit(shop)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Shop Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Shop Details' : 'Add New Retailer Shop'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
              <input
                type="text"
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN (Blank for B2C)</label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="27AABCM..."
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Beat</label>
              <select
                value={form.beatId}
                onChange={(e) => setForm({ ...form, beatId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">No Beat</option>
                {beats.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Credit Limit (₹)</label>
              <input
                type="number"
                value={form.creditLimit}
                onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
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
              className="px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold"
            >
              {editingId ? 'Update Shop' : 'Create Shop'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Shop Ledger Modal */}
      <Modal
        open={ledgerModalOpen}
        onClose={() => setLedgerModalOpen(false)}
        title={`Shop Ledger · ${ledgerData?.shop?.name || ''}`}
        subtitle={`Live Outstanding Balance: ${formatINR(ledgerData?.shop?.currentBalance || 0)}`}
        maxWidth="max-w-3xl"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Reference</th>
                <th className="px-3 py-2.5 text-right">Debit (Billed)</th>
                <th className="px-3 py-2.5 text-right">Credit (Paid)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {(ledgerData?.entries || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    No ledger transactions yet.
                  </td>
                </tr>
              ) : (
                ledgerData.entries.map((e, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2.5 text-slate-500">{formatDate(e.date)}</td>
                    <td className="px-3 py-2.5 font-semibold">{e.type}</td>
                    <td className="px-3 py-2.5 text-slate-700">{e.reference}</td>
                    <td className="px-3 py-2.5 text-right text-[#7F1D2E] font-medium">
                      {e.debit > 0 ? formatINR(e.debit) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 font-medium">
                      {e.credit > 0 ? formatINR(e.credit) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
