// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { motion } from 'framer-motion';
import { Lock, ArrowLeft, Eye, EyeOff, CheckCircle2, Loader2, AlertCircle, KeyRound } from 'lucide-react';

// -------------------------------------------------------------------
// Component: ResetPassword
// -------------------------------------------------------------------
export function ResetPassword() {
  const navigate = useNavigate();
  const { updatePassword } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(true);
  const [hasValidSession, setHasValidSession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [rawSearch] = useState(() => window.location.search);
  const [rawHash] = useState(() => window.location.hash);
  const [verifyErrorMsg, setVerifyErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    let timeoutId: ReturnType<typeof setTimeout>;

    const verifyResetToken = async () => {
      try {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const searchParams = new URLSearchParams(window.location.search);

        const accessToken = hashParams.get('access_token') || searchParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token');
        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type');

        if (accessToken && refreshToken) {
          const { error: sessionErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionErr) setVerifyErrorMsg(sessionErr.message);
          if (!sessionErr && isMounted) {
            setHasValidSession(true);
            setVerifying(false);
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
          }
        } else if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(window.location.href);
          if (exchangeErr) setVerifyErrorMsg(exchangeErr.message);
          if (!exchangeErr && isMounted) {
            setHasValidSession(true);
            setVerifying(false);
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
          }
        } else if (tokenHash && type) {
          const { error: verifyErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as any,
          });
          if (verifyErr) setVerifyErrorMsg(verifyErr.message);
          if (!verifyErr && isMounted) {
            setHasValidSession(true);
            setVerifying(false);
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
          }
        }

        // 1. Check existing session (detectSessionInUrl automatically handles token_hash, code, and hash tokens on startup)
        const { data: { session } } = await supabase.auth.getSession();
        if (session && isMounted) {
          setHasValidSession(true);
          setVerifying(false);
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }

        // 2. Give a 3-second grace period for background Supabase auth state reconciliation / onAuthStateChange
        timeoutId = setTimeout(async () => {
          if (isMounted) {
            const { data: { session: retrySession } } = await supabase.auth.getSession();
            if (retrySession) {
              setHasValidSession(true);
            } else {
              setHasValidSession(false);
              setError('Auth session missing or expired. Please request a new password reset link.');
            }
            setVerifying(false);
          }
        }, 3000);
      } catch (err: unknown) {
        console.error('verifyResetToken caught error:', err);
        if (isMounted) {
          setHasValidSession(false);
          setError(err instanceof Error ? err.message : 'Failed to verify reset link. Please request a new one.');
          setVerifying(false);
        }
      }
    };

    verifyResetToken();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (isMounted) {
        if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || session) {
          if (timeoutId) clearTimeout(timeoutId);
          if (session) {
            setHasValidSession(true);
            setVerifying(false);
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      }
    });

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      subscription.unsubscribe();
    };
  }, []);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!hasValidSession) {
      setError('Auth session missing or expired. Please request a new password reset link.');
      return;
    }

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
      const { error: err } = await updatePassword(newPassword);
      if (err) {
        setError(err.message || 'Failed to reset password.');
      } else {
        await supabase.auth.signOut();
        sessionStorage.setItem('cedars_password_updated', '1');
        navigate('/login?password_updated=1', { replace: true });
      }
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
            <h1 className="text-xl font-bold text-slate-900">Set New Password</h1>
            <p className="text-xs text-slate-500">Please enter your secure new password below.</p>
          </div>
        </div>

        {verifying ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
            <p className="text-sm font-medium text-slate-700">Verifying reset link...</p>
          </div>
        ) : !hasValidSession ? (
          <div className="py-8 flex flex-col items-center text-center space-y-4">
            <div className="p-3 rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Auth session missing or expired</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Your password reset link is invalid, has expired, or has already been used.
              </p>
            </div>
            <Link
              to="/forgot-password"
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-xs transition-all shadow-sm inline-flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" /> Request a new reset link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {newPassword.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Password strength:</span>
                    <span className={`font-semibold ${
                      strength.level === 'weak' ? 'text-rose-600' :
                      strength.level === 'medium' ? 'text-amber-600' : 'text-emerald-600'
                    } flex items-center gap-1`}>
                      {strength.label}
                      {strength.level === 'strong' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline" />}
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
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
        {error && !verifying && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
          >
            {error}
          </motion.div>
        )}

        <div className="mt-4 p-3 rounded-xl bg-slate-100 border border-slate-300 text-[11px] font-mono text-slate-800 space-y-1 overflow-x-auto">
          <div className="font-bold text-slate-900 border-b border-slate-200 pb-1 mb-1">Debug Info</div>
          <div><span className="font-semibold">rawSearch:</span> {rawSearch || '(empty)'}</div>
          <div><span className="font-semibold">rawHash:</span> {rawHash || '(empty)'}</div>
          <div><span className="font-semibold">hasTokenHash:</span> {String(new URLSearchParams(rawSearch).has('token_hash') || new URLSearchParams(rawHash.replace(/^#/, '')).has('token_hash'))}</div>
          <div><span className="font-semibold">hasCode:</span> {String(new URLSearchParams(rawSearch).has('code'))}</div>
          <div><span className="font-semibold">type:</span> {new URLSearchParams(rawSearch).get('type') || new URLSearchParams(rawHash.replace(/^#/, '')).get('type') || '(none)'}</div>
          <div><span className="font-semibold">verifyError:</span> {verifyErrorMsg || '(none)'}</div>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <Link
            to="/login"
            className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Sign In
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

export default ResetPassword;
