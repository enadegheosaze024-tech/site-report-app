// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useState manages local UI state (email, message, error).
// Link allows navigating back to the sign-in page.
// useAuth handles the password reset logic (Supabase resetPasswordForEmail).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

// -------------------------------------------------------------------
// Component
// -------------------------------------------------------------------
// ForgotPassword allows users to request a password reset email.
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { resetPassword } = useAuth();

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);

    try {
      const { error: err } = await resetPassword(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) setError(err.message);
      else setMessage('If an account exists for that email address, we\'ve sent a password reset link. Please check your inbox and spam folder.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-semibold text-slate-900 mb-6">
          Reset Password
        </h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-500 focus:border-transparent outline-none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2 bg-slate-900 text-white rounded-md font-medium disabled:opacity-60"
          >
            {submitting ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        {message && (
          <div className="mt-4 p-3 rounded-md bg-green-50 text-green-800 text-sm">
            {message}
          </div>
        )}
        {error && (
          <div className="mt-4 p-3 rounded-md bg-red-50 text-red-800 text-sm">
            {error}
          </div>
        )}

        <p className="mt-4 text-sm text-slate-600 text-center">
          New here and don't have an account yet?{' '}
          <Link
            to="/login?mode=signup"
            className="text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
          >
            Create an account
          </Link>
        </p>

        <p className="mt-6 text-sm text-slate-600 text-center">
          <Link
            to="/login"
            className="text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
          >
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
