import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, ArrowRightLeft, CheckCircle2, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function SalesOrdersPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [convertingId, setConvertingId] = useState(null);
  const [toast, setToast] = useState('');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [form, setForm] = useState({
    shopId: '',
    salesmanId: '',
    notes: '',
    items: [{ productId: '', cases: 1, looseUnits: 0 }],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordRes, shopRes, prodRes, smRes] = await Promise.all([
        api.get('/sales-orders', { params: { status: statusFilter } }),
        api.get('/shops'),
        api.get('/masters/products'),
        api.get('/masters/salesmen'),
      ]);
      setOrders(ordRes.data.orders || []);
      setShops(shopRes.data.shops || []);
      setProducts(prodRes.data.items || []);
      setSalesmen(smRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, activeCompany?._id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConvertToInvoice = async (orderId) => {
    setConvertingId(orderId);
    setToast('');
    try {
      const { data } = await api.post(`/sales-orders/${orderId}/convert`, {});
      setToast(`Converted to Invoice ${data.invoice.invoiceNumber} (${formatINR(data.invoice.grandTotal)})`);
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to convert sales order');
    } finally {
      setConvertingId(null);
    }
  };

  const openCreateModal = () => {
    setForm({
      shopId: shops[0]?._id || '',
      salesmanId: salesmen[0]?._id || '',
      notes: '',
      items: [{ productId: products[0]?._id || '', cases: 2, looseUnits: 0 }],
    });
    setCreateModalOpen(true);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    try {
      await api.post('/sales-orders', form);
      setCreateModalOpen(false);
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create sales order');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Field Sales Orders</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Review field salesman bookings and convert to GST invoices in one click
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Orders</option>
            <option value="PENDING">Pending Queue</option>
            <option value="CONVERTED">Converted</option>
          </select>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Sales Order
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {toast}
          </span>
          <button onClick={() => navigate('/invoices')} className="underline font-semibold">
            View in Invoices
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Order #</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Shop</th>
                <th className="px-4 py-3 font-semibold">Salesman / Beat</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold text-right">Est. Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Loading sales orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No sales orders in this queue.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr key={ord._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{ord.orderNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(ord.orderDate)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{ord.shopId?.name || '—'}</p>
                      <p className="text-[11px] text-slate-400">{ord.notes}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800 font-medium">{ord.salesmanId?.name || 'Direct'}</p>
                      <p className="text-[11px] text-slate-400">{ord.beatId?.name || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {ord.items?.map((i, idx) => (
                        <div key={idx} className="text-[11px]">
                          {i.productName} ({i.cases}C + {i.looseUnits}U)
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(ord.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ord.status} />
                      {ord.convertedInvoiceId?.invoiceNumber && (
                        <p className="text-[10px] text-emerald-700 font-mono mt-0.5">
                          → {ord.convertedInvoiceId.invoiceNumber}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {ord.status === 'PENDING' ? (
                        <button
                          onClick={() => handleConvertToInvoice(ord._id)}
                          disabled={convertingId === ord._id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          {convertingId === ord._id ? 'Converting...' : 'Convert to Invoice'}
                        </button>
                      ) : (
                        <button
                          onClick={() => navigate('/invoices')}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
                        >
                          View Invoice
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Sales Order Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Book Field Sales Order"
        subtitle="Capture salesman order for later conversion to GST Invoice"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop *</label>
              <select
                required
                value={form.shopId}
                onChange={(e) => setForm({ ...form, shopId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {shops.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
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
                <option value="">Direct</option>
                {salesmen.map((sm) => (
                  <option key={sm._id} value={sm._id}>
                    {sm.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-slate-700">Order Items</label>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    items: [...form.items, { productId: products[0]?._id || '', cases: 1, looseUnits: 0 }],
                  })
                }
                className="text-xs font-medium text-[#7F1D2E] hover:underline"
              >
                + Add Item
              </button>
            </div>
            {form.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={item.productId}
                  onChange={(e) => {
                    const updated = [...form.items];
                    updated[idx].productId = e.target.value;
                    setForm({ ...form, items: updated });
                  }}
                  className="col-span-7 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.unitsPerCase}/case)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  placeholder="Cases"
                  value={item.cases}
                  onChange={(e) => {
                    const updated = [...form.items];
                    updated[idx].cases = Number(e.target.value);
                    setForm({ ...form, items: updated });
                  }}
                  className="col-span-2 px-2 py-1.5 text-xs border border-slate-200 rounded-lg text-center"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Loose"
                  value={item.looseUnits}
                  onChange={(e) => {
                    const updated = [...form.items];
                    updated[idx].looseUnits = Number(e.target.value);
                    setForm({ ...form, items: updated });
                  }}
                  className="col-span-2 px-2 py-1.5 text-xs border border-slate-200 rounded-lg text-center"
                />
                <button
                  type="button"
                  disabled={form.items.length === 1}
                  onClick={() =>
                    setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })
                  }
                  className="col-span-1 text-slate-400 hover:text-[#7F1D2E] disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Delivery slot or special instructions"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold"
            >
              Save Sales Order
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
