import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  X,
  History,
  Plus,
  Trash2,
  Printer,
  Save,
  CheckCircle2,
  Search,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatINR, numberToIndianWords, toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';
import InvoicePrintView from '../components/InvoicePrintView';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const createEmptyRow = () => ({
  productId: '',
  productQuery: '',
  mrp: '',
  cases: '',
  looseUnits: '',
  freeUnits: '',
  rate: '',
  discountAmount: '',
  gstRate: '',
});

const defaultDueDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return toInputDate(d);
};

export default function NewInvoicePage() {
  const { activeCompany, refreshCompanies } = useAuth();
  const navigate = useNavigate();
  const { id: editInvoiceId } = useParams();
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get('duplicate');
  const [editingInvoiceNumber, setEditingInvoiceNumber] = useState('');

  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [principals, setPrincipals] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [beats, setBeats] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);

  // Top Card Fields
  const [principalId, setPrincipalId] = useState('');
  const [shopId, setShopId] = useState('');
  const [shopSearch, setShopSearch] = useState('');
  const [shopDropdownOpen, setShopDropdownOpen] = useState(false);

  const [invoiceDate, setInvoiceDate] = useState(toInputDate());
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [salesmanId, setSalesmanId] = useState('');
  const [beatId, setBeatId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [transportMode, setTransportMode] = useState('');
  const [ewayBillNo, setEwayBillNo] = useState('');

  // Line Items
  const [items, setItems] = useState([createEmptyRow()]);
  const [activeProductRow, setActiveProductRow] = useState(null);
  const [highlightedProductIdx, setHighlightedProductIdx] = useState(0);
  const [productDropdownRect, setProductDropdownRect] = useState(null);

  // Invoice-level discount
  const [invoiceDiscountType, setInvoiceDiscountType] = useState('NONE');
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState('');

  // Feedback & Print Modal
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [printInvoice, setPrintInvoice] = useState(null);

  const shopBoxRef = useRef(null);
  const productRefs = useRef([]);
  const pcsRefs = useRef([]);
  const casesRefs = useRef([]);

  const loadMasters = useCallback(async () => {
    setLoading(true);
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      const [shopRes, prodRes, prinRes, smRes, beatRes, vehRes] = await Promise.all([
        api.get('/shops', { params }),
        api.get('/products', { params }),
        api.get('/principals', { params }),
        api.get('/masters/salesmen', { params }),
        api.get('/masters/beats', { params }),
        api.get('/masters/vehicles', { params }),
      ]);
      const prodData = prodRes.data;
      const prinData = prinRes.data;
      const rawProducts = Array.isArray(prodData)
        ? prodData
        : prodData?.products || prodData?.items || [];
      const rawPrincipals = Array.isArray(prinData)
        ? prinData
        : prinData?.principals || prinData?.items || prodData?.principals || [];

      const activeProds = rawProducts.filter((p) => p.isActive !== false);
      const activePrins = rawPrincipals.filter((p) => p.isActive !== false);

      setShops(shopRes.data.shops || []);
      setProducts(activeProds);
      setPrincipals(activePrins);
      setPrincipalId((prev) => {
        if (prev && activePrins.some((p) => p._id === prev)) return prev;
        return activePrins[0]?._id || '';
      });
      setSalesmen(smRes.data.items || []);
      setBeats(beatRes.data.items || []);
      setVehicles(vehRes.data.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  // Pre-fill when editing (/invoices/:id/edit) or repeating (/invoices/new?duplicate=:id)
  useEffect(() => {
    const sourceId = editInvoiceId || duplicateId;
    if (!sourceId) return;
    let active = true;
    const prefillFromInvoice = async () => {
      try {
        const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
        const { data } = await api.get(`/invoices/${sourceId}`, { params });
        const inv = data?.invoice;
        if (!active || !inv) return;

        if (editInvoiceId) {
          setEditingInvoiceNumber(inv.invoiceNumber || '');
          if (inv.invoiceDate) setInvoiceDate(toInputDate(inv.invoiceDate));
          if (inv.dueDate) setDueDate(toInputDate(inv.dueDate));
        }

        const resolvedShopId = inv.shopId?._id || inv.shopId || '';
        setShopId(resolvedShopId);
        setShopSearch(inv.shopId?.name || inv.shopName || '');
        if (inv.principalId?._id || inv.principalId) {
          setPrincipalId(inv.principalId?._id || inv.principalId);
        }
        setSalesmanId(inv.salesmanId?._id || inv.salesmanId || '');
        setBeatId(inv.beatId?._id || inv.beatId || '');
        setVehicleId(inv.vehicleId?._id || inv.vehicleId || '');
        setTransportMode(inv.transportMode || '');
        setEwayBillNo(inv.ewayBillNo || '');
        setInvoiceDiscountType(inv.invoiceDiscountType || 'NONE');
        setInvoiceDiscountValue(
          inv.invoiceDiscountValue ? String(inv.invoiceDiscountValue) : ''
        );

        if (Array.isArray(inv.items) && inv.items.length > 0) {
          setItems(
            inv.items.map((it) => {
              const upc = Math.max(1, Number(it.unitsPerCase || 1));
              const totalBilledPcs =
                Number(it.cases || 0) * upc + Number(it.looseUnits || 0);
              return {
                productId: it.productId?._id || it.productId,
                productQuery: it.sku ? `${it.sku} — ${it.productName}` : it.productName,
                unitsPerCase: upc,
                mrp: it.mrp ?? '',
                cases: String(Math.floor(totalBilledPcs / upc)),
                looseUnits: totalBilledPcs > 0 ? String(totalBilledPcs) : '',
                freeUnits: it.freeUnits ? String(it.freeUnits) : '',
                rate: it.rate ?? '',
                discountAmount: it.discountAmount ? String(it.discountAmount) : '',
                gstRate: it.gstRate ?? '',
              };
            })
          );
        }
      } catch (err) {
        console.error(err);
      }
    };
    prefillFromInvoice();
    return () => {
      active = false;
    };
  }, [editInvoiceId, duplicateId, activeCompany?._id]);

  const updateProductDropdownRect = useCallback((idx) => {
    const el = productRefs.current[idx];
    if (!el) {
      setProductDropdownRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setProductDropdownRect({
      top: r.bottom + 4,
      left: r.left,
      width: Math.max(r.width, 320),
    });
  }, []);

  useEffect(() => {
    if (activeProductRow === null) return;
    updateProductDropdownRect(activeProductRow);
    const onScrollOrResize = () => updateProductDropdownRect(activeProductRow);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [activeProductRow, updateProductDropdownRect]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (shopBoxRef.current && !shopBoxRef.current.contains(e.target)) {
        setShopDropdownOpen(false);
      }
      if (activeProductRow !== null) {
        const inputEl = productRefs.current[activeProductRow];
        const insideInput = inputEl && inputEl.contains(e.target);
        const insideDropdown = e.target.closest?.('[data-invoice-product-dropdown]');
        if (!insideInput && !insideDropdown) {
          setActiveProductRow(null);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeProductRow]);

  const productMap = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);
  const selectedShop = useMemo(() => shops.find((s) => s._id === shopId) || null, [shops, shopId]);

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    if (!q) return shops;
    return shops.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.gstin?.toLowerCase().includes(q) ||
        s.phone?.toLowerCase().includes(q) ||
        s.city?.toLowerCase().includes(q)
    );
  }, [shops, shopSearch]);

  const isIntraState = useMemo(() => {
    if (!activeCompany || !selectedShop) return true;
    return String(activeCompany.stateCode).trim() === String(selectedShop.stateCode).trim();
  }, [activeCompany, selectedShop]);

  // Live GST & Total Calculation matching backend gstCalculator.js
  const summary = useMemo(() => {
    let grossAmount = 0;
    let totalLineDiscount = 0;
    let totalCases = 0;
    let totalPcs = 0;

    const preLines = items.map((row) => {
      const prod = row.productId ? productMap.get(row.productId) : null;
      const upc = Math.max(1, Number(prod?.unitsPerCase || row.unitsPerCase || 1));
      const casesVal = Math.max(0, Number(row.cases || 0));
      const pcsVal =
        row.looseUnits !== '' && row.looseUnits !== undefined
          ? Math.max(0, Number(row.looseUnits || 0))
          : round2(casesVal * upc);
      const billedUnits = pcsVal;
      const rate =
        row.rate !== '' && row.rate !== undefined
          ? Math.max(0, Number(row.rate))
          : Number(prod?.rate || 0);
      const lineGross = round2(billedUnits * rate);
      const lineDisc = Math.min(lineGross, Math.max(0, round2(Number(row.discountAmount || 0))));
      const afterDisc = round2(lineGross - lineDisc);
      const gst =
        row.gstRate !== '' && row.gstRate !== undefined
          ? Math.max(0, Number(row.gstRate))
          : Number(prod?.gstRate || 0);

      grossAmount = round2(grossAmount + lineGross);
      totalLineDiscount = round2(totalLineDiscount + lineDisc);
      totalCases += Math.floor(billedUnits / upc);
      totalPcs += round2(billedUnits % upc);

      return { ...row, prod, upc, billedUnits, lineGross, lineDisc, afterDisc, gst };
    });

    const baseForInvDisc = round2(grossAmount - totalLineDiscount);
    let invDiscAmt = 0;
    if (invoiceDiscountType === 'AMOUNT') {
      invDiscAmt = Math.min(baseForInvDisc, Math.max(0, round2(Number(invoiceDiscountValue || 0))));
    } else if (invoiceDiscountType === 'PERCENT') {
      const pct = Math.min(100, Math.max(0, Number(invoiceDiscountValue || 0)));
      invDiscAmt = round2((baseForInvDisc * pct) / 100);
    }

    const totalDiscount = round2(totalLineDiscount + invDiscAmt);
    let totalTax = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const rows = preLines.map((pl) => {
      if (pl.billedUnits <= 0 && pl.afterDisc <= 0) {
        return { ...pl, taxableValue: 0, lineNet: 0 };
      }
      const share =
        baseForInvDisc > 0 && invDiscAmt > 0
          ? round2((pl.afterDisc / baseForInvDisc) * invDiscAmt)
          : 0;
      const taxableValue = Math.max(0, round2(pl.afterDisc - share));
      const lineTax = round2((taxableValue * pl.gst) / 100);

      if (isIntraState) {
        const half = round2(lineTax / 2);
        cgstTotal = round2(cgstTotal + half);
        sgstTotal = round2(sgstTotal + round2(lineTax - half));
      } else {
        igstTotal = round2(igstTotal + lineTax);
      }
      totalTax = round2(totalTax + lineTax);
      return { ...pl, taxableValue, lineNet: round2(taxableValue + lineTax) };
    });

    const exactTotal = round2(round2(grossAmount - totalDiscount) + totalTax);
    const grandTotal = Math.round(exactTotal);
    const roundOff = round2(grandTotal - exactTotal);

    return {
      rows,
      totalCases,
      totalPcs,
      grossAmount,
      totalDiscount,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTax,
      roundOff,
      grandTotal,
    };
  }, [items, productMap, invoiceDiscountType, invoiceDiscountValue, isIntraState]);

  const selectShop = (shop) => {
    setShopId(shop._id);
    setShopSearch(shop.name);
    setShopDropdownOpen(false);
    if (shop.beatId?._id) {
      setBeatId(shop.beatId._id);
    } else if (typeof shop.beatId === 'string') {
      setBeatId(shop.beatId);
    }
  };

  const handleRepeatLastOrder = async () => {
    if (!shopId) {
      setError('Select a shop first to repeat its last order.');
      return;
    }
    setError('');
    try {
      const { data } = await api.get('/invoices', { params: { shopId } });
      const lastInv = data.invoices?.[0];
      if (!lastInv || !lastInv.items?.length) {
        setError(`No previous invoice found for ${selectedShop?.name || 'this shop'}.`);
        return;
      }
      setItems(
        lastInv.items.map((it) => {
          const prod = productMap.get(it.productId?.toString() || it.productId);
          const upc = Math.max(1, Number(prod?.unitsPerCase || it.unitsPerCase || 1));
          const totalBilledPcs =
            Number(it.cases || 0) * upc + Number(it.looseUnits || 0);
          return {
            productId: it.productId,
            productQuery: prod ? `${prod.sku ? `${prod.sku} — ` : ''}${prod.name}` : it.productName,
            unitsPerCase: upc,
            mrp: it.mrp ?? prod?.mrp ?? '',
            cases: it.cases !== undefined && it.cases !== '' ? String(it.cases) : String(Math.floor(totalBilledPcs / upc)),
            looseUnits: totalBilledPcs > 0 ? String(totalBilledPcs) : '',
            freeUnits: it.freeUnits || '',
            rate: it.rate ?? prod?.rate ?? '',
            discountAmount: it.discountAmount || '',
            gstRate: it.gstRate ?? prod?.gstRate ?? '',
          };
        })
      );
      setToast(`Loaded ${lastInv.items.length} item(s) from ${lastInv.invoiceNumber}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load last order');
    }
  };

  const getProductMatches = useCallback(
    (query) => {
      const q = (query || '').trim().toLowerCase();
      const scoped = principalId
        ? products.filter((p) => (p.principalId?._id || p.principalId) === principalId)
        : products;
      const list = scoped.length > 0 ? scoped : products;
      if (!q) return list.slice(0, 15);
      return list
        .filter(
          (p) =>
            p.sku?.toLowerCase().includes(q) ||
            p.name?.toLowerCase().includes(q) ||
            p.hsnCode?.toLowerCase().includes(q)
        )
        .slice(0, 15);
    },
    [products, principalId]
  );

  const selectProductForRow = (idx, prod) => {
    if (!prod) return;
    const upc = Math.max(1, Number(prod.unitsPerCase || 1));
    setItems((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const hasManualCases = r.cases !== '' && r.cases !== undefined;
        const hasManualPcs = r.looseUnits !== '' && r.looseUnits !== undefined;
        let nextCases = '1';
        let nextPcs = String(upc);
        if (hasManualCases && Number(r.cases) > 0) {
          nextCases = String(r.cases);
          nextPcs = String(round2(Number(r.cases) * upc));
        } else if (hasManualPcs && Number(r.looseUnits) > 0) {
          nextPcs = String(r.looseUnits);
          nextCases = String(Math.floor(Number(r.looseUnits) / upc));
        }
        return {
          ...r,
          productId: prod._id,
          productQuery: prod.sku ? `${prod.sku} — ${prod.name}` : prod.name,
          unitsPerCase: upc,
          mrp: prod.mrp ?? '',
          rate: prod.rate ?? '',
          gstRate: prod.gstRate ?? 0,
          cases: nextCases,
          looseUnits: nextPcs,
        };
      })
    );
    setActiveProductRow(null);
    setHighlightedProductIdx(0);
    setTimeout(() => {
      const target = casesRefs.current[idx] || pcsRefs.current[idx];
      target?.focus();
      target?.select();
    }, 10);
  };

  const addLineAndFocus = (fromIdx) => {
    const targetIdx = fromIdx !== undefined ? fromIdx + 1 : items.length;
    if (targetIdx >= items.length) {
      setItems((prev) => [...prev, createEmptyRow()]);
    }
    setTimeout(() => {
      productRefs.current[targetIdx]?.focus();
    }, 20);
  };

  const removeRow = (idx) => {
    if (items.length === 1) {
      setItems([createEmptyRow()]);
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetFormForNextBill = () => {
    setShopId('');
    setShopSearch('');
    setInvoiceDate(toInputDate());
    setDueDate(defaultDueDate());
    setTransportMode('');
    setEwayBillNo('');
    setItems([createEmptyRow()]);
    setInvoiceDiscountType('NONE');
    setInvoiceDiscountValue('');
    setTimeout(() => shopBoxRef.current?.querySelector('input')?.focus(), 50);
  };

  const submitInvoice = useCallback(
    async ({ andPrint = false } = {}) => {
      setError('');
      setToast('');
      if (!shopId) {
        setError('Please select a Shop before saving.');
        return;
      }
      const validItems = items.filter(
        (r) =>
          r.productId &&
          (Number(r.cases || 0) > 0 || Number(r.looseUnits || 0) > 0 || Number(r.freeUnits || 0) > 0)
      );
      if (validItems.length === 0) {
        setError('Add at least one product with Cases, Pcs, or Free quantity.');
        return;
      }

      setSubmitting(true);
      try {
        const payload = {
          shopId,
          invoiceDate,
          dueDate,
          salesmanId: salesmanId || null,
          beatId: beatId || null,
          vehicleId: vehicleId || null,
          principalId: principalId || null,
          transportMode,
          ewayBillNo,
          invoiceDiscountType,
          invoiceDiscountValue: Number(invoiceDiscountValue || 0),
          items: validItems.map((r) => {
            const prod = productMap.get(r.productId);
            const upc = Math.max(1, Number(prod?.unitsPerCase || r.unitsPerCase || 1));
            const totalBilledPcs =
              r.looseUnits !== '' && r.looseUnits !== undefined
                ? Math.max(0, Number(r.looseUnits || 0))
                : Math.max(0, Number(r.cases || 0)) * upc;
            return {
              productId: r.productId,
              mrp: r.mrp !== '' ? Number(r.mrp) : undefined,
              cases: Math.floor(totalBilledPcs / upc),
              looseUnits: totalBilledPcs % upc,
              freeUnits: Number(r.freeUnits || 0),
              rate: r.rate !== '' ? Number(r.rate) : undefined,
              discountAmount: r.discountAmount !== '' ? Number(r.discountAmount) : 0,
              gstRate: r.gstRate !== '' ? Number(r.gstRate) : undefined,
            };
          }),
        };

        if (editInvoiceId) {
          await api.put(`/invoices/${editInvoiceId}`, payload);
          await refreshCompanies();
          navigate(`/invoices/${editInvoiceId}`);
          return;
        }

        const { data } = await api.post('/invoices', payload);

        await Promise.all([refreshCompanies(), loadMasters()]);
        setToast(`Saved ${data.invoice.invoiceNumber} (${formatINR(data.invoice.grandTotal)})`);
        resetFormForNextBill();

        if (andPrint) {
          setPrintInvoice(data.invoice);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to save invoice.');
      } finally {
        setSubmitting(false);
      }
    },
    [
      shopId,
      items,
      invoiceDate,
      dueDate,
      salesmanId,
      beatId,
      vehicleId,
      principalId,
      transportMode,
      ewayBillNo,
      invoiceDiscountType,
      invoiceDiscountValue,
      refreshCompanies,
      loadMasters,
      editInvoiceId,
      navigate,
      productMap,
    ]
  );

  // Global Keyboard Shortcuts: Ctrl+S (Save) & Ctrl+P (Save & Print)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!submitting) submitInvoice({ andPrint: false });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (!submitting) submitInvoice({ andPrint: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitInvoice, submitting]);

  const nextInvoicePreview = editingInvoiceNumber
    ? editingInvoiceNumber
    : `${activeCompany?.invoicePrefix || 'INV'}-${String(
        activeCompany?.nextInvoiceSeq || 1001
      ).padStart(4, '0')}`;

  const activePrincipalObj = principals.find((p) => p._id === principalId);

  return (
    <div className="space-y-4">
      {/* Page Header & Breadcrumb */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
            <Link to="/invoices" className="hover:text-[#8B1D24] font-medium">
              Invoices
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-700 font-medium">
              {editInvoiceId ? `Edit ${editingInvoiceNumber || 'Invoice'}` : 'New Invoice'}
            </span>
          </nav>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-slate-900 leading-tight">
            {editInvoiceId ? `Edit Invoice ${editingInvoiceNumber}` : 'New Invoice'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Type a product code, Enter, quantities, Enter for the next line. Ctrl+S saves, Ctrl+P saves and prints.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/invoices')}
          className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 h-10 px-4 rounded-lg text-xs font-semibold text-slate-700 shadow-sm transition-colors"
        >
          <X className="w-4 h-4" />
          Close
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-[#8B1D24]">
          {error}
        </div>
      )}

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {toast}
          </span>
          <Link to="/invoices" className="font-semibold underline">
            View Invoices
          </Link>
        </div>
      )}

      {/* Top Invoice Details Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        {/* Top Row: Principal pill + Invoice No. */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-500">Principal</span>
            <select
              value={principalId}
              onChange={(e) => setPrincipalId(e.target.value)}
              className="px-3.5 py-1.5 rounded-full bg-[#8B1D24] text-white text-xs font-semibold cursor-pointer focus:outline-none shadow-sm"
            >
              <option value="" className="bg-white text-slate-900">
                All Principals ({activeCompany?.name || 'Company'})
              </option>
              {principals.map((pr) => (
                <option key={pr._id} value={pr._id} className="bg-white text-slate-900">
                  {pr.name}
                </option>
              ))}
            </select>
            {activePrincipalObj && (
              <span className="text-[11px] text-slate-400 font-mono">{activePrincipalObj.code}</span>
            )}
          </div>

          <div className="text-right text-xs">
            <span className="text-slate-500">Invoice No. </span>
            <span className="font-mono font-bold text-slate-900">{nextInvoicePreview}</span>
          </div>
        </div>

        {/* 6-Column Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {/* Shop* (2 cols) + Repeat Last Order */}
          <div className="sm:col-span-2 lg:col-span-2 relative" ref={shopBoxRef}>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Shop<span className="text-[#8B1D24]">*</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={shopSearch}
                  onFocus={() => setShopDropdownOpen(true)}
                  onChange={(e) => {
                    setShopSearch(e.target.value);
                    setShopDropdownOpen(true);
                    if (shopId && e.target.value !== selectedShop?.name) {
                      setShopId('');
                    }
                  }}
                  placeholder="Search name or party code…"
                  className="w-full h-10 pl-8 pr-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24] focus:ring-2 focus:ring-[#8B1D24]/15"
                />
              </div>
              <button
                type="button"
                onClick={handleRepeatLastOrder}
                title="Repeat last order"
                aria-label="Repeat last order"
                className="h-10 w-10 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-[#8B1D24] flex items-center justify-center shrink-0 transition-colors"
              >
                <History className="w-4 h-4" />
              </button>
            </div>

            {shopDropdownOpen && (
              <div className="absolute left-0 right-12 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto z-30 py-1">
                {filteredShops.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-slate-400">No matching shops found.</p>
                ) : (
                  filteredShops.map((s) => (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => selectShop(s)}
                      className={`w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 text-xs ${s._id === shopId ? 'bg-[#8B1D24]/5 font-semibold' : ''
                        }`}
                    >
                      <div className="min-w-0">
                        <p className="text-slate-900 truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {s.gstin || 'B2C Unregistered'} · State {s.stateCode}
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                        Bal: {formatINR(s.currentBalance)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Date* */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Date<span className="text-[#8B1D24]">*</span>
            </label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full h-10 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
            />
          </div>

          {/* Salesman */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Salesman</label>
            <select
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              className="w-full h-10 px-2.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
            >
              <option value="">Select Salesman</option>
              {salesmen.map((sm) => (
                <option key={sm._id} value={sm._id}>
                  {sm.name}
                </option>
              ))}
            </select>
          </div>

          {/* Beat */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Beat</label>
            <select
              value={beatId}
              onChange={(e) => setBeatId(e.target.value)}
              className="w-full h-10 px-2.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
            >
              <option value="">Select Beat</option>
              {beats.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Vehicle */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Vehicle</label>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full h-10 px-2.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
            >
              <option value="">Select Vehicle</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Collapsible Transport & e-way details */}
        <details className="pt-1">
          <summary className="cursor-pointer text-xs font-semibold text-slate-600 hover:text-[#8B1D24] select-none">
            Transport &amp; e-way details
          </summary>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Transportation Mode
              </label>
              <input
                type="text"
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value)}
                placeholder="e.g. Road"
                className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">E-Way Ref No.</label>
              <input
                type="text"
                value={ewayBillNo}
                onChange={(e) => setEwayBillNo(e.target.value)}
                placeholder="12-digit E-Way Bill #"
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
              />
            </div>
          </div>
        </details>
      </div>

      {/* Line Items Billing Table */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-3 w-10 text-center font-semibold">#</th>
                <th className="px-3 py-3 min-w-[220px] font-semibold">Product</th>
                <th className="px-2 py-3 w-20 text-right font-semibold">MRP</th>
                <th className="px-2 py-3 w-20 text-center font-semibold">Cases</th>
                <th className="px-2 py-3 w-20 text-center font-semibold">Pcs</th>
                <th className="px-2 py-3 w-20 text-center font-semibold">Free</th>
                <th className="px-2 py-3 w-24 text-right font-semibold">Rate</th>
                <th className="px-2 py-3 w-24 text-right font-semibold">Discount ₹</th>
                <th className="px-2 py-3 w-20 text-right font-semibold">GST %</th>
                <th className="px-3 py-3 w-28 text-right font-semibold">Amount</th>
                <th className="px-3 py-3 w-28 text-right font-semibold">NET</th>
                <th className="px-2 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {summary.rows.map((row, idx) => {
                return (
                  <tr key={idx} className="align-middle hover:bg-slate-50/40">
                    <td className="px-3 py-2 text-center text-slate-400 font-medium">{idx + 1}</td>

                    {/* Product Code or Name Autocomplete */}
                    <td className="px-3 py-2 relative">
                      <input
                        ref={(el) => {
                          productRefs.current[idx] = el;
                        }}
                        type="text"
                        value={row.productQuery}
                        onFocus={() => {
                          setActiveProductRow(idx);
                          setHighlightedProductIdx(0);
                          updateProductDropdownRect(idx);
                        }}
                        onClick={() => {
                          setActiveProductRow(idx);
                          updateProductDropdownRect(idx);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, productQuery: val, productId: '' } : r
                            )
                          );
                          setActiveProductRow(idx);
                          setHighlightedProductIdx(0);
                          updateProductDropdownRect(idx);
                        }}
                        onKeyDown={(e) => {
                          const list = getProductMatches(row.productQuery);
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setActiveProductRow(idx);
                            setHighlightedProductIdx((h) =>
                              Math.min(h + 1, Math.max(0, list.length - 1))
                            );
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setHighlightedProductIdx((h) => Math.max(0, h - 1));
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            const exactSku = list.find(
                              (p) => p.sku?.toLowerCase() === row.productQuery.trim().toLowerCase()
                            );
                            const picked = exactSku || list[highlightedProductIdx] || list[0];
                            if (picked) selectProductForRow(idx, picked);
                          } else if (e.key === 'Escape') {
                            setActiveProductRow(null);
                          }
                        }}
                        placeholder="Code or product name…"
                        className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24] focus:ring-2 focus:ring-[#8B1D24]/15"
                      />
                    </td>

                    {/* MRP */}
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.mrp}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, mrp: e.target.value } : r))
                          )
                        }
                        className="w-full h-9 px-2 text-right text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* Cases */}
                    <td className="px-2 py-2">
                      <input
                        ref={(el) => {
                          casesRefs.current[idx] = el;
                        }}
                        type="number"
                        min="0"
                        value={row.cases}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((r, i) => {
                              if (i !== idx) return r;
                              if (val === '') {
                                return { ...r, cases: '', looseUnits: '' };
                              }
                              const p = r.productId ? productMap.get(r.productId) : null;
                              const upc = Math.max(1, Number(p?.unitsPerCase || r.unitsPerCase || 1));
                              const casesNum = Math.max(0, Number(val));
                              return {
                                ...r,
                                cases: val,
                                looseUnits: String(round2(casesNum * upc)),
                              };
                            })
                          );
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            pcsRefs.current[idx]?.focus();
                            pcsRefs.current[idx]?.select();
                          }
                        }}
                        placeholder="0"
                        className="w-full h-9 px-2 text-center text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* Pcs */}
                    <td className="px-2 py-2">
                      <input
                        ref={(el) => {
                          pcsRefs.current[idx] = el;
                        }}
                        type="number"
                        min="0"
                        value={row.looseUnits}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((r, i) => {
                              if (i !== idx) return r;
                              if (val === '') {
                                return { ...r, looseUnits: '', cases: '' };
                              }
                              const p = r.productId ? productMap.get(r.productId) : null;
                              const upc = Math.max(1, Number(p?.unitsPerCase || r.unitsPerCase || 1));
                              const pcsNum = Math.max(0, Number(val));
                              return {
                                ...r,
                                looseUnits: val,
                                cases: String(Math.floor(pcsNum / upc)),
                              };
                            })
                          );
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addLineAndFocus(idx);
                          }
                        }}
                        placeholder="0"
                        className="w-full h-9 px-2 text-center text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* Free */}
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        value={row.freeUnits}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, freeUnits: e.target.value } : r))
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addLineAndFocus(idx);
                          }
                        }}
                        placeholder="0"
                        className="w-full h-9 px-2 text-center text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* Rate */}
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.rate}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, rate: e.target.value } : r))
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addLineAndFocus(idx);
                          }
                        }}
                        className="w-full h-9 px-2 text-right text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* Discount ₹ */}
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.discountAmount}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, discountAmount: e.target.value } : r
                            )
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addLineAndFocus(idx);
                          }
                        }}
                        placeholder="0.00"
                        className="w-full h-9 px-2 text-right text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* GST % */}
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={row.gstRate}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, gstRate: e.target.value } : r))
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addLineAndFocus(idx);
                          }
                        }}
                        placeholder="0"
                        className="w-full h-9 px-2 text-right text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#8B1D24]"
                      />
                    </td>

                    {/* Amount (Taxable) */}
                    <td className="px-3 py-2 text-right font-medium text-slate-700">
                      {formatINR(row.taxableValue)}
                    </td>

                    {/* NET (Total with GST) */}
                    <td className="px-3 py-2 text-right font-bold text-slate-900">
                      {formatINR(row.lineNet)}
                    </td>

                    {/* Delete Row */}
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        aria-label="Remove line"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#8B1D24] hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Table Footer Bar */}
        <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={() => addLineAndFocus(items.length - 1)}
            className="inline-flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 text-[#8B1D24] h-8 px-3 rounded-lg text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add line
          </button>

          <div className="text-xs font-semibold text-slate-700 tabular-nums">
            Total Cas/Pcs{' '}
            <span className="font-bold text-slate-900 ml-1">
              {summary.totalCases}/{summary.totalPcs}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Section: Invoice Discount + Sticky Summary Card */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
        {/* Left Card: Less discount on invoice */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Less discount on invoice
            </label>
            <select
              value={invoiceDiscountType}
              onChange={(e) => {
                setInvoiceDiscountType(e.target.value);
                if (e.target.value === 'NONE') setInvoiceDiscountValue('');
              }}
              className="h-9 px-3 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#8B1D24]"
            >
              <option value="NONE">No discount</option>
              <option value="AMOUNT">Amount (₹)</option>
              <option value="PERCENT">Percent (%)</option>
            </select>

            {invoiceDiscountType !== 'NONE' && (
              <input
                type="number"
                step="0.01"
                min="0"
                max={invoiceDiscountType === 'PERCENT' ? 100 : undefined}
                value={invoiceDiscountValue}
                onChange={(e) => setInvoiceDiscountValue(e.target.value)}
                placeholder={invoiceDiscountType === 'PERCENT' ? 'e.g. 2.5%' : 'e.g. 150.00'}
                className="w-36 h-9 px-3 text-xs border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-[#8B1D24]"
              />
            )}
          </div>

          {selectedShop && (
            <div className="text-xs text-slate-500 pt-3 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-1">
              <span>
                Party: <strong className="text-slate-800">{selectedShop.name}</strong>
              </span>
              <span>
                GSTIN:{' '}
                <strong className="font-mono text-slate-800">
                  {selectedShop.gstin || 'Unregistered (B2C)'}
                </strong>
              </span>
              <span>
                Tax Mode:{' '}
                <strong className="text-slate-800">
                  {isIntraState ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* Right Sticky Summary Card */}
        <div className="lg:sticky lg:top-[100px] rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
          <div className="space-y-2 text-xs tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>Gross Amount</span>
              <span className="font-medium text-slate-900">{formatINR(summary.grossAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Less Discount</span>
              <span className="font-medium text-slate-900">
                -{Number(summary.totalDiscount || 0).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>
                {isIntraState ? 'Add GST (CGST + SGST)' : 'Add GST (IGST)'}
              </span>
              <span className="font-medium text-slate-900">{formatINR(summary.totalTax)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Rounded Off</span>
              <span className="font-medium text-slate-900">
                {summary.roundOff >= 0 ? '+' : ''}
                {Number(summary.roundOff || 0).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Highlighted Total Banner */}
          <div className="rounded-xl bg-red-50/80 px-4 py-3 text-[#8B1D24]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold">Total</span>
              <span className="text-2xl font-bold tabular-nums">{formatINR(summary.grandTotal)}</span>
            </div>
            <p className="text-[11px] font-medium text-[#8B1D24]/80 mt-1">
              {numberToIndianWords(summary.grandTotal)}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting || loading}
              onClick={() => submitInvoice({ andPrint: true })}
              className="w-full h-12 px-4 rounded-xl bg-[#8B1D24] hover:bg-[#73161C] text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-between disabled:opacity-60"
            >
              <span className="flex items-center gap-2">
                <Printer className="w-4 h-4" />
                {submitting ? 'Saving...' : 'Save & Print'}
              </span>
              <kbd className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-medium">Ctrl+P</kbd>
            </button>

            <button
              type="button"
              disabled={submitting || loading}
              onClick={() => submitInvoice({ andPrint: false })}
              className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors flex items-center justify-between disabled:opacity-60"
            >
              <span className="flex items-center gap-2">
                <Save className="w-4 h-4 text-slate-500" />
                Save
              </span>
              <kbd className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-500">
                Ctrl+S
              </kbd>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 text-center">
            After saving, the form clears for the next bill.{' '}
            <Link to="/invoices" className="font-semibold text-[#8B1D24] hover:underline">
              All invoices
            </Link>
          </p>
        </div>
      </div>

      {/* Print Modal after Save & Print */}
      <Modal
        open={Boolean(printInvoice)}
        onClose={() => setPrintInvoice(null)}
        title={`Invoice ${printInvoice?.invoiceNumber || ''}`}
        subtitle="Preview or print A4 Tax Invoice / 80mm Thermal Slip"
        maxWidth="max-w-4xl"
      >
        <InvoicePrintView invoice={printInvoice} company={activeCompany} />
      </Modal>

      {/* Portal Product Autocomplete Dropdown (prevents table overflow clipping) */}
      {activeProductRow !== null &&
        productDropdownRect &&
        createPortal(
          <div
            data-invoice-product-dropdown
            style={{
              position: 'fixed',
              top: productDropdownRect.top,
              left: productDropdownRect.left,
              width: productDropdownRect.width,
              zIndex: 50,
            }}
            className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
          >
            {(() => {
              const activeMatches = getProductMatches(items[activeProductRow]?.productQuery || '');
              if (activeMatches.length === 0) {
                return (
                  <div className="px-3 py-2.5 text-xs text-slate-400">
                    No matching products found
                  </div>
                );
              }
              return activeMatches.map((p, mIdx) => {
                const isHl = mIdx === highlightedProductIdx;
                return (
                  <button
                    key={p._id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectProductForRow(activeProductRow, p);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isHl ? 'bg-red-50 text-[#8B1D24]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{p.name}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {p.sku || '—'} · HSN {p.hsnCode || '—'} · {p.unitsPerCase || 1}/case
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold tabular-nums text-slate-800">
                        {formatINR(p.rate)}
                      </p>
                      <p className="text-[10px] text-slate-400">Stock: {p.stockQty ?? 0}</p>
                    </div>
                  </button>
                );
              });
            })()}
          </div>,
          document.body
        )}
    </div>
  );
}
