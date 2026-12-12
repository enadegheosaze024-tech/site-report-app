// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// createBrowserRouter + RouterProvider set up client-side routing.
// Login handles sign in / sign up; Settings shows account info and sign out.
// NOTE: The private cash-ledger route (/ledger) is intentionally NOT added
// here yet — it lives in its own separate UI route for ledger isolation.
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Login } from '@/pages/Login';
import { ReportEditor } from '@/pages/ReportEditor';
import { Settings } from '@/pages/Settings';

// -------------------------------------------------------------------
// Route Configuration
// -------------------------------------------------------------------
// Defines the public routes for Milestone 2:
//   '/'        -> Login (sign in form)
//   '/login'   -> Login (sign in form)
//   '/signup'  -> Login (sign up form, same component, different mode)
//   '/settings'-> Settings (account info + sign out)
//   '/report'  -> ReportEditor (daily site report editor)
// All routes are open in Milestone 2; protected routes come later.
// NOTE: The private cash-ledger route (/ledger) is intentionally NOT added
// here yet — it lives in its own separate UI route for ledger isolation.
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
    path: '/signup',
    element: <Login />,
  },
  {
    path: '/settings',
    element: <Settings />,
  },
  {
    path: '/report',
    element: <ReportEditor />,
  },
]);

// -------------------------------------------------------------------
// Root Component
// -------------------------------------------------------------------
// App simply wires the router into the page via RouterProvider.
// No rendering logic lives here directly — routes render their own pages.
function App() {
  return <RouterProvider router={router} />;
}

export default App;
