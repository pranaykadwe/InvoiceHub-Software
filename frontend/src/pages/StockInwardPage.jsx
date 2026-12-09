import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  X,
  Plus,
  Trash2,
  Save,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { toInputDate } from '../utils/formatters';

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

const formatMoney = (val) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const createEmptyRow = () => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  productId: '',
  searchText: '',
  cases: '',
  pcs: '',
  free: '',
  rate: '',
  amount: '',
  gstRate: '',
});

export default function StockInwardPage() {
  const { activeCompany } = useAuth();
  const navigate = useNavigate();
  const today = useMemo(() => toInputDate(), []);

  const [principals, setPrincipals] = useState([]);
  const [products, setProducts] = useState([]);
  const [loadingMasters, setLoadingMasters] = useState(true);

  const [principalId, setPrincipalId] = useState('');
  const [inwardDate, setInwardDate] = useState(today);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [remarks, setRemarks] = useState('');

  const [rows, setRows] = useState(() => [createEmptyRow()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Autocomplete dropdown state
  const [activeRowIdx, setActiveRowIdx] = useState(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [dropdownRect, setDropdownRect] = useState(null);
  const productInputRefs = useRef({});
  const casesInputRefs = useRef({});
  const pcsInputRefs = useRef({});

  const requestWithRetry = useCallback(async (fn, retries = 8, delayMs = 1000) => {
    for (let attempt = 0; attempt < retries; attempt += 1) {
      try {
        return await fn();
      } catch (err) {
        const status = err?.response?.status;
        const isTransient = !err?.response || status >= 500;
        if (!isTransient || attempt === retries - 1) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    return null;
  }, []);

  const loadMasters = useCallback(async () => {
    setLoadingMasters(true);
    setError('');
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      const [prodRes, prinRes] = await Promise.all([
        requestWithRetry(() => api.get('/products', { params })),
        requestWithRetry(() => api.get('/principals', { params })),
      ]);

      const prodData = prodRes?.data;
      const prinData = prinRes?.data;

      const rawProds = Array.isArray(prodData)
        ? prodData
        : prodData?.products || prodData?.items || [];
      const rawPrins = Array.isArray(prinData)
        ? prinData
        : prinData?.principals || prinData?.items || prodData?.principals || [];

      const prodList = rawProds.filter((p) => p.isActive !== false);
      const prinList = rawPrins.filter((p) => p.isActive !== false);

      setProducts(prodList);
      setPrincipals(prinList);

      setPrincipalId((prev) => {
        if (prev && prinList.some((p) => p._id === prev)) return prev;
        return prinList[0]?._id || '';
      });
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load principals and products.');
    } finally {
      setLoadingMasters(false);
    }
  }, [activeCompany?._id, requestWithRetry]);

  useEffect(() => {
    setPrincipalId('');
  }, [activeCompany?._id]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  const productMap = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);

  const filteredProducts = useMemo(() => {
    if (!principalId) return products;
    const matched = products.filter((p) => {
      const pid = typeof p.principalId === 'object' ? p.principalId?._id : p.principalId;
      return pid === principalId || (!pid && principals.length <= 1);
    });
    return matched.length > 0 ? matched : products;
  }, [products, principalId, principals.length]);

  const getRowMatches = useCallback(
    (query) => {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return filteredProducts.slice(0, 12);
      return filteredProducts
        .filter((p) => {
          const code = String(p.sku || '').toLowerCase();
          const name = String(p.name || '').toLowerCase();
          return code.includes(q) || name.includes(q);
        })
        .slice(0, 12);
    },
    [filteredProducts]
  );

  const updateDropdownPosition = useCallback((idx) => {
    const el = productInputRefs.current[idx];
    if (!el) {
      setDropdownRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setDropdownRect({
      top: r.bottom + 4,
      left: r.left,
      width: Math.max(r.width, 320),
    });
  }, []);

  useEffect(() => {
    if (activeRowIdx === null) return;
    updateDropdownPosition(activeRowIdx);
    const onScrollOrResize = () => updateDropdownPosition(activeRowIdx);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [activeRowIdx, updateDropdownPosition]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (activeRowIdx === null) return;
      const inputEl = productInputRefs.current[activeRowIdx];
      if (inputEl && inputEl.contains(e.target)) return;
      if (e.target.closest?.('[data-inward-autocomplete]')) return;
      setActiveRowIdx(null);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeRowIdx]);

  const selectProductForRow = useCallback((idx, prod) => {
    if (!prod) return;
    const defaultRate = prod.purchaseRate > 0 ? prod.purchaseRate : prod.rate || '';
    const label = prod.sku ? `${prod.sku} — ${prod.name}` : prod.name;
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const pcsNum = Number(row.pcs || 0);
        const nextAmount =
          pcsNum > 0 && defaultRate !== '' ? String(round2(pcsNum * Number(defaultRate))) : '';
        return {
          ...row,
          productId: prod._id,
          searchText: label,
          rate: defaultRate !== '' ? String(defaultRate) : '',
          amount: nextAmount,
          gstRate: prod.gstRate ?? 0,
        };
      })
    );
    setActiveRowIdx(null);
    setHighlightIdx(0);
    setTimeout(() => {
      const caseEl = casesInputRefs.current[idx];
      if (caseEl) {
        caseEl.focus();
        caseEl.select();
      } else {
        pcsInputRefs.current[idx]?.focus();
      }
    }, 10);
  }, []);

  const handleCasesChange = (idx, value) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const prod = productMap.get(row.productId);
        const upc = Math.max(1, Number(prod?.unitsPerCase || 1));
        if (value === '') {
          return { ...row, cases: '' };
        }
        const casesNum = Math.max(0, Number(value));
        const nextPcsNum = round2(casesNum * upc);
        const rateNum = Number(row.rate || 0);
        const nextAmount =
          row.rate !== '' && !Number.isNaN(rateNum) ? String(round2(nextPcsNum * rateNum)) : '';
        return {
          ...row,
          cases: value,
          pcs: String(nextPcsNum),
          amount: nextAmount,
        };
      })
    );
  };

  const handlePcsChange = (idx, value) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const pcsNum = Math.max(0, Number(value || 0));
        const rateNum = Number(row.rate || 0);
        const nextAmount =
          value !== '' && row.rate !== '' && !Number.isNaN(rateNum)
            ? String(round2(pcsNum * rateNum))
            : value === ''
            ? ''
            : row.amount;
        return { ...row, pcs: value, amount: nextAmount };
      })
    );
  };

  const handleRateChange = (idx, value) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const pcsNum = Math.max(0, Number(row.pcs || 0));
        if (value === '') {
          return { ...row, rate: '', amount: '' };
        }
        const rateNum = Math.max(0, Number(value));
        const nextAmount = pcsNum > 0 ? String(round2(pcsNum * rateNum)) : '';
        return { ...row, rate: value, amount: nextAmount };
      })
    );
  };

  const handleAmountChange = (idx, value) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const pcsNum = Math.max(0, Number(row.pcs || 0));
        if (value === '') {
          return { ...row, amount: '', rate: pcsNum > 0 ? '' : row.rate };
        }
        const amtNum = Math.max(0, Number(value));
        const nextRate = pcsNum > 0 ? String(round2(amtNum / pcsNum)) : row.rate;
        return { ...row, amount: value, rate: nextRate };
      })
    );
  };

  const handleFreeChange = (idx, value) => {
    setRows((prev) => prev.map((row, i) => (i === idx ? { ...row, free: value } : row)));
  };

  const addLine = useCallback(() => {
    setRows((prev) => {
      const nextIdx = prev.length;
      setTimeout(() => productInputRefs.current[nextIdx]?.focus(), 20);
      return [...prev, createEmptyRow()];
    });
  }, []);

  const removeRow = (idx) => {
    setRows((prev) => {
      if (prev.length === 1) return [createEmptyRow()];
      return prev.filter((_, i) => i !== idx);
    });
    setActiveRowIdx(null);
  };

  const totals = useMemo(() => {
    let totalPieces = 0;
    let totalFreePieces = 0;
    let subtotal = 0;
    let totalGst = 0;

    const lineTotals = rows.map((row) => {
      const prod = productMap.get(row.productId);
      if (!prod) return null;

      const pcsNum = Math.max(0, Number(row.pcs || 0));
      const freeNum = Math.max(0, Math.floor(Number(row.free || 0)));
      const rateNum = Math.max(0, Number(row.rate || 0));
      const amtNum =
        row.amount !== ''
          ? round2(Math.max(0, Number(row.amount)))
          : round2(pcsNum * rateNum);
      const gstPct = Number(row.gstRate !== '' ? row.gstRate : prod.gstRate || 0);
      const taxAmt = round2((amtNum * gstPct) / 100);
      const lineTotal = round2(amtNum + taxAmt);

      totalPieces += pcsNum;
      totalFreePieces += freeNum;
      subtotal = round2(subtotal + amtNum);
      totalGst = round2(totalGst + taxAmt);

      return lineTotal;
    });

    return {
      lineTotals,
      totalPieces,
      totalFreePieces,
      combinedPieces: totalPieces + totalFreePieces,
      subtotal,
      totalGst,
      billTotal: round2(subtotal + totalGst),
    };
  }, [rows, productMap]);

  const handleSave = useCallback(async () => {
    setError('');
    const validRows = rows.filter((r) => {
      if (!r.productId) return false;
      return Number(r.pcs || 0) + Number(r.free || 0) > 0;
    });

    if (validRows.length === 0) {
      setError('Add at least one product with received pieces before saving.');
      return;
    }

    const selectedPrincipal = principals.find((p) => p._id === principalId);
    setSubmitting(true);
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      await api.post(
        '/stock-inward',
        {
          principalId: principalId || null,
          supplierName: selectedPrincipal?.name || '',
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          inwardDate,
          remarks: remarks.trim(),
          items: validRows.map((r) => {
            const prod = productMap.get(r.productId);
            const pcsNum = Math.max(0, Number(r.pcs || 0));
            const freeNum = Math.max(0, Math.floor(Number(r.free || 0)));
            const rateNum = Math.max(0, Number(r.rate || 0));
            const amtNum =
              r.amount !== ''
                ? round2(Math.max(0, Number(r.amount)))
                : round2(pcsNum * rateNum);
            return {
              productId: r.productId,
              cases: Math.max(0, Number(r.cases || 0)),
              pcs: pcsNum,
              freePieces: freeNum,
              purchaseRate: rateNum,
              amount: amtNum,
              gstRate: Number(r.gstRate !== '' ? r.gstRate : prod?.gstRate || 0),
            };
          }),
        },
        { params }
      );
      navigate('/stock-inward');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to save stock inward entry.');
    } finally {
      setSubmitting(false);
    }
  }, [
    rows,
    principals,
    principalId,
    activeCompany?._id,
    supplierInvoiceNumber,
    inwardDate,
    remarks,
    productMap,
    navigate,
  ]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!submitting) {
          handleSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, submitting]);

  const activeMatches = activeRowIdx !== null ? getRowMatches(rows[activeRowIdx]?.searchText) : [];

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/stock-inward" className="hover:text-slate-800">
          Stock Inward
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">New Stock Inward</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
            New Stock Inward
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Goods received from a principal. Type a product code, Enter, quantities, then the amount from the supplier&apos;s bill (or a rate). Ctrl+S saves.
          </p>
        </div>
        <Link
          to="/stock-inward"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
        >
          <X className="h-4 w-4 text-slate-500" />
          Close
        </Link>
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadMasters}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* Header Metadata Card */}
      <div className="card mb-5 p-4 sm:p-5">
        {/* Principal Selector Row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-medium text-slate-600">Principal</span>
          {loadingMasters ? (
            <span className="text-xs text-slate-400">Loading principals…</span>
          ) : principals.length === 0 ? (
            <span className="text-xs text-slate-500">No principals found</span>
          ) : (
            principals.map((p) => {
              const isSelected = p._id === principalId;
              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => {
                    setPrincipalId(p._id);
                    setActiveRowIdx(null);
                  }}
                  className={`h-9 rounded-lg border px-3 text-sm font-medium transition-colors ${
                    isSelected
                      ? 'border-[#8B1D24] bg-[#8B1D24] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p.name}
                  {p.code ? ` (${p.code})` : ''}
                </button>
              );
            })
          )}
        </div>

        {/* 3-Field Metadata Grid */}
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Date received<span className="text-red-600">*</span>
            </label>
            <input
              type="date"
              value={inwardDate}
              max={today}
              onChange={(e) => setInwardDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Supplier&apos;s invoice no.
            </label>
            <input
              type="text"
              maxLength={40}
              value={supplierInvoiceNumber}
              onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
              placeholder="e.g. 26-27/2353"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Comp. Inv on the principal&apos;s bill
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">Note</label>
            <textarea
              rows={1}
              maxLength={500}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional"
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
            />
          </div>
        </div>
      </div>

      {/* Line-Items Entry Table Card */}
      <div className="card mb-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="w-8 px-3 py-3 text-right text-slate-400">#</th>
                <th className="px-3 py-3 text-left">Product</th>
                <th className="w-20 px-2 py-3 text-right">Cases</th>
                <th className="w-20 px-2 py-3 text-right">Pcs</th>
                <th
                  className="w-16 px-2 py-3 text-right"
                  title="Free pieces received (no value)"
                >
                  Free
                </th>
                <th
                  className="w-28 px-2 py-3 text-right"
                  title="Pre-tax rate per piece"
                >
                  Rate / pc
                </th>
                <th
                  className="w-32 px-2 py-3 text-right"
                  title="Pre-tax amount, as on the supplier's bill"
                >
                  Amount
                </th>
                <th className="w-16 px-2 py-3 text-right">GST %</th>
                <th className="w-28 px-3 py-3 text-right">Total</th>
                <th className="w-10 px-2 py-3 text-center" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => {
                const prod = productMap.get(row.productId);
                const lineTotal = totals.lineTotals[idx];

                return (
                  <tr key={row.key} className="hover:bg-slate-50/40">
                    <td className="w-8 px-3 py-2.5 text-right text-xs tabular-nums text-slate-400">
                      {idx + 1}
                    </td>

                    <td className="px-3 py-2.5">
                      <input
                        ref={(el) => {
                          productInputRefs.current[idx] = el;
                        }}
                        type="text"
                        value={row.searchText}
                        onFocus={() => {
                          setActiveRowIdx(idx);
                          setHighlightIdx(0);
                          updateDropdownPosition(idx);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, searchText: val, productId: '' } : r
                            )
                          );
                          setActiveRowIdx(idx);
                          setHighlightIdx(0);
                          updateDropdownPosition(idx);
                        }}
                        onKeyDown={(e) => {
                          const matches = getRowMatches(row.searchText);
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setActiveRowIdx(idx);
                            setHighlightIdx((h) => Math.min(h + 1, Math.max(0, matches.length - 1)));
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setHighlightIdx((h) => Math.max(0, h - 1));
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (matches.length > 0) {
                              const picked = matches[highlightIdx] || matches[0];
                              selectProductForRow(idx, picked);
                            } else if (prod) {
                              casesInputRefs.current[idx]?.focus();
                            }
                          } else if (e.key === 'Escape') {
                            setActiveRowIdx(null);
                          }
                        }}
                        placeholder="Code or name…"
                        className="h-9 w-full min-w-[220px] rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                      />
                    </td>

                    <td className="w-20 px-2 py-2.5 text-right">
                      {prod ? (
                        <input
                          ref={(el) => {
                            casesInputRefs.current[idx] = el;
                          }}
                          type="number"
                          min="0"
                          step="any"
                          value={row.cases}
                          onChange={(e) => handleCasesChange(idx, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              pcsInputRefs.current[idx]?.focus();
                            }
                          }}
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                        />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    <td className="w-20 px-2 py-2.5 text-right">
                      {prod ? (
                        <input
                          ref={(el) => {
                            pcsInputRefs.current[idx] = el;
                          }}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          value={row.pcs}
                          onChange={(e) => handlePcsChange(idx, e.target.value)}
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                        />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    <td className="w-16 px-2 py-2.5 text-right">
                      {prod ? (
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          value={row.free}
                          onChange={(e) => handleFreeChange(idx, e.target.value)}
                          placeholder="0"
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm tabular-nums placeholder:text-slate-300 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                        />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    <td className="w-28 px-2 py-2.5 text-right">
                      {prod ? (
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          value={row.rate}
                          onChange={(e) => handleRateChange(idx, e.target.value)}
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                        />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    <td className="w-32 px-2 py-2.5 text-right">
                      {prod ? (
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          value={row.amount}
                          onChange={(e) => handleAmountChange(idx, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && idx === rows.length - 1) {
                              e.preventDefault();
                              addLine();
                            }
                          }}
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                        />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    <td className="w-16 px-2 py-2.5 text-right tabular-nums text-slate-600">
                      {prod ? `${row.gstRate !== '' ? row.gstRate : prod.gstRate ?? 0}%` : '—'}
                    </td>

                    <td className="w-28 px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                      {lineTotal !== null ? formatMoney(lineTotal) : '—'}
                    </td>

                    <td className="w-10 px-2 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        title="Remove line"
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Table Footer Bar */}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-3 text-sm">
          <button
            type="button"
            onClick={addLine}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-50 px-3 text-xs font-medium text-[#8B1D24] transition-colors hover:bg-red-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add line
          </button>

          <div className="ml-auto text-slate-600">
            Pieces{' '}
            <span className="font-semibold tabular-nums text-slate-900">
              {totals.combinedPieces}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Action & Totals Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-xs space-y-1.5 text-sm sm:order-2">
          <div className="flex items-center justify-between text-slate-600">
            <span>Total (before GST)</span>
            <span className="tabular-nums text-slate-800">{formatMoney(totals.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>GST</span>
            <span className="tabular-nums text-slate-800">{formatMoney(totals.totalGst)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-base font-semibold text-slate-900">
            <span>Bill Total</span>
            <span className="tabular-nums">₹ {formatMoney(totals.billTotal)}</span>
          </div>
        </div>

        <div className="sm:order-1">
          <button
            type="button"
            disabled={submitting}
            onClick={handleSave}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#74161c] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {submitting ? 'Saving…' : 'Save entry'}
          </button>
        </div>
      </div>

      {/* Portal Autocomplete Dropdown */}
      {activeRowIdx !== null &&
        dropdownRect &&
        createPortal(
          <div
            data-inward-autocomplete
            style={{
              position: 'fixed',
              top: dropdownRect.top,
              left: dropdownRect.left,
              width: dropdownRect.width,
              zIndex: 60,
            }}
            className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
          >
            {activeMatches.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-500">No matching products</div>
            ) : (
              activeMatches.map((prod, mIdx) => {
                const isHl = mIdx === highlightIdx;
                return (
                  <button
                    key={prod._id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectProductForRow(activeRowIdx, prod);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isHl ? 'bg-red-50 text-[#8B1D24]' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-slate-900">
                        {prod.sku || '—'}
                      </span>{' '}
                      <span className="font-medium">{prod.name}</span>
                      <span className="block text-[11px] text-slate-400">
                        {prod.unitsPerCase || 1} pcs/case · GST {prod.gstRate ?? 0}%
                      </span>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums text-slate-600">
                      ₹ {formatMoney(prod.purchaseRate > 0 ? prod.purchaseRate : prod.rate)}
                    </span>
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
