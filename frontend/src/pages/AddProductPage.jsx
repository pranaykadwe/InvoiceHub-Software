import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, ArrowLeft, Box, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function AddProductPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEditing = Boolean(editId);

  const [principals, setPrincipals] = useState([]);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    hsnCode: '',
    principalId: '',
    mrp: '',
    rate: '',
    purchaseRate: '',
    gstRate: 18,
    unitsPerCase: 12,
    unit: 'PCS',
    stockQty: 0,
    minStockLevel: 24,
    isActive: true,
  });

  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        const [prRes, prodRes] = await Promise.all([
          api.get('/masters/principals'),
          editId ? api.get(`/products/${editId}`) : Promise.resolve(null),
        ]);
        const prList = prRes.data.items || [];
        setPrincipals(prList);

        if (prodRes?.data?.product) {
          const p = prodRes.data.product;
          setForm({
            sku: p.sku || '',
            name: p.name || '',
            hsnCode: p.hsnCode || '',
            principalId: p.principalId?._id || p.principalId || '',
            mrp: p.mrp ?? '',
            rate: p.rate ?? '',
            purchaseRate: p.purchaseRate ?? '',
            gstRate: p.gstRate ?? 18,
            unitsPerCase: p.unitsPerCase ?? 12,
            unit: p.unit || 'PCS',
            stockQty: p.stockQty ?? 0,
            minStockLevel: p.minStockLevel ?? 24,
            isActive: p.isActive !== false,
          });
        } else if (prList.length > 0) {
          setForm((prev) => ({ ...prev, principalId: prev.principalId || prList[0]._id }));
        }
      } catch (err) {
        console.error(err);
        if (editId) setError('Failed to load product details.');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [activeCompany?._id, editId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.sku.trim() || !form.name.trim() || !form.hsnCode.trim()) {
      setError('Product Code, Product Name, and HSN Code are required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        hsnCode: form.hsnCode.trim(),
        principalId: form.principalId || null,
        mrp: Number(form.mrp || 0),
        rate: Number(form.rate || 0),
        purchaseRate: Number(form.purchaseRate || 0),
        gstRate: Number(form.gstRate),
        unitsPerCase: Math.max(1, Number(form.unitsPerCase || 1)),
        unit: form.unit.trim() || 'PCS',
        stockQty: Math.max(0, Number(form.stockQty || 0)),
        minStockLevel: Math.max(0, Number(form.minStockLevel || 0)),
        isActive: Boolean(form.isActive),
      };

      if (isEditing) {
        await api.put(`/products/${editId}`, payload);
        setToast('Product updated successfully.');
      } else {
        await api.post('/products', payload);
        setToast('Product created successfully.');
      }
      setTimeout(() => navigate('/products'), 400);
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${isEditing ? 'update' : 'create'} product.`);
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] py-12 text-center text-sm text-slate-500">
        Loading product details...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/" className="hover:text-slate-800">
              Dashboard
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <Link to="/products" className="hover:text-slate-800">
              Products
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">
              {isEditing ? 'Edit Product' : 'Add Product'}
            </span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            {isEditing ? 'Edit Product' : 'Add Product'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure SKU, HSN, principal, pricing, GST rate, and case packing.
          </p>
        </div>

        <Link
          to="/products"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Products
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

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
            <Box className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Product Details</h2>
            <p className="text-xs text-slate-500">Used across invoices, stock inward, and reports.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="prod-sku" className="mb-1.5 block text-xs font-medium text-slate-700">
              Product Code / SKU <span className="text-[#8B1D24]">*</span>
            </label>
            <input
              id="prod-sku"
              type="text"
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
              placeholder="e.g. FB-MANGO-200"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prod-name" className="mb-1.5 block text-xs font-medium text-slate-700">
              Product / Service Name <span className="text-[#8B1D24]">*</span>
            </label>
            <input
              id="prod-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. FreshBrew Mango Nectar 200ml"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-hsn" className="mb-1.5 block text-xs font-medium text-slate-700">
              HSN / SAC Code <span className="text-[#8B1D24]">*</span>
            </label>
            <input
              id="prod-hsn"
              type="text"
              required
              value={form.hsnCode}
              onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
              placeholder="22029920"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-principal" className="mb-1.5 block text-xs font-medium text-slate-700">
              Principal
            </label>
            <select
              id="prod-principal"
              value={form.principalId}
              onChange={(e) => setForm({ ...form, principalId: e.target.value })}
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">Own / Unassigned</option>
              {principals.map((pr) => (
                <option key={pr._id} value={pr._id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-gst" className="mb-1.5 block text-xs font-medium text-slate-700">
              GST %
            </label>
            <select
              id="prod-gst"
              value={form.gstRate}
              onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              {[0, 5, 12, 18, 28].map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-mrp" className="mb-1.5 block text-xs font-medium text-slate-700">
              MRP (₹)
            </label>
            <input
              id="prod-mrp"
              type="number"
              min="0"
              step="any"
              value={form.mrp}
              onChange={(e) => setForm({ ...form, mrp: e.target.value })}
              placeholder="0.00"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-rate" className="mb-1.5 block text-xs font-medium text-slate-700">
              Billing Rate (₹) <span className="text-[#8B1D24]">*</span>
            </label>
            <input
              id="prod-rate"
              type="number"
              min="0"
              step="any"
              required
              value={form.rate}
              onChange={(e) => setForm({ ...form, rate: e.target.value })}
              placeholder="0.00"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-prate" className="mb-1.5 block text-xs font-medium text-slate-700">
              Purchase Rate (₹)
            </label>
            <input
              id="prod-prate"
              type="number"
              min="0"
              step="any"
              value={form.purchaseRate}
              onChange={(e) => setForm({ ...form, purchaseRate: e.target.value })}
              placeholder="0.00"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-upc" className="mb-1.5 block text-xs font-medium text-slate-700">
              Pcs / Case
            </label>
            <input
              id="prod-upc"
              type="number"
              min="1"
              value={form.unitsPerCase}
              onChange={(e) => setForm({ ...form, unitsPerCase: e.target.value })}
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-unit" className="mb-1.5 block text-xs font-medium text-slate-700">
              Unit (U/M)
            </label>
            <input
              id="prod-unit"
              type="text"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              placeholder="PCS / BOX"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm uppercase text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-status" className="mb-1.5 block text-xs font-medium text-slate-700">
              Status
            </label>
            <select
              id="prod-status"
              value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
              onChange={(e) => setForm({ ...form, isActive: e.target.value === 'ACTIVE' })}
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-between">
          <Link
            to="/products"
            className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-[15px] font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#8B1D24] px-5 text-[15px] font-medium text-white shadow-sm hover:bg-[#73161C] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Save Product'}
          </button>
        </div>
      </form>
    </div>
  );
}
