# Agendamea Documentation

This directory collects the architecture, keyboard accessibility, localization, release, and Microsoft Store packaging references for **Agendamea v2.0.0**. Only product entry files (`README.md`, `CHANGELOG.md`, `LICENSE`) and source configuration stay in the repository root.

## Quick Access

| Topic                      | Document                             |
| :------------------------- | :----------------------------------- |
| Product overview (EN / TR) | [`../README.md`](../README.md)       |
| Release history            | [`../CHANGELOG.md`](../CHANGELOG.md) |
| License                    | [`../LICENSE`](../LICENSE)           |

## Directory Structure

### `ai/`

Universal AI Core v3.1.0 architecture, 2026 multilingual model research across all 73 supported languages (Qwen3.5, Gemma 4, Whisper Large-v3-Turbo, Meta Omnilingual ASR specialist for low-resource and non-Whisper languages, Qwen3-Embedding), 4 main packages + 24 reference profiles, Ollama Mod B, and privacy/security guarantees:

- [`ai/AI_ARCHITECTURE_AND_CAPABILITIES.md`](ai/AI_ARCHITECTURE_AND_CAPABILITIES.md)
- [`ai/AI_MODELS_AND_PACKAGES.md`](ai/AI_MODELS_AND_PACKAGES.md)
- [`ai/AI_SECURITY_PERFORMANCE_AND_GUIDE.md`](ai/AI_SECURITY_PERFORMANCE_AND_GUIDE.md)

### `architecture/`

System architecture, Tauri v2 + Rust migration ADR, IPC security boundaries, SQLite WAL schema, folder sync protocol, and keyboard navigation:

- [`architecture/ARCHITECTURE.md`](architecture/ARCHITECTURE.md)
- [`architecture/ADR-001-tauri-v2-rust-migration.md`](architecture/ADR-001-tauri-v2-rust-migration.md)
- [`architecture/KEYBOARD_SHORTCUTS.md`](architecture/KEYBOARD_SHORTCUTS.md)

### `i18n/`

73-language global localization architecture, RTL support (4 scripts), and automated zero-leakage checks:

- [`i18n/LANGUAGES.md`](i18n/LANGUAGES.md)

### `release/`

Versioning parity, CI/CD pipelines, Windows packaging targets, and update channel behavior:

- [`release/RELEASE_PROCESS.md`](release/RELEASE_PROCESS.md)

### `store/`

Microsoft Store Partner Center submission checklist, MSIX manifest metadata, and Store policy compliance:

- [`store/STORE_CHECKLIST.md`](store/STORE_CHECKLIST.md)
