import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AppearanceSettingsTab } from '../../src/components/settings/AppearanceSettingsTab';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { createPreferencesStore } from '../../src/store/preferencesStore';
import type { AppSettings, ButtonTextColorMode } from '../../src/types';
import { DEFAULT_GRADIENT } from '../../src/utils/themes';

function Harness({ initialMode = 'auto' as ButtonTextColorMode }) {
  const [btnMode, setBtnMode] = useState<ButtonTextColorMode>(initialMode);
  const [btnHex, setBtnHex] = useState('#000000');

  return (
    <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
      <AppearanceSettingsTab
        themeMode="light"
        themeId="palette-red"
        windowBackdrop="none"
        customThemeColor="#fef2f2"
        themeGradient={DEFAULT_GRADIENT}
        buttonTextColorMode={btnMode}
        customButtonTextColor={btnHex}
        appIconMode="match-theme"
        appIconPresetId="black"
        customIconColor="#ad4040"
        appIconGradient={DEFAULT_GRADIENT}
        onChangeThemeMode={vi.fn()}
        onChangeThemeId={vi.fn()}
        onChangeWindowBackdrop={vi.fn()}
        onChangeCustomThemeColor={vi.fn()}
        onChangeThemeGradient={vi.fn()}
        onChangeButtonTextColorMode={setBtnMode}
        onChangeCustomButtonTextColor={(hex) => {
          setBtnMode('custom');
          setBtnHex(hex);
        }}
        onResetAppearance={() => {
          setBtnMode('auto');
          setBtnHex('#000000');
        }}
      />
    </I18nProvider>
  );
}

describe('Button Text Color card & preferencesStore persistence', () => {
  it('switches between auto, white, black, and custom HEX with live preview updates', () => {
    render(<Harness />);

    expect(screen.getByTestId('button-text-color-card')).toBeInTheDocument();
    const sampleBtn = screen.getByTestId('button-text-color-sample');
    const hexBtn = screen.getByTestId('copy-button-text-hex-btn');

    // Switch to White
    fireEvent.click(screen.getByTestId('button-text-mode-white'));
    expect(sampleBtn).toHaveStyle({ color: 'rgb(255, 255, 255)' });
    expect(hexBtn).toHaveTextContent('#FFFFFF');

    // Switch to Black
    fireEvent.click(screen.getByTestId('button-text-mode-black'));
    expect(sampleBtn).toHaveStyle({ color: 'rgb(0, 0, 0)' });
    expect(hexBtn).toHaveTextContent('#000000');

    // Switch to Custom -> opens spectrum picker and accepts HEX input
    fireEvent.click(screen.getByTestId('button-text-mode-custom'));
    const hexInput = screen.getByTestId('custom-button-text-hex-input') as HTMLInputElement;
    expect(screen.getByTestId('button-text-color-aa-preview')).toBeInTheDocument();

    fireEvent.focus(hexInput);
    fireEvent.change(hexInput, { target: { value: '#facc15' } });
    fireEvent.blur(hexInput);

    expect(sampleBtn).toHaveStyle({ color: 'rgb(250, 204, 21)' });
    expect(hexBtn).toHaveTextContent('#FACC15');
    expect(screen.getByTestId('button-text-mode-custom')).toHaveTextContent('#facc15');
  });

  it('persists buttonTextColorMode & customButtonTextColor in preferencesStore and resets cleanly', async () => {
    vi.useFakeTimers();
    try {
      const patches: Array<Partial<AppSettings>> = [];
      const store = createPreferencesStore(async (patch) => {
        patches.push(patch);
        return {
          themeMode: 'light',
          themeId: 'palette-red',
          sidebarCollapsed: false,
          ...patch,
        } as AppSettings;
      });

      act(() => {
        store.setButtonTextColorMode('white');
      });
      expect(store.getState().buttonTextColorMode).toBe('white');
      expect(patches.at(-1)).toMatchObject({ buttonTextColorMode: 'white' });

      act(() => {
        store.setCustomButtonTextColor('#10B981');
      });
      expect(store.getState().buttonTextColorMode).toBe('custom');
      expect(store.getState().customButtonTextColor).toBe('#10b981');
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
      expect(patches.at(-1)).toMatchObject({
        buttonTextColorMode: 'custom',
        customButtonTextColor: '#10b981',
      });

      act(() => {
        store.resetAppearance();
      });
      expect(store.getState().buttonTextColorMode).toBe('auto');
      expect(store.getState().customButtonTextColor).toBe('#000000');
      store.disposeTimers();
    } finally {
      vi.useRealTimers();
    }
  });
});
