# Agendamea Universal AI Core v3.1.0 - Security, Privacy, Testing, User Guide & Maintenance

## 1. Privacy & Security Guarantees

- **100% Offline Inference:** Once a managed package is installed (or local loopback Ollama is configured), all task parsing, subtask suggestions, daily focus briefs, 73-language voice dictation, and semantic search execute strictly on-device with zero external network calls.
- **App Lock Gate:** Every `cmd_ai_*` Tauri IPC command calls `state.app_lock.ensure_unlocked()?` first; locked sessions cannot query tasks, embeddings, or AI diagnostics.
- **Supply-Chain & Archive Safety:** Downloads strictly enforce HTTPS against verified official host allowlists (`huggingface.co`, `github.com`, official CDN hosts) across every redirect hop, verify file magic headers (`GGUF`, `GGML`, `PK`, `BZ`) + SHA-256 digests, and reject Zip-Slip (`..`), symlinks, and archive byte bombs.
- **Prompt Injection Boundary:** LLM responses are treated strictly as untrusted data; `sanitize_parsed_task_json` validates dates (`YYYY-MM-DD`), times (`HH:MM`), priorities (`low|normal|high`), tag/subtask limits, and ALWAYS previews results for explicit user confirmation before writing to SQLite.
- **Redacted Diagnostics:** `cmd_ai_export_diagnostics` exports hardware, catalog, manifest, and storage metadata only; tasks, notes, prompts, audio, and personal identifiers are excluded by design.

## 2. User Guide (Simple by Default)

1. Open **Settings -> Local AI** (`Yerel Yapay Zekâ`).
2. Review the **4 main packages** (`Light`, `Balanced`, `Powerful`, `Maximum`); the best option for your computer is marked **Recommended** (`Önerilen`).
3. Inspect the read-only verified model names and exact download/disk costs, then click **Set up AI** / **Install** and confirm in the dedicated confirmation dialog.
4. Once ready, use:
   - The **Microphone** button in Quick Add for offline 73-language voice dictation (automatically uses **Meta Omnilingual ASR** for low-resource and non-Whisper languages, and **Whisper Large-v3-Turbo** for all other languages).
   - The **Sparkles** button in Quick Add for natural-language task preview parsing.
   - **Suggest subtasks (AI)** in the Task Detail panel.
   - **Ctrl+K Command Palette** for hybrid lexical + local semantic search and the offline **Daily Focus Brief**.
5. Open **Advanced settings** (collapsed by default) to view hardware profile details, read-only internal reference profile ID, clean unused blobs, remove managed packages, or connect **Mode B: My Own Local Models (Ollama)**.

## 3. Troubleshooting & Maintenance

- **Missing/corrupted model files:** Click **Repair missing files** in Settings -> Local AI; only missing blobs are re-downloaded while intact verified blobs are reused.
- **Failed package switch:** Previous working installation is preserved in `previous-installation.json` and restored atomically on rollback.
- **Idle RAM conservation:** Local `llama-server` processes are never started at app boot, load lazily on first AI call, and unload automatically after 120 seconds of inactivity (or immediately on app shutdown).
- **Ollama not connecting:** Verify Ollama is running on `http://127.0.0.1:11434`. Note that Ollama does not support local audio ASR dictation; keep a managed package installed for offline voice capture.

## 4. Verification & Known Real-Device Scope

- **Automated Rust tests (`npm run test:rust`):** 40 tests covering 4-trigger hardware detection lifecycle, 24 unique reference profiles, sum-100 policy weights, 73-language coverage (including specialist ASR checks), hard elimination of non-commercial/unverified models, deterministic `manifest_id`, P04 quality priority, low-RAM/low-disk/deduplication behavior, SSRF/allowlist/Zip-Slip guards, atomic activation & rollback, UTF-8/304/error sanitization guards, and strict JSON task sanitization.
- **Automated UI tests (`npm run test:ui`):** Verifies 4 fixed packages only, persistent package-switch note, read-only model list, dedicated confirmation dialog before download, and closed-by-default Advanced settings.
- **Remaining real-model download verification:** End-to-end download and inference of multi-GB GGUF/GGML/ONNX weights requires explicit user runtime download consent inside the desktop app (never auto-downloaded during CI or build tests).
