// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useState manages form fields and feedback.
// useNavigate redirects to /login after a successful password reset.
// useAuth is the Zustand store that wraps Supabase auth (updateUser).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

// -------------------------------------------------------------------
// Component
// -------------------------------------------------------------------
// ResetPassword handles the Supabase PASSWORD_RECOVERY flow. A user who
// clicked the reset link in their email lands here (via /reset-password)
// and sets/confirms a new password via supabase.auth.updateUser({ password }).
export function ResetPassword() {
  // -------------------------------------------------------------------
  // Types / State
  // -------------------------------------------------------------------
  // newPassword / confirmNewPassword : the new password inputs
  // message / error                  : transient feedback shown to the user
  // submitting                       : true while updateUser is in flight
  const navigate = useNavigate();
  const { updatePassword } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  // handleSubmit validates the two fields match, then calls
  // updatePassword via the auth store. On success it redirects to /login.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);

    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      setSubmitting(false);
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      setSubmitting(false);
      return;
    }

    try {
      const { error: err } = await updatePassword(newPassword);
      if (err) {
        setError(err.message || 'Failed to reset password.');
      } else {
        setMessage('Password reset successfully. You can now sign in.');
        setNewPassword('');
        setConfirmNewPassword('');
        // Short delay so the user can read the success message, then go to login.
        setTimeout(() => {
          navigate('/login');
        }, 1500);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  // Centered card with new-password + confirm inputs, a submit button,
  // and feedback callouts. Reachable only via the reset link from email.
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-semibold text-slate-900 mb-6">Reset Password</h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-500 focus:border-transparent outline-none"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              autoComplete="new-password"
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-500 focus:border-transparent outline-none"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2 bg-slate-900 text-white rounded-md font-medium disabled:opacity-60"
          >
            {submitting ? 'Resetting...' : 'Reset Password'}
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

        <p className="mt-6 text-sm text-slate-600 text-center">
          Remember your password?{' '}
          <a
            href="/login"
            className="text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
          >
            Sign in
          </a>
        </p>
      </div>
    </div>
  );
}
