import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AppearanceSettingsTab } from '../../src/components/settings/AppearanceSettingsTab';
import { GradientStudio } from '../../src/components/settings/GradientStudio';
import { WelcomeThemeStep } from '../../src/components/welcome/WelcomeThemeStep';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { createPreferencesStore } from '../../src/store/preferencesStore';
import type {
  AppSettings,
  ButtonTextColorMode,
  GradientSpec,
  ThemeId,
  WindowBackdropKind,
} from '../../src/types';
import { DEFAULT_GRADIENT } from '../../src/utils/themes';

function Harness({
  initialMode = 'auto' as ButtonTextColorMode,
  themeId = 'palette-red' as ThemeId,
  windowBackdrop = 'none' as WindowBackdropKind,
  highContrast = false,
}) {
  const [btnMode, setBtnMode] = useState<ButtonTextColorMode>(initialMode);
  const [btnHex, setBtnHex] = useState('#000000');

  return (
    <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
      <AppearanceSettingsTab
        themeMode="light"
        themeId={themeId}
        windowBackdrop={windowBackdrop}
        highContrast={highContrast}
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

function GradientHarness() {
  const [spec, setSpec] = useState<GradientSpec>(DEFAULT_GRADIENT);
  return (
    <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
      <GradientStudio
        spec={spec}
        onChange={setSpec}
        title="Tema Gradyanı"
        hint="Açıklama"
        startLabel="Başlangıç"
        endLabel="Bitiş"
        colorIndexLabel={(n) => `Renk ${n}`}
        addColorLabel="Renk Ekle"
        removeColorLabel="Rengi Kaldır"
        swapColorsLabel="Değiştir"
        angleLabel="Açı"
        testIdPrefix="test"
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

  it('AP-01: shows low-contrast warning for black text on black accent and recovers via Auto button', () => {
    render(<Harness themeId="palette-black" />);

    expect(screen.queryByTestId('button-text-contrast-warning')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('button-text-mode-black'));
    const warning = screen.getByTestId('button-text-contrast-warning');
    expect(warning).toBeInTheDocument();
    expect(warning).toHaveTextContent('1:1');

    fireEvent.click(screen.getByTestId('button-text-contrast-auto-btn'));
    expect(screen.queryByTestId('button-text-contrast-warning')).not.toBeInTheDocument();
    expect(screen.getByTestId('button-text-mode-auto')).toHaveAttribute('aria-pressed', 'true');
  });

  it('AP-04: disables Acrylic and Mica in High Contrast mode and displays explicit guidance', () => {
    render(<Harness windowBackdrop="acrylic" highContrast={true} />);

    expect(screen.getByTestId('window-backdrop-acrylic')).toBeDisabled();
    expect(screen.getByTestId('window-backdrop-mica')).toBeDisabled();
    expect(screen.getByTestId('window-backdrop-none')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('backdrop-high-contrast-hint')).toBeInTheDocument();
  });

  it('AP-02 & AP-14: syncFromBootstrap resets stale accessibility state and skips migration after onboarding', () => {
    const patches: Array<Partial<AppSettings>> = [];
    localStorage.setItem('agendamea-theme-id', 'palette-red');
    localStorage.setItem('agendamea-high-contrast', 'true');
    localStorage.setItem('agendamea-zoom-percent', '125');

    try {
      const store = createPreferencesStore(async (patch) => {
        patches.push(patch);
        return {
          themeMode: 'system',
          themeId: 'gradient',
          sidebarCollapsed: false,
          ...patch,
        } as AppSettings;
      });

      expect(store.getState().highContrast).toBe(true);
      expect(store.getState().zoomPercent).toBe(125);

      // DB was reset (onboardingCompleted: true, themeCustomized: false, highContrast: false, zoomPercent: 100)
      act(() => {
        store.syncFromBootstrap({
          themeMode: 'system',
          themeId: 'gradient',
          windowBackdrop: 'acrylic',
          sidebarCollapsed: false,
          onboardingCompleted: true,
          themeCustomized: false,
          highContrast: false,
          reducedMotion: false,
          strongFocusRing: false,
          zoomPercent: 100,
        });
      });

      expect(store.getState().highContrast).toBe(false);
      expect(store.getState().zoomPercent).toBe(100);
      expect(store.getState().themeId).toBe('gradient');
      // Must NOT overwrite reset DB with stale localStorage palette-red!
      expect(patches.some((p) => p.themeId === 'palette-red')).toBe(false);
      store.disposeTimers();
    } finally {
      localStorage.removeItem('agendamea-theme-id');
      localStorage.removeItem('agendamea-high-contrast');
      localStorage.removeItem('agendamea-zoom-percent');
    }
  });

  it('AP-12: GradientStudio preserves HEX input focus on Enter and opens in-app spectrum picker without OS color input', () => {
    const { container } = render(<GradientHarness />);
    expect(container.querySelector('input[type="color"]')).toBeNull();

    const hexInput = screen.getByTestId('test-stop-hex-0') as HTMLInputElement;
    hexInput.focus();
    expect(document.activeElement).toBe(hexInput);

    fireEvent.change(hexInput, { target: { value: '#10b981' } });
    fireEvent.keyDown(hexInput, { key: 'Enter' });
    expect(document.activeElement).toBe(hexInput);
    expect(hexInput.value).toBe('#10B981');

    const swatchBtn = screen.getByTestId('test-stop-swatch-0');
    expect(swatchBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(swatchBtn);
    expect(swatchBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('test-gradient-stop-picker')).toBeInTheDocument();
  });

  it('AP-09: WelcomeThemeStep exposes Window Surface toggles and active Ocean Gradient swatch', () => {
    const onBackdrop = vi.fn();
    const onTheme = vi.fn();
    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <WelcomeThemeStep
          themeMode="system"
          effectiveMode="dark"
          windowBackdrop="acrylic"
          themeId="gradient"
          themeGradient={DEFAULT_GRADIENT}
          customThemeColor="#1d4ed8"
          onChangeMode={vi.fn()}
          onChangeWindowBackdrop={onBackdrop}
          onChangeTheme={onTheme}
          onChangeCustomThemeColor={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId('welcome-gradient-theme-btn')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('welcome-backdrop-acrylic')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('welcome-backdrop-none'));
    expect(onBackdrop).toHaveBeenCalledWith('none');
  });

  it('VA-01: White button text swatch uses inline #ffffff style rather than theme-overridden .bg-white class', () => {
    render(<Harness themeId="palette-black" />);
    const whiteBtn = screen.getByTestId('button-text-mode-white');
    const dot = whiteBtn.querySelector('span > span') as HTMLElement | null;
    expect(dot).not.toBeNull();
    expect(dot?.className).not.toContain('bg-white');
    expect(dot?.style.backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('VA-02 & VA-05: syncFromBootstrap resets omitted appearance fields from stale localStorage and highContrast blocks glass persistence', () => {
    localStorage.setItem('agendamea-button-text-color-mode', 'black');
    localStorage.setItem('agendamea-app-icon-mode', 'custom');
    localStorage.setItem('agendamea-list-density', 'compact');
    try {
      const store = createPreferencesStore(
        async (patch) =>
          ({
            themeMode: 'system',
            themeId: 'gradient',
            sidebarCollapsed: false,
            ...patch,
          }) as AppSettings,
      );

      expect(store.getState().buttonTextColorMode).toBe('black');
      expect(store.getState().appIconMode).toBe('custom');
      expect(store.getState().listDensity).toBe('compact');

      act(() => {
        store.syncFromBootstrap({
          themeMode: 'system',
          themeId: 'gradient',
          windowBackdrop: 'acrylic',
          sidebarCollapsed: false,
          onboardingCompleted: true,
          highContrast: true,
          zoomPercent: 100,
        });
      });

      expect(store.getState().buttonTextColorMode).toBe('auto');
      expect(store.getState().appIconMode).toBe('match-theme');
      expect(store.getState().listDensity).toBe('comfortable');

      // VA-05: High Contrast blocks switching backdrop to acrylic/mica
      act(() => {
        store.setWindowBackdrop('none');
        store.setWindowBackdrop('mica');
      });
      expect(store.getState().windowBackdrop).toBe('none');
      store.disposeTimers();
    } finally {
      localStorage.removeItem('agendamea-button-text-color-mode');
      localStorage.removeItem('agendamea-app-icon-mode');
      localStorage.removeItem('agendamea-list-density');
      localStorage.removeItem('agendamea-window-backdrop');
    }
  });
});
