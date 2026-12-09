import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../utils/formatters';
import Modal from '../components/Modal';

const TABS = [
  { id: 'products', label: 'Products', singular: 'Product' },
  { id: 'principals', label: 'Principals', singular: 'Principal' },
  { id: 'salesmen', label: 'Salesmen', singular: 'Salesman' },
  { id: 'beats', label: 'Beats', singular: 'Beat' },
  { id: 'vehicles', label: 'Vehicles', singular: 'Vehicle' },
];

const DELIVERY_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Daily'];
const VEHICLE_TYPES = ['Tempo', 'Mini Truck', 'Pickup Van', 'Cargo Auto', 'Container Truck'];

const StatusPill = ({ status }) => {
  const active = status !== 'Inactive';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
        active
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-slate-100 text-slate-500 border-slate-200'
      }`}
    >
      {status || 'Active'}
    </span>
  );
};

export default function MastersPage({ initialTab }) {
  const { activeCompany } = useAuth();
  const { tab: routeTab } = useParams();
  const navigate = useNavigate();
  const resolvedTab = routeTab || initialTab;
  const validTab = TABS.some((t) => t.id === resolvedTab) ? resolvedTab : 'products';
  const [activeTab, setActiveTab] = useState(validTab);

  useEffect(() => {
    setActiveTab(validTab);
  }, [validTab]);

  const [products, setProducts] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [beats, setBeats] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, prRes, smRes, bRes, vRes] = await Promise.all([
        api.get('/masters/products'),
        api.get('/masters/principals'),
        api.get('/masters/salesmen'),
        api.get('/masters/beats'),
        api.get('/masters/vehicles'),
      ]);
      setProducts(pRes.data.items || []);
      setPrincipals(prRes.data.items || []);
      setSalesmen(smRes.data.items || []);
      setBeats(bRes.data.items || []);
      setVehicles(vRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    if (activeTab === 'products') {
      setForm({
        name: '',
        sku: '',
        hsnCode: '',
        gstRate: 18,
        unitsPerCase: 12,
        rate: 0,
        mrp: 0,
        purchaseRate: 0,
        stockQty: 0,
        minStockLevel: 24,
        unit: 'PCS',
        principalId: principals[0]?._id || '',
      });
    } else if (activeTab === 'principals') {
      setForm({ name: '', code: '', gstin: '', contactPerson: '', phone: '', email: '', address: '' });
    } else if (activeTab === 'salesmen') {
      setForm({
        name: '',
        phone: '',
        employeeCode: '',
        assignedBeatId: '',
        assignedVehicleId: '',
        status: 'Active',
      });
    } else if (activeTab === 'beats') {
      setForm({
        name: '',
        areaCode: '',
        deliveryDay: 'Monday',
        assignedSalesmanId: '',
        assignedVehicleId: '',
        status: 'Active',
      });
    } else if (activeTab === 'vehicles') {
      setForm({
        vehicleNumber: '',
        vehicleType: 'Pickup Van',
        driverName: '',
        driverPhone: '',
        capacityCases: 160,
        status: 'Active',
      });
    }
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item._id);
    if (activeTab === 'products') {
      setForm({ ...item, principalId: item.principalId?._id || '' });
    } else if (activeTab === 'salesmen') {
      setForm({
        ...item,
        employeeCode: item.employeeCode ?? item.code ?? '',
        assignedBeatId: item.assignedBeatId?._id || '',
        assignedVehicleId: item.assignedVehicleId?._id || item.vehicleId?._id || '',
        status: item.status || (item.isActive === false ? 'Inactive' : 'Active'),
      });
    } else if (activeTab === 'beats') {
      setForm({
        ...item,
        areaCode: item.areaCode ?? ([item.code, item.area].filter(Boolean).join(' · ') || ''),
        deliveryDay: item.deliveryDay ?? item.dayOfWeek ?? 'Daily',
        assignedSalesmanId: item.assignedSalesmanId?._id || item.salesmanId?._id || '',
        assignedVehicleId: item.assignedVehicleId?._id || '',
        status: item.status || 'Active',
      });
    } else if (activeTab === 'vehicles') {
      setForm({
        ...item,
        vehicleType: item.vehicleType ?? item.model ?? 'Pickup Van',
        status: item.status || (item.isActive === false ? 'Inactive' : 'Active'),
      });
    } else {
      setForm({ ...item });
    }
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form };
      if (payload.principalId === '') payload.principalId = null;
      if (payload.assignedBeatId === '') payload.assignedBeatId = null;
      if (payload.assignedVehicleId === '') payload.assignedVehicleId = null;
      if (payload.assignedSalesmanId === '') payload.assignedSalesmanId = null;

      if (editingId) {
        await api.put(`/masters/${activeTab}/${editingId}`, payload);
      } else {
        await api.post(`/masters/${activeTab}`, payload);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save record');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this record?')) return;
    try {
      await api.delete(`/masters/${activeTab}/${id}`);
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete record');
    }
  };

  const currentTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Distribution Masters</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage Products (HSN, GST %, Units/Case, Rate), Principals, Salesmen, Beats & Vehicles
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          + Add {currentTabMeta.singular}
        </button>
      </div>

      {/* Sequential Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => navigate(`/masters/${tab.id}`)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-[#7F1D2E] text-[#7F1D2E]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table Container */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {activeTab === 'products' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product / SKU</th>
                  <th className="px-4 py-3 font-semibold">HSN</th>
                  <th className="px-4 py-3 font-semibold text-right">GST %</th>
                  <th className="px-4 py-3 font-semibold text-right">Units/Case</th>
                  <th className="px-4 py-3 font-semibold text-right">Rate</th>
                  <th className="px-4 py-3 font-semibold text-right">Stock</th>
                  <th className="px-4 py-3 font-semibold">Principal</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {products.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">{p.sku}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{p.hsnCode}</td>
                    <td className="px-4 py-3 text-right font-medium">{p.gstRate}%</td>
                    <td className="px-4 py-3 text-right">{p.unitsPerCase} {p.unit}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatINR(p.rate)}</td>
                    <td className="px-4 py-3 text-right font-medium">{p.stockQty}</td>
                    <td className="px-4 py-3 text-slate-600">{p.principalId?.name || '—'}</td>
                    <td className="px-4 py-3 text-right space-x-1">
                      <button onClick={() => openEdit(p)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(p._id)} className="p-1.5 rounded hover:bg-rose-50 text-[#7F1D2E]">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'principals' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Principal Name</th>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">GSTIN</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Address</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {principals.map((pr) => (
                  <tr key={pr._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{pr.name}</td>
                    <td className="px-4 py-3 font-mono">{pr.code}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{pr.gstin || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {pr.contactPerson} · {pr.phone}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{pr.address || '—'}</td>
                    <td className="px-4 py-3 text-right space-x-1">
                      <button onClick={() => openEdit(pr)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(pr._id)} className="p-1.5 rounded hover:bg-rose-50 text-[#7F1D2E]">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'salesmen' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Employee Code</th>
                  <th className="px-4 py-3 font-semibold">Assigned Beat</th>
                  <th className="px-4 py-3 font-semibold">Assigned Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesmen.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No salesmen added yet. Click &quot;+ Add Salesman&quot; to get started.
                    </td>
                  </tr>
                ) : (
                  salesmen.map((sm) => (
                    <tr key={sm._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{sm.name}</td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">{sm.phone || '—'}</td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {sm.employeeCode || sm.code || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {sm.assignedBeatId?.name || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {sm.assignedVehicleId?.vehicleNumber || sm.vehicleId?.vehicleNumber || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={sm.status || (sm.isActive === false ? 'Inactive' : 'Active')} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button onClick={() => openEdit(sm)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(sm._id)} className="p-1.5 rounded hover:bg-rose-50 text-[#7F1D2E]">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'beats' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Beat Name</th>
                  <th className="px-4 py-3 font-semibold">Area / Code</th>
                  <th className="px-4 py-3 font-semibold">Delivery Day</th>
                  <th className="px-4 py-3 font-semibold">Assigned Salesman</th>
                  <th className="px-4 py-3 font-semibold">Assigned Vehicle</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Shops</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {beats.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No beats added yet. Click &quot;+ Add Beat&quot; to create a route.
                    </td>
                  </tr>
                ) : (
                  beats.map((b) => (
                    <tr key={b._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{b.name}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {b.areaCode || [b.code, b.area].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{b.deliveryDay || b.dayOfWeek || 'Daily'}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {b.assignedSalesmanId?.name || b.salesmanId?.name || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {b.assignedVehicleId?.vehicleNumber || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {b.totalShops ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={b.status || 'Active'} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button onClick={() => openEdit(b)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(b._id)} className="p-1.5 rounded hover:bg-rose-50 text-[#7F1D2E]">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'vehicles' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Vehicle Number</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Driver Name & Phone</th>
                  <th className="px-4 py-3 font-semibold text-right">Capacity (Cases)</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {vehicles.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No vehicles added yet. Click &quot;+ Add Vehicle&quot; to register a van.
                    </td>
                  </tr>
                ) : (
                  vehicles.map((v) => (
                    <tr key={v._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">{v.vehicleNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{v.vehicleType || v.model || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">
                        <p className="font-medium text-slate-900">{v.driverName || '—'}</p>
                        {v.driverPhone && <p className="text-[11px] text-slate-400">{v.driverPhone}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">{v.capacityCases ?? 0}</td>
                      <td className="px-4 py-3">
                        <StatusPill status={v.status || (v.isActive === false ? 'Inactive' : 'Active')} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button onClick={() => openEdit(v)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(v._id)} className="p-1.5 rounded hover:bg-rose-50 text-[#7F1D2E]">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
          {loading && <p className="p-6 text-center text-xs text-slate-400">Loading masters...</p>}
        </div>
      </div>

      {/* Dynamic CRUD Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Edit' : '+ Add'} ${currentTabMeta.singular}`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {activeTab === 'products' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
                  <input
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SKU *</label>
                  <input
                    required
                    value={form.sku || ''}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">HSN Code *</label>
                  <input
                    required
                    value={form.hsnCode || ''}
                    onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GST % *</label>
                  <select
                    value={form.gstRate ?? 18}
                    onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r}>{r}%</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Units / Case *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.unitsPerCase ?? 12}
                    onChange={(e) => setForm({ ...form, unitsPerCase: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.rate ?? 0}
                    onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.purchaseRate ?? 0}
                    onChange={(e) => setForm({ ...form, purchaseRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Opening Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stockQty ?? 0}
                    onChange={(e) => setForm({ ...form, stockQty: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Principal Brand</label>
                  <select
                    value={form.principalId || ''}
                    onChange={(e) => setForm({ ...form, principalId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">None</option>
                    {principals.map((pr) => (
                      <option key={pr._id} value={pr._id}>{pr.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit Label</label>
                  <input
                    value={form.unit || 'PCS'}
                    onChange={(e) => setForm({ ...form, unit: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'principals' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Name *</label>
                  <input
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Code</label>
                  <input
                    value={form.code || ''}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN</label>
                  <input
                    value={form.gstin || ''}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    value={form.phone || ''}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  value={form.address || ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </>
          )}

          {activeTab === 'salesmen' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Salesman Name *</label>
                  <input
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Arjun Deshmukh"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone *</label>
                  <input
                    required
                    value={form.phone || ''}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="9820451100"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Employee Code</label>
                  <input
                    value={form.employeeCode || ''}
                    onChange={(e) => setForm({ ...form, employeeCode: e.target.value.toUpperCase() })}
                    placeholder="SM-01"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status || 'Active'}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Beat (Optional)</label>
                  <select
                    value={form.assignedBeatId || ''}
                    onChange={(e) => setForm({ ...form, assignedBeatId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">None</option>
                    {beats.map((b) => (
                      <option key={b._id} value={b._id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Vehicle (Optional)</label>
                  <select
                    value={form.assignedVehicleId || ''}
                    onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">None</option>
                    {vehicles.map((v) => (
                      <option key={v._id} value={v._id}>{v.vehicleNumber} ({v.vehicleType || v.model})</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {activeTab === 'beats' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Beat Name *</label>
                  <input
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Sitabuldi Route"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Area / Code</label>
                  <input
                    value={form.areaCode || ''}
                    onChange={(e) => setForm({ ...form, areaCode: e.target.value })}
                    placeholder="e.g. BT-SIT · Sitabuldi"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Day</label>
                  <select
                    value={form.deliveryDay || 'Monday'}
                    onChange={(e) => setForm({ ...form, deliveryDay: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {DELIVERY_DAYS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status || 'Active'}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Salesman</label>
                  <select
                    value={form.assignedSalesmanId || ''}
                    onChange={(e) => setForm({ ...form, assignedSalesmanId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {salesmen.map((sm) => (
                      <option key={sm._id} value={sm._id}>
                        {sm.name} {sm.employeeCode || sm.code ? `(${sm.employeeCode || sm.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Vehicle</label>
                  <select
                    value={form.assignedVehicleId || ''}
                    onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {vehicles.map((v) => (
                      <option key={v._id} value={v._id}>{v.vehicleNumber}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {activeTab === 'vehicles' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Number *</label>
                  <input
                    required
                    value={form.vehicleNumber || ''}
                    onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
                    placeholder="MH31AB1234"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Type</label>
                  <select
                    value={form.vehicleType || 'Pickup Van'}
                    onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>{vt}</option>
                    ))}
                    {form.vehicleType && !VEHICLE_TYPES.includes(form.vehicleType) && (
                      <option value={form.vehicleType}>{form.vehicleType}</option>
                    )}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Driver Name</label>
                  <input
                    value={form.driverName || ''}
                    onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                    placeholder="e.g. Ramesh Yadav"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Driver Phone</label>
                  <input
                    value={form.driverPhone || ''}
                    onChange={(e) => setForm({ ...form, driverPhone: e.target.value })}
                    placeholder="9833011221"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Capacity (Cases)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.capacityCases ?? 0}
                    onChange={(e) => setForm({ ...form, capacityCases: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status || 'Active'}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
            </>
          )}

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
              {editingId ? 'Save Changes' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
