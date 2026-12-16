# 73-Language Global Localization Architecture (`v2.0.0`)

Agendamea ships with **73 world languages** spanning Europe, the Americas, Asia, Africa, and Oceania across the desktop UI, Local AI, About & Legal, Keyboard Shortcuts, 5 Legal Documents, and the native .NET 10 WPF 640x420 Setup/Uninstaller, with zero external translation API calls and **single-locale fast boot**.

## Supported Languages (73)

- **Europe & Global:** `tr`, `en`, `de`, `fr`, `es`, `it`, `pt`, `nl`, `pl`, `ru`, `uk`, `cs`, `sk`, `hu`, `ro`, `bg`, `el`, `sv`, `da`, `no`, `fi`, `is`, `et`, `lv`, `lt`, `hr`, `sr`, `sl`, `bs`, `mk`, `sq`, `ca`, `eu`, `gl`, `cy`
- **Americas:** `pt-BR` (plus `en`, `es`, `fr`)
- **Asia, Central Asia & Caucasus:** `zh-CN`, `zh-TW`, `ja`, `ko`, `hi`, `bn`, `pa`, `mr`, `gu`, `ta`, `te`, `kn`, `ml`, `si`, `ne`, `id`, `ms`, `vi`, `th`, `tl`, `km`, `lo`, `my`, `az`, `kk`, `uz`, `ky`, `tk`, `ka`, `hy`
- **Middle East & RTL Scripts (4):** `ar` (RTL), `fa` (RTL), `he` (RTL), `ur` (RTL)
- **Africa:** `sw` (Kiswahili), `am` (Amharic), `af` (Afrikaans)
- **Oceania:** `en`

## Architecture (`src/i18n/` & `installer/Agendamea.Setup/Localization/`)

| File / Directory                                      | Responsibility                                                                                                                                                 |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/i18n/languages.ts`                               | Canonical list of 73 `LanguageMeta` entries (`code`, `nativeName`, `englishName`, `intlLocale`, `dir`) and OS/browser BCP-47 matcher `resolveSystemLanguage()` |
| `src/i18n/core/types.ts`                              | Canonical TypeScript `UiDictionary` interface, `LegalDocId`, and `LegalDocuments` types                                                                        |
| `src/i18n/core/enDictionary.ts` & `trDictionary.ts`   | Reference English (`en`) and Turkish (`tr`) dictionaries paired with `enLegalDocs.ts`, `trLegalDocs.ts`, `aiCopy.ts`, and `aboutAndShortcutsCopy.ts`           |
| `src/i18n/localeLoader.ts`                            | Single-locale dynamic code-splitting loader fetching only the active language chunk (`dict`, `legal`, `ai`, `about`, `shortcuts`) at boot                      |
| `src/i18n/locales/*.ts`                               | 73 standalone per-language async chunk modules with complete zero-leak `dict`, `legal`, `ai`, `about`, and `shortcuts` translations                            |
| `src/i18n/localesWorld.ts`                            | Synchronous Node/test lookup registry across all 73 standalone locale modules                                                                                  |
| `src/i18n/I18nContext.tsx`                            | React provider syncing `<html lang="..." dir="...">`, loading the single active locale chunk, and coordinating the **Language Restart Modal** (`cmd_relaunch`) |
| `installer/Agendamea.Setup/Localization/locales.json` | 73-language embedded localization bundle (36 keys each) for the native .NET 10 WPF 640x420 Setup & Uninstaller                                                 |

## Right-to-Left (RTL) Support

Arabic (`ar`), Persian (`fa`), Hebrew (`he`), and Urdu (`ur`) automatically set `document.documentElement.dir = 'rtl'` and mirror layout/directional icons across both the React desktop UI and the WPF Setup wizard.

## First-Launch Locale Detection & Switching

- On first launch, Rust (`src-tauri/src/db/mod.rs` & `shell_win.rs`) checks the Setup `installer-language.txt` marker first, then Windows OS locale (`GetUserDefaultLocaleName`), falling back safely to English (`en`).
- Changing the display language in Settings persists the new language immediately and opens the **Language Restart Modal** (`LanguageRestartModal.tsx`), triggering `cmd_relaunch` so the app restarts cleanly with only the newly selected single locale in memory.

## Automated Zero-Leak Quality Checks

`npm test` (`tests/unit/i18nAndDashPolicy.test.ts` and `tests/i18n73.test.ts`), `npm run test:setup`, and `npm run test:rust` verify on every CI run:

1. All 73 `LanguageCode` values resolve to complete, non-empty `UiDictionary`, `AiCopyDictionary`, `AboutTabCopy`, `ShortcutsTabCopy`, 5 multi-section legal documents, and 36 installer keys.
2. Zero Turkish or English string leakage, exact `{placeholder}` parity, and strict Unicode script purity across all 73 languages.
3. Zero forbidden em-dash (`U+2014`), en-dash (`U+2013`), or Unicode emoji characters across locales, source files, Rust modules, docs, scripts, and manifests.
4. Production boot (`npm run check:budget`) preloads zero non-core locale chunks.
