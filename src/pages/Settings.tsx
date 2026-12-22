// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useState manages local feedback state (message / error).
// useAuth is the Zustand store that holds the current user session
// and provides signOut.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

// -------------------------------------------------------------------
// Component
// -------------------------------------------------------------------
// Settings is the account page: it shows the signed-in user's email
// and user ID, and offers a sign-out button. It is reachable at /settings.
export function Settings() {
  // -------------------------------------------------------------------
  // Types / State
  // -------------------------------------------------------------------
  // message / error : transient feedback shown after sign-out succeeds or fails.
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  // Change Password form fields and visibility.
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);
  // Change Email form field and visibility.
  const [changeEmailInput, setChangeEmailInput] = useState('');
  const [showChangeEmail, setShowChangeEmail] = useState(false);

  // -------------------------------------------------------------------
  // Data Loading / API Calls (via store)
  // -------------------------------------------------------------------
  // user, signOut, updatePassword, updateEmail, reauthenticate, loading come from the auth store (Supabase-backed).
  const { user, signOut, updatePassword, updateEmail, reauthenticate, loading } = useAuth();

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  // handleSignOut clears feedback, calls signOut via the store, then
  // reports success or failure back to the user.
  const handleSignOut = async () => {
    setMessage('');
    setError('');
    const { error: err } = await signOut();
    if (err) setError(err.message);
    else setMessage('Signed out successfully.');
  };

  // handleChangePassword re-authenticates with the current password, then
  // updates the password via Supabase. Requires current + new + confirm to match.
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!user || !user.email) {
      setError('No signed-in user found.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    // Re-authenticate with the current password before changing it.
    const { error: reauthErr } = await reauthenticate(user.email, currentPassword);
    if (reauthErr) {
      setError(reauthErr.message || 'Current password is incorrect.');
      return;
    }

    const { error: err } = await updatePassword(newPassword);
    if (err) setError(err.message);
    else {
      setMessage('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowChangePassword(false);
    }
  };

  // handleChangeEmail updates the user's email via Supabase. A verification
  // link is sent to the new email and must be verified before it takes effect.
  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!changeEmailInput) {
      setError('Please enter a new email address.');
      return;
    }

    const { error: err } = await updateEmail(changeEmailInput);
    if (err) setError(err.message);
    else {
      setMessage(`Verification email sent to ${changeEmailInput}. Please check your inbox to confirm the new address.`);
      setChangeEmailInput('');
      setShowChangeEmail(false);
    }
  };

  // -------------------------------------------------------------------
  // UI Rendering
  // -------------------------------------------------------------------
  // Layout: page title, an Account card showing email + user ID (when signed in),
  // a red Sign Out button, and success/error callouts below the form.
  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Settings</h1>
          <Link
            to="/report"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 underline"
          >
            Back to Report
          </Link>
        </div>

        <div className="space-y-6">
          <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">Account</h2>
            {user && (
              <div className="space-y-2 text-sm">
                <p className="text-slate-900"><strong>Email:</strong> {user.email}</p>
                <p className="text-slate-900"><strong>User ID:</strong> {user.id}</p>
              </div>
            )}
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-200">
            {/* Change Password form */}
            {showChangePassword && (
              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-slate-700">Change Password</h2>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-500 focus:border-transparent outline-none"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </div>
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
                    disabled={loading}
                    className="w-full px-4 py-2 bg-slate-900 text-white rounded-md font-medium disabled:opacity-60"
                  >
                    {loading ? 'Updating...' : 'Change Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowChangePassword(false)}
                    className="text-sm text-slate-600 underline hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </form>
              </div>
            )}

            {/* Change Email form */}
            {showChangeEmail && (
              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-slate-700">Change Email</h2>
                <form onSubmit={handleChangeEmail} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      New Email Address
                    </label>
                    <input
                      type="email"
                      required
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-500 focus:border-transparent outline-none"
                      value={changeEmailInput}
                      onChange={(e) => setChangeEmailInput(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full px-4 py-2 bg-slate-900 text-white rounded-md font-medium disabled:opacity-60"
                  >
                    {loading ? 'Updating...' : 'Change Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowChangeEmail(false)}
                    className="text-sm text-slate-600 underline hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </form>
                <p className="mt-2 text-sm text-slate-500">
                  A verification link will be sent to the new email address. You must
                  verify it before the change takes effect.
                </p>
              </div>
            )}

            <div className="flex items-center gap-4">
              {!showChangePassword && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowChangePassword(true)}
                  className="text-sm text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
                >
                  Change Password
                </button>
              )}

              {!showChangeEmail && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowChangeEmail(true)}
                  className="text-sm text-blue-600 font-medium underline underline-offset-4 hover:text-blue-800"
                >
                  Change Email
                </button>
              )}
            </div>


          </div>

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

          <button
            type="button"
            disabled={loading}
            onClick={handleSignOut}
            className="w-full px-4 py-2 bg-red-600 text-white rounded-md font-medium disabled:opacity-60 hover:bg-red-700"
          >
            {loading ? 'Signing out...' : 'Sign Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
