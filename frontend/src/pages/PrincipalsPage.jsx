import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Plus,
  MoreVertical,
  Pencil,
  Power,
  Trash2,
  Building,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';

export default function PrincipalsPage() {
  const { activeCompany } = useAuth();

  const [principals, setPrincipals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rowMenuId, setRowMenuId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    nextInvoiceNo: 1,
    isActive: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    const handleOutside = () => setRowMenuId(null);
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const loadPrincipals = useCallback(async () => {
    setLoading(true);
    const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const { data } = await api.get('/principals', { params });
        const list = Array.isArray(data) ? data : data?.principals || data?.items || [];
        setPrincipals(list);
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
          text: err.response?.data?.message || 'Failed to load principals.',
        });
      }
    }
    setLoading(false);
  }, [activeCompany?._id]);

  useEffect(() => {
    loadPrincipals();
  }, [loadPrincipals]);

  const openCreateModal = () => {
    const nextCode = String(principals.length + 1).padStart(3, '0');
    setEditingId(null);
    setForm({
      code: nextCode,
      name: '',
      nextInvoiceNo: 1,
      isActive: true,
    });
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (pr) => {
    setRowMenuId(null);
    setEditingId(pr._id);
    setForm({
      code: pr.code || '',
      name: pr.name || '',
      nextInvoiceNo: pr.nextInvoiceNo ?? 1,
      isActive: pr.isActive !== false,
    });
    setModalError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!form.name.trim()) {
      setModalError('Principal Name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        nextInvoiceNo: Math.max(1, Number(form.nextInvoiceNo || 1)),
        isActive: Boolean(form.isActive),
      };

      if (editingId) {
        await api.put(`/principals/${editingId}`, payload);
        setBanner({ type: 'success', text: `Updated principal "${payload.name}".` });
      } else {
        await api.post('/principals', payload);
        setBanner({ type: 'success', text: `Added principal "${payload.name}".` });
      }

      setModalOpen(false);
      await loadPrincipals();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to save principal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (pr) => {
    setRowMenuId(null);
    try {
      await api.put(`/principals/${pr._id}`, { isActive: pr.isActive === false });
      await loadPrincipals();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update status.',
      });
    }
  };

  const handleDelete = async (pr) => {
    setRowMenuId(null);
    if (!window.confirm(`Delete principal "${pr.name}"?`)) return;
    try {
      await api.delete(`/principals/${pr._id}`);
      setBanner({ type: 'success', text: `Deleted principal "${pr.name}".` });
      await loadPrincipals();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete principal.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/masters" className="hover:text-slate-800">
              Masters
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">Principals</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Principals
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            The manufacturers you distribute for. Each has its own invoice series; a shop ordering from two principals gets two invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C]"
        >
          <Plus className="h-4 w-4" />
          Add Principal
        </button>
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

      {/* Principals Data Table Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 sm:px-5">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Invoice Series</th>
                <th className="px-4 py-3 text-right">Products</th>
                <th className="px-4 py-3 text-right">Invoices</th>
                <th className="px-4 py-3">Status</th>
                <th className="w-12 px-4 py-3 text-right sm:px-5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                    Loading principals...
                  </td>
                </tr>
              ) : principals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-1.5">
                      <Building className="h-8 w-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-700">No principals added yet</p>
                      <p className="text-xs text-slate-400">
                        Add manufacturers you distribute for to separate their invoice series.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                principals.map((pr) => {
                  const isActive = pr.isActive !== false;
                  return (
                    <tr key={pr._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700 sm:px-5">
                        {pr.code || '—'}
                      </td>

                      <td className="px-4 py-3.5 font-medium text-slate-900">{pr.name}</td>

                      <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                        Next:{' '}
                        <span className="font-semibold text-slate-900">
                          {pr.nextInvoiceNo ?? 1}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {pr.productsCount ?? 0}
                      </td>

                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {pr.invoicesCount ?? 0}
                      </td>

                      <td className="px-4 py-3.5">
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

                      <td className="w-12 px-4 py-3.5 text-right sm:px-5">
                        <div className="relative inline-block" onMouseDown={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            aria-label={`Actions for ${pr.name}`}
                            onClick={() =>
                              setRowMenuId((cur) => (cur === pr._id ? null : pr._id))
                            }
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>

                          {rowMenuId === pr._id && (
                            <div className="absolute right-0 z-30 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-lg">
                              <button
                                type="button"
                                onClick={() => openEditModal(pr)}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(pr)}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Power className="h-3.5 w-3.5" />
                                {isActive ? 'Mark Inactive' : 'Mark Active'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(pr)}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Principal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Principal' : 'Add Principal'}
        subtitle="Configure manufacturer code, billing series number, and status."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {modalError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pr-code" className="mb-1.5 block text-xs font-medium text-slate-700">
                Principal Code
              </label>
              <input
                id="pr-code"
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="e.g. 002"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase text-slate-900 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pr-next" className="mb-1.5 block text-xs font-medium text-slate-700">
                Next Invoice Number
              </label>
              <input
                id="pr-next"
                type="number"
                min="1"
                value={form.nextInvoiceNo}
                onChange={(e) => setForm({ ...form, nextInvoiceNo: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pr-name" className="mb-1.5 block text-xs font-medium text-slate-700">
              Principal Name <span className="text-[#8B1D24]">*</span>
            </label>
            <input
              id="pr-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. FreshBrew Beverages Pvt Ltd"
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="pr-status" className="mb-1.5 block text-xs font-medium text-slate-700">
              Status
            </label>
            <select
              id="pr-status"
              value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
              onChange={(e) => setForm({ ...form, isActive: e.target.value === 'ACTIVE' })}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 cursor-pointer rounded-lg bg-[#8B1D24] px-4 text-xs font-medium text-white shadow-sm hover:bg-[#73161C] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Add Principal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
