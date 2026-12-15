import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, CreditCard, LockKeyhole, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

const BillingContext = createContext(null);
export const useBilling = () => useContext(BillingContext);
export const pricingUrl = 'https://invoicehub.foremark.in/pricing';
export const planButton = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#8B1D24] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#73161C] focus-visible:outline-offset-2';

export function UpgradeLink({ children = 'Upgrade plan' }) {
  return <a className={planButton} href={pricingUrl} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={16} aria-hidden="true" /></a>;
}

function restriction(data) {
  if (!data) return null;
  if (!data.plan) return { title: 'No active plan', message: 'This workspace is read-only. Choose a plan to create invoices and update records.' };
  if (data.usage.month >= data.plan.monthly) return { title: 'Monthly invoice limit reached', message: 'You can issue invoices again next month, or choose a higher allowance.' };
  if (data.usage.today >= data.plan.daily) return { title: 'Daily invoice limit reached', message: 'You can issue invoices again tomorrow, or choose a higher allowance.' };
  return null;
}

function PlanDialog({ notice, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="plan-dialog-title" aria-describedby="plan-dialog-copy" onCancel={onClose}
      className="fixed inset-0 m-auto w-[min(27rem,calc(100%-2rem))] max-w-[92vw] rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-900/45">
      <div className="mb-5 flex items-center justify-between"><CreditCard className="text-[#8B1D24]" />
        <button type="button" onClick={onClose} aria-label="Close plan notice" className="rounded p-2 hover:bg-slate-100"><X size={19} /></button>
      </div>
      <h2 id="plan-dialog-title" className="text-xl font-bold">{notice.title}</h2>
      <p id="plan-dialog-copy" className="mt-2 text-sm leading-6 text-slate-600">{notice.message}</p>
      <div className="mt-6 flex flex-wrap items-center gap-4"><UpgradeLink /><Link onClick={onClose} className="text-sm font-semibold text-slate-700 underline" to="/profile#billing">Plan &amp; payments</Link></div>
    </dialog>
  );
}

export default function WorkspaceBilling({ companyId, children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [formWasOpen, setFormWasOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const openedFor = useRef('');
  const request = useRef(0);
  const refresh = useCallback(async () => {
    if (!companyId) return;
    const version = ++request.current;
    try {
      const response = await api.get('/billing');
      if (version === request.current && response.data.companyId === companyId) {
        setData(response.data);
        setError('');
      }
    } catch {
      if (version === request.current) setError('Could not load the subscription. Try again.');
    }
  }, [companyId]);
  useEffect(() => {
    refresh();
    const interval = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    const handleBlock = event => {
      if (String(event.detail.companyId) !== companyId) return;
      setNotice({ title: event.detail.code === 'PLAN_REQUIRED' ? 'No active plan' : 'Invoice limit reached', message: event.detail.message });
      refresh();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('invoicehub:billing-block', handleBlock);
    window.addEventListener('invoicehub:usage-changed', refresh);
    return () => {
      request.current++;
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('invoicehub:billing-block', handleBlock);
      window.removeEventListener('invoicehub:usage-changed', refresh);
    };
  }, [refresh]);
  const block = restriction(data);
  const isNew = pathname.replace(/\/$/, '') === '/invoices/new';
  const blockTitle = block?.title;
  const blockMessage = block?.message;
  useEffect(() => {
    if (!isNew) { setFormWasOpen(false); openedFor.current = ''; return; }
    if (data && !blockTitle) { setFormWasOpen(true); openedFor.current = ''; return; }
    if (!blockTitle || formWasOpen) return;
    if (openedFor.current === blockTitle) return;
    openedFor.current = blockTitle;
    setNotice({ title: blockTitle, message: blockMessage });
  }, [isNew, blockTitle, blockMessage, formWasOpen, data]);
  return (
    <BillingContext.Provider value={{ data, error, refresh }}>
      {user?.showcase && (
        <aside className="no-print mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <span className="inline-flex items-center gap-2 font-semibold text-[#8B1D24]"><LockKeyhole size={16} />Read-only demo</span>
          <span>All records are fictional. Changes won’t be saved.</span>
          <Link to="/invoices" className="ml-auto font-semibold text-slate-800 hover:underline">Browse invoices →</Link>
        </aside>
      )}
      {block && pathname !== '/profile' && (
        <aside className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
          <span className="flex items-center gap-2 font-medium text-slate-800"><LockKeyhole size={16} className="text-[#8B1D24]" />{block.title}{!data.plan && ' · Read-only workspace'}</span>
          <Link to="/profile#billing" className="font-semibold text-[#8B1D24] hover:underline">Plan &amp; payments →</Link>
        </aside>
      )}
      {isNew && !formWasOpen && (!data || block) ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-bold">New invoice</h1>
          <p className="my-3 text-sm text-slate-600">{error || block?.message || 'Checking your invoice allowance…'}</p>
          {error ? <button onClick={refresh} className={planButton}>Try again</button> : block && <UpgradeLink />}
        </section>
      ) : children}
      {notice && <PlanDialog notice={notice} onClose={() => setNotice(null)} />}
    </BillingContext.Provider>
  );
}
