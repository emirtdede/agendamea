import type { UiDictionary } from '../i18n/translations';

export interface OpenSourceComponentEntry {
  name: string;
  version: string;
  license: string;
  author: string;
  url: string;
}

export interface OpenSourceCategoryGroup {
  id: 'core';
  titleKey: keyof UiDictionary;
  items: readonly OpenSourceComponentEntry[];
}

/**
 * Audited open-source runtime components for Agendamea.
 * Synced directly against package.json. Zero GPL/AGPL/LGPL runtime dependencies.
 */
export const OPEN_SOURCE_COMPONENTS: readonly OpenSourceComponentEntry[] = [
  {
    name: 'React & React DOM',
    version: '19.0.1',
    license: 'MIT',
    author: '© Meta Platforms, Inc.',
    url: 'https://react.dev',
  },
  {
    name: 'Tailwind CSS',
    version: '4.3.3',
    license: 'MIT',
    author: '© Tailwind Labs, Inc.',
    url: 'https://tailwindcss.com',
  },
  {
    name: 'Lucide React',
    version: '0.546.0',
    license: 'ISC',
    author: '© Lucide Contributors',
    url: 'https://lucide.dev',
  },
  {
    name: 'Electron',
    version: '45.4.1',
    license: 'MIT',
    author: '© OpenJS Foundation',
    url: 'https://www.electronjs.org',
  },
  {
    name: 'Express',
    version: '4.21.2',
    license: 'MIT',
    author: '© Express Contributors',
    url: 'https://expressjs.com',
  },
  {
    name: 'Better-SQLite3',
    version: '13.2.0',
    license: 'MIT',
    author: '© Joshua Wise',
    url: 'https://github.com/WiseLibs/better-sqlite3',
  },
  {
    name: 'Vite',
    version: '8.3.0',
    license: 'MIT',
    author: '© VoidZero Inc. & Vite Contributors',
    url: 'https://vite.dev',
  },
  {
    name: 'TypeScript',
    version: '7.0.2',
    license: 'Apache-2.0',
    author: '© Microsoft Corporation',
    url: 'https://www.typescriptlang.org',
  },
  {
    name: 'Zod',
    version: '4.6.7',
    license: 'MIT',
    author: '© Colin McDonnell',
    url: 'https://zod.dev',
  },
  {
    name: 'Pino',
    version: '10.4.0',
    license: 'MIT',
    author: '© Matteo Collina',
    url: 'https://getpino.io',
  },
  {
    name: 'Electron Updater',
    version: '6.8.11',
    license: 'MIT',
    author: '© Electron Builder Contributors',
    url: 'https://www.electron.build',
  },
  {
    name: '.NET 10 WPF',
    version: '10.0',
    license: 'MIT',
    author: '© .NET Foundation & Microsoft',
    url: 'https://github.com/dotnet/wpf',
  },
];

export const OPEN_SOURCE_GROUPS: readonly OpenSourceCategoryGroup[] = [
  {
    id: 'core',
    titleKey: 'aboutHealthRuntimeLabel',
    items: OPEN_SOURCE_COMPONENTS,
  },
];
