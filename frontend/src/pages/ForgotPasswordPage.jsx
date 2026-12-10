import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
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
import api from '../api/client';
import AuthShowcasePanel from '../components/AuthShowcasePanel';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  const [channel, setChannel] = useState('phone'); // 'phone' | 'email'
  const [identifier, setIdentifier] = useState('');
  const [step, setStep] = useState('request'); // 'request' | 'reset' | 'done'
  const [resolvedTarget, setResolvedTarget] = useState('');
  const [hasEmailOption, setHasEmailOption] = useState(false);

  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setTimeout(() => setResendTimer((t) => Math.max(0, t - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const sendResetOtp = async (overrideChannel) => {
    const targetChannel = overrideChannel || channel;
    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Please enter your registered phone number or email.');
      return;
    }
    if (targetChannel === 'phone' && !/^\d{10}$/.test(cleanId.replace(/\D/g, ''))) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/forgot-password', {
        identifier: cleanId,
        channel: targetChannel,
      });
      setChannel(data.channel || targetChannel);
      setHasEmailOption(Boolean(data.hasEmail));
      setResolvedTarget(
        data.channel === 'email' ? data.email || cleanId : `+91 ${data.phone || cleanId}`
      );
      setDevOtp(data.devOtp || '');
      setStep('reset');
      setResendTimer(30);
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'Unable to send password reset OTP.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    await sendResetOtp(channel);
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', {
        identifier: identifier.trim(),
        channel,
        otp: cleanOtp,
        newPassword,
      });
      setStep('done');
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'Failed to reset password. Check OTP and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh bg-[#FAF7F5]">
      <AuthShowcasePanel />

      <section className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-[460px]">
          <div className="w-full rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm sm:p-8">
            <div className="mb-5">
              <h2 className="text-2xl font-bold text-slate-900">
                {step === 'done'
                  ? 'Password Reset'
                  : step === 'reset'
                    ? 'Verify OTP & Reset'
                    : 'Forgot Password'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {step === 'done'
                  ? 'Your password has been updated successfully.'
                  : step === 'reset'
                    ? `Enter the 6-digit OTP sent to ${resolvedTarget}`
                    : 'Verify your account via Phone OTP (or linked email) to set a new password'}
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-[#8B1D24]">
                {error}
              </div>
            )}

            {step === 'request' && (
              <form onSubmit={handleRequestSubmit} className="space-y-4">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      {channel === 'email' ? 'Registered Email Address' : 'Registered Phone Number'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setChannel((c) => (c === 'phone' ? 'email' : 'phone'));
                        setIdentifier('');
                        setError('');
                      }}
                      className="cursor-pointer text-xs font-semibold text-[#8B1D24] hover:underline"
                    >
                      {channel === 'phone' ? 'Send OTP to Email instead' : 'Use Phone Number instead'}
                    </button>
                  </div>

                  {channel === 'phone' ? (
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
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9876543210"
                        className="w-full rounded-r-lg border border-slate-200 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                      />
                    </div>
                  ) : (
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="you@company.in"
                        className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#8B1D24] py-2.5 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#73161B] disabled:opacity-60"
                >
                  <span>{submitting ? 'Sending OTP...' : 'Send OTP'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                {devOtp && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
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

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">6-Digit OTP</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-200 py-2 px-4 text-center font-mono text-lg font-bold tracking-[0.4em] text-slate-900 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">New Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/20"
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

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('request');
                      setOtp('');
                      setError('');
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Change {channel}
                  </button>

                  <div className="flex items-center gap-3">
                    {channel === 'phone' && hasEmailOption && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => sendResetOtp('email')}
                        className="cursor-pointer font-medium text-slate-600 hover:text-[#8B1D24] hover:underline"
                      >
                        Send OTP to Email instead
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={resendTimer > 0 || submitting}
                      onClick={() => sendResetOtp(channel)}
                      className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#8B1D24] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#8B1D24] py-2.5 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#73161B] disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{submitting ? 'Resetting Password...' : 'Reset Password'}</span>
                </button>
              </form>
            )}

            {step === 'done' && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#8B1D24] py-2.5 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#73161B]"
              >
                <span>Continue to Login</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
              Remembered your password?{' '}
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
