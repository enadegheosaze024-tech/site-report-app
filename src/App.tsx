import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Login } from '@/pages/Login';
import { Settings } from '@/pages/Settings';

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
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
