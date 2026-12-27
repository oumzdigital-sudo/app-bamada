import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Tier 1 Google Maps Platform quota & auth error monitoring
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  const msg = args.map((a) => String(a)).join(' ');
  const customMapId = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim();

  if (
    !customMapId &&
    msg.includes('Unable to fetch configuration for mapId') &&
    msg.includes('DEMO_MAP_ID')
  ) {
    try {
      window.sessionStorage.setItem('gmp_demo_map_id_unavailable', '1');
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('gmp-mapid-unavailable'));
    console.warn('[Maps Fallback] DEMO_MAP_ID config unavailable; using OverlayView markers.');
    return;
  }

  origConsoleError.apply(console, args);
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

// Purge any previously installed dev-mode Workbox service worker so updates load immediately
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => undefined);
}

createRoot(document.getElementById('root')!).render(<App />);
