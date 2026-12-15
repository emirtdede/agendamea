import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { TodoDatabase } from '../../src/db/database';
import {
  clampZoomPercent,
  getContrastingForeground,
  isValidAppIconMode,
  isValidThemeId,
  resolveAppIcon,
  resolveEffectiveThemeMode,
  resolveTheme,
} from '../../src/utils/themes';

test('QA: Agendamea Windows, Microsoft Store, and canonical Vellium README assets exist cleanly', () => {
  const requiredFiles = [
    'public/favicon.ico',
    'public/icon.svg',
    'public/icons/agendamea.ico',
    'public/icons/favicon-16x16.png',
    'public/icons/favicon-32x32.png',
    'public/icons/icon-1024x1024.png',
    'public/icons/windows/SmallTile.scale-100.png',
    'public/icons/windows/Square44x44Logo.targetsize-256.png',
    'public/icons/windows/Square150x150Logo.scale-200.png',
    'public/icons/windows/Wide310x150Logo.scale-200.png',
    'public/icons/windows/LargeTile.scale-200.png',
    'public/icons/windows/StoreLogo.scale-200.png',
    'public/icons/windows/SplashScreen.scale-200.png',
    'assets/vellium-banner.svg',
    'assets/agendamea-logo-white.svg',
    'assets/icons/ai.svg',
    'assets/icons/bolt.svg',
    'assets/icons/chart.svg',
    'assets/icons/cpu.svg',
    'assets/icons/database.svg',
    'assets/icons/features.svg',
    'assets/icons/folder.svg',
    'assets/icons/layers.svg',
    'assets/icons/lock.svg',
    'assets/icons/overview.svg',
    'assets/icons/package.svg',
    'assets/icons/palette.svg',
    'assets/icons/plug.svg',
    'assets/icons/scale.svg',
    'assets/icons/shield.svg',
    'assets/icons/sliders.svg',
    'assets/icons/spark.svg',
    'assets/icons/templates.svg',
    'assets/icons/terminal.svg',
  ];

  for (const rel of requiredFiles) {
    const full = path.join(process.cwd(), rel);
    assert.ok(fs.existsSync(full), `Missing asset: ${rel}`);
    const stat = fs.statSync(full);
    assert.ok(stat.size > 100, `Asset unexpectedly empty: ${rel}`);
  }

  // Verify Windows ICO header (00 00 01 00 + 7 embedded resolutions: 16..256)
  const ico = fs.readFileSync(path.join(process.cwd(), 'public/favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 7);

  // Verify README conforms to Vellium bilingual standard (zero emoji, zero em/en-dash)
  const readme = fs.readFileSync(path.join(process.cwd(), 'README.md'), 'utf8');
  assert.ok(readme.includes('assets/vellium-banner.svg'));
  assert.ok(readme.includes('Vellium Teknoloji Anonim Şirketi'));
  assert.equal(/[\u2013\u2014]/.test(readme), false, 'README must contain zero em/en-dashes');
  assert.equal(
    /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(readme),
    false,
    'README must contain zero Unicode emojis',
  );
});

test('QA: Windows 11 Electron assets, Microsoft Store AppX icons, WPF 640x420 Setup, and Vellium metadata are valid', () => {
  const root = process.cwd();
  const resDir = path.join(root, 'electron-resources');

  // 1. Validate Windows multi-resolution ICO headers across app/setup/uninstaller icons
  const appIcoBuf = fs.readFileSync(path.join(resDir, 'icon.ico'));
  for (const icoFile of ['icon.ico', 'installer.ico', 'uninstaller.ico']) {
    const buf = fs.readFileSync(path.join(resDir, icoFile));
    assert.equal(buf.readUInt16LE(0), 0);
    assert.equal(buf.readUInt16LE(2), 1);
    assert.ok(buf.readUInt16LE(4) >= 7, `${icoFile} should have at least 7 resolutions`);
    assert.ok(
      buf.equals(appIcoBuf),
      `${icoFile} must match icon.ico with clean centered pure-white monogram`,
    );
  }

  // 2. Validate Microsoft Store AppX assets
  const appxDir = path.join(resDir, 'appx');
  const requiredAppxAssets = [
    'StoreLogo.png',
    'StoreLogo.scale-100.png',
    'StoreLogo.scale-200.png',
    'Square150x150Logo.png',
    'Square150x150Logo.scale-100.png',
    'Square150x150Logo.scale-200.png',
    'Square44x44Logo.png',
    'Square44x44Logo.scale-100.png',
    'Square44x44Logo.targetsize-256.png',
    'Square44x44Logo.altform-unplated_targetsize-256.png',
    'Wide310x150Logo.png',
    'Wide310x150Logo.scale-100.png',
    'LargeTile.png',
    'LargeTile.scale-100.png',
    'SmallTile.png',
    'SmallTile.scale-100.png',
    'SplashScreen.png',
    'SplashScreen.scale-100.png',
    'BadgeLogo.png',
    'BadgeLogo.scale-100.png',
  ];
  for (const assetName of requiredAppxAssets) {
    const assetPath = path.join(appxDir, assetName);
    assert.ok(
      fs.existsSync(assetPath),
      `Missing Microsoft Store AppX asset: electron-resources/appx/${assetName}`,
    );
    assert.ok(fs.statSync(assetPath).size > 100, `Empty AppX asset: ${assetName}`);
  }

  const builderYml = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  assert.ok(builderYml.includes('appId: dev.vellium.agendamea'));
  assert.ok(builderYml.includes('Vellium Teknoloji Anonim Şirketi (vellium.dev)'));
  assert.ok(builderYml.includes('identityName: Vellium.Agendamea'));
  assert.ok(builderYml.includes('publisherDisplayName: Vellium'));
  assert.ok(builderYml.includes('electron-resources/icon.ico'));

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.main, 'electron/main.cjs');
  assert.equal(pkg.version, '1.1.0');
  assert.equal(pkg.author.name, 'Vellium Teknoloji Anonim Şirketi');
  assert.equal(pkg.author.email, 'support@vellium.dev');
  assert.equal(pkg.homepage, 'https://vellium.dev');
  assert.equal(pkg.repository.url, 'https://github.com/emirtdede/agendamea.git');
  assert.equal(pkg.bugs.url, 'https://github.com/emirtdede/agendamea/issues');
  assert.equal(pkg.dependencies['@google/genai'], undefined);
  assert.equal(pkg.devDependencies['vite-plugin-pwa'], undefined);

  // 3. Validate 640x420 WPF Setup/Uninstall spec compliance
  const setupXaml = fs.readFileSync(
    path.join(root, 'installer', 'Agendamea.Setup', 'MainWindow.xaml'),
    'utf8',
  );
  assert.ok(setupXaml.includes('Width="640"'));
  assert.ok(setupXaml.includes('Height="420"'));
  assert.ok(setupXaml.includes('StatusCopyDetailsButton'));
  assert.ok(setupXaml.includes('OptionsTipText'));
  assert.equal(setupXaml.includes('CliPathCheck'), false, 'CLI PATH checkbox must stay removed');
  assert.equal(setupXaml.includes('VersionBadgeText'), false, 'Version pill must stay removed');
});

test('QA: Custom HEX/Gradient theme tokens, dynamic App Icon generator (.ico), accessibility & closeBehavior persist cleanly', async () => {
  assert.equal(isValidThemeId('custom'), true);
  assert.equal(isValidThemeId('gradient'), true);
  assert.equal(isValidThemeId('match-icon'), true);
  assert.equal(isValidThemeId('palette-black'), true);
  assert.equal(isValidAppIconMode('match-theme'), true);
  assert.equal(isValidAppIconMode('preset'), true);
  assert.equal(isValidAppIconMode('gradient'), true);
  assert.equal(isValidAppIconMode('custom'), true);
  assert.equal(getContrastingForeground('#ffffff'), '#09090b');
  assert.equal(getContrastingForeground('#18181b'), '#ffffff');

  const lightCustom = resolveTheme({
    themeMode: 'light',
    themeId: 'custom',
    customThemeColor: '#14b8a6',
  });
  const darkCustom = resolveTheme({
    themeMode: 'dark',
    themeId: 'custom',
    customThemeColor: '#14b8a6',
  });
  assert.ok(lightCustom.accent.startsWith('#'));
  assert.ok(darkCustom.bg.startsWith('#') && darkCustom.accentFg.startsWith('#'));

  const iconMatch = resolveAppIcon(
    {
      mode: 'match-theme',
      presetId: 'black',
      customHex: '#3b82f6',
      gradient: { from: '#3b82f6', to: '#14b8a6', stops: ['#3b82f6', '#14b8a6'], angle: 135 },
    },
    darkCustom,
  );
  assert.ok(iconMatch.bg.startsWith('#'));

  const iconCustom = resolveAppIcon(
    {
      mode: 'custom',
      presetId: 'black',
      customHex: '#f59e0b',
      gradient: { from: '#3b82f6', to: '#14b8a6', stops: ['#3b82f6', '#14b8a6'], angle: 135 },
    },
    lightCustom,
  );
  assert.equal(iconCustom.bg, '#f59e0b');
  assert.equal(iconCustom.fg, '#09090b');

  // Accessibility zoom clamping
  assert.equal(clampZoomPercent(50), 80);
  assert.equal(clampZoomPercent(124), 125);
  assert.equal(clampZoomPercent(220), 150);

  // Pure-Node dynamic .ico generator produces valid multi-resolution Windows ICO with 7 PNG frames
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  const iconGen = req(path.join(process.cwd(), 'electron', 'iconGenerator.cjs'));
  const { icoBuffer, trayPngBuffer } = iconGen.buildMultiSizeIcoBuffer('#7c3aed', '#ffffff');
  assert.equal(icoBuffer.readUInt16LE(0), 0);
  assert.equal(icoBuffer.readUInt16LE(2), 1);
  assert.equal(icoBuffer.readUInt16LE(4), 7);
  assert.deepEqual(
    Array.from(trayPngBuffer.subarray(0, 8)),
    [137, 80, 78, 71, 13, 10, 26, 10],
    'Tray icon buffer must be a valid PNG image',
  );

  // SQLite persistence for customThemeColor, themeGradient, appIconMode, appIconPresetId, customIconColor, zoomPercent
  const db = new TodoDatabase(':memory:');
  try {
    const updated = db.updateSettings({
      themeId: 'gradient',
      customThemeColor: '#0EA5E9',
      themeGradient: { from: '#2563eb', to: '#14b8a6', stops: ['#2563eb', '#14b8a6'], angle: 135 },
      appIconMode: 'custom',
      appIconPresetId: 'navy',
      customIconColor: '#EC4899',
      zoomPercent: 125,
      highContrast: true,
      reducedMotion: true,
      closeBehavior: 'tray',
      themeMode: 'system',
      launchAtStartup: true,
      globalQuickAddShortcut: false,
    });
    assert.equal(updated.themeId, 'gradient');
    assert.equal(updated.customThemeColor, '#0ea5e9');
    assert.deepEqual(updated.themeGradient?.stops, ['#2563eb', '#14b8a6']);
    assert.equal(updated.appIconMode, 'custom');
    assert.equal(updated.appIconPresetId, 'navy');
    assert.equal(updated.customIconColor, '#ec4899');
    assert.equal(updated.zoomPercent, 125);
    assert.equal(updated.highContrast, true);
    assert.equal(updated.reducedMotion, true);
    assert.equal(updated.closeBehavior, 'tray');
    assert.equal(updated.themeMode, 'system');
    assert.equal(updated.launchAtStartup, true);
    assert.equal(updated.globalQuickAddShortcut, false);
    assert.ok(['light', 'dark'].includes(resolveEffectiveThemeMode('system')));
  } finally {
    db.close();
  }

  // Zero-cost silent/delta auto-updater (electron-updater) wiring & Microsoft Store Policy 10.2.7 isolation
  const root = process.cwd();
  const ebYml = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  const electronSources = [
    path.join(root, 'electron', 'main.cjs'),
    path.join(root, 'electron', 'modules', 'updater.cjs'),
    path.join(root, 'electron', 'modules', 'backendProcess.cjs'),
  ]
    .map((fp) => fs.readFileSync(fp, 'utf8'))
    .join('\n');
  assert.ok(ebYml.includes('provider: github'));
  assert.ok(ebYml.includes('node_modules/electron-updater/**'));
  assert.ok(electronSources.includes("require('electron-updater')"));
  assert.ok(electronSources.includes('quitAndInstall(true, true)'));
  assert.ok(electronSources.includes('!process.windowsStore'));
});
