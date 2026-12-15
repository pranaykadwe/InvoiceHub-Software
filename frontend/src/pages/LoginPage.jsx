import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  FileText,
  Filter,
  FileDown,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const openDemo = async () => {
    setLoading(true);
    setError('');
    try {
      await login('', '', true);
      navigate('/dashboard', { replace: true });
    } catch {
      setError('Could not open the demo. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedId = identifier.trim();
    if (!trimmedId) {
      setError('Please enter your email or 10-digit mobile number.');
      return;
    }
    if (!trimmedId.includes('@')) {
      const digits = trimmedId.replace(/\D/g, '');
      const cleanDigits = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
      if (!/^\d{10}$/.test(cleanDigits)) {
        setError('Please enter a valid 10-digit Indian mobile number or email address.');
        return;
      }
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await login(trimmedId, password);
      navigate('/dashboard');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Authentication failed. Please check your credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh bg-[#FAF7F5]">
      {/* LEFT PANEL: Exact 52% Dark Gradient & Laptop Mockup */}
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
            />
          </div>
        </div>
      </section>

      {/* RIGHT PANEL: Exact Login Card */}
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-[480px]">
          <div className="rounded-2xl border border-slate-200/70 bg-white px-5 py-7 shadow-xl shadow-slate-200/60 sm:px-10 sm:py-10">
            {__INVOICEHUB_SHOWCASE__ ? (
              <>
                <div className="mb-6 flex items-center gap-2 font-bold tracking-tight text-slate-900 lg:hidden">
                  <img src="/brand/logo-mark.png" width="32" height="32" alt="" />
                  <span className="text-xl">Invoice<span className="text-[#8B1D24]">Hub</span></span>
                </div>
                <p className="text-sm font-semibold text-[#8B1D24]">InvoiceHub demo</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Deccan Pantry</h2>
                <p className="mt-3 leading-6 text-slate-600">
                  Explore a distributor’s day in Pune. Open an invoice, check a shop’s balance or see what’s left in stock.
                </p>
                <dl className="my-7 grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-200 py-5 text-center">
                  {[[12, 'Shops'], [84, 'Invoices'], [3, 'Routes']].map(([value, label]) => (
                    <div key={label} className="flex flex-col-reverse gap-1">
                      <dt className="text-xs font-medium text-slate-600">{label}</dt>
                      <dd className="text-2xl font-semibold tabular-nums text-slate-900">{value}</dd>
                    </div>
                  ))}
                </dl>
                <button type="button" onClick={openDemo} disabled={loading}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#8B1D24] px-4 py-3.5 font-semibold text-white shadow-sm transition hover:bg-[#71161d] disabled:opacity-70">
                  {loading ? 'Opening workspace…' : 'Explore demo'} <ArrowRight size={18} aria-hidden="true" />
                </button>
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
                <p className="mt-4 text-center text-sm text-slate-600">Fictional data · Read-only access</p>
              </>
            ) : (
              <>
                <h2 className="text-[28px] font-bold tracking-tight text-slate-900 sm:text-[32px]">
                  Welcome Back
                </h2>
                <p className="mt-1 text-slate-500">Login to your account to continue</p>

                {error && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <form className="mt-7 space-y-5" onSubmit={handleSubmit} noValidate>
                  <div className="min-w-0">
                    <label
                      htmlFor="identifier"
                      className="mb-1.5 flex items-center gap-1 text-[13px] font-medium text-slate-700"
                    >
                      Email or Mobile Number
                    </label>
                    <div className="relative flex">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                        <Mail className="h-[18px] w-[18px]" />
                      </span>
                      <input
                        id="identifier"
                        name="identifier"
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Email, or 10-digit mobile number"
                        className="block h-12 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-[0_1px_0_rgb(16_20_29/0.02)] transition-colors focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label htmlFor="password" className="text-[13px] font-medium text-slate-700">
                        Password
                      </label>
                      <Link className="text-[13px] font-medium text-[#8B1D24] hover:underline" to="/forgot-password">
                        Forgot Password?
                      </Link>
                    </div>
                    <div className="relative flex">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                        <Lock className="h-[18px] w-[18px]" />
                      </span>
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="block h-12 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-[0_1px_0_rgb(16_20_29/0.02)] transition-colors focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                      />
                      <span className="absolute inset-y-0 right-2 flex items-center">
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="rounded-md p-1.5 text-slate-400 hover:text-slate-700"
                          aria-label="Show password"
                        >
                          {showPassword ? (
                            <EyeOff className="h-[18px] w-[18px]" />
                          ) : (
                            <Eye className="h-[18px] w-[18px]" />
                          )}
                        </button>
                      </span>
                    </div>
                  </div>

                  <label
                    htmlFor="remember-me"
                    className="inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-slate-700"
                  >
                    <input
                      id="remember-me"
                      type="checkbox"
                      name="remember"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#8B1D24] focus-visible:ring-2 focus-visible:ring-[#8B1D24]/30"
                    />
                    Remember me
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-12 w-full shrink-0 cursor-pointer select-none items-center justify-between gap-2 whitespace-nowrap rounded-xl bg-[#8B1D24] px-5 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="flex-1 text-center">{loading ? 'Logging in...' : 'Login'}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </form>

                <p className="mt-7 text-center text-sm text-slate-600">
                  Don&apos;t have an account?{' '}
                  <Link className="font-semibold text-[#8B1D24] hover:underline" to="/register">
                    Register new company
                  </Link>
                </p>
              </>
            )}
          </div>

          {/* Trust Badges */}
          <ul className="mt-8 grid grid-cols-3 gap-2 text-xs text-slate-600 sm:text-sm">
            <li className="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
              <ShieldCheck className="h-6 w-6 shrink-0 text-slate-700" />
              Secure Access
            </li>
            <li className="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
              <Building2 className="h-6 w-6 shrink-0 text-slate-700" />
              Multi-Company Management
            </li>
            <li className="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
              <FileDown className="h-6 w-6 shrink-0 text-slate-700" />
              PDF Export Ready
            </li>
          </ul>

          {/* Footer */}
          <p className="mt-8 text-center text-xs text-slate-500">
            © 2026 Foremark Technologies. All rights reserved. ·{' '}
            <a
              href="https://foremarktechnologies.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#8B1D24] underline-offset-2 hover:underline"
            >
              Made by Foremark Technologies
            </a>
          </p>
          <p className="mt-2 text-center text-xs text-slate-500">
            <Link className="hover:text-[#8B1D24] hover:underline" to="/privacy">
              Privacy Policy
            </Link>{' '}
            ·{' '}
            <Link className="hover:text-[#8B1D24] hover:underline" to="/delete-account">
              Delete Account
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
