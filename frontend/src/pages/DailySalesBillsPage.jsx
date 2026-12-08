import { useState, useEffect, useCallback } from 'react';
import { Printer, Download, Search, FileText, IndianRupee } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatDate, formatINR, toInputDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function DailySalesBillsPage() {
  const { activeCompany } = useAuth();

  const [date, setDate] = useState(toInputDate());
  const [beatId, setBeatId] = useState('');
  const [salesmanId, setSalesmanId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [search, setSearch] = useState('');

  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [billsRes, beatRes, smRes, vehRes] = await Promise.all([
        api.get('/reports/daily-sales-bills', {
          params: {
            date,
            beatId: beatId || undefined,
            salesmanId: salesmanId || undefined,
            vehicleId: vehicleId || undefined,
            search: search.trim() || undefined,
          },
        }),
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
        api.get('/masters/vehicles'),
      ]);
      setBills(billsRes.data.bills || []);
      setSummary(billsRes.data.summary || {});
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);
      setVehicles(vehRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [date, beatId, salesmanId, vehicleId, search, activeCompany?._id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportCSV = () => {
    downloadCSV(
      `Daily-Sales-Bills-${date}.csv`,
      ['Invoice #', 'Date', 'Shop Name', 'Beat', 'Taxable Amt', 'GST', 'Grand Total', 'Paid', 'Balance Due', 'Status'],
      bills.map((b) => [
        b.invoiceNumber,
        formatDate(b.invoiceDate),
        b.shopName,
        b.beatId?.name || 'Direct',
        b.subtotal,
        b.totalTax,
        b.grandTotal,
        b.amountPaid,
        b.balanceDue,
        b.status,
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Daily Sales Bills</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Register of all GST invoices generated on {date} for {activeCompany?.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={bills.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Register
          </button>
        </div>
      </div>

      {/* Summary Totals at Top */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <FileText className="w-3 h-3 text-[#7F1D2E]" /> Total Bills
          </p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summary.billCount || 0}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Taxable Amt</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(summary.taxableTotal || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Total GST</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(summary.gstTotal || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <IndianRupee className="w-3 h-3 text-[#7F1D2E]" /> Grand Total
          </p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(summary.grandTotal || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Total Paid</p>
          <p className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">
            {formatINR(summary.paidTotal || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Balance Due</p>
          <p className="text-lg font-bold text-[#7F1D2E] mt-1 tabular-nums">
            {formatINR(summary.balanceDueTotal || 0)}
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Bill Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Beat</label>
            <select
              value={beatId}
              onChange={(e) => setBeatId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
            >
              <option value="">All Beats</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Salesman</label>
            <select
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
            >
              <option value="">All Salesmen</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name} {sm.employeeCode || sm.code ? `(${sm.employeeCode || sm.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Vehicle</label>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
            >
              <option value="">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Invoice # or Shop..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bills Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Shop Name</th>
                <th className="px-4 py-3 font-semibold">Beat</th>
                <th className="px-4 py-3 font-semibold text-right">Taxable Amt</th>
                <th className="px-4 py-3 font-semibold text-right">GST</th>
                <th className="px-4 py-3 font-semibold text-right">Grand Total</th>
                <th className="px-4 py-3 font-semibold text-right">Paid</th>
                <th className="px-4 py-3 font-semibold text-right">Balance Due</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Loading daily sales bills...
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No bills found for {date}.
                  </td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{b.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.shopName}</p>
                      <p className="text-[10px] text-slate-400">
                        {b.salesmanId?.name ? `Salesman: ${b.salesmanId.name}` : 'Counter Bill'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{b.beatId?.name || 'Direct'}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{formatINR(b.subtotal)}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{formatINR(b.totalTax)}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatINR(b.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-emerald-700">
                      {formatINR(b.amountPaid)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">
                      {formatINR(b.balanceDue)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
