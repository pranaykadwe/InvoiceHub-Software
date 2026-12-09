import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Download, Printer } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatINR } from '../utils/formatters';

const toLocalYMD = (dateObj = new Date()) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDDMMYYYY = (dateInput) => {
  if (!dateInput) return '—';
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [y, m, d] = dateInput.split('-');
    return `${d}-${m}-${y}`;
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const formatAmt = (val) =>
  new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));

const SUB_TABS = [
  {
    label: 'Daily Sales Bills',
    to: '/daily-reports/sales',
    matchPaths: ['/daily-reports/sales', '/daily-reports/sales-bills'],
  },
  {
    label: 'Sale Summary',
    to: '/daily-reports/summary',
    matchPaths: ['/daily-reports/summary', '/daily-reports/sale-summary'],
  },
  {
    label: 'Settle Bills',
    to: '/daily-reports/settle',
    matchPaths: ['/daily-reports/settle', '/daily-reports/settle-bills'],
  },
];

export default function SaleSummaryPage() {
  const { activeCompany } = useAuth();
  const location = useLocation();

  const [fromDate, setFromDate] = useState(() => toLocalYMD());
  const [toDate, setToDate] = useState(() => toLocalYMD());
  const [principalId, setPrincipalId] = useState('');
  const [beatId, setBeatId] = useState('');
  const [salesmanId, setSalesmanId] = useState('');
  const [vehicleId, setVehicleId] = useState('');

  const [principals, setPrincipals] = useState([]);
  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMasters = useCallback(async () => {
    try {
      const [prRes, beatRes, smRes, vehRes] = await Promise.all([
        api.get('/masters/principals'),
        api.get('/masters/beats'),
        api.get('/masters/salesmen'),
        api.get('/masters/vehicles'),
      ]);
      setPrincipals(prRes.data.items || []);
      setBeats(beatRes.data.items || []);
      setSalesmen(smRes.data.items || []);
      setVehicles(vehRes.data.items || []);
    } catch (err) {
      console.error(err);
    }
  }, [activeCompany?._id]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const { data: resData } = await api.get('/reports/sale-summary', {
        params: {
          startDate: fromDate || undefined,
          endDate: toDate || undefined,
          principalId: principalId || undefined,
          beatId: beatId || undefined,
          salesmanId: salesmanId || undefined,
          vehicleId: vehicleId || undefined,
        },
      });
      setData(resData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, principalId, beatId, salesmanId, vehicleId, activeCompany?._id]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleToday = () => {
    const today = toLocalYMD();
    setFromDate(today);
    setToDate(today);
  };

  const handleYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yest = toLocalYMD(d);
    setFromDate(yest);
    setToDate(yest);
  };

  const productSummary = data?.productSummary || [];
  const totals = data?.totals || {};

  const computedTotals = useMemo(() => {
    let billedPcs = 0;
    let freePcs = 0;
    let totalPcs = 0;
    let tonnage = 0;
    let cases = 0;
    let loosePcs = 0;

    for (const row of productSummary) {
      const pcsPerCase = Math.max(1, Number(row.unitsPerCase || 1));
      const rowBilled = Number(row.billedUnits ?? row.totalUnits ?? 0);
      const rowFree = Number(row.freeUnits ?? 0);
      const rowTotal = Number(row.totalUnits ?? rowBilled + rowFree);
      billedPcs += rowBilled;
      freePcs += rowFree;
      totalPcs += rowTotal;
      tonnage += Number(row.tonnage || 0);
      cases += row.cases ?? Math.floor(rowTotal / pcsPerCase);
      loosePcs += row.looseUnits ?? (rowTotal % pcsPerCase);
    }

    return {
      billedPcs: totals.billedUnits ?? billedPcs,
      freePcs: totals.freeUnits ?? freePcs,
      totalPcs: totals.totalUnits ?? totalPcs,
      tonnage: totals.tonnageTotal ?? tonnage,
      cases: totals.totalCases ?? cases,
      loosePcs: totals.totalLoosePcs ?? loosePcs,
    };
  }, [productSummary, totals]);

  const istPeriodText = useMemo(() => {
    return `${formatDDMMYYYY(fromDate)} 00:00:00 to ${formatDDMMYYYY(toDate)} 23:59:59 IST`;
  }, [fromDate, toDate]);

  const handleExportCSV = () => {
    downloadCSV(
      `Sale-Summary-${fromDate}-to-${toDate}.csv`,
      ['Sr', 'Code', 'Description', 'Qty Pcs', 'Free Pcs', 'Tonnage', 'Cases-GB-Pcs', 'T.Qty Pcs', 'U/M', 'Pcs/Case', 'MRP'],
      productSummary.map((r, idx) => {
        const pcsPerCase = Math.max(1, Number(r.unitsPerCase || 1));
        const billed = Number(r.billedUnits ?? r.totalUnits ?? 0);
        const free = Number(r.freeUnits ?? 0);
        const totalQty = Number(r.totalUnits ?? billed + free);
        const c = r.cases ?? Math.floor(totalQty / pcsPerCase);
        const l = r.looseUnits ?? (totalQty % pcsPerCase);
        return [
          `${idx + 1}.`,
          r.sku || '',
          r.productName,
          billed,
          free > 0 ? free : '',
          Number(r.tonnage || 0).toFixed(3),
          `${c}-0-${l}`,
          totalQty,
          (r.unit || 'Nos').toUpperCase(),
          pcsPerCase,
          Number(r.mrp || 0).toFixed(2),
        ];
      })
    );
  };

  const saleForPeriod = Number(totals.taxableValue ?? 0);
  const schemeAmount = Number(totals.schemeAmount ?? 0);
  const discountTotal = Number(totals.totalDiscount ?? 0);
  const gstAmount = Number(totals.totalTax ?? 0);
  const roundOffTotal = Number(totals.roundOffTotal ?? 0);
  const netSale = Number(totals.netSalesValue ?? 0);

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb & Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4 no-print">
        <div>
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/daily-reports/sales" className="hover:text-slate-800">
              Daily Reports
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium text-slate-700">Sale Summary</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Sale Summary
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Product-wise totals across the bills — the van loading list, in pieces and cases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={productSummary.length === 0}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C]"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
        </div>
      </div>

      {/* Daily Reports Sub-Navigation Tabs */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200 no-print">
        {SUB_TABS.map((tab) => {
          const isActive = tab.matchPaths.includes(location.pathname);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-[#8B1D24] text-[#8B1D24]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* 6-Column Filter Card */}
      <div className="mb-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 no-print">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="ss-from" className="mb-1.5 block text-xs font-medium text-slate-700">
              From
            </label>
            <input
              id="ss-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ss-to" className="mb-1.5 block text-xs font-medium text-slate-700">
              To
            </label>
            <input
              id="ss-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ss-principal" className="mb-1.5 block text-xs font-medium text-slate-700">
              Principal
            </label>
            <select
              id="ss-principal"
              value={principalId}
              onChange={(e) => setPrincipalId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All principals</option>
              {principals.map((pr) => (
                <option key={pr._id} value={pr._id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ss-beat" className="mb-1.5 block text-xs font-medium text-slate-700">
              Beat
            </label>
            <select
              id="ss-beat"
              value={beatId}
              onChange={(e) => setBeatId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ss-salesman" className="mb-1.5 block text-xs font-medium text-slate-700">
              Salesman
            </label>
            <select
              id="ss-salesman"
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ss-vehicle" className="mb-1.5 block text-xs font-medium text-slate-700">
              Vehicle
            </label>
            <select
              id="ss-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none"
            >
              <option value="">All</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Date Bar */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={handleToday}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={handleYesterday}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Yesterday
          </button>
          <span className="ml-1 tabular-nums">{istPeriodText}</span>
        </div>
      </div>

      {/* Print-Only Header */}
      <div className="mb-3 hidden border-b border-slate-300 pb-2 print:block">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{activeCompany?.name || 'InvoiceHub'}</h2>
            <p className="text-xs text-slate-600">Sale Summary (Van Loading List) · {istPeriodText}</p>
          </div>
          {activeCompany?.gstin && (
            <p className="font-mono text-xs text-slate-600">GSTIN: {activeCompany.gstin}</p>
          )}
        </div>
      </div>

      {/* Product-Wise Van Loading Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm print:rounded-none print:border-slate-300 print:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-14 px-3 py-3 text-right">Sr</th>
                <th className="px-3 py-3">Code</th>
                <th className="px-3 py-3">Description</th>
                <th className="px-3 py-3 text-right">Qty Pcs</th>
                <th className="px-3 py-3 text-right">Free Pcs</th>
                <th className="px-3 py-3 text-right">Tonnage</th>
                <th className="px-3 py-3 text-center">Cases-GB-Pcs</th>
                <th className="px-3 py-3 text-right">T.Qty Pcs</th>
                <th className="px-3 py-3 text-center">U/M</th>
                <th className="px-3 py-3 text-right">Pcs/Case</th>
                <th className="px-3 py-3 text-right">MRP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-400">
                    Loading sale summary...
                  </td>
                </tr>
              ) : productSummary.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-400">
                    No product dispatches found for the selected period and filters.
                  </td>
                </tr>
              ) : (
                productSummary.map((row, idx) => {
                  const pcsPerCase = Math.max(1, Number(row.unitsPerCase || 1));
                  const billedPcs = Number(row.billedUnits ?? row.totalUnits ?? 0);
                  const freePcs = Number(row.freeUnits ?? 0);
                  const totalPcs = Number(row.totalUnits ?? billedPcs + freePcs);
                  const cases = row.cases ?? Math.floor(totalPcs / pcsPerCase);
                  const loosePcs = row.looseUnits ?? (totalPcs % pcsPerCase);

                  return (
                    <tr key={row.productId || idx} className="hover:bg-slate-50/70">
                      <td className="w-14 px-3 py-3 text-right tabular-nums text-slate-500">
                        {idx + 1}.
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-700">
                        {row.sku || '—'}
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-800">{row.productName}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                        {billedPcs}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                        {freePcs > 0 ? freePcs : ''}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                        {Number(row.tonnage || 0).toFixed(3)}
                      </td>
                      <td className="px-3 py-3 text-center font-medium tabular-nums text-slate-900">
                        {cases}-0-{loosePcs}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {totalPcs}
                      </td>
                      <td className="px-3 py-3 text-center text-xs uppercase text-slate-500">
                        {row.unit || 'Nos'}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                        {pcsPerCase}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                        {Number(row.mrp || 0).toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td colSpan={3} className="px-3 py-3">
                  Grand Total
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{computedTotals.billedPcs}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {computedTotals.freePcs > 0 ? computedTotals.freePcs : ''}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {Number(computedTotals.tonnage || 0).toFixed(3)}
                </td>
                <td className="px-3 py-3 text-center tabular-nums">
                  {computedTotals.cases}-0-{computedTotals.loosePcs}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{computedTotals.totalPcs}</td>
                <td className="px-3 py-3" />
                <td className="px-3 py-3" />
                <td className="px-3 py-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Bottom Summary Report Card */}
      <div className="mt-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 print:rounded-none print:border-slate-300 print:shadow-none">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          SUMMARY REPORT
        </h2>
        <dl className="max-w-sm space-y-1.5 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Sale for the period</dt>
            <dd className="tabular-nums text-slate-900">{formatINR(saleForPeriod)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Scheme Amount</dt>
            <dd className="tabular-nums text-slate-900">{formatAmt(schemeAmount)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Distributor Discount</dt>
            <dd className="tabular-nums text-slate-900">{formatAmt(discountTotal)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">GST Amount</dt>
            <dd className="tabular-nums text-slate-900">{formatINR(gstAmount)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-600">Rounding (-/+)</dt>
            <dd className="tabular-nums text-slate-900">
              {roundOffTotal >= 0 ? `+${formatAmt(roundOffTotal)}` : formatAmt(roundOffTotal)}
            </dd>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
            <dt>Net Sale</dt>
            <dd className="tabular-nums">{formatINR(netSale)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
