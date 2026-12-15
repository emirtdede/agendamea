import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  let appVersion = '1.1.0';
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8'),
    ) as { version?: string };
    if (typeof pkg.version === 'string' && pkg.version.trim()) {
      appVersion = pkg.version.trim();
    }
  } catch {
    // Keep fallback version
  }
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 550,
      rolldownOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
        },
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 25,
              },
              {
                name: 'i18n-core',
                test: /src[\\/]i18n[\\/](?:languages|I18nContext|localeLoader|core[\\/]errorLocalizer)\.tsx?$/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
  };
});
