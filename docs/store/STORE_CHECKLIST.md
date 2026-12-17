# Microsoft Store Submission Checklist (`v2.0.0`)

## 1. Partner Center Identity Configuration (`scripts/build-msix.mjs`)

Verified official identity from Microsoft Partner Center (`Store ID: 9MT5X1NGZJXZ`, `PFN: Vellium.Agendamea_3ktyfn38rr7qr`):

- **Identity Name (Preserved for Live Listing Continuity):** `Vellium.Agendamea`
- **Display Name:** `Vellium Tasks`
- **Publisher:** `CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0`
- **PublisherDisplayName:** `Vellium`
- **Package Version:** `2.0.0.0` (strictly greater than published `1.1.0.0` for seamless in-place Store upgrades)
- **Application Id:** `Agendamea` (`Executable="app\VelliumTasks.exe"`, `EntryPoint="Windows.FullTrustApplication"`)
- **MinVersion / MaxVersionTested:** `10.0.17763.0` / `10.0.26100.0`
- **StartupTask:** `TaskId="VelliumTasksStartup"`, `Enabled="false"` by default (opt-in via WinRT `StartupTask`)
- **Declared Languages (73):** All 73 BCP-47 locales from `scripts/build-msix.mjs` (`en-US`, `tr-TR`, `de-DE`, `fr-FR`, `es-ES`, ..., `cy-GB`), including 4 RTL scripts (`ar-SA`, `fa-IR`, `he-IL`, `ur-PK`).
- **Capabilities:** `internetClient`, `rescap:runFullTrust` (no `microphone` capability required)
- **Visual Assets:** Store PNG assets from `assets/store/appx/` indexed via `makepri.exe` into `resources.pri`
- **Output Artifact:** `release/VelliumTasks-Store-2.0.0-win-x64.msix`

## 2. Store Policy Compliance Verification

- **No External Self-Updater in Store Builds (Policy 10.2.2 / 10.2.7):** `src-tauri/src/shell_win.rs` detects Store packaging natively via Win32 `GetCurrentPackageFullName`, injects `window.__AGENDAMEA_WINDOWS_STORE__ = true` before first paint, and causes `updater.rs` to return `{ storeManaged: true }` with zero external installer downloads.
- **Store Top-Bar Policy Compliance:** `TopBar.tsx` hides both GitHub and Sponsor buttons whenever `window.agendameaWindow.isWindowsStore === true`, keeping About & Legal links inside Settings.
- **Seamless Upgrade from `v1.1.0`:** Keeps identical `Package.Identity.Name` and `Publisher`, atomically migrates `%APPDATA%\agendamea\agendamea.db` -> `%APPDATA%\vellium-tasks\vellium-tasks.db` with `PRAGMA quick_check` integrity verification (keeping legacy folder untouched for rollback), upgrades SQLite WAL v5 -> v6 cleanly, and preserves legacy `scrypt` App Lock PIN/password hashes.
- **Native MSIX AUMID & StartupTask:** `shell_win.rs` skips Win32 `SetCurrentProcessExplicitAppUserModelID` and HKCU Run writes under MSIX, delegating auto-start strictly to WinRT `StartupTask` (`VelliumTasksStartup`).
- **PE32+ Binary Security Hardening (WACK):** `src-tauri/target/release/VelliumTasks.exe` compiles as 64-bit Windows GUI PE32+ with High-Entropy 64-bit ASLR, Dynamic Base ASLR, DEP/NX, Control Flow Guard (CFG), and Terminal Server Aware.
- **Zero External Network & Zero Open Ports on Boot:** Fonts (`DM Sans`, `Plus Jakarta Sans`, `JetBrains Mono`) are self-hosted locally in `/fonts/*.woff2`, Tauri v2 IPC runs port-free with strict `'self'` CSP, and capabilities (`src-tauri/capabilities/default.json`) grant only event listening, window dragging, and title updates.
- **Pre-Submission Local WACK Command (Administrator PowerShell):**

```powershell
& "C:\Program Files (x86)\Windows Kits\10\App Certification Kit\appcert.exe" test `
  -appxpackagepath "release\VelliumTasks-Store-2.0.0-win-x64.msix" `
  -reportoutputpath "release\wack-report.xml"
```
