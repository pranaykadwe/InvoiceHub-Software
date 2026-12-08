import { useState, useEffect, useCallback } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatDate, formatINR } from '../utils/formatters';

export default function GstSummaryPage() {
  const { activeCompany } = useAuth();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activeTab, setActiveTab] = useState('b2b'); // 'b2b' | 'b2c' | 'hsn' | 'gstr3b'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/gst-summary', {
        params: {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        },
      });
      setData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, activeCompany?._id]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const gstr1 = data?.gstr1 || { b2b: [], b2c: [], hsn: [] };
  const gstr3b = data?.gstr3b || {};

  const handleExportCSV = () => {
    const prefix = `${activeCompany?.invoicePrefix || 'GST'}`;
    if (activeTab === 'b2b') {
      downloadCSV(
        `${prefix}-GSTR1-B2B.csv`,
        ['Invoice #', 'Date', 'Shop Name', 'GSTIN', 'POS', 'Supply Type', 'Taxable', 'CGST', 'SGST', 'IGST', 'Invoice Total'],
        gstr1.b2b.map((r) => [
          r.invoiceNumber,
          formatDate(r.invoiceDate),
          r.shopName,
          r.shopGstin,
          r.placeOfSupply,
          r.supplyType,
          r.taxableValue,
          r.cgst,
          r.sgst,
          r.igst,
          r.invoiceValue,
        ])
      );
    } else if (activeTab === 'b2c') {
      downloadCSV(
        `${prefix}-GSTR1-B2C.csv`,
        ['Place of Supply', 'Supply Type', 'GST Rate %', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total Value'],
        gstr1.b2c.map((r) => [
          r.placeOfSupply,
          r.supplyType,
          r.gstRate,
          r.taxableValue,
          r.cgst,
          r.sgst,
          r.igst,
          r.totalValue,
        ])
      );
    } else if (activeTab === 'hsn') {
      downloadCSV(
        `${prefix}-GSTR1-HSN.csv`,
        ['HSN Code', 'GST Rate %', 'Total Qty', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total Tax'],
        gstr1.hsn.map((r) => [
          r.hsnCode,
          r.gstRate,
          r.totalQty,
          r.taxableValue,
          r.cgstAmount,
          r.sgstAmount,
          r.igstAmount,
          r.totalTax,
        ])
      );
    } else {
      downloadCSV(
        `${prefix}-GSTR3B.csv`,
        ['Nature of Supplies', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Tax'],
        [
          ['3.1(a) Outward Taxable Supplies', gstr3b.taxableValue, gstr3b.igst, gstr3b.cgst, gstr3b.sgst, gstr3b.totalTax],
        ]
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">GST Summary (GSTR-1 & GSTR-3B)</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeCompany?.name} · GSTIN: {activeCompany?.gstin} · {data?.invoiceCount || 0} invoices in range
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          />
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Tax Liability Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Taxable Turnover</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(gstr3b.taxableValue || 0)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">CGST Liability</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(gstr3b.cgst || 0)}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">SGST Liability</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(gstr3b.sgst || 0)}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">IGST Liability</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(gstr3b.igst || 0)}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
          <p className="text-xs text-slate-500">Total GST Tax</p>
          <p className="text-lg font-bold text-[#7F1D2E] mt-1 tabular-nums">
            {formatINR(gstr3b.totalTax || 0)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {[
          { id: 'b2b', label: `GSTR-1 B2B (${gstr1.b2b.length})` },
          { id: 'b2c', label: `GSTR-1 B2C (${gstr1.b2c.length})` },
          { id: 'hsn', label: `GSTR-1 HSN Summary (${gstr1.hsn.length})` },
          { id: 'gstr3b', label: 'GSTR-3B Liability Table' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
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

      {/* Table Area */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <p className="p-8 text-center text-xs text-slate-400">Computing GST tables...</p>
          ) : activeTab === 'b2b' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Receiver GSTIN & Name</th>
                  <th className="px-4 py-3 font-semibold">POS</th>
                  <th className="px-4 py-3 font-semibold text-right">Taxable</th>
                  <th className="px-4 py-3 font-semibold text-right">CGST</th>
                  <th className="px-4 py-3 font-semibold text-right">SGST</th>
                  <th className="px-4 py-3 font-semibold text-right">IGST</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {gstr1.b2b.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.invoiceNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(r.invoiceDate)}</td>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-slate-800">{r.shopGstin}</p>
                      <p className="text-[11px] text-slate-500">{r.shopName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">{r.placeOfSupply}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.taxableValue)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.cgst)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.sgst)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.igst)}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{formatINR(r.invoiceValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeTab === 'b2c' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Place of Supply</th>
                  <th className="px-4 py-3 font-semibold">Supply Type</th>
                  <th className="px-4 py-3 font-semibold text-right">GST Rate</th>
                  <th className="px-4 py-3 font-semibold text-right">Taxable Value</th>
                  <th className="px-4 py-3 font-semibold text-right">CGST</th>
                  <th className="px-4 py-3 font-semibold text-right">SGST</th>
                  <th className="px-4 py-3 font-semibold text-right">IGST</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {gstr1.b2c.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold">State {r.placeOfSupply}</td>
                    <td className="px-4 py-3">{r.supplyType}</td>
                    <td className="px-4 py-3 text-right font-medium">{r.gstRate}%</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.taxableValue)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.cgst)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.sgst)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.igst)}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatINR(r.totalValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeTab === 'hsn' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">HSN Code</th>
                  <th className="px-4 py-3 font-semibold text-right">GST Rate %</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Qty</th>
                  <th className="px-4 py-3 font-semibold text-right">Taxable Value</th>
                  <th className="px-4 py-3 font-semibold text-right">CGST</th>
                  <th className="px-4 py-3 font-semibold text-right">SGST</th>
                  <th className="px-4 py-3 font-semibold text-right">IGST</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {gstr1.hsn.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.hsnCode}</td>
                    <td className="px-4 py-3 text-right">{r.gstRate}%</td>
                    <td className="px-4 py-3 text-right font-medium">{r.totalQty}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.taxableValue)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.cgstAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.sgstAmount)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.igstAmount)}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">{formatINR(r.totalTax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <FileSpreadsheet className="w-4 h-4 text-[#7F1D2E]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Table 3.1 — Details of Outward Supplies & Inward Supplies Liable to Reverse Charge
                </h3>
              </div>
              <table className="w-full text-left text-xs border border-slate-200 tabular-nums">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3 border-b border-slate-200">Nature of Supplies</th>
                    <th className="px-4 py-3 border-b border-slate-200 text-right">Total Taxable Value</th>
                    <th className="px-4 py-3 border-b border-slate-200 text-right">Integrated Tax (IGST)</th>
                    <th className="px-4 py-3 border-b border-slate-200 text-right">Central Tax (CGST)</th>
                    <th className="px-4 py-3 border-b border-slate-200 text-right">State/UT Tax (SGST)</th>
                    <th className="px-4 py-3 border-b border-slate-200 text-right">Total Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      (a) Outward taxable supplies (other than zero rated, nil rated and exempted)
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{formatINR(gstr3b.taxableValue)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(gstr3b.igst)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(gstr3b.cgst)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(gstr3b.sgst)}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#7F1D2E]">
                      {formatINR(gstr3b.totalTax)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50/50 text-slate-500">
                    <td className="px-4 py-2.5">(b) Outward taxable supplies (zero rated)</td>
                    <td className="px-4 py-2.5 text-right">{formatINR(0)}</td>
                    <td className="px-4 py-2.5 text-right">{formatINR(0)}</td>
                    <td className="px-4 py-2.5 text-right">{formatINR(0)}</td>
                    <td className="px-4 py-2.5 text-right">{formatINR(0)}</td>
                    <td className="px-4 py-2.5 text-right">{formatINR(0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
