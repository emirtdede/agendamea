import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  clampZoomPercent,
  getContrastingForeground,
  isValidAppIconMode,
  isValidThemeId,
  resolveAppIcon,
  resolveEffectiveThemeMode,
  resolveTheme,
} from '../../src/utils/themes';

test('QA: Vellium Tasks Windows, Microsoft Store, and canonical Vellium README assets exist cleanly', () => {
  const requiredFiles = [
    'public/favicon.ico',
    'public/icon.svg',
    'public/icons/vellium-tasks.ico',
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
    'assets/vellium-tasks-logo.svg',
    'assets/screenshots/workspace-glass-dark.png',
    'assets/screenshots/kanban-board.png',
    'assets/screenshots/calendar-planner.png',
    'assets/screenshots/settings-appearance.png',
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

  // Verify README logo is pure solid black without an outer white border ring
  const readmeLogoSvg = fs.readFileSync(
    path.join(process.cwd(), 'assets/vellium-tasks-logo.svg'),
    'utf8',
  );
  assert.ok(readmeLogoSvg.includes('fill="#000000"'), 'README logo tile must be solid black');
  assert.equal(
    /<rect[^>]*stroke=/i.test(readmeLogoSvg),
    false,
    'README logo tile must not have a white outer border stroke',
  );

  // Verify README conforms to Vellium bilingual standard (zero emoji, zero em/en-dash)
  const readme = fs.readFileSync(path.join(process.cwd(), 'README.md'), 'utf8');
  assert.ok(readme.includes('assets/vellium-banner.svg'));
  assert.ok(readme.includes('assets/vellium-tasks-logo.svg'));
  assert.ok(readme.includes('Vellium Teknoloji Anonim Şirketi'));
  assert.ok(readme.includes('Vellium Tasks'));
  assert.equal(/[\u2013\u2014]/.test(readme), false, 'README must contain zero em/en-dashes');
  assert.equal(
    /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(readme),
    false,
    'README must contain zero Unicode emojis',
  );
});

test('QA: Tauri v2 + Rust desktop config, Store AppX assets, WPF 640x420 Setup, and Vellium metadata are valid', () => {
  const root = process.cwd();

  // 1. Validate Tauri desktop icon & WPF installer icon multi-resolution ICO headers
  for (const relIco of ['src-tauri/icons/icon.ico', 'installer/Agendamea.Setup/installer.ico']) {
    const buf = fs.readFileSync(path.join(root, relIco));
    assert.equal(buf.readUInt16LE(0), 0);
    assert.equal(buf.readUInt16LE(2), 1);
    assert.ok(buf.readUInt16LE(4) >= 7, `${relIco} should have at least 7 resolutions`);
  }

  // 2. Validate Microsoft Store AppX assets
  const appxDir = path.join(root, 'assets', 'store', 'appx');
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
      `Missing Microsoft Store AppX asset: assets/store/appx/${assetName}`,
    );
    assert.ok(fs.statSync(assetPath).size > 100, `Empty AppX asset: ${assetName}`);
  }

  // 3. Validate Tauri config, Store MSIX script, cross-file version parity, and Store Policy isolation
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const tauriConf = JSON.parse(
    fs.readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'),
  );
  const cargoToml = fs.readFileSync(path.join(root, 'src-tauri', 'Cargo.toml'), 'utf8');
  const setupCsproj = fs.readFileSync(
    path.join(root, 'installer', 'Agendamea.Setup', 'Agendamea.Setup.csproj'),
    'utf8',
  );
  const installEngineCs = fs.readFileSync(
    path.join(root, 'installer', 'Agendamea.Setup', 'Engine', 'InstallEngine.cs'),
    'utf8',
  );
  assert.equal(tauriConf.identifier, 'dev.vellium.tasks');
  assert.equal(tauriConf.productName, 'Vellium Tasks');
  assert.equal(pkg.version, '2.0.0');
  assert.equal(tauriConf.version, pkg.version);
  assert.ok(cargoToml.includes(`version = "${pkg.version}"`));
  assert.ok(setupCsproj.includes(`<Version>${pkg.version}</Version>`));
  assert.ok(setupCsproj.includes(`<FileVersion>${pkg.version}.0</FileVersion>`));
  assert.ok(installEngineCs.includes(`AppVersion = "${pkg.version}"`));
  assert.ok(String(tauriConf.app?.security?.csp || '').includes("script-src 'self'"));

  const msixScript = fs.readFileSync(path.join(root, 'scripts', 'build-msix.mjs'), 'utf8');
  assert.ok(msixScript.includes('Name="Vellium.Agendamea"'));
  assert.ok(msixScript.includes('CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0'));
  assert.ok(msixScript.includes('<DisplayName>Vellium Tasks</DisplayName>'));
  assert.ok(msixScript.includes('TaskId="VelliumTasksStartup"'));
  assert.ok(msixScript.includes("'tr-TR'"));
  assert.ok(msixScript.includes("'en-US'"));
  assert.ok(msixScript.includes("'fa-IR'"));
  assert.ok(msixScript.includes("'ky-KG'"));
  assert.ok(msixScript.includes('MSIX_LANGUAGES'));
  assert.ok(msixScript.includes('<Resource Language='));

  const rustUpdater = fs.readFileSync(path.join(root, 'src-tauri', 'src', 'updater.rs'), 'utf8');
  assert.ok(rustUpdater.includes('is_windows_store_runtime()'));
  assert.ok(rustUpdater.includes('store_managed: Some(true)'));

  const topBarSrc = fs.readFileSync(path.join(root, 'src', 'components', 'TopBar.tsx'), 'utf8');
  assert.ok(topBarSrc.includes('!window.agendameaWindow?.isWindowsStore'));
  assert.ok(topBarSrc.includes('topbar-github-btn'));
  assert.ok(topBarSrc.includes('topbar-sponsor-btn'));

  const aboutTab = fs.readFileSync(
    path.join(root, 'src', 'components', 'settings', 'AboutLegalSettingsTab.tsx'),
    'utf8',
  );
  assert.ok(aboutTab.includes('about-github-link'));
  assert.ok(aboutTab.includes('about-sponsor-link'));

  assert.equal(pkg.author.name, 'Vellium Teknoloji Anonim Şirketi');
  assert.equal(pkg.author.email, 'support@vellium.dev');
  assert.equal(pkg.homepage, 'https://vellium.dev');
  assert.equal(pkg.repository.url, 'https://github.com/emirtdede/vellium-tasks.git');
  assert.equal(pkg.bugs.url, 'https://github.com/emirtdede/vellium-tasks/issues');
  assert.equal(pkg.dependencies?.electron, undefined);
  assert.equal(pkg.devDependencies?.electron, undefined);
  assert.equal(pkg.dependencies?.express, undefined);
  assert.equal(pkg.dependencies?.['better-sqlite3'], undefined);
  assert.equal(pkg.dependencies?.['@google/genai'], undefined);
  assert.equal(pkg.devDependencies?.['vite-plugin-pwa'], undefined);

  // 4. Validate 640x420 WPF Setup/Uninstall spec compliance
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

test('QA: Custom HEX/Gradient theme tokens, App Icon resolver & accessibility zoom helpers work cleanly', () => {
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

  assert.equal(clampZoomPercent(50), 80);
  assert.equal(clampZoomPercent(124), 125);
  assert.equal(clampZoomPercent(220), 150);
  assert.ok(['light', 'dark'].includes(resolveEffectiveThemeMode('system')));
});
