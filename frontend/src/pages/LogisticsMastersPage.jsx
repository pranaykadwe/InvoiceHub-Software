import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  UserRound,
  MapPin,
  Truck,
  Plus,
  Pencil,
  Power,
  Trash2,
  Check,
  X,
  CheckCircle2,
  AlertTriangle,
  Upload,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import SpreadsheetImportModal from '../components/SpreadsheetImportModal';

const TABS = [
  {
    id: 'salesmen',
    label: 'Salesmen',
    singular: 'Salesman',
    endpoint: '/salesmen',
    placeholder: 'New salesman name',
    helper: 'Printed as “Salesman” on the invoice. Add “COUNTER SALES” for walk-in customers.',
    icon: UserRound,
  },
  {
    id: 'beats',
    label: 'Beats',
    singular: 'Beat',
    endpoint: '/beats',
    placeholder: 'New beat name',
    helper: 'Delivery routes and areas used to group shops and filter daily reports.',
    icon: MapPin,
  },
  {
    id: 'vehicles',
    label: 'Vehicles',
    singular: 'Vehicle',
    endpoint: '/vehicles',
    placeholder: 'New vehicle name / number',
    helper: 'Delivery vans and bikes selected on invoices and daily loading summaries.',
    icon: Truck,
  },
];

export default function LogisticsMastersPage({ initialTab = 'salesmen' }) {
  const { activeCompany } = useAuth();
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [salesmen, setSalesmen] = useState([]);
  const [beats, setBeats] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);

  // Top Inline Quick-Add Form
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);

  // Inline Row Editing
  const [editingId, setEditingId] = useState(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [savingId, setSavingId] = useState(null);

  const [banner, setBanner] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const [smRes, bRes, vRes] = await Promise.all([
          api.get('/salesmen', { params }),
          api.get('/beats', { params }),
          api.get('/vehicles', { params }),
        ]);
        setSalesmen(smRes.data.items || []);
        setBeats(bRes.data.items || []);
        setVehicles(vRes.data.items || []);
        setBanner((prev) => (prev?.type === 'error' ? null : prev));
        setLoading(false);
        return;
      } catch (err) {
        const status = err.response?.status;
        const isTransient = !status || status >= 500;
        if (isTransient && attempt < 4) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        console.error(err);
        setBanner({
          type: 'error',
          text: err.response?.data?.message || 'Failed to load salesmen, beats, and vehicles.',
        });
      }
    }
    setLoading(false);
  }, [activeCompany?._id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const currentTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  const dataByTab = {
    salesmen,
    beats,
    vehicles,
  };
  const rows = dataByTab[activeTab] || [];

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setEditingId(null);
    setNewCode('');
    setNewName('');
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;

    setAdding(true);
    setBanner(null);
    try {
      const code = newCode.trim().toUpperCase();
      let payload;
      if (activeTab === 'salesmen') {
        payload = { employeeCode: code, code, name: trimmedName, status: 'Active' };
      } else if (activeTab === 'beats') {
        payload = { areaCode: code, code, name: trimmedName, status: 'Active' };
      } else {
        payload = { code, vehicleNumber: trimmedName, name: trimmedName, status: 'Active' };
      }

      await api.post(currentTabMeta.endpoint, payload);
      setNewCode('');
      setNewName('');
      setBanner({
        type: 'success',
        text: `Added ${currentTabMeta.singular.toLowerCase()} "${trimmedName}".`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || `Failed to add ${currentTabMeta.singular.toLowerCase()}.`,
      });
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (row) => {
    setEditingId(row._id);
    setEditCode(row.code || row.employeeCode || row.areaCode || '');
    setEditName(row.name || row.vehicleNumber || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditCode('');
    setEditName('');
  };

  const saveEdit = async (row) => {
    const trimmedName = editName.trim();
    if (!trimmedName) return;
    setSavingId(row._id);
    setBanner(null);
    try {
      const code = editCode.trim().toUpperCase();
      let payload;
      if (activeTab === 'salesmen') {
        payload = { employeeCode: code, code, name: trimmedName };
      } else if (activeTab === 'beats') {
        payload = { areaCode: code, code, name: trimmedName };
      } else {
        payload = { code, vehicleNumber: trimmedName, name: trimmedName };
      }

      await api.put(`${currentTabMeta.endpoint}/${row._id}`, payload);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || `Failed to update ${currentTabMeta.singular.toLowerCase()}.`,
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleStatus = async (row) => {
    setSavingId(row._id);
    setBanner(null);
    try {
      const nextStatus = row.status === 'Inactive' ? 'Active' : 'Inactive';
      await api.put(`${currentTabMeta.endpoint}/${row._id}`, { status: nextStatus });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update status.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (row) => {
    if ((row.invoicesCount ?? 0) > 0) return;
    const displayName = row.name || row.vehicleNumber || 'record';
    if (!window.confirm(`Delete ${currentTabMeta.singular.toLowerCase()} "${displayName}"?`)) return;

    setSavingId(row._id);
    setBanner(null);
    try {
      await api.delete(`${currentTabMeta.endpoint}/${row._id}`);
      setBanner({
        type: 'success',
        text: `Deleted ${currentTabMeta.singular.toLowerCase()} "${displayName}".`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete record.',
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/masters" className="hover:text-slate-800">
              Masters
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">Salesmen, Beats &amp; Vehicles</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Salesmen, Beats &amp; Vehicles
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pick lists for the invoice header and filters for the daily reports.
          </p>
        </div>
        {activeTab === 'salesmen' && (
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 sm:self-auto"
          >
            <Upload className="h-4 w-4" />
            Import
          </button>
        )}
      </div>

      {/* 3-Tab Underline Navigation */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const count = (dataByTab[tab.id] || []).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`-mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-[#8B1D24] text-[#8B1D24]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>
                {tab.label} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unified Card with Inline Quick-Add Form & Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        {/* Top Inline Quick-Add Form */}
        <form
          onSubmit={handleQuickAdd}
          className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            maxLength={20}
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            placeholder="Code (optional)"
            aria-label="Code (optional)"
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none sm:w-40"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={currentTabMeta.placeholder}
            aria-label={currentTabMeta.placeholder}
            className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim() || adding}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {adding ? 'Adding...' : 'Add'}
          </button>
        </form>

        {/* Tab-Specific Helper Line */}
        <p className="px-4 pt-3 text-xs text-slate-500">{currentTabMeta.helper}</p>

        {/* Data Table */}
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-32 px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3 text-right">Invoices</th>
                <th className="px-4 py-3">Status</th>
                <th className="w-32 px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-400">
                    Loading {currentTabMeta.label.toLowerCase()}...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-400">
                    No {currentTabMeta.label.toLowerCase()} added yet. Use the bar above to add one.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const isEditing = editingId === row._id;
                  const isActive = row.status !== 'Inactive';
                  const displayCode = row.code || row.employeeCode || row.areaCode || '';
                  const displayName = row.name || row.vehicleNumber || '—';
                  const invCount = Number(row.invoicesCount ?? 0);

                  return (
                    <tr key={row._id} className="hover:bg-slate-50/70">
                      <td className="w-32 px-4 py-3 font-mono text-xs text-slate-700">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={20}
                            value={editCode}
                            onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                            placeholder="Code"
                            className="h-8 w-full rounded-md border border-slate-300 px-2 font-mono text-xs uppercase text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                          />
                        ) : (
                          displayCode || '—'
                        )}
                      </td>

                      <td className="px-4 py-3 font-medium text-slate-700">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveEdit(row);
                              } else if (e.key === 'Escape') {
                                cancelEdit();
                              }
                            }}
                            autoFocus
                            className="h-8 w-full rounded-md border border-slate-300 px-2.5 text-sm font-medium text-slate-900 focus:border-[#8B1D24] focus:outline-none"
                          />
                        ) : (
                          displayName
                        )}
                      </td>

                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {invCount}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                              : 'bg-slate-100 text-slate-600 ring-slate-300'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="w-32 whitespace-nowrap px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!editName.trim() || savingId === row._id}
                              onClick={() => saveEdit(row)}
                              title="Save"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#8B1D24] text-white hover:bg-[#73161C] disabled:opacity-50"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              title="Cancel"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              title="Edit"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={savingId === row._id}
                              onClick={() => handleToggleStatus(row)}
                              title={isActive ? 'Deactivate' : 'Activate'}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                            >
                              <Power className="h-4 w-4" />
                            </button>
                            {invCount === 0 && (
                              <button
                                type="button"
                                disabled={savingId === row._id}
                                onClick={() => handleDelete(row)}
                                title="Delete"
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-40"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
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
      </div>

      <SpreadsheetImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Salesmen from CSV / Excel"
        subtitle="Bulk add field salesmen and assign matching beats for the active company."
        sampleFileName="salesmen_sample.csv"
        sampleCsvContent={
          'name,phone,code,beatName,status\n' +
          'Ramesh Kumar,9876543210,SM01,Central Market,Active\n' +
          'Suresh Verma,9876501234,SM02,North Zone,Active\n'
        }
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'phone', label: 'Phone' },
          { key: 'code', label: 'Code', mono: true },
          { key: 'beatName', label: 'Beat' },
          { key: 'status', label: 'Status' },
        ]}
        parseRow={(raw) => {
          const name = String(raw.name || raw.salesmanname || '').trim();
          const phone = String(raw.phone || raw.mobile || '').trim();
          const code = String(raw.code || raw.employeecode || '').trim().toUpperCase();
          const beatName = String(raw.beatname || raw.beat || '').trim();
          const statusRaw = String(raw.status || 'Active').trim().toLowerCase();
          const status = statusRaw === 'inactive' ? 'Inactive' : 'Active';

          const errors = [];
          const warnings = [];
          if (!name) errors.push('Missing name');

          if (name) {
            const normPhone = phone.replace(/\D/g, '') || phone.toLowerCase();
            const isDup = salesmen.some((s) => {
              const sp = String(s.phone || '').replace(/\D/g, '') || String(s.phone || '').toLowerCase();
              return (
                (normPhone && sp && normPhone === sp) ||
                (s.name && s.name.trim().toLowerCase() === name.toLowerCase())
              );
            });
            if (isDup) warnings.push('Already exists (will skip)');
          }

          if (beatName && beats.length > 0) {
            const matchedBeat = beats.some(
              (b) =>
                (b.name && b.name.toLowerCase() === beatName.toLowerCase()) ||
                (b.areaCode && b.areaCode.toLowerCase() === beatName.toLowerCase())
            );
            if (!matchedBeat) warnings.push('Unmatched beat');
          }

          return {
            valid: errors.length === 0,
            errors,
            warnings,
            preview: {
              name: name || '—',
              phone: phone || '—',
              code: code || '—',
              beatName: beatName || '—',
              status,
            },
            payload: { name, phone, code, beatName, status },
          };
        }}
        confirmLabel={(count) => `Confirm Import (${count} salesmen)`}
        onConfirm={async (rows) => {
          const { data } = await api.post('/salesmen/import', { rows });
          setBanner({
            type: 'success',
            text: `Salesmen import complete: ${data.imported || 0} imported, ${data.skipped || 0} skipped.`,
          });
          await loadAll();
        }}
      />
    </div>
  );
}
