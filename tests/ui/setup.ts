import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { EN_ABOUT_COPY, EN_SHORTCUTS_COPY } from '../../src/i18n/core/enAboutAndShortcuts';
import { EN_AI_COPY } from '../../src/i18n/core/enAiCopy';
import { TR_ABOUT_COPY, TR_SHORTCUTS_COPY } from '../../src/i18n/core/trAboutAndShortcuts';
import { TR_AI_COPY } from '../../src/i18n/core/trAiCopy';
import { seedLoadedLocaleBundle } from '../../src/i18n/localeLoader';
import {
  EN_DICTIONARY,
  EN_LEGAL_DOCUMENTS,
  TR_DICTIONARY,
  TR_LEGAL_DOCUMENTS,
} from '../../src/i18n/translations';

seedLoadedLocaleBundle('en', {
  dict: EN_DICTIONARY,
  legal: EN_LEGAL_DOCUMENTS,
  ai: EN_AI_COPY,
  about: EN_ABOUT_COPY,
  shortcuts: EN_SHORTCUTS_COPY,
});
seedLoadedLocaleBundle('tr', {
  dict: TR_DICTIONARY,
  legal: TR_LEGAL_DOCUMENTS,
  ai: TR_AI_COPY,
  about: TR_ABOUT_COPY,
  shortcuts: TR_SHORTCUTS_COPY,
});

afterEach(() => {
  cleanup();
});

if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('min-width'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }

  if (typeof globalThis.ResizeObserver === 'undefined') {
    class MockResizeObserver {
      observe() {
        // mock
      }
      unobserve() {
        // mock
      }
      disconnect() {
        // mock
      }
    }
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
  }

  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
}
