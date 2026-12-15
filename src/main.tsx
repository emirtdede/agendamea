import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { api } from './api/client.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { readInitialLanguage } from './i18n/I18nContext.tsx';
import { loadLocaleBundle } from './i18n/localeLoader.ts';
import './fonts.css';
import './index.css';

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
