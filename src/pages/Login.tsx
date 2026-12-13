// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useState manages local UI state (form fields, mode, messages).
// useAuth is the Zustand store that wraps Supabase auth (sign in / sign up / sign out / reset password).
// useLocation detects if the user is on /signup to initialize the mode.
// useNavigate allows redirecting after successful sign-in.
import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

// -------------------------------------------------------------------
// Component
// -------------------------------------------------------------------
// Login is a single component that doubles as both the Sign In and
// Create Account page. The `mode` state switches between them. A third
// 'reset' mode shows the "Forgot password?" form for the reset flow.
export function Login() {
  // -------------------------------------------------------------------
  // Types / State
  // -------------------------------------------------------------------
  // email / password   : the form input values
  // mode               : 'signin' | 'signup' | 'reset' — toggles the form behavior
  // message / error    : transient feedback shown to the user after actions
  // submitting         : true while sign-in/sign-up/reset request is in progress
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signIn, signUp, resetPassword } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(
    location.pathname === '/signup' ? 'signup' : 'signin'
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // -------------------------------------------------------------------
  // Effects
  // -------------------------------------------------------------------
  // If the user is already signed in, redirect them to the report editor.
  useEffect(() => {
    if (user) {
      navigate('/report', { replace: true });
    }
  }, [user, navigate]);

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  // handleSubmit runs on form submit. It clears prior feedback, calls
  // signIn or signUp depending on mode, then shows a success or error message.
  // Success in signin mode will trigger the useEffect above via user state.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'signin') {
        const { error: err } = await signIn(email, password);
        if (err) setError(err.message);
        else setMessage('Signed in successfully.');
      } else {
        const { error: err } = await signUp(email, password);
        if (err) setError(err.message);
        else setMessage('Account created. Please sign in.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  // handleResetPassword sends a password reset email via Supabase.
  // Supabase sends a reset link to the user's email; clicking it takes the
  // user to the /reset-password route where they set a new password.
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);

    try {
      const { error: err } = await resetPassword(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) setError(err.message);
      else setMessage('Password reset email sent. Check your inbox for the reset link.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  // Centered card layout with email + password inputs, a submit button,
  // success/error callouts, a toggle link to switch between sign in and
  // sign up, a "Forgot password?" link (signin mode), and the reset email
  // form (reset mode).
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-semibold text-slate-900 mb-6">
          {mode === 'signin' ? 'Sign In' : 'Create Account'}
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
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-500 focus:border-transparent outline-none"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2 bg-slate-900 text-white rounded-md font-medium disabled:opacity-60"
          >
            {submitting ? 'Loading...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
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
          {mode === 'signin'
            ? "Don't have an account? "
            : 'Already have an account? '}
          <button
            type="button"
            onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
            className="text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
          >
            {mode === 'signin' ? 'Sign up' : 'Sign in'}
          </button>
        </p>

        {mode === 'signin' && (
          <p className="mt-4 text-sm text-slate-600 text-center">
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setMessage('');
                setError('');
              }}
              className="text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
            >
              Forgot password?
            </button>
          </p>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4 mt-6">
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
              {submitting ? 'Sending...' : 'Send Reset Email'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
