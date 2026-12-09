import { Link } from 'react-router-dom';
import { ChevronRight, User, Mail, Shield, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, activeCompany, companies } = useAuth();
  const initial = user?.name?.trim()?.charAt(0)?.toUpperCase() || 'A';

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-800">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium text-slate-700">My Profile</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
          My Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Your account details and active InvoiceHub workspace access.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-800 text-lg font-bold text-white">
            {initial}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">{user?.name || 'Admin User'}</h2>
            <p className="text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2 text-sm">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <User className="h-3.5 w-3.5" />
              Full Name
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">{user?.name || '—'}</dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Mail className="h-3.5 w-3.5" />
              Email Address
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">{user?.email || '—'}</dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Shield className="h-3.5 w-3.5" />
              Role
            </dt>
            <dd className="mt-1 font-semibold capitalize text-slate-900">
              {user?.role === 'admin' ? 'Admin' : user?.role || 'Admin'}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Building2 className="h-3.5 w-3.5" />
              Active Company ({companies?.length || 1} total)
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {activeCompany?.name || 'No company selected'}
            </dd>
            {activeCompany?.gstin && (
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                GSTIN: {activeCompany.gstin}
              </p>
            )}
          </div>
        </dl>

        <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
          <Link
            to="/companies"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm hover:bg-[#73161C]"
          >
            <Building2 className="h-4 w-4" />
            Manage Companies
          </Link>
        </div>
      </div>
    </div>
  );
}
