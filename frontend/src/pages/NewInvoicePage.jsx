import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, CheckCircle2, Info, Printer } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatINR, toInputDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import InvoicePrintView from '../components/InvoicePrintView';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function NewInvoicePage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);

  const [shopId, setShopId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(toInputDate());
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return toInputDate(d);
  });
  const [salesmanId, setSalesmanId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [notes, setNotes] = useState('');

  const [items, setItems] = useState([
    { productId: '', cases: 1, looseUnits: 0, rate: '', discountPercent: 0 },
  ]);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdInvoice, setCreatedInvoice] = useState(null);

  useEffect(() => {
    const loadMasters = async () => {
      setLoading(true);
      try {
        const [shopRes, prodRes, smRes, vehRes] = await Promise.all([
          api.get('/shops'),
          api.get('/masters/products'),
          api.get('/masters/salesmen'),
          api.get('/masters/vehicles'),
        ]);
        const shopList = shopRes.data.shops || [];
        const prodList = prodRes.data.items || [];
        setShops(shopList);
        setProducts(prodList);
        setSalesmen(smRes.data.items || []);
        setVehicles(vehRes.data.items || []);

        if (shopList.length > 0) setShopId(shopList[0]._id);
        if (prodList.length > 0) {
          setItems([
            {
              productId: prodList[0]._id,
              cases: 1,
              looseUnits: 0,
              rate: prodList[0].rate,
              discountPercent: 0,
            },
          ]);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadMasters();
  }, [activeCompany?._id]);

  const selectedShop = useMemo(() => shops.find((s) => s._id === shopId) || null, [shops, shopId]);
  const productMap = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);

  const isIntraState = useMemo(() => {
    if (!activeCompany || !selectedShop) return true;
    return String(activeCompany.stateCode).trim() === String(selectedShop.stateCode).trim();
  }, [activeCompany, selectedShop]);

  // Live GST & HSN Calculation Preview
  const calculation = useMemo(() => {
    let subtotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    const hsnMap = new Map();

    const rows = items.map((row) => {
      const prod = productMap.get(row.productId);
      if (!prod) {
        return { ...row, prod: null, totalUnits: 0, taxableValue: 0, taxAmount: 0, lineTotal: 0 };
      }
      const upc = prod.unitsPerCase || 1;
      const cases = Math.max(0, Number(row.cases || 0));
      const looseUnits = Math.max(0, Number(row.looseUnits || 0));
      const totalUnits = cases * upc + looseUnits;
      const rate = row.rate !== '' && row.rate !== undefined ? Number(row.rate) : prod.rate;
      const disc = Math.min(100, Math.max(0, Number(row.discountPercent || 0)));
      const gross = round2(totalUnits * rate);
      const taxableValue = round2(gross - (gross * disc) / 100);
      const gstRate = Number(prod.gstRate || 0);

      let cgst = 0;
      let sgst = 0;
      let igst = 0;
      if (isIntraState) {
        cgst = round2((taxableValue * (gstRate / 2)) / 100);
        sgst = round2((taxableValue * (gstRate / 2)) / 100);
      } else {
        igst = round2((taxableValue * gstRate) / 100);
      }
      const taxAmount = round2(cgst + sgst + igst);
      const lineTotal = round2(taxableValue + taxAmount);

      subtotal = round2(subtotal + taxableValue);
      cgstTotal = round2(cgstTotal + cgst);
      sgstTotal = round2(sgstTotal + sgst);
      igstTotal = round2(igstTotal + igst);

      const hsnKey = `${prod.hsnCode}_${gstRate}`;
      const existingHsn = hsnMap.get(hsnKey) || {
        hsnCode: prod.hsnCode,
        gstRate,
        taxableValue: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTax: 0,
      };
      existingHsn.taxableValue = round2(existingHsn.taxableValue + taxableValue);
      existingHsn.cgstAmount = round2(existingHsn.cgstAmount + cgst);
      existingHsn.sgstAmount = round2(existingHsn.sgstAmount + sgst);
      existingHsn.igstAmount = round2(existingHsn.igstAmount + igst);
      existingHsn.totalTax = round2(existingHsn.totalTax + taxAmount);
      hsnMap.set(hsnKey, existingHsn);

      return { ...row, prod, totalUnits, rate, taxableValue, taxAmount, lineTotal, cgst, sgst, igst };
    });

    const totalTax = round2(cgstTotal + sgstTotal + igstTotal);
    const exactTotal = round2(subtotal + totalTax);
    const grandTotal = Math.round(exactTotal);
    const roundOff = round2(grandTotal - exactTotal);

    return {
      rows,
      hsnSummary: Array.from(hsnMap.values()),
      subtotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTax,
      roundOff,
      grandTotal,
    };
  }, [items, productMap, isIntraState]);

  const handleProductChange = (idx, newProdId) => {
    const prod = productMap.get(newProdId);
    setItems((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, productId: newProdId, rate: prod ? prod.rate : '' } : item
      )
    );
  };

  const updateRow = (idx, field, val) => {
    setItems((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  };

  const addRow = () => {
    const firstProd = products[0];
    setItems((prev) => [
      ...prev,
      {
        productId: firstProd?._id || '',
        cases: 1,
        looseUnits: 0,
        rate: firstProd?.rate ?? '',
        discountPercent: 0,
      },
    ]);
  };

  const removeRow = (idx) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!shopId) return setError('Please select a shop.');

    const validItems = items.filter((i) => i.productId && (Number(i.cases) > 0 || Number(i.looseUnits) > 0));
    if (validItems.length === 0) {
      return setError('Add at least one product with cases or loose units > 0.');
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/invoices', {
        shopId,
        invoiceDate,
        dueDate,
        salesmanId: salesmanId || null,
        vehicleId: vehicleId || null,
        notes,
        items: validItems,
      });
      setCreatedInvoice(data.invoice);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdInvoice) {
    return (
      <div className="space-y-5">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                Invoice {createdInvoice.invoiceNumber} Created Successfully
              </h2>
              <p className="text-xs text-emerald-700">
                Stock deducted atomically & shop credit balance updated. Ready to print!
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/invoices')}
              className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Invoices
            </button>
            <button
              onClick={() => setCreatedInvoice(null)}
              className="px-3.5 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold"
            >
              + Create Another
            </button>
          </div>
        </div>

        <InvoicePrintView invoice={createdInvoice} company={activeCompany} />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/invoices')}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">New GST Invoice Builder</h1>
            <p className="text-xs text-slate-500">
              Auto-calculates intra-state CGST+SGST vs inter-state IGST and updates warehouse stock
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {selectedShop && (
            <StatusBadge
              status={isIntraState ? 'INTRA_STATE' : 'INTER_STATE'}
              label={
                isIntraState
                  ? `Intra-State (State ${activeCompany?.stateCode}) · CGST + SGST`
                  : `Inter-State (${activeCompany?.stateCode} → ${selectedShop.stateCode}) · IGST`
              }
            />
          )}
          <button
            type="submit"
            disabled={submitting || loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
          >
            <Printer className="w-4 h-4" />
            {submitting ? 'Generating Invoice...' : 'Generate & Save Invoice'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-[#7F1D2E]">
          {error}
        </div>
      )}

      {/* Invoice Header Details */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Shop / Retailer *</label>
            <select
              required
              value={shopId}
              onChange={(e) => setShopId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            >
              <option value="">-- Choose Shop --</option>
              {shops.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.stateName} · {s.stateCode})
                </option>
              ))}
            </select>
            {selectedShop && (
              <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-slate-400" />
                GSTIN: <span className="font-mono">{selectedShop.gstin || 'Unregistered (B2C)'}</span> ·
                Current Bal: <span className="font-semibold text-slate-700">{formatINR(selectedShop.currentBalance)}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Date</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Salesman</label>
            <select
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            >
              <option value="">Direct / Counter</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name} {sm.employeeCode || sm.code ? `(${sm.employeeCode || sm.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Van</label>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
            >
              <option value="">Select Vehicle</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.vehicleNumber} {v.driverName ? `(${v.driverName})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Line Items Table (Cases + Loose Units) */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Line Items (Cases & Loose Units)</h2>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product Row
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold min-w-[240px]">Product (HSN · Stock)</th>
                <th className="px-3 py-3 font-semibold text-center w-24">Cases</th>
                <th className="px-3 py-3 font-semibold text-center w-24">Loose Units</th>
                <th className="px-3 py-3 font-semibold text-right w-20">Total Qty</th>
                <th className="px-3 py-3 font-semibold text-right w-28">Rate (₹)</th>
                <th className="px-3 py-3 font-semibold text-right w-20">Disc %</th>
                <th className="px-3 py-3 font-semibold text-right">Taxable</th>
                <th className="px-3 py-3 font-semibold text-right">GST</th>
                <th className="px-3 py-3 font-semibold text-right">Line Total</th>
                <th className="px-3 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {calculation.rows.map((row, idx) => (
                <tr key={idx} className="align-middle">
                  <td className="px-4 py-2.5">
                    <select
                      value={row.productId}
                      onChange={(e) => handleProductChange(idx, e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
                    >
                      <option value="">-- Select Product --</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} (Stock: {p.stockQty} · {p.unitsPerCase}/case)
                        </option>
                      ))}
                    </select>
                    {row.prod && (
                      <p className="text-[10px] text-slate-400 mt-1 font-mono">
                        HSN: {row.prod.hsnCode} · GST {row.prod.gstRate}% · 1 Case = {row.prod.unitsPerCase}{' '}
                        {row.prod.unit}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min="0"
                      value={row.cases}
                      onChange={(e) => updateRow(idx, 'cases', e.target.value)}
                      className="w-full px-2 py-1.5 text-center border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#7F1D2E]"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min="0"
                      value={row.looseUnits}
                      onChange={(e) => updateRow(idx, 'looseUnits', e.target.value)}
                      className="w-full px-2 py-1.5 text-center border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#7F1D2E]"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    <span
                      className={
                        row.prod && row.totalUnits > row.prod.stockQty ? 'text-[#7F1D2E]' : 'text-slate-800'
                      }
                    >
                      {row.totalUnits}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.rate}
                      onChange={(e) => updateRow(idx, 'rate', e.target.value)}
                      className="w-full px-2 py-1.5 text-right border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#7F1D2E]"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      value={row.discountPercent}
                      onChange={(e) => updateRow(idx, 'discountPercent', e.target.value)}
                      className="w-full px-2 py-1.5 text-right border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#7F1D2E]"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                    {formatINR(row.taxableValue)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatINR(row.taxAmount)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-slate-900">
                    {formatINR(row.lineTotal)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      disabled={items.length === 1}
                      className="p-1 text-slate-400 hover:text-[#7F1D2E] disabled:opacity-30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* HSN Breakdown + Totals Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl shadow-sm p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Auto-Calculated HSN Tax Breakdown
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <th className="py-2 px-3 font-medium">HSN Code</th>
                  <th className="py-2 px-3 font-medium text-right">Rate</th>
                  <th className="py-2 px-3 font-medium text-right">Taxable Value</th>
                  {isIntraState ? (
                    <>
                      <th className="py-2 px-3 font-medium text-right">CGST</th>
                      <th className="py-2 px-3 font-medium text-right">SGST</th>
                    </>
                  ) : (
                    <th className="py-2 px-3 font-medium text-right">IGST</th>
                  )}
                  <th className="py-2 px-3 font-medium text-right">Total Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calculation.hsnSummary.map((h, i) => (
                  <tr key={i}>
                    <td className="py-2 px-3 font-mono font-medium text-slate-800">{h.hsnCode}</td>
                    <td className="py-2 px-3 text-right">{h.gstRate}%</td>
                    <td className="py-2 px-3 text-right">{formatINR(h.taxableValue)}</td>
                    {isIntraState ? (
                      <>
                        <td className="py-2 px-3 text-right">{formatINR(h.cgstAmount)}</td>
                        <td className="py-2 px-3 text-right">{formatINR(h.sgstAmount)}</td>
                      </>
                    ) : (
                      <td className="py-2 px-3 text-right">{formatINR(h.igstAmount)}</td>
                    )}
                    <td className="py-2 px-3 text-right font-semibold">{formatINR(h.totalTax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">Invoice Notes / Dispatch Remarks</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional delivery instructions or PO reference..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 flex flex-col justify-between">
          <div className="space-y-2.5 text-sm tabular-nums">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Invoice Summary
            </h3>
            <div className="flex justify-between text-slate-600">
              <span>Taxable Subtotal</span>
              <span className="font-medium text-slate-900">{formatINR(calculation.subtotal)}</span>
            </div>
            {isIntraState ? (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>CGST Total</span>
                  <span>{formatINR(calculation.cgstTotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>SGST Total</span>
                  <span>{formatINR(calculation.sgstTotal)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-slate-600">
                <span>IGST Total</span>
                <span>{formatINR(calculation.igstTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Round Off</span>
              <span>{formatINR(calculation.roundOff)}</span>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
              <span className="text-base font-bold text-slate-900">Grand Total</span>
              <span className="text-2xl font-bold text-[#7F1D2E]">{formatINR(calculation.grandTotal)}</span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <label className="block text-xs font-medium text-slate-600 mb-1">Payment Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </div>
    </form>
  );
}
