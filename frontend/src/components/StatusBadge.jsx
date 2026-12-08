const STYLES = {
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
  UNPAID: 'bg-slate-100 text-slate-700 border-slate-200',
  OVERDUE: 'bg-rose-50 text-[#7F1D2E] border-rose-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  CONVERTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
  INTRA_STATE: 'bg-blue-50 text-blue-700 border-blue-200',
  INTER_STATE: 'bg-purple-50 text-purple-700 border-purple-200',
  INWARD: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OUTWARD: 'bg-rose-50 text-[#7F1D2E] border-rose-200',
};

const LABELS = {
  INTRA_STATE: 'CGST + SGST',
  INTER_STATE: 'IGST',
};

export default function StatusBadge({ status, label }) {
  const cls = STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}
    >
      {label || LABELS[status] || status}
    </span>
  );
}
