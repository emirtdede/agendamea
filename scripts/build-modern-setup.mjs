import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSfxV2Bundle } from './pack-sfx-payload.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version || '2.0.0';

const setupProjectDir = path.join(rootDir, 'installer', 'Agendamea.Setup');
const setupPublishDir = path.join(
  setupProjectDir,
  'bin',
  'Release',
  'net10.0-windows',
  'win-x64',
  'publish',
);
const stubExePath = path.join(setupPublishDir, 'Agendamea.Setup.exe');
const tauriReleaseDir = path.join(rootDir, 'src-tauri', 'target', 'release');
const tauriExePath = path.join(tauriReleaseDir, 'VelliumTasks.exe');
const stageDir = path.join(rootDir, 'release', 'tauri-stage');
const finalSetupExe = path.join(rootDir, 'release', `VelliumTasks-Setup-${version}-win-x64.exe`);

function run(cmd, args, cwd = rootDir) {
  console.log(`[modern-setup] > ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

// 1. Refresh embedded localization bundle for the 640x420 WPF setup UI
const tsxCli = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
run(process.execPath, [tsxCli, 'scripts/generate-installer-locales.mjs']);

// 2. Ensure dist/ and Tauri release binary exist (or rebuild when --rebuild-app is passed)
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

// 3. Stage clean Tauri desktop runtime payload (VelliumTasks.exe + any sidecar runtime DLLs)
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
fs.copyFileSync(tauriExePath, path.join(stageDir, 'VelliumTasks.exe'));
for (const entry of fs.readdirSync(tauriReleaseDir, { withFileTypes: true })) {
  const lower = entry.name.toLowerCase();
  if (
    entry.isFile() &&
    lower.endsWith('.dll') &&
    lower !== 'vellium_tasks_lib.dll' &&
    lower !== 'agendamea_lib.dll'
  ) {
    fs.copyFileSync(path.join(tauriReleaseDir, entry.name), path.join(stageDir, entry.name));
  }
}

// 4. Publish native .NET 10 WPF single-file self-contained 640x420 monochrome setup stub
run('dotnet', [
  'publish',
  path.join(setupProjectDir, 'Agendamea.Setup.csproj'),
  '-c',
  'Release',
  '-r',
  'win-x64',
  '--self-contained',
  'true',
  '-p:PublishSingleFile=true',
  '-p:IncludeNativeLibrariesForSelfExtract=true',
  '-p:EnableCompressionInSingleFile=true',
]);

if (!fs.existsSync(stubExePath)) {
  throw new Error(`Published WPF stub not found at ${stubExePath}`);
}

// 5. Pack staged Tauri payload into parallel indexed Brotli AGM_SFX2 directly onto the WPF stub
const packStats = await buildSfxV2Bundle({
  stubExePath,
  sourceDir: stageDir,
  outputExePath: finalSetupExe,
  quality: 8,
});
fs.rmSync(stageDir, { recursive: true, force: true });

// 6. Emit release/latest.yml with exact SHA-512 & byte size for the Rust updater
const finalStat = fs.statSync(finalSetupExe);
const sha512Hash = crypto.createHash('sha512');
{
  const fd = fs.openSync(finalSetupExe, 'r');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
    while (bytesRead > 0) {
      sha512Hash.update(buf.subarray(0, bytesRead));
      bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
    }
  } finally {
    fs.closeSync(fd);
  }
}
const sha512Base64 = sha512Hash.digest('base64');
const setupFileName = path.basename(finalSetupExe);
const latestYmlPath = path.join(rootDir, 'release', 'latest.yml');
const latestYml = [
  `version: ${version}`,
  'files:',
  `  - url: ${setupFileName}`,
  `    sha512: ${sha512Base64}`,
  `    size: ${finalStat.size}`,
  `path: ${setupFileName}`,
  `sha512: ${sha512Base64}`,
  `releaseDate: '${new Date().toISOString()}'`,
  '',
].join('\n');
fs.writeFileSync(latestYmlPath, latestYml, 'utf8');

const finalSizeMb = (finalStat.size / (1024 * 1024)).toFixed(2);
const rawMb = (packStats.rawBytes / (1024 * 1024)).toFixed(2);
console.log(
  `[modern-setup] Built Tauri + WPF AGM_SFX2 setup: ${finalSetupExe} (${finalSizeMb} MB from ${rawMb} MB / ${packStats.fileCount} files in ${(packStats.elapsedMs / 1000).toFixed(1)}s)`,
);
console.log(`[modern-setup] Wrote updater manifest: ${latestYmlPath}`);
