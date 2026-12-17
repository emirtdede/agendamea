import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version || '2.0.0';
const msixVersion = `${version.split('.').slice(0, 3).join('.')}.0`;

const tauriReleaseDir = path.join(rootDir, 'src-tauri', 'target', 'release');
const tauriExePath = path.join(tauriReleaseDir, 'VelliumTasks.exe');
const storeAssetsSrcDir = path.join(rootDir, 'assets', 'store', 'appx');
const stageDir = path.join(rootDir, 'release', 'msix-stage');
const outputMsix = path.join(rootDir, 'release', `VelliumTasks-Store-${version}-win-x64.msix`);

function run(cmd, args, cwd = rootDir) {
  console.log(`[msix] > ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function findWindowsKitTool(toolName) {
  const kitsBin = 'C:\\Program Files (x86)\\Windows Kits\\10\\bin';
  if (!fs.existsSync(kitsBin)) return null;
  const versions = fs
    .readdirSync(kitsBin, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d+\.\d+\.\d+\.\d+$/.test(d.name))
    .map((d) => d.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

  for (const ver of versions) {
    const candidate = path.join(kitsBin, ver, 'x64', toolName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const rebuildApp = process.argv.includes('--rebuild-app');
if (rebuildApp || !fs.existsSync(path.join(rootDir, 'dist', 'index.html'))) {
  const viteCli = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
  run(process.execPath, [viteCli, 'build']);
}
if (rebuildApp || !fs.existsSync(tauriExePath)) {
  run('cargo', [
    'build',
    '--release',
    '--features',
    'custom-protocol',
    '--manifest-path',
    'src-tauri/Cargo.toml',
  ]);
}
if (!fs.existsSync(tauriExePath)) {
  throw new Error(`Tauri release binary not found at ${tauriExePath}`);
}
if (!fs.existsSync(storeAssetsSrcDir)) {
  throw new Error(`Store visual assets not found at ${storeAssetsSrcDir}`);
}

// Stage clean MSIX package layout
fs.rmSync(stageDir, { recursive: true, force: true });
const stageAppDir = path.join(stageDir, 'app');
const stageAssetsDir = path.join(stageDir, 'assets');
fs.mkdirSync(stageAppDir, { recursive: true });
fs.mkdirSync(stageAssetsDir, { recursive: true });

fs.copyFileSync(tauriExePath, path.join(stageAppDir, 'VelliumTasks.exe'));
for (const entry of fs.readdirSync(tauriReleaseDir, { withFileTypes: true })) {
  const lower = entry.name.toLowerCase();
  if (
    entry.isFile() &&
    lower.endsWith('.dll') &&
    lower !== 'vellium_tasks_lib.dll' &&
    lower !== 'agendamea_lib.dll'
  ) {
    fs.copyFileSync(path.join(tauriReleaseDir, entry.name), path.join(stageAppDir, entry.name));
  }
}

for (const entry of fs.readdirSync(storeAssetsSrcDir, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.toLowerCase().endsWith('.png')) {
    fs.copyFileSync(
      path.join(storeAssetsSrcDir, entry.name),
      path.join(stageAssetsDir, entry.name),
    );
  }
}

const MSIX_LANGUAGES = [
  'en-US',
  'tr-TR',
  'de-DE',
  'fr-FR',
  'es-ES',
  'it-IT',
  'pt-PT',
  'pt-BR',
  'ru-RU',
  'ja-JP',
  'ko-KR',
  'zh-CN',
  'zh-TW',
  'ar-SA',
  'hi-IN',
  'bn-BD',
  'pa-IN',
  'ur-PK',
  'fa-IR',
  'he-IL',
  'nl-NL',
  'pl-PL',
  'uk-UA',
  'cs-CZ',
  'sk-SK',
  'hu-HU',
  'ro-RO',
  'bg-BG',
  'el-GR',
  'sv-SE',
  'da-DK',
  'nb-NO',
  'fi-FI',
  'is-IS',
  'et-EE',
  'lv-LV',
  'lt-LT',
  'hr-HR',
  'sr-Cyrl-RS',
  'sl-SI',
  'bs-Latn-BA',
  'mk-MK',
  'sq-AL',
  'az-Latn-AZ',
  'kk-KZ',
  'uz-Latn-UZ',
  'ky-KG',
  'tk-TM',
  'ka-GE',
  'hy-AM',
  'id-ID',
  'ms-MY',
  'vi-VN',
  'th-TH',
  'fil-PH',
  'km-KH',
  'lo-LA',
  'my-MM',
  'ta-IN',
  'te-IN',
  'mr-IN',
  'gu-IN',
  'kn-IN',
  'ml-IN',
  'si-LK',
  'ne-NP',
  'sw-KE',
  'am-ET',
  'af-ZA',
  'ca-ES',
  'eu-ES',
  'gl-ES',
  'cy-GB',
];

const appxManifest = `<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:desktop="http://schemas.microsoft.com/appx/manifest/desktop/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap desktop rescap">
  <Identity
    Name="Vellium.Agendamea"
    Publisher="CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0"
    Version="${msixVersion}"
    ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>Vellium Tasks</DisplayName>
    <PublisherDisplayName>Vellium</PublisherDisplayName>
    <Logo>assets\\StoreLogo.png</Logo>
  </Properties>
  <Resources>
${MSIX_LANGUAGES.map((lang) => `    <Resource Language="${lang}" />`).join('\n')}
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Applications>
    <Application
      Id="Agendamea"
      Executable="app\\VelliumTasks.exe"
      EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements
        DisplayName="Vellium Tasks"
        Description="Vellium Tasks - Local-First Task Manager by Vellium"
        BackgroundColor="#09090b"
        Square150x150Logo="assets\\Square150x150Logo.png"
        Square44x44Logo="assets\\Square44x44Logo.png">
        <uap:DefaultTile
          Wide310x150Logo="assets\\Wide310x150Logo.png"
          Square71x71Logo="assets\\SmallTile.png"
          Square310x310Logo="assets\\LargeTile.png" />
        <uap:SplashScreen Image="assets\\SplashScreen.png" BackgroundColor="#09090b" />
        <uap:LockScreen Notification="badge" BadgeLogo="assets\\BadgeLogo.png" />
      </uap:VisualElements>
      <Extensions>
        <desktop:Extension Category="windows.startupTask" Executable="app\\VelliumTasks.exe" EntryPoint="Windows.FullTrustApplication">
          <desktop:StartupTask TaskId="VelliumTasksStartup" Enabled="false" DisplayName="Vellium Tasks" />
        </desktop:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
`;

const manifestPath = path.join(stageDir, 'AppxManifest.xml');
fs.writeFileSync(manifestPath, appxManifest, 'utf8');

const makePri = findWindowsKitTool('makepri.exe');
const makeAppx = findWindowsKitTool('makeappx.exe');

if (!makeAppx) {
  throw new Error('Windows SDK makeappx.exe not found. Install Windows 10/11 SDK to build MSIX.');
}

if (makePri) {
  const priConfigPath = path.join(rootDir, 'release', 'priconfig.xml');
  run(makePri, ['createconfig', '/cf', priConfigPath, '/dq', 'en-US', '/o']);
  run(makePri, [
    'new',
    '/pr',
    stageDir,
    '/cf',
    priConfigPath,
    '/mn',
    manifestPath,
    '/of',
    path.join(stageDir, 'resources.pri'),
    '/o',
  ]);
  fs.rmSync(priConfigPath, { force: true });
}

fs.mkdirSync(path.dirname(outputMsix), { recursive: true });
run(makeAppx, ['pack', '/o', '/d', stageDir, '/p', outputMsix]);
fs.rmSync(stageDir, { recursive: true, force: true });

const stat = fs.statSync(outputMsix);
console.log(
  `[msix] Built unsigned Store MSIX package: ${outputMsix} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`,
);
