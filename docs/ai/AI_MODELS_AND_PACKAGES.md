# Agendamea Universal AI Core v3.1.0 - 2026 Model Research, Catalog, 4+24 Package Matrix & Optimization

**Research Verification Date:** 2026-12-16  
**Catalog Version:** `2026.12.16-v1` | **Policy & Algorithm Version:** `3.1.0`

## 1. 2026 Multilingual Model Research & License Audit (All 73 Languages)

Agendamea supports all 73 world languages across every inhabited continent (`src/i18n/languages.ts`), including 4 RTL scripts (`ar`, `fa`, `he`, `ur`) and 27 specialist-routed low-resource ASR languages (`am`, `sw`, `af`, `ky`, `tk`, `lo`, `my`, `km`, `si`, `ne`, `hy`, `ka`, `uz`, `kk`, `az`, `gu`, `kn`, `ml`, `pa`, `te`, `ta`, `cy`, `eu`, `gl`, `sq`, `mk`, `is`).

| Model Variant                 | Family / Release                 | Weights & Runtime License               | Languages Covered                                         | Disk / Peak RAM    | Official Source                                 |
| :---------------------------- | :------------------------------- | :-------------------------------------- | :-------------------------------------------------------- | :----------------- | :---------------------------------------------- |
| `qwen3.5-0.8b-q4km`           | Qwen3.5 (Feb 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 201 languages (all 73)                                    | 587 MB / ~1.25 GB  | `huggingface.co/unsloth/Qwen3.5-0.8B-GGUF`      |
| `qwen3.5-2b-q4km`             | Qwen3.5 (Feb 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 201 languages (all 73)                                    | 1.47 GB / ~2.55 GB | `huggingface.co/unsloth/Qwen3.5-2B-GGUF`        |
| `gemma4-e2b-q4km`             | Gemma 4 (Apr 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 140+ languages (all 73)                                   | 1.85 GB / ~2.90 GB | `huggingface.co/ggml-org/gemma-4-E2B-it-GGUF`   |
| `qwen3.5-4b-q4km`             | Qwen3.5 (Feb 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 201 languages (all 73)                                    | 2.75 GB / ~4.35 GB | `huggingface.co/unsloth/Qwen3.5-4B-GGUF`        |
| `gemma4-e4b-q4km`             | Gemma 4 (Apr 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 140+ languages (all 73)                                   | 3.20 GB / ~4.95 GB | `huggingface.co/ggml-org/gemma-4-E4B-it-GGUF`   |
| `qwen3.5-9b-q4km`             | Qwen3.5 (Feb 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 201 languages (all 73)                                    | 5.70 GB / ~7.90 GB | `huggingface.co/unsloth/Qwen3.5-9B-GGUF`        |
| `gemma4-12b-q4km`             | Gemma 4 (Jun 2026)               | Apache-2.0 / MIT (`llama.cpp`)          | 140+ languages (all 73)                                   | 7.50 GB / ~10.4 GB | `huggingface.co/ggml-org/gemma-4-12b-it-GGUF`   |
| `whisper-small-q5_1`          | OpenAI Whisper                   | MIT / MIT (`whisper.cpp`)               | 99 languages                                              | 190 MB / ~680 MB   | `huggingface.co/ggerganov/whisper.cpp`          |
| `whisper-large-v3-turbo-q5_0` | Whisper Large-v3-Turbo           | MIT / MIT (`whisper.cpp`)               | 99 languages (4-layer turbo)                              | 574 MB / ~1.45 GB  | `huggingface.co/ggerganov/whisper.cpp`          |
| `whisper-large-v3-turbo-q8_0` | Whisper Large-v3-Turbo           | MIT / MIT (`whisper.cpp`)               | 99 languages (high precision)                             | 874 MB / ~1.95 GB  | `huggingface.co/ggerganov/whisper.cpp`          |
| `omnilingual-asr-300m-int8`   | Meta Omnilingual ASR (2025/2026) | Apache-2.0 / Apache-2.0 (`sherpa-onnx`) | **1,600+ languages** (specialist covering all 73 locales) | 357 MB / ~920 MB   | `github.com/facebookresearch/omnilingual-asr`   |
| `qwen3-embedding-0.6b-q4km`   | Qwen3-Embedding                  | Apache-2.0 / MIT (`llama.cpp`)          | 100+ languages (all 73)                                   | 398 MB / ~880 MB   | `huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF` |
| `qwen3-embedding-0.6b-q8_0`   | Qwen3-Embedding                  | Apache-2.0 / MIT (`llama.cpp`)          | 100+ languages (all 73)                                   | 639 MB / ~1.15 GB  | `huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF` |

### Rejected Candidates (Documented Evidence)

- **Meta MMS (`mms-1b-all`):** `CC-BY-NC 4.0` prohibits commercial redistribution; replaced with **Apache 2.0 Meta Omnilingual ASR**.
- **Gemma 3:** Governed by custom Gemma Terms of Use; superseded by pure **Apache 2.0 Gemma 4 (2026)**.
- **Python/PyTorch stacks:** Rejected to avoid multi-GB Python runtimes inside Windows MSIX and 640x420 WPF Setup.

## 2. Four Fixed User Packages & 24 Internal Reference Profiles

Users see strictly **4 fixed main packages** (`P01 Light / Hafif`, `P02 Balanced / Dengeli`, `P03 Powerful / Güçlü`, `P04 Maximum / Maksimum`). Internally, the solver evaluates **24 reference profiles (`P01-V01..P04-V06`)** plus dynamic thread/GPU-offload/context candidates:

| Criterion Weight (Sum = 100) | P01 Light | P02 Balanced | P03 Powerful | P04 Maximum |
| :--------------------------- | --------: | -----------: | -----------: | ----------: |
| Output Quality               |        25 |           40 |           60 |          80 |
| Speed / Latency              |        25 |           25 |           15 |           5 |
| Memory Efficiency            |        20 |           15 |           10 |           5 |
| Storage Efficiency           |        15 |            5 |            3 |           1 |
| Stability                    |        10 |           10 |           10 |           8 |
| Energy Efficiency            |         5 |            5 |            2 |           1 |

- **Hard Elimination First:** Non-commercial licenses, unverified evidence, untrusted URLs, missing required languages, and candidates exceeding hard physical RAM/VRAM limits are eliminated BEFORE scoring.
- **P04 Maximum Quality Priority:** Maximizes verified quality within safe hardware bounds first; only breaks ties by speed/cost inside the `2.0`-point tie band.
- **Dynamic Recommendation:** Automatically recommends `P01` on 4 GB CPU-only laptops, `P02` on 8-12 GB standard systems, and `P03` on 16+ GB systems with 8+ GB discrete GPUs (never hardcoded).
