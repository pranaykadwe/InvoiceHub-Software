import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Building2,
  Phone,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { INDIAN_STATES } from '../utils/formatters';
import AuthShowcasePanel from '../components/AuthShowcasePanel';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [stateName, setStateName] = useState('Maharashtra');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setTimeout(() => setResendTimer((t) => Math.max(0, t - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const handleGstinChange = (val) => {
    const upper = val.toUpperCase();
    setGstin(upper);
    if (upper.length >= 2) {
      const codePrefix = upper.slice(0, 2);
      const matchedState = INDIAN_STATES.find((s) => s.code === codePrefix);
      if (matchedState) {
        setStateCode(matchedState.code);
        setStateName(matchedState.name);
      }
    }
  };

  const handlePhoneChange = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 10);
    setPhone(digits);
    if (otpSent) {
      setOtpSent(false);
      setOtp('');
      setDevOtp('');
      setResendTimer(0);
    }
  };

  const handleSendOtp = async () => {
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number first.');
      return;
    }

    setError('');
    setSendingOtp(true);
    try {
      const { data } = await api.post('/auth/send-otp', {
        phone: cleanPhone,
        purpose: 'REGISTER',
      });
      setOtpSent(true);
      setDevOtp(data.devOtp || '');
      setResendTimer(30);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Could not send verification OTP. Please check your phone number.'
      );
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }
    if (!otpSent) {
      setError('Please click Send OTP and verify your 6-digit phone OTP first.');
      return;
    }
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your phone.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        fullName: name.trim(),
        phone: cleanPhone,
        password,
        companyName: companyName.trim(),
        gstin: gstin.trim().toUpperCase(),
        stateCode,
        stateName,
        otp: cleanOtp,
      });
      navigate('/dashboard');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Registration failed. Please check your OTP and details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh bg-[#FAF7F5]">
      <AuthShowcasePanel />

      <section className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-[480px]">
          <div className="w-full rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm sm:p-8">
            <div className="mb-5">
              <h2 className="text-2xl font-bold text-slate-900">Register New Company</h2>
              <p className="mt-1 text-sm text-slate-500">
                Create your admin account and primary GSTIN company
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-[#8B1D24]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rajesh Sharma"
                    className="w-full rounded-lg border border-slate-200 py-2 pl-10 pr-3.5 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Company Name</label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Sunrise Traders"
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">GSTIN</label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => handleGstinChange(e.target.value)}
                    placeholder="27AABCD1234E1Z5"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm uppercase focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">State &amp; Code</label>
                <select
                  value={stateCode}
                  onChange={(e) => {
                    const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                    setStateCode(e.target.value);
                    setStateName(st?.name || '');
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} - {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Phone Number + Inline Send OTP */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phone Number<span className="text-[#8B1D24]">*</span>
                </label>
                <div className="flex items-stretch gap-2">
                  <div className="flex flex-1 items-stretch">
                    <span className="inline-flex items-center gap-1.5 rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={phone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      placeholder="9876543210"
                      className="w-full rounded-r-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={sendingOtp || (otpSent && resendTimer > 0)}
                    onClick={handleSendOtp}
                    className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#8B1D24]/10 px-3.5 text-xs font-semibold text-[#8B1D24] transition-colors hover:bg-[#8B1D24]/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sendingOtp ? 'Sending...' : otpSent ? 'OTP Sent' : 'Send OTP'}
                  </button>
                </div>
              </div>

              {/* Inline OTP Verification Box */}
              {otpSent && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Enter 6-Digit OTP<span className="text-[#8B1D24]">*</span>
                    </label>
                    <button
                      type="button"
                      disabled={resendTimer > 0 || sendingOtp}
                      onClick={handleSendOtp}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#8B1D24] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {resendTimer > 0 ? `Resend OTP (${resendTimer}s)` : 'Resend OTP'}
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3.5 font-mono text-sm tracking-widest text-slate-900 placeholder:font-sans placeholder:tracking-normal focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                    />
                  </div>
                  {devOtp && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                      <span>
                        Test OTP: <span className="font-mono font-bold tracking-wider">{devOtp}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtp(devOtp)}
                        className="cursor-pointer rounded-md bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
                      >
                        Fill
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-slate-200 py-2 pl-10 pr-10 text-sm focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#8B1D24] py-2.5 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#73161B] disabled:opacity-60"
              >
                <span>{submitting ? 'Creating Company...' : 'Register Company'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
              Already have an account?{' '}
              <Link to="/login" className="font-bold text-[#8B1D24] hover:underline">
                Back to Login
              </Link>
            </div>
          </div>

          <footer className="mt-8 space-y-1 text-center text-xs text-slate-500">
            <p>© 2026 Foremark Technologies. All rights reserved. · Made by Foremark Technologies</p>
            <p>Privacy Policy · Delete Account</p>
          </footer>
        </div>
      </section>
    </div>
  );
}
