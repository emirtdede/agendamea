# 21-Language Global Localization Architecture (`v1.1.0`)

Agendamea ships with **21 global languages** spanning Europe, the Americas, Asia, Africa, and Oceania across the desktop UI and native .NET 10 WPF Setup/Uninstaller, with zero external translation API calls and **single-locale fast boot**.

## Supported Global Languages (21)

- **Europe & Global:** `tr`, `en`, `de`, `fr`, `es`, `it`, `pt`, `nl`, `pl`, `ru`
- **Americas:** `pt-BR` (plus `en`, `es`, `fr`)
- **Asia & MENA:** `zh-CN`, `zh-TW`, `ja`, `ko`, `hi`, `id`, `ar` (RTL)
- **Africa:** `sw` (Kiswahili), `am` (Amharic), `af` (Afrikaans)
- **Oceania:** `en`

## Architecture (`src/i18n/` & `installer/Agendamea.Setup/Localization/`)

| File / Directory                                      | Responsibility                                                                                                                                                 |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/i18n/languages.ts`                               | Canonical list of 21 `LanguageMeta` entries (`code`, `nativeName`, `englishName`, `intlLocale`, `dir`) and OS/browser BCP-47 matcher `resolveSystemLanguage()` |
| `src/i18n/core/types.ts`                              | Canonical TypeScript `UiDictionary` interface, `LegalDocId`, and `LegalDocuments` types                                                                        |
| `src/i18n/core/enDictionary.ts` & `trDictionary.ts`   | Reference English (`en`) and Turkish (`tr`) dictionaries paired with `enLegalDocs.ts` and `trLegalDocs.ts`                                                     |
| `src/i18n/localeLoader.ts`                            | Single-locale dynamic code-splitting loader fetching only the active language chunk at boot                                                                    |
| `src/i18n/locales/*.ts`                               | 21 standalone per-language async chunk modules                                                                                                                 |
| `src/i18n/localesWorld.ts`                            | Synchronous Node/test lookup registry across all 21 standalone locale modules                                                                                  |
| `src/i18n/I18nContext.tsx`                            | React provider syncing `<html lang="..." dir="...">`, loading single-locale chunk, and coordinating the **Language Restart Modal** (`cmd_relaunch`)            |
| `installer/Agendamea.Setup/Localization/locales.json` | 21-language embedded localization bundle (36 keys each) for the native .NET 10 WPF 640x420 Setup & Uninstaller                                                 |

## Right-to-Left (RTL) Support

Arabic (`ar`) automatically sets `document.documentElement.dir = 'rtl'` and mirrors layout/directional icons across both the React desktop UI and the WPF Setup wizard.

## First-Launch Locale Detection & Switching

- On first launch, Rust (`src-tauri/src/db/mod.rs` & `shell_win.rs`) checks the Setup `installer-language.txt` marker first, then Windows OS locale (`GetUserDefaultLocaleName`), falling back safely to English (`en`).
- Changing the display language in Settings persists the new language immediately and opens the **Language Restart Modal** (`LanguageRestartModal.tsx`), triggering `cmd_relaunch` so the app restarts cleanly with only the newly selected single locale in memory.

## Automated Quality Checks

`npm test` (`tests/unit/i18nAndDashPolicy.test.ts` and `tests/i18n73.test.ts`) and `npm run test:rust` (`setup_language_parity_honors_initial_and_installer_override`) verify on every CI run:

1. All 21 `LanguageCode` values resolve to complete, non-empty `UiDictionary` objects and 5 multi-section legal documents.
2. Zero Turkish or English string leakage across all 21 global languages.
3. Zero forbidden em-dash (`U+2014`) or en-dash (`U+2013`) characters across source files, Rust modules, docs, scripts, and manifests.
4. Production boot (`npm run check:budget`) preloads zero non-core locale chunks.
