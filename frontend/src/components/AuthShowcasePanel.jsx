import { Building2, FileText, Filter, FileDown } from 'lucide-react';

export default function AuthShowcasePanel() {
  return (
    <section className="relative hidden w-[52%] overflow-hidden bg-[#12161f] lg:flex lg:flex-col">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(70% 55% at 85% 100%, rgba(194, 65, 12, 0.45) 0%, transparent 60%), radial-gradient(60% 50% at 0% 0%, rgba(138, 31, 50, 0.35) 0%, transparent 60%), linear-gradient(160deg, rgb(27, 32, 48) 0%, rgb(18, 22, 31) 100%)',
        }}
      />
      <div className="relative flex flex-1 flex-col px-12 pb-0 pt-12 xl:px-16">
        {/* Logo */}
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            alt="InvoiceHub"
            className="h-10 w-10 shrink-0 object-contain"
            src="/brand/logo-mark.png"
            onError={(e) => {
              e.currentTarget.src = 'https://invoicehub.techluminix.com/brand/logo-mark.png';
            }}
          />
          <div className="min-w-0 leading-none">
            <p className="text-[22px] font-extrabold tracking-tight text-white">
              Invoice<span className="text-[#e15b64]">Hub</span>
            </p>
            <p className="mt-1 truncate text-[7px] font-medium uppercase tracking-[0.04em] text-slate-400">
              Multi-company invoicing portal
            </p>
          </div>
        </div>

        {/* Heading & Subtitle */}
        <h1 className="mt-12 max-w-xl text-4xl font-bold leading-[1.1] tracking-tight text-white xl:text-5xl">
          Manage Invoices Across Multiple Companies
        </h1>
        <p className="mt-5 max-w-lg text-lg text-slate-300">
          Create, manage and track your invoices, clients and products — all in one place.
        </p>

        {/* 4 Feature Icons in Single Row */}
        <ul className="mt-9 grid max-w-xl grid-cols-4 gap-2">
          <li className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-white">
              <Building2 className="h-5 w-5" />
            </span>
            <span className="text-[13px] leading-snug text-slate-300">
              Multi-Company Support
            </span>
          </li>
          <li className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-white">
              <FileText className="h-5 w-5" />
            </span>
            <span className="text-[13px] leading-snug text-slate-300">
              Easy Invoice Creation
            </span>
          </li>
          <li className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-white">
              <Filter className="h-5 w-5" />
            </span>
            <span className="text-[13px] leading-snug text-slate-300">
              Advanced Filtering
            </span>
          </li>
          <li className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-white">
              <FileDown className="h-5 w-5" />
            </span>
            <span className="text-[13px] leading-snug text-slate-300">
              PDF Generation &amp; Download
            </span>
          </li>
        </ul>

        {/* Exact 3D Laptop Mockup */}
        <div className="relative mt-auto flex justify-center pt-8">
          <img
            alt="InvoiceHub dashboard on a laptop"
            className="w-full max-w-[640px] object-contain drop-shadow-2xl"
            src="/brand/login-mockup.png"
            onError={(e) => {
              e.currentTarget.src = 'https://invoicehub.techluminix.com/brand/login-mockup.png';
            }}
          />
        </div>
      </div>
    </section>
  );
}
