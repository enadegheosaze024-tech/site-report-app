// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { formatAuthError } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { OtpInput } from '@/components/OtpInput';

// -------------------------------------------------------------------
// Component: Login
// -------------------------------------------------------------------
export function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signIn, signUp } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup' | 'verify_signup'>(
    location.pathname === '/signup' || location.search.includes('mode=signup') ? 'signup' : 'signin'
  );

  // Mobile 2-step flow state (< 1024px): 'welcome' | 'auth'
  const [mobileStep, setMobileStep] = useState<'welcome' | 'auth'>(
    location.pathname === '/signup' ||
      location.search.includes('mode=signup') ||
      location.search.includes('type=recovery') ||
      location.search.includes('confirmed=1') ||
      location.search.includes('auth_error=1') ||
      location.search.includes('auth_error') ||
      location.search.includes('password_updated=1') ||
      location.hash.includes('type=recovery') ||
      location.hash.includes('recovery') ||
      location.hash.includes('error=')
      ? 'auth'
      : 'welcome'
  );

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successRedirecting, setSuccessRedirecting] = useState(false);
  const [showForgotPasswordLink, setShowForgotPasswordLink] = useState(false);
  const [confirmedBanner, setConfirmedBanner] = useState(false);
  const [signupSentNotice, setSignupSentNotice] = useState(false);
  const [authErrorBanner, setAuthErrorBanner] = useState(false);
  const [passwordUpdatedBanner, setPasswordUpdatedBanner] = useState(false);
  const [deactivatedBanner, setDeactivatedBanner] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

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

  const strength = getPasswordStrength(password);

  // Resend verification code cooldown (reuse existing resend/countdown logic).
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleResendVerificationCode = async (emailValue: string) => {
    setError('');
    try {
      const { error: err } = await supabase.auth.resend({
        type: 'signup',
        email: emailValue,
      });
      if (err) {
        setError(formatAuthError(err));
        return;
      }
      setResendCooldown(60);
      setMessage('A new verification code has been sent to your email.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification code.');
    }
  };

  const handleVerifySignup = async () => {
    setError('');
    setMessage('');
    if (!verificationEmail) {
      setError('Email is missing. Please sign up again.');
      return;
    }
    if (!otp || otp.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.verifyOtp({
        email: verificationEmail,
        token: otp,
        type: 'signup',
      });
      if (err) {
        setError(formatAuthError(err));
        setSubmitting(false);
        return;
      }
      setMessage('Email verified successfully! You can now sign in.');
      setMode('signin');
      setOtp('');
      setSubmitting(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (
      params.get('type') === 'recovery' ||
      location.hash.includes('type=recovery') ||
      location.hash.includes('recovery')
    ) {
      setMobileStep('auth');
      navigate('/reset-password', { replace: true });
      return;
    }
    if (
      params.get('confirmed') === '1' ||
      sessionStorage.getItem('cedars_email_confirmed') === '1'
    ) {
      setMobileStep('auth');
      setConfirmedBanner(true);
      sessionStorage.removeItem('cedars_email_confirmed');
      window.history.replaceState({}, '', '/login');
    }
    if (params.get('auth_error') || location.hash.includes('error=')) {
      setMobileStep('auth');
      setAuthErrorBanner(true);
      window.history.replaceState({}, '', '/login');
    }
    if (params.get('auth_error') === 'deactivated') {
      setDeactivatedBanner(true);
    }
    if (
      params.get('password_updated') === '1' ||
      sessionStorage.getItem('cedars_password_updated') === '1'
    ) {
      setMobileStep('auth');
      setPasswordUpdatedBanner(true);
      sessionStorage.removeItem('cedars_password_updated');
      window.history.replaceState({}, '', '/login');
    }
    if (location.pathname === '/signup' || params.get('mode') === 'signup') {
      setMobileStep('auth');
      setMode('signup');
    }
  }, [location.search, location.hash, location.pathname, navigate]);

  useEffect(() => {
    if (user && !confirmedBanner && !authErrorBanner && !passwordUpdatedBanner) {
      navigate('/report', { replace: true });
    }
  }, [user, confirmedBanner, authErrorBanner, passwordUpdatedBanner, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!email.trim()) {
      setError('Pls type in your email');
      setSubmitting(false);
      return;
    }
    if (!password) {
      setError('Pls type in your password');
      setSubmitting(false);
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters');
      setSubmitting(false);
      return;
    }

    setSubmitting(true);

    try {
      if (mode === 'signin') {
        const { error: err } = await signIn(email, password);
        if (err) {
          setError(formatAuthError(err));
          setShowForgotPasswordLink(true);
          setSubmitting(false);
        } else {
          // Belt-and-suspenders: verifyActiveSession is async; double-check
          // before redirecting so a deactivated account never reaches /report.
          if (useAuth.getState().accountStatus === 'deactivated') {
            setError('Account deactivated. Contact an administrator.');
            setSubmitting(false);
            setSuccessRedirecting(false);
            return;
          }
          setMessage('Signed in successfully. Loading workspace...');
          setSuccessRedirecting(true);
          setTimeout(() => {
            navigate('/report', { replace: true });
          }, 600);
        }
      } else {
        const result: { data: { user: any; session: any } | null; error: any } = await signUp(
          email,
          password
        );
        const err = result.error;
        const data = result.data;
        const identities = data?.user?.identities;

        const errMessage = (err?.message || '').toLowerCase();
        const isExplicitDuplicate =
          Boolean(err) &&
          (errMessage.includes('already registered') ||
            errMessage.includes('already exists') ||
            errMessage.includes('user_already_exists') ||
            errMessage.includes('user already registered'));

        const isSilentDuplicate =
          !err && data?.user && Array.isArray(identities) && identities.length === 0;

        if (isExplicitDuplicate) {
          setError('An account with this email already exists. Please sign in instead.');
          setSubmitting(false);
          return;
        }

        if (isSilentDuplicate) {
          setError('An account with this email already exists. Please sign in instead.');
          setSubmitting(false);
          return;
        }

        if (err) {
          setError(formatAuthError(err));
          setSubmitting(false);
        } else {
          setMode('verify_signup');
          setVerificationEmail(email);
          setOtp('');
          setResendCooldown(60);
          setMessage(
            'Account created successfully! Please check your inbox or spam folder for the 6-digit verification code and enter it below.'
          );
          setSubmitting(false);
        }
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      if (
        errMsg.includes('already registered') ||
        errMsg.includes('already exists') ||
        errMsg.includes('user_already_exists') ||
        errMsg.includes('user already registered')
      ) {
        setError('An account with this email already exists. Please sign in instead.');
      } else {
        setError(formatAuthError(err));
      }
      setSubmitting(false);
    }
  };

  // Shared Hero / Branding Content JSX
  const renderHeroContent = () => (
    <>
      <div className="relative z-10 max-w-lg">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-4 sm:mb-6">
          CEDARS ENGINEERING CLOUD
        </div>
        <p className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-3 sm:mb-4">
          Smart Construction Management & Ledger
        </p>
        <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
          Professional daily site reporting, clean layouts, safe totals, and private financial
          tracking built for modern engineering teams.
        </p>
      </div>

      <div className="relative z-10 my-6 sm:my-8 p-5 bg-white/5 border border-white/10 rounded-2xl backdrop-blur-md space-y-3">
        <div className="text-xs text-emerald-400 font-mono uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" /> Core Platform Capabilities
        </div>
        <div className="space-y-2.5 text-xs text-slate-300">
          <div className="flex items-start gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
            <span className="text-emerald-400 font-bold">•</span>
            <div>
              <span className="font-semibold text-white">Offline-First Drafts</span> — Work
              seamlessly without signal; edits sync automatically upon reconnection.
            </div>
          </div>
          <div className="flex items-start gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
            <span className="text-emerald-400 font-bold">•</span>
            <div>
              <span className="font-semibold text-white">Structured PDF & CSV Reports</span> — Clean
              layouts with safe totals, weather tracking, and engineer sign-off.
            </div>
          </div>
          <div className="flex items-start gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
            <span className="text-emerald-400 font-bold">•</span>
            <div>
              <span className="font-semibold text-white">Private Financial Ledger</span> —
              Account-isolated income and expense tracking with strict access controls.
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 text-xs text-slate-400 flex items-center justify-between flex-wrap gap-2 pt-2">
        <span>© 2026 Cedars Integrated Engineering.</span>
        <span className="flex items-center gap-1 text-emerald-400">
          <ShieldCheck className="w-4 h-4" /> Zero-Trust Offline PWA
        </span>
      </div>
    </>
  );

  // Shared Auth Card JSX
  const renderAuthCard = () => (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="w-full max-w-md bg-white rounded-xl shadow-sm border border-slate-300 p-6 sm:p-8 relative overflow-hidden mx-auto"
    >
      {successRedirecting && mode === 'signin' && !authErrorBanner && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute inset-0 bg-white/95 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-6 text-center"
        >
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mb-3 animate-bounce" />
          <h3 className="text-lg font-bold text-slate-900">Workspace Authenticated</h3>
          <p className="text-xs text-slate-600 mt-1">Entering Cedars daily report system...</p>
        </motion.div>
      )}

      <div className="mb-6">
        <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
          Cedars Portal
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">
          {mode === 'verify_signup'
            ? 'Enter Verification Code'
            : mode === 'signin'
              ? 'Sign In'
              : 'Create Account'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {mode === 'signin'
            ? 'Sign in to access your daily site reports and ledger'
            : mode === 'verify_signup'
              ? 'A 6-digit verification code was sent to ' + verificationEmail
              : 'Enter your credentials to set up your secure workspace'}
        </p>
      </div>

      {passwordUpdatedBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Password updated successfully! You can now sign in.</span>
        </motion.div>
      )}

      {confirmedBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Email confirmation successful! You can now sign in with your credentials.</span>
        </motion.div>
      )}

      {authErrorBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2"
        >
          <span>
            This confirmation link is invalid or has expired. Please request a new one or sign in.
          </span>
        </motion.div>
      )}

      {deactivatedBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2"
        >
          <span>
            This account has been deactivated by an administrator. Your offline drafts are preserved
            locally — contact your administrator to reactivate.
          </span>
        </motion.div>
      )}

      {signupSentNotice && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Account created successfully! Please check your inbox or spam folder for the 6-digit
            verification code and enter it below.
          </span>
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        {mode === 'verify_signup' && (
          <motion.div
            key="verify"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <div>
              <OtpInput value={otp} onChange={setOtp} disabled={submitting} autoFocus />
            </div>
            <button
              type="button"
              disabled={submitting || otp.length !== 6}
              onClick={handleVerifySignup}
              className="w-full px-4 py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold shadow-sm shadow-emerald-600/25 disabled:opacity-60 transition-all text-sm"
            >
              {submitting ? 'Verifying...' : 'Verify Code'}
            </button>
            <button
              type="button"
              disabled={submitting || resendCooldown > 0}
              onClick={() => handleResendVerificationCode(verificationEmail)}
              className="w-full px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition-all text-sm disabled:opacity-50"
            >
              {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
            </button>
            <p className="text-xs text-slate-600 text-center">
              Didn't receive the code? Check your spam folder or{' '}
              <button
                type="button"
                onClick={() => handleResendVerificationCode(verificationEmail)}
                disabled={submitting || resendCooldown > 0}
                className="text-emerald-600 font-semibold hover:text-emerald-700 underline transition-colors disabled:opacity-50"
              >
                resend
              </button>
            </p>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setOtp('');
                setError('');
              }}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              Back to sign in
            </button>
          </motion.div>
        )}
        <motion.form
          key={mode}
          noValidate
          initial={{ opacity: 0, x: mode === 'signin' ? -10 : 10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: mode === 'signin' ? 10 : -10 }}
          transition={{ duration: 0.2 }}
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Work Email
            </label>
            <input
              type="email"
              placeholder="engineer@cedars.app"
              className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all text-sm"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all text-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mode === 'signup' && password.length > 0 && (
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
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline" />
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
          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold shadow-sm shadow-emerald-600/25 disabled:opacity-60 transition-all text-sm"
          >
            {submitting ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </motion.form>
      </AnimatePresence>

      {message && !signupSentNotice && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
        >
          {message}
        </motion.div>
      )}
      {error && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
        >
          {error}
        </motion.div>
      )}

      <div className="mt-6 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs gap-2">
        <span className="text-slate-600">
          {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
        </span>
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setShowForgotPasswordLink(false);
            setSignupSentNotice(false);
          }}
          className="text-emerald-600 font-semibold hover:text-emerald-700 transition-colors"
        >
          {mode === 'signin' ? 'Sign up' : 'Sign in'}
        </button>
      </div>

      {mode === 'signin' && showForgotPasswordLink && (
        <div className="mt-3 text-center">
          <Link
            to="/forgot-password"
            className="text-xs text-slate-500 hover:text-slate-800 underline transition-colors"
          >
            Forgot your password?
          </Link>
        </div>
      )}
    </motion.div>
  );

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col">
      {/* MOBILE / TABLET / FOLDABLE VIEW (< 1024px / lg:hidden) */}
      <div className="lg:hidden flex-1 flex flex-col">
        {mobileStep === 'welcome' ? (
          <div className="flex-1 flex flex-col justify-between p-6 sm:p-8 bg-linear-to-br from-emerald-950 via-slate-900 to-slate-950 text-white relative overflow-hidden">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#10b981_1px,transparent_1px)] bg-size-[16px_16px]" />

            <div className="relative z-10 max-w-lg mx-auto w-full pt-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-4">
                CEDARS ENGINEERING CLOUD
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-3">
                Smart Construction Management & Ledger
              </h1>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                Professional daily site reporting, clean layouts, safe totals, and private financial
                tracking built for modern engineering teams.
              </p>
            </div>

            <div className="relative z-10 my-6 p-4 bg-white/5 border border-white/10 rounded-2xl backdrop-blur-md space-y-2.5 max-w-lg mx-auto w-full">
              <div className="text-xs text-emerald-400 font-mono uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Core Platform Capabilities
              </div>
              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex items-start gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
                  <span className="text-emerald-400 font-bold">•</span>
                  <div>
                    <span className="font-semibold text-white">Offline-First Drafts</span> — Work
                    seamlessly without signal; edits sync automatically upon reconnection.
                  </div>
                </div>
                <div className="flex items-start gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
                  <span className="text-emerald-400 font-bold">•</span>
                  <div>
                    <span className="font-semibold text-white">Structured PDF & CSV Reports</span> —
                    Clean layouts with safe totals, weather tracking, and engineer sign-off.
                  </div>
                </div>
                <div className="flex items-start gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
                  <span className="text-emerald-400 font-bold">•</span>
                  <div>
                    <span className="font-semibold text-white">Private Financial Ledger</span> —
                    Account-isolated income and expense tracking with strict access controls.
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 space-y-3 max-w-lg mx-auto w-full pb-4">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setSuccessRedirecting(false);
                  setMobileStep('auth');
                }}
                className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold shadow-lg shadow-emerald-600/30 transition-all text-sm flex items-center justify-center gap-2"
              >
                Sign In to Workspace
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setSuccessRedirecting(false);
                  setMobileStep('auth');
                }}
                className="w-full py-3 px-4 bg-white/10 hover:bg-white/15 active:bg-white/20 text-white border border-white/20 rounded-xl font-semibold transition-all text-sm flex items-center justify-center gap-2"
              >
                Create Account
              </button>
              <div className="pt-2 text-center text-xs text-slate-400 flex items-center justify-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> Zero-Trust Offline PWA
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-between p-4 sm:p-6 bg-slate-50 min-h-dvh">
            <div>
              <div className="max-w-md mx-auto w-full pt-2 mb-4">
                <button
                  type="button"
                  onClick={() => setMobileStep('welcome')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm transition-colors"
                >
                  ← Back to Welcome
                </button>
              </div>
              <div className="max-w-md mx-auto w-full">{renderAuthCard()}</div>
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP VIEW (>= 1024px / hidden lg:grid) */}
      <div className="hidden lg:grid grid-cols-2 min-h-screen bg-slate-50 w-full relative">
        {/* Left Hero Panel */}
        <div className="flex flex-col justify-between p-8 xl:p-12 bg-linear-to-br from-emerald-950 via-slate-900 to-slate-950 text-white relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#10b981_1px,transparent_1px)] bg-size-[16px_16px]" />
          {renderHeroContent()}
          {/* Smooth horizontal gradient blend overlay at the right seam */}
          <div className="absolute right-0 top-0 bottom-0 w-28 bg-linear-to-r from-transparent via-slate-950/40 to-slate-950/80 pointer-events-none z-20" />
        </div>
        {/* Right Auth Panel */}
        <div className="flex items-center justify-center p-8 xl:p-12 overflow-y-auto relative bg-slate-50">
          <div className="absolute left-0 top-0 bottom-0 w-28 bg-linear-to-r from-slate-950/20 via-slate-900/5 to-transparent pointer-events-none z-20" />
          <div className="w-full max-w-md relative z-10">{renderAuthCard()}</div>
        </div>
      </div>
    </div>
  );
}

export default Login;
