import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatINR, toInputDate } from '../utils/formatters';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function StockInwardPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [principals, setPrincipals] = useState([]);

  const [principalId, setPrincipalId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [inwardDate, setInwardDate] = useState(toInputDate());
  const [remarks, setRemarks] = useState('');

  const [items, setItems] = useState([
    { productId: '', batchNotes: '', cases: 5, looseUnits: 0, purchaseRate: '', gstRate: 18 },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [prodRes, prinRes] = await Promise.all([
          api.get('/masters/products'),
          api.get('/masters/principals'),
        ]);
        const prodList = prodRes.data.items || [];
        const prinList = prinRes.data.items || [];
        setProducts(prodList);
        setPrincipals(prinList);

        if (prinList.length > 0) {
          setPrincipalId(prinList[0]._id);
          setSupplierName(prinList[0].name);
        }
        if (prodList.length > 0) {
          setItems([
            {
              productId: prodList[0]._id,
              batchNotes: '',
              cases: 5,
              looseUnits: 0,
              purchaseRate: prodList[0].purchaseRate || prodList[0].rate,
              gstRate: prodList[0].gstRate ?? 18,
            },
          ]);
        }
      } catch (err) {
        console.error(err);
      }
    };
    loadMasters();
  }, [activeCompany?._id]);

  const productMap = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);

  const handlePrincipalChange = (newId) => {
    setPrincipalId(newId);
    const found = principals.find((pr) => pr._id === newId);
    setSupplierName(found ? found.name : '');
  };

  const handleProductChange = (idx, prodId) => {
    const prod = productMap.get(prodId);
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              productId: prodId,
              purchaseRate: prod ? prod.purchaseRate || prod.rate : '',
              gstRate: prod ? prod.gstRate ?? 18 : 18,
            }
          : row
      )
    );
  };

  const updateRow = (idx, field, val) => {
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  };

  const calculation = useMemo(() => {
    let totalCases = 0;
    let totalLoose = 0;
    let totalUnits = 0;
    let subtotal = 0;
    let totalTax = 0;
    let totalAmount = 0;

    const rows = items.map((row) => {
      const prod = productMap.get(row.productId);
      const upc = prod?.unitsPerCase || 1;
      const cases = Math.max(0, Number(row.cases || 0));
      const looseUnits = Math.max(0, Number(row.looseUnits || 0));
      const qty = cases * upc + looseUnits;
      const rate = row.purchaseRate !== '' ? Math.max(0, Number(row.purchaseRate)) : prod?.purchaseRate || 0;
      const gst = row.gstRate !== '' ? Math.max(0, Number(row.gstRate)) : prod?.gstRate || 0;

      const taxable = round2(qty * rate);
      const tax = round2((taxable * gst) / 100);
      const lineTotal = round2(taxable + tax);

      totalCases += cases;
      totalLoose += looseUnits;
      totalUnits += qty;
      subtotal = round2(subtotal + taxable);
      totalTax = round2(totalTax + tax);
      totalAmount = round2(totalAmount + lineTotal);

      return { ...row, prod, qty, rate, gst, taxable, tax, lineTotal };
    });

    return { rows, totalCases, totalLoose, totalUnits, subtotal, totalTax, totalAmount };
  }, [items, productMap]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (calculation.totalUnits <= 0) {
      return setError('Add at least one line item with cases or loose units > 0.');
    }

    setSubmitting(true);
    try {
      await api.post('/stock-inward', {
        principalId: principalId || null,
        supplierName,
        supplierInvoiceNumber,
        inwardDate,
        remarks,
        items: items.map((r) => ({
          productId: r.productId,
          batchNotes: r.batchNotes,
          cases: Number(r.cases || 0),
          looseUnits: Number(r.looseUnits || 0),
          purchaseRate: Number(r.purchaseRate || 0),
          gstRate: Number(r.gstRate || 0),
        })),
      });
      navigate('/stock-inward/all');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record stock inward entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/stock-inward/all')}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">New Stock Inward Entry</h1>
            <p className="text-xs text-slate-500">
              Record purchase inward bill, increment Product.stockQty atomically, and log StockLedger
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Saving Stock Inward...' : 'Save Stock Inward'}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-[#7F1D2E] font-medium">
          {error}
        </div>
      )}

      {/* Header Fields */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier / Principal *</label>
          <select
            value={principalId}
            onChange={(e) => handlePrincipalChange(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#7F1D2E]"
          >
            <option value="">-- Custom / Other Supplier --</option>
            {principals.map((pr) => (
              <option key={pr._id} value={pr._id}>
                {pr.name} {pr.code ? `(${pr.code})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {principalId ? 'Supplier Display Name' : 'Supplier Name *'}
          </label>
          <input
            required={!principalId}
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            placeholder="Supplier / Principal Name"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Invoice Number *</label>
          <input
            required
            value={supplierInvoiceNumber}
            onChange={(e) => setSupplierInvoiceNumber(e.target.value.toUpperCase())}
            placeholder="e.g. FBB-INV-9021"
            className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Inward Date *</label>
          <input
            type="date"
            required
            value={inwardDate}
            onChange={(e) => setInwardDate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
          />
        </div>
      </div>

      {/* Line-Item Rows */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Purchase Line Items</h2>
          <button
            type="button"
            onClick={() =>
              setItems((prev) => [
                ...prev,
                {
                  productId: products[0]?._id || '',
                  batchNotes: '',
                  cases: 1,
                  looseUnits: 0,
                  purchaseRate: products[0]?.purchaseRate || products[0]?.rate || '',
                  gstRate: products[0]?.gstRate ?? 18,
                },
              ])
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product Row
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold min-w-[230px]">Product</th>
                <th className="px-3 py-3 font-semibold min-w-[140px]">Batch / Notes</th>
                <th className="px-3 py-3 font-semibold text-center w-20">Cases</th>
                <th className="px-3 py-3 font-semibold text-center w-20">Loose</th>
                <th className="px-3 py-3 font-semibold text-right w-20">Units</th>
                <th className="px-3 py-3 font-semibold text-right w-28">Purchase Rate</th>
                <th className="px-3 py-3 font-semibold text-right w-20">GST %</th>
                <th className="px-3 py-3 font-semibold text-right w-28">Line Total</th>
                <th className="px-3 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {calculation.rows.map((row, idx) => (
                <tr key={idx}>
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
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        HSN: {row.prod.hsnCode} · {row.prod.sku}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={row.batchNotes}
                      onChange={(e) => updateRow(idx, 'batchNotes', e.target.value)}
                      placeholder="Batch / Exp"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#7F1D2E]"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min="0"
                      value={row.cases}
                      onChange={(e) => updateRow(idx, 'cases', e.target.value)}
                      className="w-full px-2 py-1.5 text-xs text-center border border-slate-200 rounded-lg"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min="0"
                      value={row.looseUnits}
                      onChange={(e) => updateRow(idx, 'looseUnits', e.target.value)}
                      className="w-full px-2 py-1.5 text-xs text-center border border-slate-200 rounded-lg"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                    +{row.qty}
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.purchaseRate}
                      onChange={(e) => updateRow(idx, 'purchaseRate', e.target.value)}
                      className="w-full px-2 py-1.5 text-xs text-right border border-slate-200 rounded-lg"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <select
                      value={row.gstRate}
                      onChange={(e) => updateRow(idx, 'gstRate', Number(e.target.value))}
                      className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-right"
                    >
                      {[0, 5, 12, 18, 28].map((r) => (
                        <option key={r} value={r}>
                          {r}%
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                    {formatINR(row.lineTotal)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      disabled={items.length === 1}
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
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

        {/* Summary Footer */}
        <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Inward Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Transport LR #, godown bay, or receiving notes..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-6 text-xs tabular-nums">
            <div>
              <p className="text-slate-500">Total Qty</p>
              <p className="font-bold text-slate-900">
                {calculation.totalCases}C + {calculation.totalLoose}U ({calculation.totalUnits} units)
              </p>
            </div>
            <div>
              <p className="text-slate-500">Taxable</p>
              <p className="font-semibold text-slate-800">{formatINR(calculation.subtotal)}</p>
            </div>
            <div>
              <p className="text-slate-500">GST</p>
              <p className="font-semibold text-slate-800">{formatINR(calculation.totalTax)}</p>
            </div>
            <div>
              <p className="text-slate-500">Total Purchase Value</p>
              <p className="text-lg font-bold text-[#7F1D2E]">{formatINR(calculation.totalAmount)}</p>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
