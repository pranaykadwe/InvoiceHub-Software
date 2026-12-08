import { useState, useEffect } from 'react';
import { Printer, BookOpen, Download } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { downloadCSV, formatDate, formatINR } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function ShopLedgerPage() {
  const { activeCompany } = useAuth();
  const [shops, setShops] = useState([]);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadShops = async () => {
      setLoading(true);
      try {
        const { data } = await api.get('/shops');
        const list = data.shops || [];
        setShops(list);
        if (list.length > 0) {
          setSelectedShopId(list[0]._id);
        } else {
          setSelectedShopId('');
          setLedger(null);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadShops();
  }, [activeCompany?._id]);

  useEffect(() => {
    if (!selectedShopId) return;
    const loadLedger = async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/shops/${selectedShopId}/ledger`);
        setLedger(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadLedger();
  }, [selectedShopId]);

  const entries = ledger?.entries || [];
  const totalDebit = entries.reduce((s, e) => s + (e.debit || 0), 0);
  const totalCredit = entries.reduce((s, e) => s + (e.credit || 0), 0);

  const exportStatement = () => {
    if (!ledger?.shop) return;
    downloadCSV(
      `Ledger-${ledger.shop.name.replace(/\s+/g, '-')}.csv`,
      ['Date', 'Type', 'Reference', 'Debit (Billed)', 'Credit (Paid)'],
      entries.map((e) => [formatDate(e.date), e.type, e.reference, e.debit || 0, e.credit || 0])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Shop Account Ledger</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Chronological debit (billed invoices) and credit (payment receipts) statement per retailer
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedShopId}
            onChange={(e) => setSelectedShopId(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white min-w-[240px]"
          >
            {shops.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} (Bal: {formatINR(s.currentBalance)})
              </option>
            ))}
          </select>
          <button
            onClick={exportStatement}
            disabled={!ledger?.shop}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Statement
          </button>
        </div>
      </div>

      {ledger?.shop && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
            <p className="text-xs text-slate-500">Selected Retailer</p>
            <p className="text-sm font-bold text-slate-900 mt-1 truncate">{ledger.shop.name}</p>
            <p className="text-[11px] text-slate-400 font-mono">
              {ledger.shop.gstin || 'B2C Unregistered'} · State {ledger.shop.stateCode}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
            <p className="text-xs text-slate-500">Total Billed (Debit)</p>
            <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{formatINR(totalDebit)}</p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
            <p className="text-xs text-slate-500">Total Collected (Credit)</p>
            <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{formatINR(totalCredit)}</p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-4">
            <p className="text-xs text-slate-500">Live Closing Balance</p>
            <p className="text-xl font-bold text-[#7F1D2E] mt-1 tabular-nums">
              {formatINR(ledger.shop.currentBalance)}
            </p>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#7F1D2E]" />
            <h2 className="text-sm font-semibold text-slate-900">Ledger Transactions</h2>
          </div>
          <span className="text-xs text-slate-400">{entries.length} entries</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Voucher Type</th>
                <th className="px-4 py-3 font-semibold">Reference / Mode</th>
                <th className="px-4 py-3 font-semibold text-right">Debit (₹)</th>
                <th className="px-4 py-3 font-semibold text-right">Credit (₹)</th>
                <th className="px-4 py-3 font-semibold">Status / Linked Bill</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Loading ledger...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No ledger entries for this shop.
                  </td>
                </tr>
              ) : (
                entries.map((e, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500">{formatDate(e.date)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{e.type}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">{e.reference}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#7F1D2E]">
                      {e.debit > 0 ? formatINR(e.debit) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {e.credit > 0 ? formatINR(e.credit) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {e.status ? (
                        <StatusBadge status={e.status} />
                      ) : (
                        <span className="text-slate-500 font-mono">{e.invoiceRef || 'Settled'}</span>
                      )}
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
