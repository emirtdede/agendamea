# Agendamea Universal AI Core v3.1.0 - Architecture, Capabilities, Runtime & Ollama Integration

## 1. Approved Scope & Zero-Cost Local-First Boundary

- **Approved Routes (`Universal_AI_Core_v3.1.0.md` Section 0):** `MODEL`, `PACK`, `PROVIDER`, `DOWNLOAD`, `SEARCH`.
- **Excluded Routes (N/A):** `RAG`, `JEPA`, `AGENT`, `RESEARCH`.
- **Deterministic Core First:** Task CRUD, SQLite WAL v5 persistence, lexical search (`Ctrl+K` + `filterAndSortTodos`), Kanban, Calendar, Trash, Notification Center, App Lock, and Folder Sync execute deterministically with zero AI dependency.
- **Zero Paid Services:** Zero cloud API keys, subscriptions, paid credits, or automatic cloud fallback.

## 2. Capability Matrix & Task Graph

| Capability ID                  | Required | Purpose                                                                                                          | Languages                                          | Runtime                                                             |
| :----------------------------- | :------- | :--------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- | :------------------------------------------------------------------ |
| `task_assist`                  | Yes      | Natural-language task parse (strict JSON preview), subtask breakdown, offline daily focus brief                  | All 21 Agendamea locales                           | `llama.cpp` (`llama-server.exe`, MIT) or Ollama (Mod B)             |
| `voice_dictation_general`      | Yes      | Hands-free offline voice capture (`16kHz` PCM WAV)                                                               | 99 languages (18 primary Agendamea locales)        | `whisper.cpp` (`whisper-cli.exe`, MIT)                              |
| `voice_dictation_low_resource` | Optional | Specialist offline ASR where compact Whisper underperforms                                                       | 1,600+ languages (specialist for `am`, `sw`, `af`) | `sherpa-onnx` (`sherpa-onnx-offline.exe`, Apache 2.0)               |
| `semantic_search`              | Optional | Hybrid semantic task retrieval inside `Ctrl+K` Command Palette (explicitly badged separately from exact matches) | 100+ languages (all 21 locales)                    | Shared `llama.cpp` (`--embedding --pooling last`) or Ollama (Mod B) |

## 3. Reusable Rust Core Boundaries (`src-tauri/src/ai_core/`)

- `types.rs`: Canonical schemas (`CapabilitySpec`, `HardwareProfile`, `ModelVariant`, `BenchmarkEvidence`, `PackagePolicy`, `ReferenceProfile` x 24, `ResolvedPackageManifest`, `InstallationRecord`, `ProviderBinding`, independent state axes).
- `hardware.rs`: Native Win32 hardware detection (`Registry:CentralProcessor`, `CPUID` AVX/AVX2/AVX-512, `GlobalMemoryStatusEx`, `DXGI` multi-GPU dedicated VRAM without shared-RAM double-counting, `GetDiskFreeSpaceExW`). Strictly obeys the 4-trigger lifecycle (first run, app update, manual redetect, corrupted recovery). Zero full scan on normal launches.
- `catalog.rs`: Versioned 2026 commercial-safe catalog (`Apache-2.0` / `MIT` only) and HTTPS download host allowlist.
- `resolver.rs`: Per-capability capacity evaluation -> strict hard elimination BEFORE scoring -> normalized 0-100 weighted scoring -> mandatory `P04 Maximum` quality-first tie-band -> 24 fixed reference profiles (`P01-V01..P04-V06`) + dynamic GPU/thread/context synthesis -> sequential peak RAM budget + shared blob deduplication + equivalence detection + deterministic SHA-256 `manifest_id`.
- `storage.rs` & `downloader.rs`: Content-addressed blob store (`%APPDATA%\agendamea\ai-core\`), pure-Rust Zip-Slip/symlink/CRC-32/byte-cap safe ZIP extractor, resumable HTTP `Range` (`206` + `ETag`) downloads, pause/resume/cancel, SHA-256 + magic-header validation, atomic activation, and automatic rollback preserving the previous working package.
- `provider_ollama.rs`: Mod B ("My Own Local Models") loopback-default (`127.0.0.1:11434`) Ollama client verifying actual model capabilities via `/api/version`, `/api/tags`, and `/api/show`, blocking remote non-HTTPS hosts and cloud-proxied models unless explicitly configured, and honestly reporting that Ollama does not provide local audio ASR.
- `runtime.rs`: Lazy-loading `InferenceRouter` with zero startup memory overhead, ephemeral `127.0.0.1` loopback server management (`CREATE_NO_WINDOW`), automatic 120s idle unload, bounded crash circuit-breaker, language-aware ASR specialist routing (`am`/`sw`/`af` -> Meta Omnilingual ASR), strict JSON output sanitization, and content-hash embedding cache (`embeddings-cache.json`) with automatic model-switch invalidation.
