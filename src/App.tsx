// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// createBrowserRouter + RouterProvider set up client-side routing.
// Login handles sign in / sign up; Settings shows account info and sign out.
// NOTE: The private cash-ledger route (/ledger) is intentionally NOT added
// here yet — it lives in its own separate UI route for ledger isolation.
import { useEffect } from 'react';
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { Login } from '@/pages/Login';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ReportEditor } from '@/pages/ReportEditor';
import { ReportList } from '@/pages/ReportList';
import { ReportView } from '@/pages/ReportView';
import { Settings } from '@/pages/Settings';
import Ledger from '@/pages/Ledger';
import { ResetPassword } from '@/pages/ResetPassword';

// -------------------------------------------------------------------
// Protected Route Component
// -------------------------------------------------------------------
// Simple wrapper to redirect to /login if the user is not authenticated.
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const user = useAuth((state) => state.user);
  const loading = useAuth((state) => state.loading);
  const accountStatus = useAuth((state) => state.accountStatus);

  // Test-only bypass: skip auth when ?test-auth=1 is in the URL or set in sessionStorage.
  // Gated strictly behind import.meta.env.DEV — never active in production builds.
  const isDev = import.meta.env.DEV;
  const testAuth = isDev && typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('test-auth') === '1' ||
    sessionStorage.getItem('test-auth') === '1'
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('test-auth') === '1') {
      sessionStorage.setItem('test-auth', '1');
    }
  }, []);

  if (loading && !testAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500 font-medium animate-pulse">Loading...</div>
      </div>
    );
  }

  // Allow offline access to cached reports — do not block navigation when
  // Supabase auth is unreachable. ReportList renders cached snapshots offline
  // and shows a reconnect notice. Only redirect online-but-unauthenticated users.
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return <>{children}</>;
  }

  if (!user && !testAuth) {
    return <Navigate to="/login" replace />;
  }

  // Deactivated / revoked account: redirect to login with a deactivation notice.
  if (accountStatus === 'deactivated') {
    return <Navigate to="/login?auth_error=deactivated" replace />;
  }

  return <>{children}</>;
}

// -------------------------------------------------------------------
// Route Configuration
// -------------------------------------------------------------------
// Defines the public and protected routes for Milestone 2.
// Protected routes are wrapped in <ProtectedRoute>.
const router = createBrowserRouter([
  {
    path: '/',
    element: <Login />,
  },
  {
    path: '/login',
    element: <Login />,
  },
  {
    path: '/forgot-password',
    element: <ForgotPassword />,
  },
  {
    path: '/signup',
    element: <Login />,
  },
  {
    path: '/settings',
    element: (
      <ProtectedRoute>
        <Settings />
      </ProtectedRoute>
    ),
  },
  {
    path: '/reset-password',
    element: <ResetPassword />,
  },
  {
    path: '/report',
    element: (
      <ProtectedRoute>
        <ReportEditor />
      </ProtectedRoute>
    ),
  },
  {
    path: '/report/:id',
    element: (
      <ProtectedRoute>
        <ReportEditor />
      </ProtectedRoute>
    ),
  },
  {
    path: '/report/view/:id',
    element: (
      <ProtectedRoute>
        <ReportView />
      </ProtectedRoute>
    ),
  },
  {
    path: '/report/list',
    element: (
      <ProtectedRoute>
        <ReportList />
      </ProtectedRoute>
    ),
  },
  {
    path: '/ledger',
    element: (
      <ProtectedRoute>
        <Ledger />
      </ProtectedRoute>
    ),
  },
]);

// -------------------------------------------------------------------
// Root Component
// -------------------------------------------------------------------
// App initializes the auth listener and provides the router.
function App() {
  const loading = useAuth((state) => state.loading);
  const accountStatus = useAuth((state) => state.accountStatus);

  // Test-only bypass: skip loading wait if ?test-auth=1 is in the URL.
  // Gated strictly behind import.meta.env.DEV — never active in production builds.
  const isDev = import.meta.env.DEV;
  const testAuth = isDev && typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('test-auth') === '1' ||
    sessionStorage.getItem('test-auth') === '1'
  );

  useEffect(() => {
    const handleAuthRedirect = async () => {
      const hash = window.location.hash;
      const search = window.location.search;
      const params = new URLSearchParams(search);
      const hashParams = new URLSearchParams(hash.replace(/^#/, ''));

      const error = params.get('error') || hashParams.get('error');
      const errorCode = params.get('error_code') || hashParams.get('error_code');

      if (error || errorCode || hash.includes('error=')) {
        await supabase.auth.signOut();
        window.history.replaceState({}, '', '/login?auth_error=otp_expired');
        return;
      }

      if (
        hash.includes('type=signup') ||
        search.includes('type=signup') ||
        hash.includes('confirmation') ||
        (hash.includes('access_token') && !testAuth)
      ) {
        await supabase.auth.signOut();
        sessionStorage.setItem('cedars_email_confirmed', '1');
        window.location.href = '/login?confirmed=1';
      }
    };
    handleAuthRedirect();

    const subscription = useAuth.getState().init();
    return () => {
      subscription.unsubscribe();
    };
  }, [testAuth]);

  // Deactivated / revoked account: show a clear notice without wiping IndexedDB drafts.
  if (accountStatus === 'deactivated') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center">
        <div className="max-w-md bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900 mb-2">Account deactivated</h2>
          <p className="text-slate-600 mb-6">
            This account has been deactivated by an administrator. Your offline drafts are
            preserved locally — contact your administrator to reactivate your account.
          </p>
        </div>
      </div>
    );
  }

  if (loading && !testAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500 font-medium animate-pulse">Loading...</div>
      </div>
    );
  }

  return <RouterProvider router={router} />;
}

export default App;
