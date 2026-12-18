//! 100% Pure-Rust, Free, Offline Windows Native Spell Checker & Batch Proofreader.
//!
//! Uses Windows 10/11 built-in COM `ISpellCheckerFactory` / `ISpellChecker`
//! (`windows::Win32::Globalization`): zero bundled dictionaries, zero LLM,
//! MSIX Desktop Bridge compliant, runs strictly on an isolated STA worker thread.
//! Protects URLs, emails, `#tags`, `@mentions`, file paths, numbers/times,
//! technical acronyms, and user category names from false positives.

use std::collections::HashSet;
use std::time::Instant;

use serde::{Deserialize, Serialize};

use crate::models::{Category, Todo};

use super::normalize::fold_text;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpellIssue {
    pub word: String,
    /// Start offset in UTF-16 code units (matches JS String indices & Windows COM natively).
    pub start_utf16: usize,
    /// Exclusive end offset in UTF-16 code units.
    pub end_utf16: usize,
    /// `"replace"` | `"delete"` | `"none"`
    pub action: String,
    pub suggestions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpellcheckTextResult {
    pub available: bool,
    pub locale_used: String,
    pub requested_locale: String,
    pub issues: Vec<SpellIssue>,
    pub latency_us: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchSpellcheckItem {
    pub todo_id: String,
    pub todo_title: String,
    /// `"title"` | `"notes"`
    pub field: String,
    pub original_text: String,
    pub proposed_text: String,
    pub issues: Vec<SpellIssue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchSpellcheckResult {
    pub available: bool,
    pub locale_used: String,
    pub requested_locale: String,
    pub scanned_todos: usize,
    pub items: Vec<BatchSpellcheckItem>,
    pub latency_us: u64,
}

/// Maps all 73 app locale codes to candidate BCP-47 tags accepted by Windows `ISpellCheckerFactory`.
pub fn bcp47_candidates_for_locale(app_lang: &str) -> Vec<String> {
    let trimmed = app_lang.trim();
    if trimmed.is_empty() {
        return vec!["en-US".to_string(), "en".to_string()];
    }
    let primary = match trimmed {
        "tr" => "tr-TR",
        "en" => "en-US",
        "de" => "de-DE",
        "fr" => "fr-FR",
        "es" => "es-ES",
        "it" => "it-IT",
        "pt" => "pt-PT",
        "pt-BR" => "pt-BR",
        "ru" => "ru-RU",
        "ja" => "ja-JP",
        "ko" => "ko-KR",
        "zh-CN" => "zh-Hans-CN",
        "zh-TW" => "zh-Hant-TW",
        "ar" => "ar-SA",
        "hi" => "hi-IN",
        "bn" => "bn-IN",
        "pa" => "pa-IN",
        "ur" => "ur-PK",
        "fa" => "fa-IR",
        "he" => "he-IL",
        "nl" => "nl-NL",
        "pl" => "pl-PL",
        "uk" => "uk-UA",
        "cs" => "cs-CZ",
        "sk" => "sk-SK",
        "hu" => "hu-HU",
        "ro" => "ro-RO",
        "bg" => "bg-BG",
        "el" => "el-GR",
        "sv" => "sv-SE",
        "da" => "da-DK",
        "no" => "nb-NO",
        "fi" => "fi-FI",
        "is" => "is-IS",
        "et" => "et-EE",
        "lv" => "lv-LV",
        "lt" => "lt-LT",
        "hr" => "hr-HR",
        "sr" => "sr-Latn-RS",
        "sl" => "sl-SI",
        "bs" => "bs-Latn-BA",
        "mk" => "mk-MK",
        "sq" => "sq-AL",
        "az" => "az-Latn-AZ",
        "kk" => "kk-KZ",
        "uz" => "uz-Latn-UZ",
        "ky" => "ky-KG",
        "tk" => "tk-TM",
        "ka" => "ka-GE",
        "hy" => "hy-AM",
        "id" => "id-ID",
        "ms" => "ms-MY",
        "vi" => "vi-VN",
        "th" => "th-TH",
        "tl" => "fil-PH",
        "km" => "km-KH",
        "lo" => "lo-LA",
        "my" => "my-MM",
        "ta" => "ta-IN",
        "te" => "te-IN",
        "mr" => "mr-IN",
        "gu" => "gu-IN",
        "kn" => "kn-IN",
        "ml" => "ml-IN",
        "si" => "si-LK",
        "ne" => "ne-NP",
        "sw" => "sw-KE",
        "am" => "am-ET",
        "af" => "af-ZA",
        "ca" => "ca-ES",
        "eu" => "eu-ES",
        "gl" => "gl-ES",
        "cy" => "cy-GB",
        other => other,
    };

    let mut list = vec![primary.to_string()];
    if primary != trimmed {
        list.push(trimmed.to_string());
    }
    if trimmed == "en" {
        list.push("en-GB".to_string());
    }
    if trimmed == "es" {
        list.push("es-MX".to_string());
    }
    if trimmed == "no" {
        list.push("nn-NO".to_string());
    }
    list
}

/// Computes UTF-16 ranges in `text` that must never be flagged by the spellchecker:
/// URLs, emails, `#tags`, `@mentions`, backtick code spans, and file paths.
fn compute_protected_utf16_ranges(text: &str) -> Vec<(usize, usize)> {
    let mut ranges = Vec::new();
    let utf16_offset_for_byte =
        |byte_idx: usize| -> usize { text[..byte_idx].encode_utf16().count() };

    // Protect inline code spans (`...`)
    let mut in_code = false;
    let mut code_start = 0usize;
    for (idx, ch) in text.char_indices() {
        if ch == '`' {
            if !in_code {
                in_code = true;
                code_start = idx;
            } else {
                in_code = false;
                ranges.push((
                    utf16_offset_for_byte(code_start),
                    utf16_offset_for_byte(idx + 1),
                ));
            }
        }
    }

    // Protect whitespace-delimited tokens that are URLs, emails, tags, mentions, or paths
    let mut pos = 0usize;
    while pos < text.len() {
        let rest = &text[pos..];
        let Some(first) = rest.chars().next() else {
            break;
        };
        if first.is_whitespace() {
            pos += first.len_utf8();
            continue;
        }
        let end = rest
            .char_indices()
            .find(|(_, c)| c.is_whitespace())
            .map(|(i, _)| pos + i)
            .unwrap_or(text.len());
        let slice = &text[pos..end];
        let lower = slice.to_ascii_lowercase();
        let is_protected = lower.starts_with("http://")
            || lower.starts_with("https://")
            || lower.starts_with("www.")
            || lower.starts_with("ms-settings:")
            || slice.starts_with('#')
            || slice.starts_with('@')
            || (slice.contains('@') && slice.contains('.'))
            || slice.contains(":\\")
            || slice.contains("://")
            || slice.starts_with("\\\\");

        if is_protected {
            ranges.push((utf16_offset_for_byte(pos), utf16_offset_for_byte(end)));
        }
        pos = end;
    }

    ranges
}

fn should_skip_word(
    word: &str,
    start_utf16: usize,
    end_utf16: usize,
    protected_ranges: &[(usize, usize)],
    protected_folded_words: &HashSet<String>,
) -> bool {
    let trimmed = word.trim();
    if trimmed.chars().count() < 2 {
        return true;
    }
    // Inside URL / email / #tag / @mention / path / code
    if protected_ranges
        .iter()
        .any(|&(s, e)| start_utf16 >= s && end_utf16 <= e)
    {
        return true;
    }
    // Contains digits (dates, times, versions like `v2.0.0`, `Q4`, `2026`)
    if trimmed.chars().any(|c| c.is_ascii_digit()) {
        return true;
    }
    // ALL-CAPS technical acronym (`API`, `SQL`, `MSIX`, `PDF`, `UI`, `UX`, `HTTP`, `JSON`)
    let alpha_chars: Vec<char> = trimmed.chars().filter(|c| c.is_alphabetic()).collect();
    if alpha_chars.len() >= 2
        && alpha_chars.len() <= 6
        && alpha_chars.iter().all(|c| c.is_uppercase())
    {
        return true;
    }
    // User category names, product brand names, or known technical tokens
    let folded = fold_text(trimmed);
    if protected_folded_words.contains(&folded) {
        return true;
    }
    matches!(
        folded.as_str(),
        "vellium"
            | "tasks"
            | "windows"
            | "github"
            | "onedrive"
            | "sqlite"
            | "tauri"
            | "rust"
            | "react"
            | "kanban"
            | "webview"
            | "winget"
            | "msix"
            | "markdown"
            | "todo"
            | "todos"
    )
}

/// Applies top-1 safe replacements in reverse UTF-16 order so indices never drift.
pub fn build_proposed_text(original: &str, issues: &[SpellIssue]) -> String {
    let mut units: Vec<u16> = original.encode_utf16().collect();
    let mut sorted: Vec<&SpellIssue> = issues.iter().collect();
    sorted.sort_by_key(|a| std::cmp::Reverse(a.start_utf16));

    let mut last_start = units.len();
    for issue in sorted {
        if issue.end_utf16 > last_start || issue.start_utf16 > issue.end_utf16 {
            continue;
        }
        if issue.action == "delete" {
            units.splice(issue.start_utf16..issue.end_utf16, std::iter::empty());
            last_start = issue.start_utf16;
        } else if let Some(rep) = issue.suggestions.first() {
            let rep_u16: Vec<u16> = rep.encode_utf16().collect();
            units.splice(issue.start_utf16..issue.end_utf16, rep_u16);
            last_start = issue.start_utf16;
        }
    }

    String::from_utf16_lossy(&units)
}

/// Checks a single text string offline using Windows built-in `ISpellChecker`.
pub fn check_text(text: &str, app_lang: &str, protected_words: &[String]) -> SpellcheckTextResult {
    let started = Instant::now();
    let requested_locale = app_lang.trim().to_string();
    if text.trim().is_empty() {
        return SpellcheckTextResult {
            available: true,
            locale_used: bcp47_candidates_for_locale(app_lang)
                .into_iter()
                .next()
                .unwrap_or_else(|| "en-US".to_string()),
            requested_locale,
            issues: Vec::new(),
            latency_us: started.elapsed().as_micros() as u64,
        };
    }

    let protected_set: HashSet<String> = protected_words
        .iter()
        .flat_map(|w| {
            let f = fold_text(w);
            let mut parts: Vec<String> = f
                .split(|c: char| !c.is_alphanumeric())
                .filter(|p| p.chars().count() >= 2)
                .map(str::to_string)
                .collect();
            if f.chars().count() >= 2 {
                parts.push(f);
            }
            parts
        })
        .collect();

    let text_owned = text.to_string();
    let candidates = bcp47_candidates_for_locale(app_lang);

    // Run COM strictly on an isolated STA thread so apartment state never conflicts with Tauri/Tokio.
    let worker_res = std::thread::spawn(move || {
        run_windows_spellcheck_single(&text_owned, &candidates, &protected_set)
    })
    .join()
    .unwrap_or_else(|_| (false, String::new(), Vec::new()));

    SpellcheckTextResult {
        available: worker_res.0,
        locale_used: worker_res.1,
        requested_locale,
        issues: worker_res.2,
        latency_us: started.elapsed().as_micros() as u64,
    }
}

/// Read-only batch proofreader across up to `max_todos` active tasks' titles and notes.
/// Initializes a single Windows COM `ISpellChecker` instance on one STA thread for high throughput.
pub fn check_batch(
    todos: &[Todo],
    categories: &[Category],
    app_lang: &str,
    max_todos: usize,
) -> BatchSpellcheckResult {
    let started = Instant::now();
    let requested_locale = app_lang.trim().to_string();
    let limit = max_todos.clamp(1, 250);

    let active_todos: Vec<(String, String, String)> = todos
        .iter()
        .filter(|t| t.deleted_at.is_none())
        .take(limit)
        .map(|t| (t.id.clone(), t.title.clone(), t.notes.clone()))
        .collect();
    let scanned_todos = active_todos.len();

    let protected_set: HashSet<String> = categories
        .iter()
        .filter(|c| c.deleted_at.is_none())
        .flat_map(|c| {
            let f = fold_text(&c.name);
            let mut parts: Vec<String> = f
                .split(|ch: char| !ch.is_alphanumeric())
                .filter(|p| p.chars().count() >= 2)
                .map(str::to_string)
                .collect();
            if f.chars().count() >= 2 {
                parts.push(f);
            }
            parts
        })
        .collect();

    let candidates = bcp47_candidates_for_locale(app_lang);

    let (available, locale_used, items) = std::thread::spawn(move || {
        run_windows_spellcheck_batch(&active_todos, &candidates, &protected_set)
    })
    .join()
    .unwrap_or_else(|_| (false, String::new(), Vec::new()));

    BatchSpellcheckResult {
        available,
        locale_used,
        requested_locale,
        scanned_todos,
        items,
        latency_us: started.elapsed().as_micros() as u64,
    }
}

#[cfg(windows)]
fn run_windows_spellcheck_single(
    text: &str,
    candidates: &[String],
    protected_words: &HashSet<String>,
) -> (bool, String, Vec<SpellIssue>) {
    use windows::Win32::Globalization::{ISpellCheckerFactory, SpellCheckerFactory};
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
        CoUninitialize,
    };
    use windows::core::HSTRING;

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let should_uninit = init_hr.is_ok();

        let res = (|| -> Option<(String, Vec<SpellIssue>)> {
            let factory: ISpellCheckerFactory =
                CoCreateInstance(&SpellCheckerFactory, None, CLSCTX_INPROC_SERVER).ok()?;
            for tag in candidates {
                let tag_h = HSTRING::from(tag.as_str());
                if factory
                    .IsSupported(&tag_h)
                    .ok()
                    .is_some_and(|b| b.as_bool())
                {
                    let checker = factory.CreateSpellChecker(&tag_h).ok()?;
                    let issues = check_with_instance(&checker, text, protected_words);
                    return Some((tag.clone(), issues));
                }
            }
            None
        })();

        if should_uninit {
            CoUninitialize();
        }

        match res {
            Some((loc, issues)) => (true, loc, issues),
            None => (false, String::new(), Vec::new()),
        }
    }
}

#[cfg(windows)]
fn run_windows_spellcheck_batch(
    todos: &[(String, String, String)],
    candidates: &[String],
    protected_words: &HashSet<String>,
) -> (bool, String, Vec<BatchSpellcheckItem>) {
    use windows::Win32::Globalization::{ISpellCheckerFactory, SpellCheckerFactory};
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
        CoUninitialize,
    };
    use windows::core::HSTRING;

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let should_uninit = init_hr.is_ok();

        let res = (|| -> Option<(String, Vec<BatchSpellcheckItem>)> {
            let factory: ISpellCheckerFactory =
                CoCreateInstance(&SpellCheckerFactory, None, CLSCTX_INPROC_SERVER).ok()?;
            let mut chosen: Option<(String, windows::Win32::Globalization::ISpellChecker)> = None;
            for tag in candidates {
                let tag_h = HSTRING::from(tag.as_str());
                if factory
                    .IsSupported(&tag_h)
                    .ok()
                    .is_some_and(|b| b.as_bool())
                    && let Ok(checker) = factory.CreateSpellChecker(&tag_h)
                {
                    chosen = Some((tag.clone(), checker));
                    break;
                }
            }
            let (locale_used, checker) = chosen?;
            let mut items = Vec::new();

            for (todo_id, title, notes) in todos {
                if !title.trim().is_empty() {
                    let issues = check_with_instance(&checker, title, protected_words);
                    if !issues.is_empty() {
                        let proposed = build_proposed_text(title, &issues);
                        if proposed != *title {
                            items.push(BatchSpellcheckItem {
                                todo_id: todo_id.clone(),
                                todo_title: title.clone(),
                                field: "title".to_string(),
                                original_text: title.clone(),
                                proposed_text: proposed,
                                issues,
                            });
                        }
                    }
                }
                if !notes.trim().is_empty() {
                    let issues = check_with_instance(&checker, notes, protected_words);
                    if !issues.is_empty() {
                        let proposed = build_proposed_text(notes, &issues);
                        if proposed != *notes {
                            items.push(BatchSpellcheckItem {
                                todo_id: todo_id.clone(),
                                todo_title: title.clone(),
                                field: "notes".to_string(),
                                original_text: notes.clone(),
                                proposed_text: proposed,
                                issues,
                            });
                        }
                    }
                }
            }

            Some((locale_used, items))
        })();

        if should_uninit {
            CoUninitialize();
        }

        match res {
            Some((loc, items)) => (true, loc, items),
            None => (false, String::new(), Vec::new()),
        }
    }
}

#[cfg(windows)]
unsafe fn check_with_instance(
    checker: &windows::Win32::Globalization::ISpellChecker,
    text: &str,
    protected_words: &HashSet<String>,
) -> Vec<SpellIssue> {
    use windows::Win32::Globalization::{
        CORRECTIVE_ACTION_DELETE, CORRECTIVE_ACTION_GET_SUGGESTIONS, CORRECTIVE_ACTION_NONE,
        CORRECTIVE_ACTION_REPLACE,
    };
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::core::{HSTRING, PWSTR};

    let text_u16: Vec<u16> = text.encode_utf16().collect();
    let protected_ranges = compute_protected_utf16_ranges(text);
    let text_h = HSTRING::from(text);

    let Ok(enum_errors) = (unsafe { checker.Check(&text_h) }) else {
        return Vec::new();
    };

    let mut issues = Vec::new();
    loop {
        if issues.len() >= 64 {
            break;
        }
        let mut err_opt: Option<windows::Win32::Globalization::ISpellingError> = None;
        let hr = unsafe { enum_errors.Next(&mut err_opt) };
        if hr != windows::Win32::Foundation::S_OK {
            break;
        }
        let Some(err) = err_opt else {
            break;
        };
        let Ok(start_idx) = (unsafe { err.StartIndex() }) else {
            continue;
        };
        let Ok(len) = (unsafe { err.Length() }) else {
            continue;
        };
        let start = start_idx as usize;
        let end = start.saturating_add(len as usize);
        if end > text_u16.len() || start >= end {
            continue;
        }

        let word = String::from_utf16_lossy(&text_u16[start..end]);
        if should_skip_word(&word, start, end, &protected_ranges, protected_words) {
            continue;
        }

        let Ok(action_enum) = (unsafe { err.CorrectiveAction() }) else {
            continue;
        };
        if action_enum == CORRECTIVE_ACTION_NONE {
            continue;
        }

        let mut suggestions = Vec::new();
        let action = if action_enum == CORRECTIVE_ACTION_DELETE {
            "delete".to_string()
        } else if action_enum == CORRECTIVE_ACTION_REPLACE {
            if let Ok(rep_ptr) = unsafe { err.Replacement() }
                && !rep_ptr.is_null()
            {
                if let Ok(s) = unsafe { rep_ptr.to_string() }
                    && !s.is_empty()
                {
                    suggestions.push(s);
                }
                unsafe { CoTaskMemFree(Some(rep_ptr.0 as *const std::ffi::c_void)) };
            }
            "replace".to_string()
        } else if action_enum == CORRECTIVE_ACTION_GET_SUGGESTIONS {
            let word_h = HSTRING::from(word.as_str());
            if let Ok(enum_sugg) = unsafe { checker.Suggest(&word_h) } {
                let mut raw_buf = [PWSTR::null(); 5];
                let mut fetched = 0u32;
                let _ = unsafe { enum_sugg.Next(&mut raw_buf, Some(&mut fetched)) };
                for ptr in raw_buf.iter().take((fetched as usize).min(5)) {
                    if !ptr.is_null() {
                        if let Ok(s) = unsafe { ptr.to_string() }
                            && !s.is_empty()
                            && !suggestions.contains(&s)
                        {
                            suggestions.push(s);
                        }
                        unsafe { CoTaskMemFree(Some(ptr.0 as *const std::ffi::c_void)) };
                    }
                }
            }
            "replace".to_string()
        } else {
            "none".to_string()
        };

        // Keep only actionable issues (delete or at least 1 real suggestion)
        if action == "delete" || !suggestions.is_empty() {
            issues.push(SpellIssue {
                word,
                start_utf16: start,
                end_utf16: end,
                action,
                suggestions,
            });
        }
    }

    issues
}

#[cfg(not(windows))]
fn run_windows_spellcheck_single(
    _text: &str,
    _candidates: &[String],
    _protected_words: &HashSet<String>,
) -> (bool, String, Vec<SpellIssue>) {
    (false, String::new(), Vec::new())
}

#[cfg(not(windows))]
fn run_windows_spellcheck_batch(
    _todos: &[(String, String, String)],
    _candidates: &[String],
    _protected_words: &HashSet<String>,
) -> (bool, String, Vec<BatchSpellcheckItem>) {
    (false, String::new(), Vec::new())
}
