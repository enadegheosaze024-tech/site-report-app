import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';

export function Settings() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const { user, signOut, loading } = useAuth();

  const handleSignOut = async () => {
    setMessage('');
    setError('');
    const { error: err } = await signOut();
    if (err) setError(err.message);
    else setMessage('Signed out successfully.');
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-semibold text-slate-900 mb-6">Settings</h1>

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

          <button
            type="button"
            disabled={loading}
            onClick={handleSignOut}
            className="w-full px-4 py-2 bg-red-600 text-white rounded-md font-medium disabled:opacity-60 hover:bg-red-700"
          >
            {loading ? 'Signing out...' : 'Sign Out'}
          </button>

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
        </div>
      </div>
    </div>
  );
}
