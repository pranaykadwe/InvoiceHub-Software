import { useState, useEffect, useCallback } from 'react';
import { Printer, Download, Truck, Award, Package } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatINR, toInputDate } from '../utils/formatters';

export default function SaleSummaryPage() {
  const { activeCompany } = useAuth();

  const [startDate, setStartDate] = useState(toInputDate());
  const [endDate, setEndDate] = useState(toInputDate());
  const [beatId, setBeatId] = useState('');
  const [salesmanId, setSalesmanId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [activeView, setActiveView] = useState('product'); // 'product' | 'brand'

  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, beatRes, smRes, vehRes] = await Promise.all([
        api.get('/reports/sale-summary', {
          params: {
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            beatId: beatId || undefined,
            salesmanId: salesmanId || undefined,
            vehicleId: vehicleId || undefined,
          },
        }),
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
        api.get('/masters/vehicles'),
      ]);
      setData(sumRes.data);
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);
      setVehicles(vehRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, beatId, salesmanId, vehicleId, activeCompany?._id]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const totals = data?.totals || {};
  const productSummary = data?.productSummary || [];
  const brandSummary = data?.brandSummary || [];

  const handleExportCSV = () => {
    if (activeView === 'product') {
      downloadCSV(
        `Sale-Summary-Products-${startDate}-to-${endDate}.csv`,
        ['Product', 'SKU', 'HSN', 'Brand', 'Cases', 'Loose Units', 'Total Units', 'Gross Sales', 'Discount', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Net Sales'],
        productSummary.map((r) => [
          r.productName,
          r.sku,
          r.hsnCode,
          r.brandName,
          r.cases,
          r.looseUnits,
          r.totalUnits,
          r.grossSales,
          r.discount,
          r.taxableValue,
          r.cgst,
          r.sgst,
          r.igst,
          r.netSalesValue,
        ])
      );
    } else {
      downloadCSV(
        `Sale-Summary-Brands-${startDate}-to-${endDate}.csv`,
        ['Brand / Principal', 'Total Units', 'Gross Sales', 'Discount', 'Taxable Value', 'Total Tax', 'Net Sales'],
        brandSummary.map((r) => [
          r.brandName,
          r.totalUnits,
          r.grossSales,
          r.discount,
          r.taxableValue,
          r.taxAmount,
          r.netSalesValue,
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sale Summary & Dispatch Sheet</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Product-wise & Brand-wise sales value, GST tax breakdown, and Case/Loose dispatch quantities
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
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
            Print Dispatch Summary
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Beat</label>
            <select
              value={beatId}
              onChange={(e) => setBeatId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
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
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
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
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Aggregated Financial & Tax Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Gross Sales</p>
          <p className="text-base font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(totals.grossSales || 0)}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">{totals.billCount || 0} bills</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Discount</p>
          <p className="text-base font-bold text-slate-700 mt-1 tabular-nums">
            {formatINR(totals.totalDiscount || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Taxable Value</p>
          <p className="text-base font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(totals.taxableValue || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">CGST + SGST</p>
          <p className="text-base font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR((totals.cgstTotal || 0) + (totals.sgstTotal || 0))}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
            C: {formatINR(totals.cgstTotal || 0)} · S: {formatINR(totals.sgstTotal || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">IGST</p>
          <p className="text-base font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(totals.igstTotal || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-[11px] text-slate-500">Net Sales Value</p>
          <p className="text-base font-bold text-[#7F1D2E] mt-1 tabular-nums">
            {formatINR(totals.netSalesValue || 0)}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">{totals.totalUnits || 0} units sold</p>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 no-print">
        <button
          type="button"
          onClick={() => setActiveView('product')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeView === 'product'
              ? 'border-[#7F1D2E] text-[#7F1D2E]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Product-wise & Dispatch Loading ({productSummary.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveView('brand')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeView === 'brand'
              ? 'border-[#7F1D2E] text-[#7F1D2E]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          Brand-wise Breakdown ({brandSummary.length})
        </button>
      </div>

      {activeView === 'product' ? (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#7F1D2E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                Product-wise Sales & Consolidated Item Dispatch Summary
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              {startDate || 'All'} → {endDate || 'Today'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product / Brand</th>
                  <th className="px-3 py-3 font-semibold text-right">Cases + Loose</th>
                  <th className="px-3 py-3 font-semibold text-right">Total Units</th>
                  <th className="px-3 py-3 font-semibold text-right">Gross Sales</th>
                  <th className="px-3 py-3 font-semibold text-right">Discount</th>
                  <th className="px-3 py-3 font-semibold text-right">Taxable</th>
                  <th className="px-3 py-3 font-semibold text-right">CGST</th>
                  <th className="px-3 py-3 font-semibold text-right">SGST</th>
                  <th className="px-3 py-3 font-semibold text-right">IGST</th>
                  <th className="px-4 py-3 font-semibold text-right">Net Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                      Calculating sale summary...
                    </td>
                  </tr>
                ) : productSummary.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                      No sales recorded in the selected date range.
                    </td>
                  </tr>
                ) : (
                  productSummary.map((row) => (
                    <tr key={row.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{row.productName}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {row.sku} · HSN {row.hsnCode} · {row.brandName}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-[#7F1D2E]">
                        {row.cases}C + {row.looseUnits}U
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-800">{row.totalUnits}</td>
                      <td className="px-3 py-3 text-right text-slate-700">{formatINR(row.grossSales)}</td>
                      <td className="px-3 py-3 text-right text-slate-500">{formatINR(row.discount)}</td>
                      <td className="px-3 py-3 text-right text-slate-800">{formatINR(row.taxableValue)}</td>
                      <td className="px-3 py-3 text-right text-slate-600">{formatINR(row.cgst)}</td>
                      <td className="px-3 py-3 text-right text-slate-600">{formatINR(row.sgst)}</td>
                      <td className="px-3 py-3 text-right text-slate-600">{formatINR(row.igst)}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatINR(row.netSalesValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Brand / Principal</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Gross Sales</th>
                  <th className="px-4 py-3 font-semibold text-right">Discount</th>
                  <th className="px-4 py-3 font-semibold text-right">Taxable Value</th>
                  <th className="px-4 py-3 font-semibold text-right">Total GST</th>
                  <th className="px-4 py-3 font-semibold text-right">Net Sales Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {brandSummary.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No brand sales recorded in the selected date range.
                    </td>
                  </tr>
                ) : (
                  brandSummary.map((row) => (
                    <tr key={row.principalId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{row.brandName}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-800">{row.totalUnits}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{formatINR(row.grossSales)}</td>
                      <td className="px-4 py-3 text-right text-slate-500">{formatINR(row.discount)}</td>
                      <td className="px-4 py-3 text-right text-slate-800">{formatINR(row.taxableValue)}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{formatINR(row.taxAmount)}</td>
                      <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">
                        {formatINR(row.netSalesValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
