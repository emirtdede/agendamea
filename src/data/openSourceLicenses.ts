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
 * Synced directly against package.json and src-tauri/Cargo.toml. Zero GPL/AGPL/LGPL runtime dependencies.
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
    name: 'Tauri',
    version: '2.13',
    license: 'MIT / Apache-2.0',
    author: '© Tauri Programme within The Commons Conservancy',
    url: 'https://v2.tauri.app',
  },
  {
    name: 'Rusqlite & SQLite',
    version: '0.44',
    license: 'MIT / Public Domain',
    author: '© The rusqlite developers & SQLite',
    url: 'https://github.com/rusqlite/rusqlite',
  },
  {
    name: 'Serde',
    version: '1.0',
    license: 'MIT / Apache-2.0',
    author: '© Erick Tryzelaar & David Tolnay',
    url: 'https://serde.rs',
  },
  {
    name: 'Tokio',
    version: '1.54',
    license: 'MIT',
    author: '© Tokio Contributors',
    url: 'https://tokio.rs',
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
    name: '.NET 10 WPF',
    version: '10.0',
    license: 'MIT',
    author: '© .NET Foundation & Microsoft',
    url: 'https://github.com/dotnet/wpf',
  },
  {
    name: 'llama.cpp & whisper.cpp (Optional Local AI)',
    version: '2026',
    license: 'MIT',
    author: '© Georgi Gerganov & ggml-org contributors',
    url: 'https://github.com/ggml-org/llama.cpp',
  },
  {
    name: 'sherpa-onnx & Meta Omnilingual ASR (Optional)',
    version: '1.12 / 300M',
    license: 'Apache-2.0',
    author: '© k2-fsa & Meta FAIR',
    url: 'https://github.com/facebookresearch/omnilingual-asr',
  },
  {
    name: 'Qwen3.5, Gemma 4 & Qwen3-Embedding (Optional)',
    version: '2026',
    license: 'Apache-2.0',
    author: '© Alibaba Qwen Team & Google DeepMind',
    url: 'https://huggingface.co/Qwen',
  },
];

export const OPEN_SOURCE_GROUPS: readonly OpenSourceCategoryGroup[] = [
  {
    id: 'core',
    titleKey: 'aboutHealthRuntimeLabel',
    items: OPEN_SOURCE_COMPONENTS,
  },
];
