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
import { Login } from '@/pages/Login';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ReportEditor } from '@/pages/ReportEditor';
import { Settings } from '@/pages/Settings';
import { ResetPassword } from '@/pages/ResetPassword';

// -------------------------------------------------------------------
// Protected Route Component
// -------------------------------------------------------------------
// Simple wrapper to redirect to /login if the user is not authenticated.
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500 font-medium animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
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
]);

// -------------------------------------------------------------------
// Root Component
// -------------------------------------------------------------------
// App initializes the auth listener and provides the router.
function App() {
  const loading = useAuth((state) => state.loading);

  useEffect(() => {
    const subscription = useAuth.getState().init();
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500 font-medium animate-pulse">Loading...</div>
      </div>
    );
  }

  return <RouterProvider router={router} />;
}

export default App;
