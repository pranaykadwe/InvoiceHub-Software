import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ArrowLeft,
  Printer,
  Download,
  IndianRupee,
  MoreVertical,
  FileText,
  Wallet,
  Pencil,
  Copy,
  Ban,
  History,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { toInputDate } from '../utils/formatters';
import Modal from '../components/Modal';

const formatCurrency = (val) =>
  `₹ ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDateLong = (dateValue) => {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatRelativeTime = (dateValue) => {
  if (!dateValue) return '';
  const ts = new Date(dateValue).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatDateLong(ts);
};

const getStatusBadge = (invoice) => {
  if (!invoice) return { label: 'Pending', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' };
  const s = invoice.status;
  if (s === 'PAID') {
    return { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15' };
  }
  if (s === 'CANCELLED') {
    return { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' };
  }
  if (
    s === 'OVERDUE' ||
    (invoice.dueDate &&
      new Date(invoice.dueDate) < new Date() &&
      Number(invoice.balanceDue || 0) > 0)
  ) {
    return { label: 'Overdue', cls: 'bg-red-50 text-red-700 ring-red-600/20' };
  }
  if (s === 'PARTIAL') {
    return { label: 'Partially Paid', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' };
  }
  return { label: 'Pending', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' };
};

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeCompany, user } = useAuth();

  const [invoice, setInvoice] = useState(null);
  const [company, setCompany] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pdfNonce, setPdfNonce] = useState(0);
  const iframeRef = useRef(null);

  // Record Payment modal
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(toInputDate());
  const [payMode, setPayMode] = useState('Cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payError, setPayError] = useState('');

  // Cancel confirmation modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    const closeMenu = () => setMoreMenuOpen(false);
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);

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

  const loadInvoice = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorBanner('');
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      const res = await requestWithRetry(() => api.get(`/invoices/${id}`, { params }));
      setInvoice(res.data?.invoice || null);
      setCompany(res.data?.company || activeCompany || null);
      setActivities(res.data?.activities || []);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load invoice details.');
    } finally {
      setLoading(false);
    }
  }, [id, activeCompany, requestWithRetry]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const pdfInvoiceId = invoice?._id;
  const activeCompanyId = activeCompany?._id || '';
  useEffect(() => {
    if (!pdfInvoiceId) { setPdfPreviewUrl(''); return undefined; }
    let current = true;
    let objectUrl = '';
    setPdfPreviewUrl('');
    api.get(`/invoices/${pdfInvoiceId}/pdf`, {
      params: { preview: 1 }, responseType: 'blob',
      ...(activeCompanyId ? { headers: { 'x-company-id': activeCompanyId } } : {}),
    }).then(({ data }) => {
      if (!current) return;
      objectUrl = URL.createObjectURL(data);
      setPdfPreviewUrl(objectUrl);
    }).catch(() => {
      if (current) setErrorBanner('Could not load the invoice PDF. Please try again.');
    });
    return () => { current = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [pdfInvoiceId, activeCompanyId, pdfNonce]);
  const pdfDownloadUrl = pdfPreviewUrl;

  const handlePrint = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      // Fallback to opening PDF tab
    }
    if (pdfPreviewUrl) window.open(pdfPreviewUrl, '_blank', 'noopener,noreferrer');
  };

  const openPaymentModal = () => {
    if (!invoice) return;
    setPayAmount(String(Number(invoice.balanceDue || 0)));
    setPayDate(toInputDate());
    setPayMode('Cash');
    setPayRef('');
    setPayNotes('');
    setPayError('');
    setPaymentOpen(true);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!invoice) return;
    setPaySubmitting(true);
    setPayError('');
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      const res = await api.post(
        `/invoices/${invoice._id}/payments`,
        {
          amount: Number(payAmount),
          date: payDate,
          mode: payMode,
          referenceNumber: payRef,
          notes: payNotes,
        },
        { params }
      );
      setInvoice(res.data?.invoice || invoice);
      setActivities(res.data?.activities || activities);
      setPaymentOpen(false);
      setPdfNonce((n) => n + 1);
      setSuccessBanner('Payment recorded successfully.');
      setTimeout(() => setSuccessBanner(''), 3500);
    } catch (err) {
      setPayError(err?.response?.data?.message || 'Failed to record payment.');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleCancelInvoice = async () => {
    if (!invoice) return;
    setCancelling(true);
    setErrorBanner('');
    try {
      const params = activeCompany?._id ? { _company: activeCompany._id } : undefined;
      const res = await api.patch(`/invoices/${invoice._id}/cancel`, {}, { params });
      setInvoice(res.data?.invoice || invoice);
      setActivities(res.data?.activities || activities);
      setCancelOpen(false);
      setPdfNonce((n) => n + 1);
      setSuccessBanner(`Invoice ${invoice.invoiceNumber} cancelled and stock restored.`);
      setTimeout(() => setSuccessBanner(''), 3500);
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to cancel invoice.');
      setCancelOpen(false);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-5 animate-pulse">
        <div className="h-8 w-64 rounded bg-slate-200" />
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="h-[72dvh] rounded-xl border border-slate-200/80 bg-white" />
          <div className="space-y-5">
            <div className="h-64 rounded-xl border border-slate-200/80 bg-white" />
            <div className="h-44 rounded-xl border border-slate-200/80 bg-white" />
          </div>
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="mx-auto max-w-[1600px]">
        <div className="card p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-red-500" />
          <p className="text-base font-semibold text-slate-900">
            {errorBanner || 'Invoice not found'}
          </p>
          <Link
            to="/invoices"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Invoices
          </Link>
        </div>
      </div>
    );
  }

  const badge = getStatusBadge(invoice);
  const creatorName = invoice.creatorName || invoice.createdBy?.name || 'Admin';
  const principalName = invoice.principalId?.name || company?.name || '—';
  const companyName = company?.name || activeCompany?.name || '—';
  const isCancelled = invoice.status === 'CANCELLED';
  const canCancelInvoice = !isCancelled && Number(invoice.amountPaid || 0) === 0 && ['admin', 'manager'].includes(user?.role);
  const canRecordPayment = ['admin', 'manager', 'staff', 'accountant'].includes(user?.role) && !isCancelled && Number(invoice.balanceDue || 0) > 0;

  let totalCases = 0;
  let totalLoose = 0;
  for (const item of invoice.items || []) {
    totalCases += Number(item.cases || 0);
    totalLoose += Number(item.looseUnits || 0);
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Breadcrumb */}
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-slate-800">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <Link to="/invoices" className="hover:text-slate-800">
          Invoices
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">{invoice.invoiceNumber}</span>
      </nav>

      {/* Page Header */}
      <div className="mb-5 flex flex-col gap-4 sm:mb-6 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex items-start gap-3">
          <Link
            to="/invoices"
            aria-label="Back to invoices"
            className="mt-1 hidden rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 sm:block"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                Invoice {invoice.invoiceNumber}
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${badge.cls}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Created on {formatDateLong(invoice.createdAt || invoice.invoiceDate)} by{' '}
              {creatorName} · {principalName} · {companyName}
            </p>
          </div>
        </div>

        {/* Right Action Buttons */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 text-slate-500" />
            Print
          </button>

          <a
            href={pdfDownloadUrl || undefined}
            aria-disabled={!pdfDownloadUrl}
            download={`${invoice.invoiceNumber}.pdf`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Download PDF
          </a>

          {canRecordPayment && (
            <button
              type="button"
              onClick={openPaymentModal}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#74161c]"
            >
              <IndianRupee className="h-4 w-4" />
              Record Payment
            </button>
          )}

          <div
            className="relative"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="More actions"
              onClick={() => setMoreMenuOpen((o) => !o)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition-colors hover:bg-slate-50"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <a
                  href={pdfPreviewUrl || undefined}
                  aria-disabled={!pdfPreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMoreMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  Open PDF in new tab
                </a>
                {!isCancelled && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      navigate(`/invoices/${invoice._id}/edit`);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5 text-slate-400" />
                    Edit Invoice
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    navigate(`/invoices/new?duplicate=${invoice._id}`);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  Repeat this order
                </button>
                {canCancelInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setCancelOpen(true);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Cancel Invoice
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {successBanner && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successBanner}</span>
        </div>
      )}

      {errorBanner && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* 2-Column Content Grid */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left Column: Embedded PDF Preview */}
        <div className="card overflow-hidden">
          <iframe
            ref={iframeRef}
            src={pdfPreviewUrl || undefined}
            title={`Invoice ${invoice.invoiceNumber}`}
            className="h-[78dvh] min-h-[480px] w-full border-0 bg-slate-100"
          />
        </div>

        {/* Right Column: 4 Cards */}
        <div className="space-y-5">
          {/* Card 1: Bill details */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
                <FileText className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Bill details</h2>
            </div>

            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              {[
                { label: 'Principal', value: principalName },
                { label: 'Shop', value: invoice.shopName || '—' },
                { label: 'Date', value: formatDateLong(invoice.invoiceDate) },
                { label: 'Salesman', value: invoice.salesmanId?.name || '—' },
                { label: 'Beat', value: invoice.beatId?.name || '—' },
                { label: 'Vehicle', value: invoice.vehicleId?.vehicleNumber || '—' },
                {
                  label: 'Lines',
                  value: `${(invoice.items || []).length} · Cas/Pcs ${totalCases}/${totalLoose}`,
                },
                {
                  label: 'Total',
                  value: (
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatCurrency(invoice.grandTotal)}
                    </span>
                  ),
                },
              ].map((row) => (
                <div key={row.label} className="flex items-start gap-3 py-2.5">
                  <dt className="w-28 shrink-0 text-slate-500">{row.label}</dt>
                  <dd className="min-w-0 flex-1 font-medium text-slate-800">{row.value}</dd>
                </div>
              ))}
            </dl>

            <details className="mt-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700 hover:text-[#8B1D24]">
                Lines ({(invoice.items || []).length})
              </summary>
              <div className="mt-2.5 divide-y divide-slate-200/70">
                {(invoice.items || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate text-slate-700">
                      {item.productName} · {item.cases || 0}-{item.looseUnits || 0}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                      {formatCurrency(item.totalAmount)}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          </div>

          {/* Card 2: Payment Information */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
                <Wallet className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Payment Information</h2>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Paid</p>
                <p className="mt-0.5 font-semibold tabular-nums text-emerald-700">
                  {formatCurrency(invoice.amountPaid)}
                </p>
              </div>
              <div className="rounded-lg bg-amber-50 p-3">
                <p className="text-xs text-amber-700">Balance Due</p>
                <p className="mt-0.5 font-semibold tabular-nums text-amber-800">
                  {formatCurrency(invoice.balanceDue)}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!canRecordPayment}
              onClick={openPaymentModal}
              className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IndianRupee className="h-4 w-4 text-slate-500" />
              {isCancelled
                ? 'Invoice Cancelled'
                : Number(invoice.balanceDue || 0) <= 0
                ? 'Fully Paid'
                : 'Record Payment'}
            </button>
          </div>

          {/* Card 3: Invoice Actions */}
          <div className="card p-4 sm:p-5">
            <h2 className="text-base font-semibold text-slate-900">Invoice Actions</h2>

            <div className="mt-4 grid gap-2">
              <a
                href={pdfPreviewUrl || undefined}
                  aria-disabled={!pdfPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <FileText className="h-4 w-4 text-slate-500" />
                View PDF
              </a>

              <button
                type="button"
                disabled={isCancelled}
                onClick={() => navigate(`/invoices/${invoice._id}/edit`)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Pencil className="h-4 w-4 text-slate-500" />
                Edit Invoice
              </button>

              <button
                type="button"
                onClick={() => navigate(`/invoices/new?duplicate=${invoice._id}`)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Copy className="h-4 w-4 text-slate-500" />
                Repeat this order
              </button>

              {canCancelInvoice && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                >
                  <Ban className="h-4 w-4" />
                  Cancel Invoice
                </button>
              )}
            </div>
          </div>

          {/* Card 4: Activity */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-[#8B1D24]">
                <History className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Activity</h2>
                <p className="text-xs text-slate-500">Audit trail for this invoice</p>
              </div>
            </div>

            <div className="mt-4 space-y-4 border-l border-slate-200 pl-5">
              {activities.length === 0 ? (
                <p className="text-xs text-slate-400">No recorded events yet.</p>
              ) : (
                activities.map((act, idx) => (
                  <div key={idx} className="relative">
                    <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#8B1D24]" />
                    <p className="text-sm font-medium text-slate-900">{act.action}</p>
                    {act.note && <p className="text-xs text-slate-500">{act.note}</p>}
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {act.actorName || 'Admin'} · {formatRelativeTime(act.timestamp)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        title={`Record Payment · ${invoice.invoiceNumber}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs">
            <span className="text-amber-800">Remaining Balance Due</span>
            <span className="font-bold tabular-nums text-amber-900">
              {formatCurrency(invoice.balanceDue)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Amount (₹)<span className="text-red-600">*</span>
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                max={Number(invoice.balanceDue || 0)}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums focus:border-[#8B1D24] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Date<span className="text-red-600">*</span>
              </label>
              <input
                required
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Mode</label>
              <select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#8B1D24] focus:outline-none"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Reference No.
              </label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UTR / Cheque no."
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Note</label>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="Optional payment remarks"
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-[#8B1D24] focus:outline-none"
            />
          </div>

          {payError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{payError}</p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setPaymentOpen(false)}
              className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={paySubmitting}
              className="h-10 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white hover:bg-[#74161c] disabled:opacity-60"
            >
              {paySubmitting ? 'Saving…' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Invoice Confirmation Modal */}
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Cancel Invoice ${invoice.invoiceNumber}?`}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Cancelling this invoice will restore deducted stock back to product inventory and clear
            any remaining unpaid balance due on{' '}
            <strong className="text-slate-900">{invoice.shopName}</strong>. This action cannot be
            undone.
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Keep Invoice
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancelInvoice}
              className="h-10 rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            >
              {cancelling ? 'Cancelling…' : 'Confirm Cancel'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
