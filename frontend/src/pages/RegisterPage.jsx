import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Building2,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState('details'); // 'details' | 'otp'
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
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

  const requestRegistrationOtp = async () => {
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/send-otp', {
        phone: cleanPhone,
        email: email.trim() || undefined,
        purpose: 'REGISTER',
      });
      setDevOtp(data.devOtp || '');
      setStep('otp');
      setResendTimer(30);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Could not send verification OTP. Please check your details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDetailsSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !companyName.trim() || !gstin.trim()) {
      setError('Please fill in your name, company name, and GSTIN.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    await requestRegistrationOtp();
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your phone.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        fullName: name.trim(),
        phone: phone.replace(/\D/g, ''),
        email: email.trim() || undefined,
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
          'OTP verification failed. Please check the code and try again.'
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
          <div className="w-full bg-white border border-slate-200/80 rounded-2xl shadow-sm p-7 sm:p-8">
            <div className="mb-5">
              <h2 className="text-2xl font-bold text-slate-900">
                {step === 'otp' ? 'Verify Phone OTP' : 'Register New Company'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {step === 'otp'
                  ? `Enter the 6-digit OTP sent to +91 ${phone}`
                  : 'Create your admin account and primary GSTIN company'}
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-[#8B1D24] font-medium">
                {error}
              </div>
            )}

            {step === 'details' ? (
              <form onSubmit={handleDetailsSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Rajesh Sharma"
                      className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Sunrise Traders"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                    <input
                      type="text"
                      required
                      maxLength={15}
                      value={gstin}
                      onChange={(e) => handleGstinChange(e.target.value)}
                      placeholder="27AABCD1234E1Z5"
                      className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State & Code</label>
                  <select
                    value={stateCode}
                    onChange={(e) => {
                      const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                      setStateCode(e.target.value);
                      setStateName(st?.name || '');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number<span className="text-[#8B1D24]">*</span>
                  </label>
                  <div className="flex items-stretch">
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
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9876543210"
                      className="w-full rounded-r-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.in"
                      className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-10 pr-10 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20 focus:border-[#8B1D24]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer py-2.5 px-4 rounded-lg bg-[#8B1D24] hover:bg-[#73161B] text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 mt-1"
                >
                  <span>{submitting ? 'Sending OTP...' : 'Register Company'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyAndRegister} className="space-y-4">
                {devOtp && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    Dev Mode OTP: <span className="font-mono font-bold tracking-wider">{devOtp}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    6-Digit Verification Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-200 py-2.5 px-4 text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('details');
                      setOtp('');
                      setError('');
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Edit details
                  </button>

                  <button
                    type="button"
                    disabled={resendTimer > 0 || submitting}
                    onClick={requestRegistrationOtp}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#8B1D24] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting || otp.length !== 6}
                  className="w-full cursor-pointer py-2.5 px-4 rounded-lg bg-[#8B1D24] hover:bg-[#73161B] text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submitting ? 'Verifying & Creating...' : 'Verify & Create Company'}</span>
                </button>
              </form>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
              Already have an account?{' '}
              <Link to="/login" className="font-bold text-[#8B1D24] hover:underline">
                Back to Login
              </Link>
            </div>
          </div>

          <footer className="mt-8 text-center text-xs text-slate-500 space-y-1">
            <p>© 2026 Foremark Technologies. All rights reserved. · Made by Foremark Technologies</p>
            <p>Privacy Policy · Delete Account</p>
          </footer>
        </div>
      </section>
    </div>
  );
}
