# Security Policy

## Supported Versions

| Version   | Supported |
| :-------- | :-------- |
| `2.0.x`   | Yes       |
| `< 2.0.0` | No        |

## Reporting a Vulnerability

Please report security vulnerabilities privately to **security@vellium.dev** (see [Security Disclosure Policy](https://vellium.dev/en/legal/security-disclosure)) with:

1. Component and file path affected (Rust Tauri v2 core `src-tauri/`, WebView2 UI `src/`, SQLite WAL persistence, App Lock cryptography, or .NET 10 WPF Setup SFX).
2. Clear reproduction steps or proof-of-concept payload.
3. Expected security impact.

Do not open public GitHub issues for undisclosed vulnerabilities. We acknowledge reports within 48 hours and target remediations within 7 days for high/critical issues.

## Security Architecture Baseline (`v2.0.0`)

- **Zero-Port Native IPC:** No local HTTP server or loopback TCP socket is opened; all renderer-to-backend communication uses typed Tauri v2 IPC commands under least-privilege capabilities (`src-tauri/capabilities/default.json`).
- **Strict Sandboxed WebView2 & CSP:** Strict `'self'` Content Security Policy, self-hosted local WOFF2 fonts, zero external network requests on boot, and strict external URL allowlisting (`src-tauri/src/security/allowlist.rs`).
- **Cryptographic App Lock & Gate Enforcement:** Optional PIN/password protection uses salted `scrypt` hashing (`src-tauri/src/security/crypto.rs`) with exponential brute-force backoff and Rust-side `APP_LOCKED` command gating.
- **PE32+ Binary Hardening:** Compiled as 64-bit Windows GUI PE32+ with High-Entropy ASLR, DEP/NX, and Control Flow Guard (CFG).
- **SFX Installer Safety:** Strict Zip-Slip path traversal validation before parallel Brotli `AGM_SFX2` extraction.
- **Automated Supply-Chain Gates:** `cargo audit`, `cargo deny`, `npm audit --omit=dev`, runtime license compliance (`check:licenses`), Biome/TypeScript/Clippy strict gates, and CodeQL SAST.
