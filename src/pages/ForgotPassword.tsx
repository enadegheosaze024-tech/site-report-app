// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { formatAuthError } from '@/lib/utils';
import { motion } from 'framer-motion';
import { KeyRound, ArrowLeft } from 'lucide-react';

// -------------------------------------------------------------------
// Component: ForgotPassword
// -------------------------------------------------------------------
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const { resetPassword } = useAuth();

  useEffect(() => {
    if (cooldown <= 0) {
      setIsRateLimited(false);
      return;
    }
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev > 1) {
          return prev - 1;
        } else {
          setIsRateLimited(false);
          return 0;
        }
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const { error: err } = await resetPassword(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) {
        const errMsg = formatAuthError(err);
        const match = errMsg.match(/after (\d+) seconds?/i);
        if (match && match[1]) {
          const seconds = parseInt(match[1], 10);
          setCooldown(seconds);
          setIsRateLimited(true);
        } else {
          setError(errMsg);
        }
      } else {
        setMessage('If an account exists for that email address, we\'ve sent a password reset link. Please check your spam folder.');
        setCooldown(60);
        setIsRateLimited(false);
      }
    } catch (err: unknown) {
      setError(formatAuthError(err));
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
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Reset Password</h1>
            <p className="text-xs text-slate-500">Enter your email to receive recovery instructions.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Work Email
            </label>
            <input
              type="email"
              required
              placeholder="engineer@cedars.app"
              className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={submitting || cooldown > 0}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-semibold text-sm shadow-sm transition-all disabled:opacity-60"
          >
            {submitting ? 'Sending Link...' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Send Reset Link'}
          </button>
        </form>

        {message && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
          >
            {message}
          </motion.div>
        )}
        {(error || (isRateLimited && cooldown > 0)) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
          >
            {isRateLimited && cooldown > 0
              ? `For security purposes, please wait ${cooldown}s before requesting another link.`
              : error}
          </motion.div>
        )}

        <div className="mt-6 pt-6 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link
            to="/login"
            className="text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Sign In
          </Link>
          <Link
            to="/login?mode=signup"
            className="text-emerald-600 hover:text-emerald-700 font-semibold transition-colors"
          >
            Create account
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

export default ForgotPassword;
