'use client';

import { useEffect } from 'react';

// Registers /sw.js so browsers offer "Install app" on phones and desktops.
// In development the worker is removed instead, so cached build files never hide code changes.
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((registration) => registration.unregister()))
        .then(() => caches.keys())
        .then((keys) => keys.forEach((key) => caches.delete(key)))
        .catch(() => undefined);
      return;
    }
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // The app still works as a normal website if registration fails.
    });
  }, []);
  return null;
}
