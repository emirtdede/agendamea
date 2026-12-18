# Release Process & Update Channels (`v2.0.0`)

## 1. Branch & Version Parity Checklist

Vellium Tasks maintains two canonical branches: **`main`** (release-ready production) and **`development`** (active integration).

Before cutting a release tag (`vX.Y.Z`), confirm version parity across:

- `package.json` (`"version"`)
- `src-tauri/Cargo.toml` (`version`) and `src-tauri/tauri.conf.json` (`version`)
- `installer/Agendamea.Setup/Agendamea.Setup.csproj` (`<Version>`) and `Engine/InstallEngine.cs` (`AppVersion`)
- `src/utils/appVersion.ts` (`APP_VERSION`)
- `CHANGELOG.md`
- `winget/manifests/v/Vellium/Agendamea/<version>/`

## 2. Automated Verification Gates

Run all local checks before tagging:

```powershell
npm run clean          # Clean previous build, dist, and release artifacts
npm run check:biome    # Biome lint & format check
npm run lint           # Strict TypeScript type-check (tsc --noEmit)
npm run check:licenses # Production npm dependency license compliance check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo deny --manifest-path src-tauri/Cargo.toml check
npm run test:rust      # Rust SQLite WAL, concurrency, App Lock, cloud sync & IPC contract tests
npm test               # Frontend unit, 73-language i18n, dash-policy & packaging asset tests
npm run test:ui        # React 19 + Vitest + official @tauri-apps/api/mocks UI tests
npm run test:setup     # .NET 10 WPF 640x420 Setup, AGM_SFX2, Zip-Slip & 73-locale tests
npm run build          # Production Vite frontend build
cargo build --release --locked --features custom-protocol --manifest-path src-tauri/Cargo.toml
npm run check:budget   # Verify frontend chunk & release binary size budgets
```

GitHub Actions executes the same gates automatically via `.github/workflows/ci.yml` on pushes and pull requests to `main` and `development`.

## 3. Windows Packaging Targets

Two Windows x64 distribution packages are produced under `release/`:

| Target | Command | Output Artifact (`release/`) |
| :--- | :--- | :--- |
| Modern 640x420 WPF Setup (`AGM_SFX2`) | `npm run dist:win:setup` | `VelliumTasks-Setup-2.0.0-win-x64.exe` + `latest.yml` |
| Microsoft Store MSIX | `npm run dist:win:msix` | `VelliumTasks-Store-2.0.0-win-x64.msix` |

Run `node scripts/update-winget-hashes.mjs 2.0.0` after packaging Setup so `winget/manifests/v/Vellium/Agendamea/2.0.0/Vellium.Agendamea.installer.yaml` matches the exact published `InstallerSha256`.

## 4. Publishing a GitHub Release

Push an annotated tag matching `v*`:

```powershell
git tag -a v2.0.0 -m "Release v2.0.0"
git push origin v2.0.0
```

`.github/workflows/release.yml` runs on `windows-latest`, executes full quality gates, packages the 640x420 WPF Setup `.exe` and Store `.msix`, generates `SHA256SUMS.txt` and `latest.yml`, and publishes all assets to GitHub Releases.

## 5. Distribution Channel Update Behavior

- **Microsoft Store (`is_windows_store_runtime() == true`)**: In-app self-updater downloads are strictly disabled in compliance with Microsoft Store Policy 10.2.2 / 10.2.7; Microsoft Store manages automatic updates and package signatures natively.
- **Direct GitHub Setup Builds**: Settings -> Updates queries `https://api.github.com/repos/emirtdede/vellium-tasks/releases/latest` (respecting the `autoUpdateCheck` preference), verifies SHA-512 checksums via `latest.yml`, and installs cleanly.
