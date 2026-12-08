import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Printer, Filter, Eye } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatINR } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import InvoicePrintView from '../components/InvoicePrintView';

export default function InvoicesPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [invoices, setInvoices] = useState([]);
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [shopFilter, setShopFilter] = useState('');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (shopFilter) params.shopId = shopFilter;
      if (search.trim()) params.search = search.trim();
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const [invRes, shopRes] = await Promise.all([
        api.get('/invoices', { params }),
        api.get('/shops'),
      ]);
      setInvoices(invRes.data.invoices || []);
      setShops(shopRes.data.shops || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, shopFilter, search, startDate, endDate, activeCompany?._id]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const openPrintModal = async (invId) => {
    try {
      const { data } = await api.get(`/invoices/${invId}`);
      setSelectedInvoice(data.invoice);
      setPrintModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  const totalValue = invoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
  const totalBalance = invoices.reduce((s, i) => s + (i.balanceDue || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">GST Invoices</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {invoices.length} invoices · Total Value: {formatINR(totalValue)} · Balance Due:{' '}
            {formatINR(totalBalance)}
          </p>
        </div>
        <button
          onClick={() => navigate('/invoices/new')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          New GST Invoice
        </button>
      </div>

      {/* Filters Card */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Invoice # or Shop..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            />
          </div>

          <div className="relative">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="UNPAID">Unpaid</option>
              <option value="OVERDUE">Overdue</option>
            </select>
          </div>

          <select
            value={shopFilter}
            onChange={(e) => setShopFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
          >
            <option value="">All Shops</option>
            {shops.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            title="Start Date"
          />

          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            title="End Date"
          />
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Shop / Retailer</th>
                <th className="px-4 py-3 font-semibold">Supply Type</th>
                <th className="px-4 py-3 font-semibold text-right">Taxable</th>
                <th className="px-4 py-3 font-semibold text-right">GST</th>
                <th className="px-4 py-3 font-semibold text-right">Grand Total</th>
                <th className="px-4 py-3 font-semibold text-right">Balance Due</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    No invoices match your filters.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-semibold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{inv.shopName}</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {inv.shopGstin || 'B2C Unregistered'} · State {inv.shopStateCode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.supplyType} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                      {formatINR(inv.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                      {formatINR(inv.totalTax)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-[#7F1D2E]">
                      {formatINR(inv.balanceDue)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openPrintModal(inv._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Print / View Invoice Modal */}
      <Modal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={`Invoice ${selectedInvoice?.invoiceNumber || ''}`}
        subtitle="Preview or print A4 Tax Invoice / 80mm Thermal Slip"
        maxWidth="max-w-4xl"
      >
        <InvoicePrintView invoice={selectedInvoice} company={activeCompany} />
      </Modal>
    </div>
  );
}
