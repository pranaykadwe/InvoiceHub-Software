import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Users, MapPin, Truck } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';

const TABS = [
  { id: 'salesmen', label: 'Salesmen', singular: 'Salesman', icon: Users },
  { id: 'beats', label: 'Beats', singular: 'Beat', icon: MapPin },
  { id: 'vehicles', label: 'Vehicles', singular: 'Vehicle', icon: Truck },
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

export default function LogisticsMastersPage({ initialTab = 'salesmen' }) {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    navigate(`/${tabId}`);
  };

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
      const [smRes, bRes, vRes] = await Promise.all([
        api.get('/masters/salesmen'),
        api.get('/masters/beats'),
        api.get('/masters/vehicles'),
      ]);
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
    if (activeTab === 'salesmen') {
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
    } else {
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
    if (activeTab === 'salesmen') {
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
    } else {
      setForm({
        ...item,
        vehicleType: item.vehicleType ?? item.model ?? 'Pickup Van',
        status: item.status || (item.isActive === false ? 'Inactive' : 'Active'),
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form };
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
  const counts = { salesmen: salesmen.length, beats: beats.length, vehicles: vehicles.length };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Salesmen, Beats & Vehicles</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Unified field logistics masters — cross-link Salesmen, Routes (Beats), and Delivery Vehicles
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add {currentTabMeta.singular}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`text-left bg-white rounded-xl shadow-sm p-4 border transition-all flex items-center justify-between ${
                isSelected
                  ? 'border-[#7F1D2E] ring-2 ring-[#7F1D2E]/10'
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{tab.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">{counts[tab.id]}</p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  isSelected ? 'bg-[#7F1D2E] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-[#7F1D2E] text-[#7F1D2E]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label} ({counts[tab.id]})
            </button>
          );
        })}
      </div>

      {/* Table Card */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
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
                      No salesmen added yet. Click &quot;Add Salesman&quot; to create one.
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
                      <td className="px-4 py-3 text-slate-700">{sm.assignedBeatId?.name || '—'}</td>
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
                      No beats added yet. Click &quot;Add Beat&quot; to create a route.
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
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">{b.totalShops ?? 0}</td>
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
                      No vehicles added yet. Click &quot;Add Vehicle&quot; to register one.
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
          {loading && <p className="p-6 text-center text-xs text-slate-400">Loading logistics masters...</p>}
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Edit' : '+ Add'} ${currentTabMeta.singular}`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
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
