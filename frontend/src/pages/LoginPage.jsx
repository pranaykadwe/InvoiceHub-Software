import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ShieldCheck, ArrowRight, Eye, EyeOff, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('admin@invoicehub.in');
  const [password, setPassword] = useState('password123');
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [stateName, setStateName] = useState('Maharashtra');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, password, companyName, gstin, stateCode, stateName });
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setMode('login');
    setEmail('admin@invoicehub.in');
    setPassword('password123');
    setError('');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F8F9FA]">
      {/* Left Side: Branding, Headline & Dashboard Preview */}
      <div className="bg-[#161920] text-white p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden">
        {/* Subtle burgundy ambient accent */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-[#7F1D2E]/30 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-24 w-96 h-96 bg-[#8C1D38]/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#8C1D38] flex items-center justify-center font-bold text-lg shadow-lg">
              IH
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight block leading-none">InvoiceHub</span>
              <span className="text-xs text-slate-400">Multi-Company GST Portal</span>
            </div>
          </div>

          {/* Headline */}
          <div className="mt-12 max-w-lg">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs font-medium text-rose-200 border border-white/10">
              <Sparkles className="w-3.5 h-3.5 text-rose-300" />
              FMCG & Wholesale GST Distribution
            </span>
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight mt-4 leading-tight text-white">
              Manage Invoices Across Multiple Companies
            </h1>
            <p className="text-slate-400 text-sm lg:text-base mt-3 leading-relaxed">
              Switch seamlessly between GSTIN entities, auto-compute CGST/SGST & IGST, convert field
              sales orders, and reconcile shop credit ledgers in real time.
            </p>
          </div>

          {/* Dashboard Preview Card */}
          <div className="mt-8 bg-[#1E222B] border border-white/10 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-[#7F1D2E] flex items-center justify-center">
                  <Building2 className="w-3.5 h-3.5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Demo Company</p>
                  <p className="text-[10px] text-slate-400 font-mono">GSTIN: 27AABCD1234E1Z5 · State 27</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                Live Preview
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="bg-white/5 rounded-lg p-3 border border-white/5">
                <p className="text-[10px] text-slate-400">Sales Value</p>
                <p className="text-sm font-bold text-white mt-0.5 tabular-nums">₹4,82,910</p>
              </div>
              <div className="bg-white/5 rounded-lg p-3 border border-white/5">
                <p className="text-[10px] text-slate-400">Active Shops</p>
                <p className="text-sm font-bold text-white mt-0.5 tabular-nums">6 Retailers</p>
              </div>
              <div className="bg-white/5 rounded-lg p-3 border border-white/5">
                <p className="text-[10px] text-slate-400">GSTR-1 Ready</p>
                <p className="text-sm font-bold text-emerald-300 mt-0.5">100% Synced</p>
              </div>
            </div>

            {/* Mini Burgundy Bar Chart Preview */}
            <div className="bg-white/5 rounded-lg p-3 border border-white/5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium text-slate-300">Monthly Invoice Trend</span>
                <span className="text-[10px] text-rose-300 font-medium">+18.4% MoM</span>
              </div>
              <div className="flex items-end gap-2 h-16 pt-2">
                {[38, 52, 46, 68, 82, 95].map((h, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-[#7F1D2E] to-[#A62644]"
                      style={{ height: `${h}%` }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-8 flex flex-wrap items-center gap-6 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Strict `x-company-id` Isolation
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            GSTR-1 & GSTR-3B Ready
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Atomic Stock Deduction
          </span>
        </div>
      </div>

      {/* Right Side: Clean Sign-In Form */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md bg-white border border-slate-200/80 rounded-2xl shadow-sm p-7 sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to InvoiceHub' : 'Create Company Account'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Access your multi-company GST billing & distribution workspace'
                : 'Register a new user and primary GSTIN company'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-[#7F1D2E] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rajesh Sharma"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Sunrise Traders"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN</label>
                    <input
                      type="text"
                      required
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="27AABCD1234E1Z5"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">State Code</label>
                    <input
                      type="text"
                      required
                      value={stateCode}
                      onChange={(e) => setStateCode(e.target.value)}
                      placeholder="27"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">State Name</label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Maharashtra"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@invoicehub.in"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7F1D2E]/20 focus:border-[#7F1D2E]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#7F1D2E] hover:bg-[#8C1D38] text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In to Portal' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#7F1D2E] shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-800">Demo Credentials Ready</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      admin@invoicehub.in / password123
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={fillDemo}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  Auto-fill
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 text-center text-xs text-slate-500">
            {mode === 'login' ? (
              <>
                Need a separate workspace?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="font-semibold text-[#7F1D2E] hover:underline"
                >
                  Register new company
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="font-semibold text-[#7F1D2E] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
