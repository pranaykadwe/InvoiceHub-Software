import { ArrowUpRight, CreditCard } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useBilling, UpgradeLink, planButton } from './WorkspaceBilling';

const number = new Intl.NumberFormat('en-IN');
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const displayDate = value => date.format(new Date(value));
const lastDay = value => date.format(new Date(new Date(value).getTime() - 1));

function Allowance({ label, used, limit }) {
  return <div className="rounded-lg border border-slate-200 p-4">
    <div className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-600">{label}</span><strong>{number.format(used)} / {number.format(limit)}</strong></div>
    <progress className="mt-3 block h-1.5 w-full accent-[#8B1D24]" max={limit} value={used} aria-label={label} />
  </div>;
}

export default function ProfileBilling({ company }) {
  const { data, error, refresh } = useBilling();
  const ref = useRef(null);
  useEffect(() => {
    refresh();
    if (window.location.hash === '#billing') ref.current?.scrollIntoView({ block: 'start' });
  }, [refresh]);
  return <section id="billing" ref={ref} className="mb-5 scroll-mt-20 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="billing-heading">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><div className="mb-1 flex items-center gap-2 text-sm text-slate-600"><CreditCard size={17} />{company?.name || 'Workspace'}</div>
        <h2 id="billing-heading" className="text-xl font-bold text-slate-900">Plan &amp; payments</h2></div><UpgradeLink />
    </div>
    {error && <p role="alert" className="mt-4 text-sm text-[#8B1D24]">{error} <button className="underline" onClick={refresh}>Retry</button></p>}
    {!data && !error && <p className="mt-4 text-sm text-slate-500">Loading subscription…</p>}
    {data && <>
      <div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-medium text-slate-500">Current plan</p>
        <h3 className="mt-1 text-lg font-bold">{data.plan?.name || 'No active plan'}</h3>
        <p className="mt-1 text-sm text-slate-600">{data.plan ? money.format(data.plan.monthlyPrice) + '/month indicative · Active through ' + lastDay(data.endsAt) + ' · Invoice allowances reset on India time.' : 'Your team can view existing records. A paid plan enables invoicing and workspace changes.'}</p>
      </div>
      {data.plan && <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Allowance label="Issued today" used={data.usage.today} limit={data.plan.daily} />
        <Allowance label="Issued this month" used={data.usage.month} limit={data.plan.monthly} />
      </div>}
      {!__INVOICEHUB_DEMO__ && (data.canManagePayment ? <div className="mt-5 border-t border-slate-100 pt-4">
        <h3 className="font-semibold text-slate-900">Subscription payments</h3>
        {!data.quotes.length && !data.payments.length && <p className="mt-1 text-sm leading-6 text-slate-600">No subscription payments yet. Choose a plan on the pricing page. Once Foremark confirms your quote, you can pay it here.</p>}
        {data.quotes.map(quote => <div key={quote.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-4">
          <div><strong>{quote.plan} · {money.format(quote.amountPaise / 100)}</strong><p className="text-sm text-slate-600">{displayDate(quote.startsAt)} – {lastDay(quote.endsAt)}</p></div>
          <a className={planButton} href={quote.checkoutUrl} target="_blank" rel="noopener noreferrer">Pay quote <ArrowUpRight size={16} /></a>
        </div>)}
        {data.payments.map(p => <div key={p.receipt} className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
          <div><strong>{p.plan} · Paid {displayDate(p.paidAt)}</strong><div className="text-xs text-slate-500">{p.receipt} · {displayDate(p.startsAt)} – {lastDay(p.endsAt)}</div></div><strong>{money.format(p.amountPaise / 100)}</strong>
        </div>)}
      </div> : <p className="mt-4 text-sm text-slate-600">Your workspace administrator manages subscription payments.</p>)}
    </>}
  </section>;
}
