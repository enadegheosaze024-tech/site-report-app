// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React and ReactDOM are used to mount the application into the DOM.
// App is the root component that contains the router and route definitions.
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// -------------------------------------------------------------------
// UI Rendering / App Mount
// -------------------------------------------------------------------
// Grabs the #root element from index.html and renders the App inside
// React.StrictMode. StrictMode helps catch side-effects during development
// but does not change production behavior.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
