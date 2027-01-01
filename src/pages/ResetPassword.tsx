// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { formatAuthError } from '@/lib/utils';
import { motion } from 'framer-motion';
import { Lock, ArrowLeft, KeyRound, EyeOff } from 'lucide-react';
import { OtpInput } from '@/components/OtpInput';

// -------------------------------------------------------------------
// Component: ResetPassword
// -------------------------------------------------------------------
// Password reset / change flow — three steps:
//
//   Step 1: Request reset code via `supabase.auth.resetPasswordForEmail(email)`.
//   Step 2: Show the OtpInput component FIRST (separate from any password
//           field) to verify the 6-digit code with
//           `supabase.auth.verifyOtp({ email, token, type: 'recovery' })`.
//   Step 3: Only after the OTP is verified, reveal the new password /
//           confirm password form and update via
//           `supabase.auth.updateUser({ password: newPassword })`.
//
// Reuses the same resend/cooldown countdown logic across steps and keeps
// clear inline error messages on invalid/expired codes.
// -------------------------------------------------------------------
export function ResetPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'request' | 'verify' | 'password'>('request');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // When a recovery OTP was verified on ForgotPassword, the page redirects to
  // /reset-password?otp_verified=1&email=.... Deterministically render the
  // Set & Confirm New Password step across reloads, back/forward navigation,
  // and all viewports. This effect only runs on mount and only when the param
  // is present, so it never clobbers a locally-active 'password' step.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('otp_verified') === '1') {
      setStep('password');
      setEmail(params.get('email') || '');
    }
  }, []);
  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev > 1) {
          return prev - 1;
        } else {
          return 0;
        }
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const getPasswordStrength = (pwd: string) => {
    if (!pwd) return { level: 'none', width: '0%', color: '', label: '' };
    const hasLength8 = pwd.length >= 8;
    const hasLower = /[a-z]/.test(pwd);
    const hasUpper = /[A-Z]/.test(pwd);
    const hasNumber = /[0-9]/.test(pwd);
    const hasSpecial = /[^A-Za-z0-9]/.test(pwd);

    const classesCount = [hasLower, hasUpper, hasNumber, hasSpecial].filter(Boolean).length;

    if (hasLength8 && hasLower && hasUpper && hasNumber && hasSpecial) {
      return { level: 'strong', width: '100%', color: 'bg-emerald-600', label: 'Strong' };
    } else if (pwd.length >= 6 && (classesCount >= 2 || (hasLength8 && classesCount >= 1))) {
      return { level: 'medium', width: '66%', color: 'bg-amber-500', label: 'Medium' };
    } else {
      return { level: 'weak', width: '33%', color: 'bg-rose-500', label: 'Weak' };
    }
  };

  const strength = getPasswordStrength(newPassword);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) {
        const errMsg = formatAuthError(err);
        const match = errMsg.match(/after (\d+) seconds?/i);
        if (match && match[1]) {
          const seconds = parseInt(match[1], 10);
          setCooldown(seconds);
        } else {
          setError(errMsg);
        }
        setSubmitting(false);
        return;
      }
      setStep('verify');
      setCooldown(60);
      setMessage(
        "We've sent a 6-digit reset code to your email. Please check your inbox or spam folder and enter it below to reset your password."
      );
      setSubmitting(false);
    } catch (err: unknown) {
      setError(formatAuthError(err));
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    setError('');
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) {
        const errMsg = formatAuthError(err);
        const match = errMsg.match(/after (\d+) seconds?/i);
        if (match && match[1]) {
          const seconds = parseInt(match[1], 10);
          setCooldown(seconds);
        } else {
          setError(errMsg);
        }
        return;
      }
      setCooldown(60);
      setMessage('A new reset code has been sent to your email.');
    } catch (err: unknown) {
      setError(formatAuthError(err));
    }
  };

  const handleVerifyResetCode = async () => {
    setError('');
    if (!otp || otp.length !== 6) {
      setError('Please enter the 6-digit reset code.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'recovery',
      });
      if (err) {
        setError(formatAuthError(err));
        setSubmitting(false);
        return;
      }
      setStep('password');
      setMessage('Reset code verified. Please set your new password below.');
      setSubmitting(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
      setSubmitting(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!newPassword) {
      setError('Pls type in your password');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: newPassword });
      if (err) {
        setError(err.message || 'Failed to reset password.');
        setSubmitting(false);
        return;
      }
      await supabase.auth.signOut();
      sessionStorage.setItem('cedars_password_updated', '1');
      window.location.href = '/login?password_updated=1';
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-200/80 p-8"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {step === 'request'
                ? 'Reset Password'
                : step === 'verify'
                  ? 'Enter Reset Code'
                  : 'Set New Password'}
            </h1>
            <p className="text-xs text-slate-500">
              {step === 'request'
                ? 'Enter your email to receive a 6-digit reset code.'
                : step === 'verify'
                  ? 'A 6-digit reset code was sent to your email. Enter it below.'
                  : 'Please enter your secure new password below.'}
            </p>
          </div>
        </div>

        {/* Step 1: Request reset code */}
        {step === 'request' && (
          <form onSubmit={handleRequestCode} noValidate className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                required
                placeholder="engineer@cedars.app"
                className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={submitting || cooldown > 0}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold text-sm shadow-sm transition-all disabled:opacity-60"
            >
              {submitting
                ? 'Sending Code...'
                : cooldown > 0
                  ? `Resend in ${cooldown}s`
                  : 'Send Reset Code'}
            </button>
          </form>
        )}

        {/* Step 2: Verify 6-digit code (OTP) — before any password field */}
        {step === 'verify' && (
          <div className="space-y-4">
            <div>
              <OtpInput value={otp} onChange={setOtp} disabled={submitting} autoFocus />
            </div>
            <button
              type="button"
              disabled={submitting || otp.length !== 6}
              onClick={handleVerifyResetCode}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold text-sm shadow-sm transition-all disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : 'Verify Code'}
            </button>
            <button
              type="button"
              disabled={submitting || cooldown > 0}
              onClick={handleResendCode}
              className="w-full py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition-all disabled:opacity-60"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
            {cooldown === 0 && !submitting && (
              <p className="text-xs text-slate-500 text-center">
                Didn't receive a code? Click Resend code.
              </p>
            )}
            <p className="text-xs text-slate-600 text-center">
              Didn't receive it? Check your spam folder or{' '}
              <button
                type="button"
                onClick={handleResendCode}
                disabled={submitting || cooldown > 0}
                className="text-emerald-600 font-semibold hover:text-emerald-700 underline transition-colors disabled:opacity-60"
              >
                resend
              </button>
            </p>
          </div>
        )}

        {/* Step 3: New password / confirm — only after OTP verified */}
        {step === 'password' && (
          <form onSubmit={handleSetPassword} noValidate className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
                </button>
              </div>
              {newPassword.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Password strength:</span>
                    <span
                      className={`font-semibold ${
                        strength.level === 'weak'
                          ? 'text-rose-600'
                          : strength.level === 'medium'
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      } flex items-center gap-1`}
                    >
                      {strength.label}
                      {strength.level === 'strong' && (
                        <KeyRound className="w-3.5 h-3.5 text-emerald-600 inline" />
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${strength.color} transition-all duration-300`}
                      style={{ width: strength.width }}
                    />
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold text-sm shadow-sm transition-all disabled:opacity-60"
            >
              {submitting ? 'Updating Password...' : 'Save / Update Password'}
            </button>
          </form>
        )}

        {message && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
          >
            {message}
          </motion.div>
        )}
        {error && !submitting && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
          >
            {error}
          </motion.div>
        )}

        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut();
              navigate('/login', { replace: true });
            }}
            className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Sign In
          </button>
        </div>
      </motion.div>
    </div>
  );
}
