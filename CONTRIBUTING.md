# Contributing to Vellium Tasks

## Prerequisites

- Node.js 22+ (LTS)
- Rust stable toolchain (Edition 2024, `rustfmt`, `clippy`)
- .NET 10 SDK (for Windows WPF Setup & Uninstaller tests)

## Engineering Standards

1. **Formatting & Linting:** Run `npm run check:biome` and `cargo fmt --manifest-path src-tauri/Cargo.toml --check`.
2. **Type Safety:** Run `npm run lint` (`tsc --noEmit`) and `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`.
3. **Typography Rule:** Never use em-dash (`U+2014`) or en-dash (`U+2013`) in source files, localization strings, or documentation. Use standard ASCII hyphen `-`.
4. **Localization Rule:** Zero hardcoded UI strings inside `src/components/`. All user-visible labels belong in `src/i18n/` across all 73 languages.
5. **Architectural Boundaries:** UI components under `src/components/` communicate with the Rust core exclusively through `src/api/client.ts` or `src/store/`.

## Pre-PR Verification Checklist

```bash
npm run check:biome
npm run lint
npm run test:rust
npm test
npm run test:ui
npm run test:setup
npm run check:licenses
npm run build
npm run check:budget
```
