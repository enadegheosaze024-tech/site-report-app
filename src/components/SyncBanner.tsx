// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// React and useEffect/useState for monitoring online/offline status.
// WifiOff icon from lucide-react.
// cn utility for conditional class merging.
import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';

// -------------------------------------------------------------------
// Component: SyncBanner
// -------------------------------------------------------------------
// A global top-level banner that appears only when the device is offline.
// Uses the browser's navigator.onLine API and online/offline events
// to stay in sync with the hardware connection state.
// High-contrast neutral grays per UI rule #4.
export const SyncBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="bg-slate-900 text-white py-2 px-4 flex items-center justify-center gap-2 text-sm sticky top-0 z-50 animate-in slide-in-from-top">
      <WifiOff className="w-4 h-4 text-slate-400" />
      <span>Working Offline — Drafts will sync when reconnected</span>
    </div>
  );
};
