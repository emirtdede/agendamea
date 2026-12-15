import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { api } from './api/client.ts';
import { installTauriWindowBridge } from './api/tauriBridge.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { readInitialLanguage } from './i18n/I18nContext.tsx';
import { loadLocaleBundle } from './i18n/localeLoader.ts';
import './fonts.css';
import './index.css';

// Mount Tauri v2 native window bridge synchronously before React renders
installTauriWindowBridge();

// Clean up any legacy Service Worker from earlier versions so localhost assets never serve stale bundles
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        void reg.unregister();
      }
    })
    .catch(() => {
      // Ignore service worker unregistration errors
    });
}

async function bootstrapApp() {
  api.prefetchBootstrap();
  const initialLang = readInitialLanguage().code;
  await loadLocaleBundle(initialLang);

  const rootEl = document.getElementById('root');
  if (rootEl) {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    );
  }
}

void bootstrapApp();
