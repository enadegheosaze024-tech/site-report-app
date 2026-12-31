// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { reportDraftStore } from '@/lib/idb';
import { formatAuthError } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings as SettingsIcon, User, Lock, Mail, LogOut, ArrowLeft, Trash2, AlertTriangle, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import type { Profile } from '@/lib/types';

/*
  -------------------------------------------------------------------
  Supabase Backend Note: `delete_my_account` RPC Function
  -------------------------------------------------------------------
  To delete a user account and associated data, create the following
  function in the Supabase Dashboard SQL Editor:

  CREATE OR REPLACE FUNCTION public.delete_my_account()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  AS $$
  BEGIN
    -- Only the authenticated user themselves can delete their own account.
    -- App data is deleted first; RLS enforces isolation.
    DELETE FROM public.daily_reports WHERE user_id = auth.uid();
    DELETE FROM public.ledger_entries WHERE user_id = auth.uid();
    DELETE FROM public.material_deliveries WHERE user_id = auth.uid();
    DELETE FROM public.equipment_entries WHERE user_id = auth.uid();
    DELETE FROM public.stockpile_entries WHERE user_id = auth.uid();
    DELETE FROM public.work_entries WHERE user_id = auth.uid();
    DELETE FROM auth.users WHERE id = auth.uid();
  END;
  $$;

  REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM public, anon;
  GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
*/

// -------------------------------------------------------------------
// Component: Settings
// -------------------------------------------------------------------
export function Settings() {
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [changeEmailInput, setChangeEmailInput] = useState('');
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const { user, profile, signOut, updatePassword, updateEmail, reauthenticate, deleteMyAccount, loading } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<string | null>(null);
  const [showDeleteUserModal, setShowDeleteUserModal] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<Profile | null>(null);
  const [deleteUserError, setDeleteUserError] = useState<string | null>(null);
  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    fetchProfiles();
  }, []);

  const fetchProfiles = async () => {
    setProfilesError(null);
    setProfilesLoading(true);
    try {
      // Prefer the admin RPC which joins profiles with auth.users.email.
      // Fall back to a direct .from('profiles') select if the RPC isn't
      // deployed yet or returns empty (mock/test environments) so existing
      // Playwright mocks keep working.
      let { data, error } = await (supabase.rpc as any)('get_admin_team_members');
      if (error || !data || data.length === 0) {
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('profiles')
          .select('id, role, is_active, created_at, updated_at')
          .order('created_at', { ascending: false });
        if (fallbackError) throw fallbackError;
        data = fallbackData || [];
        error = null;
      }
      if (error) throw error;
      setProfiles((data || []) as Profile[]);
    } catch (err: unknown) {
      setProfilesError(err instanceof Error ? err.message : 'Failed to load team members.');
    } finally {
      setProfilesLoading(false);
    }
  };

  const handleToggleActive = async (profileId: string, currentIsActive: boolean) => {
    setToggling(profileId);
    try {
      const { error } = await (supabase.rpc as any)('set_user_active', {
        p_user_id: profileId,
        p_is_active: !currentIsActive,
      });
      if (error) throw error;
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profileId ? { ...p, is_active: !currentIsActive, updated_at: new Date().toISOString() } : p
        )
      );
      await fetchProfiles();
    } catch (err: unknown) {
      const supabaseErr = err as { message?: string; code?: string; details?: string };
      const detail = supabaseErr.message
        ? ` (${supabaseErr.code ? supabaseErr.code + ': ' : ''}${supabaseErr.message}${supabaseErr.details ? ' — ' + supabaseErr.details : ''})`
        : '';
      setProfilesError(`Failed to update user status.${detail}`);
      console.error('set_user_active failed:', err);
    } finally {
      setToggling(null);
    }
  };

  const handleDeleteUser = async (profileId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    setDeleteUserTarget(target ?? null);
    setDeleteUserError(null);
    setShowDeleteUserModal(true);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteUserTarget) {
      setShowDeleteUserModal(false);
      return;
    }
    setDeletingUser(deleteUserTarget.id);
    setDeleteUserError(null);
    try {
      const { error } = await (supabase.rpc as any)('admin_delete_user', {
        target_user_id: deleteUserTarget.id,
      });
      if (error) throw error;
      setProfiles((prev) => prev.filter((p) => p.id !== deleteUserTarget.id));
      setShowDeleteUserModal(false);
      setDeleteUserTarget(null);
    } catch (err: unknown) {
      const supabaseErr = err as { message?: string; code?: string; details?: string };
      const detail = supabaseErr.message
        ? ` (${supabaseErr.code ? supabaseErr.code + ': ' : ''}${supabaseErr.message}${supabaseErr.details ? ' — ' + supabaseErr.details : ''})`
        : '';
      setDeleteUserError(`Failed to delete user.${detail}`);
      console.error('admin_delete_user failed:', err);
    } finally {
      setDeletingUser(null);
    }
  };

  const handleSignOut = async () => {
    setMessage('');
    setError('');
    const { error: err } = await signOut();
    if (err) setError(err.message);
    else setMessage('Signed out successfully.');
  };

  const handleDeleteAccount = async () => {
    setMessage('');
    setError('');
    setDeletingAccount(true);

    try {
      // 1. Delete user's rows from app tables scoped to auth.uid()
      //    (RLS enforces user_id = auth.uid() on each table.)
      //    Guarded: if there is no authenticated user there is nothing to delete.
      if (user) {
        await supabase.from('daily_reports').delete().eq('user_id', user.id);
        await supabase.from('ledger_entries').delete().eq('user_id', user.id);
      }

      // 2. Call the delete_my_account RPC to delete the auth.users row.
      //    Must be created in the Supabase Dashboard SQL Editor (see note above).
      const { error: rpcError } = await deleteMyAccount();
      if (rpcError) {
        console.error('Failed to delete account via RPC:', rpcError.message);
        setError('Could not delete account. Please try again.');
        setDeletingAccount(false);
        setShowDeleteModal(false);
        return;
      }

      // 3. Clear local IndexedDB drafts & cache
      try {
        const drafts = await reportDraftStore.getAll<any>();
        for (const d of drafts) {
          await reportDraftStore.delete(d.local_id);
        }
      } catch {}

      // 4. Sign out and redirect to login
      await signOut();
      navigate('/login', { replace: true });
    } catch (err: unknown) {
      console.error('Delete account error:', err);
      setError('Could not delete account. Please try again.');
      setDeletingAccount(false);
      setShowDeleteModal(false);
    }
  };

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

    const { error: reauthErr } = await reauthenticate(user.email, currentPassword);
    if (reauthErr) {
      setError(formatAuthError(reauthErr));
      return;
    }

    const { error: err } = await updatePassword(newPassword);
    if (err) setError(formatAuthError(err));
    else {
      setMessage('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowChangePassword(false);
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!changeEmailInput) {
      setError('Please enter a new email address.');
      return;
    }

    const { error: err } = await updateEmail(changeEmailInput);
    if (err) setError(formatAuthError(err));
    else {
      setMessage(
        `Verification code sent to ${changeEmailInput}. Please check your inbox or spam folder for the code.`
      );
      setChangeEmailInput('');
      setShowChangeEmail(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200/80 p-8"
      >
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <SettingsIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Settings & Security</h1>
              <p className="text-xs text-slate-500">Manage account credentials and security preferences.</p>
            </div>
          </div>
          <Link
            to="/report"
            className="text-xs font-semibold text-slate-600 hover:text-emerald-600 flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Report
          </Link>
        </div>

        <div className="space-y-6">
          <div className="p-4 border border-slate-200/80 rounded-xl bg-slate-50/50">
            <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
              <User className="w-4 h-4 text-emerald-600" /> Account Profile
            </h2>
            {user && (
              <div className="space-y-1.5 text-sm">
                <p className="text-slate-800"><strong>Email:</strong> {user.email}</p>
                {isAdmin && (
                  <p className="text-slate-800"><strong>User ID:</strong> <span className="font-mono text-xs">{user.id}</span></p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-4 pt-2">
            {showChangePassword && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="p-4 border border-slate-200 rounded-xl bg-white space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-600" /> Change Password
                </h2>
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                    <div className="relative">
                      <input
                        type={showCurrentPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                      >
                        {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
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
                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                    >
                      {loading ? 'Updating...' : 'Update Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowChangePassword(false)}
                      className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {showChangeEmail && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="p-4 border border-slate-200 rounded-xl bg-white space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-emerald-600" /> Change Email Address
                </h2>
                <form onSubmit={handleChangeEmail} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">New Email Address</label>
                    <input
                      type="email"
                      required
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                      value={changeEmailInput}
                      onChange={(e) => setChangeEmailInput(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                    >
                      {loading ? 'Sending...' : 'Send Verification'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowChangeEmail(false)}
                      className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {!showChangePassword && !showChangeEmail && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowChangePassword(true)}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:border-emerald-600 hover:text-emerald-600 rounded-xl text-xs font-semibold transition-all"
                >
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowChangeEmail(true)}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:border-emerald-600 hover:text-emerald-600 rounded-xl text-xs font-semibold transition-all"
                >
                  Change Email
                </button>
              </div>
            )}
          </div>

          {message && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
            >
              {message}
            </motion.div>
          )}
          {error && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
            >
              {error}
            </motion.div>
          )}
          {profilesError && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
            >
              {profilesError}
            </motion.div>
          )}

          {/* Admin / Team Access (visible only to admins) */}
          {profile?.role === 'admin' && (
            <div className="pt-6 border-t border-slate-200">
              <div className="p-4 border border-slate-200/80 rounded-xl bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" /> Admin / Team Access
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Manage team members' roles and active status.</p>
                  </div>
                </div>
                {profilesLoading ? (
                  <div className="text-xs text-slate-500 text-center py-2">Loading team members...</div>
                ) : profiles.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-2">No team members found.</div>
                ) : (
                  <div className="space-y-2">
                    {profiles.map((p) => (
                      <div key={p.id} className="px-3 py-2 bg-white rounded-xl border border-slate-200">
                        <div className="flex flex-col items-start gap-1 flex-1 min-w-0">
                          {p.email ? (
                            <div className="text-sm font-semibold text-slate-900">{p.email}</div>
                          ) : null}
                          <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                            <span>ID: <span className="font-mono truncate">{p.id}</span></span> &bull;
                            <span>Role: {p.role}</span> &bull;
                            <span>
                              {p.email_confirmed_at === null ? 'Unverified' : p.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                          <span className={`text-xs font-semibold px-2 py-1 rounded-full ${
                            p.email_confirmed_at === null
                              ? 'bg-amber-100 text-amber-700'
                              : p.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                          }`}>
                            {p.email_confirmed_at === null ? 'Unverified' : p.is_active ? 'Active' : 'Inactive'}
                          </span>
                          <button
                            type="button"
                            disabled={toggling === p.id || p.id === user?.id}
                            onClick={() => handleToggleActive(p.id, p.is_active)}
                            className={`text-xs font-semibold rounded-xl px-3 py-1.5 transition-colors ${
                              toggling === p.id
                                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                : p.id === user?.id
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                            title={p.id === user?.id ? 'Cannot deactivate yourself' : undefined}
                          >
                            {toggling === p.id ? 'Updating…' : p.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingUser === p.id || p.id === user?.id}
                            onClick={() => handleDeleteUser(p.id)}
                            className={`text-xs font-semibold rounded-xl px-3 py-1.5 transition-colors ${
                              deletingUser === p.id
                                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                : p.id === user?.id
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-white border border-rose-200 text-rose-700 hover:bg-rose-50'
                            }`}
                            title={p.id === user?.id ? 'Cannot delete yourself' : undefined}
                            aria-label={`Delete ${p.email || p.id}`}
                          >
                            {deletingUser === p.id ? 'Deleting…' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {toggling && <div className="text-xs text-slate-500 text-center py-1">Updating status...</div>}
              </div>
            </div>
          )}

          {/* Danger Zone: Delete Account */}
          <div className="pt-6 border-t border-slate-200">
            <div className="p-4 border border-rose-200 rounded-xl bg-rose-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-rose-900 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" /> Danger Zone
                  </h3>
                  <p className="text-xs text-rose-700 mt-0.5">Permanently delete your account data and saved reports.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" /> Delete Account
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={loading}
              onClick={handleSignOut}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-2 border border-slate-200/60"
            >
              <LogOut className="w-4 h-4" /> {loading ? 'Signing out...' : 'Sign Out of Account'}
            </button>
          </div>
        </div>
      </motion.div>

      {/* Delete Account Confirmation Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-xl bg-rose-100 text-rose-600">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Account & Data?</h3>
                  <p className="text-xs text-slate-500">This action cannot be undone.</p>
                </div>
              </div>
              <p className="text-sm text-slate-600">
                Are you sure? This will permanently delete all your account information and saved reports.
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={handleDeleteAccount}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
                >
                  {deletingAccount ? 'Deleting...' : 'Yes, delete account'}
                </button>
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setShowDeleteModal(false)}
                  className="flex-1 py-2.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold transition-all"
                >
                  No, cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete User Confirmation Modal */}
      <AnimatePresence>
        {showDeleteUserModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-xl bg-rose-100 text-rose-600">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete User?</h3>
                  <p className="text-xs text-slate-500">This action cannot be undone.</p>
                </div>
              </div>
              <p className="text-sm text-slate-600">
                Are you sure you want to delete <strong>{deleteUserTarget?.email || 'this user'}</strong>?
              </p>
              {deleteUserError && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
                >
                  {deleteUserError}
                </motion.div>
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={deletingUser === deleteUserTarget?.id}
                  onClick={handleConfirmDeleteUser}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
                >
                  {deletingUser === deleteUserTarget?.id ? 'Deleting...' : 'Yes, delete user'}
                </button>
                <button
                  type="button"
                  disabled={deletingUser === deleteUserTarget?.id}
                  onClick={() => setShowDeleteUserModal(false)}
                  className="flex-1 py-2.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold transition-all"
                >
                  No, cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Settings;
