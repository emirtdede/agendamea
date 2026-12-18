//! Pure-Rust, zero-AI, offline task intelligence layer:
//! 1. Deterministic 73-language Natural Language Task Parser (`< 1 ms`)
//! 2. Adaptive 3-Layer Category Classifier (Exact + Live SQLite Naive Bayes + Domain Lexicon)
//! 3. Windows Built-In COM Spell Checker & Batch Proofreader (`ISpellChecker`)

pub mod classifier;
pub mod lexicon;
pub mod normalize;
pub mod parser;
pub mod spellcheck;

use std::time::Instant;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use crate::models::{Category, Todo};

use self::classifier::suggest_category;
use self::parser::{parse_iso_date, parse_task_text};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedTaskResult {
    pub raw_input: String,
    pub clean_title: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub priority: Option<String>,
    pub important: bool,
    pub tags: Vec<String>,
    pub suggested_category_id: Option<String>,
    pub suggested_category_name: Option<String>,
    pub suggested_category_score: f32,
    pub suggested_category_source: Option<String>,
    pub matched_date_phrase: Option<String>,
    pub matched_time_phrase: Option<String>,
    pub matched_priority_phrase: Option<String>,
    pub latency_us: u64,
}

/// Parses task text and optionally suggests a category from user history + domain lexicon.
pub fn parse_and_classify_task(
    input: &str,
    today_iso: Option<&str>,
    categories: &[Category],
    history_todos: &[Todo],
) -> ParsedTaskResult {
    let started = Instant::now();
    let today = today_iso.and_then(parse_iso_date).unwrap_or_else(|| {
        OffsetDateTime::now_local()
            .unwrap_or_else(|_| OffsetDateTime::now_utc())
            .date()
    });

    let draft = parse_task_text(input, today);
    let suggestion = suggest_category(&draft.clean_title, &draft.tags, categories, history_todos);

    let (cat_id, cat_name, cat_score, cat_source) = match suggestion {
        Some(s) => (
            Some(s.category_id),
            Some(s.category_name),
            s.score,
            Some(s.source.to_string()),
        ),
        None => (None, None, 0.0, None),
    };

    ParsedTaskResult {
        raw_input: draft.raw_input,
        clean_title: draft.clean_title,
        due_date: draft.due_date,
        due_time: draft.due_time,
        priority: draft.priority,
        important: draft.important,
        tags: draft.tags,
        suggested_category_id: cat_id,
        suggested_category_name: cat_name,
        suggested_category_score: cat_score,
        suggested_category_source: cat_source,
        matched_date_phrase: draft.matched_date_phrase,
        matched_time_phrase: draft.matched_time_phrase,
        matched_priority_phrase: draft.matched_priority_phrase,
        latency_us: started.elapsed().as_micros() as u64,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{Category, Todo};

    fn cat(id: &str, name: &str) -> Category {
        Category {
            id: id.to_string(),
            name: name.to_string(),
            color: "#2563eb".to_string(),
            pinned: false,
            sort_order: 0,
            created_at: "2026-12-01T00:00:00Z".to_string(),
            deleted_at: None,
        }
    }

    fn todo(id: &str, title: &str, cat_id: Option<&str>, tags: &[&str]) -> Todo {
        Todo {
            id: id.to_string(),
            title: title.to_string(),
            notes: String::new(),
            completed: false,
            important: false,
            pinned: false,
            priority: "normal".to_string(),
            start_date: None,
            due_date: None,
            due_time: None,
            tags: tags.iter().map(|s| s.to_string()).collect(),
            category_id: cat_id.map(str::to_string),
            sort_order: 0,
            created_at: "2026-12-01T00:00:00Z".to_string(),
            updated_at: "2026-12-01T00:00:00Z".to_string(),
            deleted_at: None,
            subtasks: Vec::new(),
        }
    }

    #[test]
    fn nlp_parses_turkish_next_monday_and_dot_time_accurately_without_rounding() {
        // Friday 2026-12-18 -> Next Monday is 2026-12-21, 1.30'da -> 13:30 (NEVER 13:00!)
        let res = parse_and_classify_task(
            "Gelecek Pazartesi 1.30'da toplantım.",
            Some("2026-12-18"),
            &[],
            &[],
        );
        assert_eq!(res.due_date.as_deref(), Some("2026-12-21"));
        assert_eq!(res.due_time.as_deref(), Some("13:30"));
        assert_eq!(res.clean_title, "Toplantım");
    }

    #[test]
    fn nlp_parses_turkish_tomorrow_and_very_important_flags() {
        let res = parse_and_classify_task(
            "Yarın çok önemli bir görüşmem var",
            Some("2026-12-18"),
            &[],
            &[],
        );
        assert_eq!(res.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(res.priority.as_deref(), Some("high"));
        assert!(res.important);
        assert_eq!(res.clean_title, "Çok önemli bir görüşmem var");
    }

    #[test]
    fn nlp_disambiguates_night_morning_half_past_and_avoids_decimal_false_positives() {
        // Night 1.30 stays 01:30
        let night =
            parse_and_classify_task("Gece 1.30'da uçuşum var", Some("2026-12-18"), &[], &[]);
        assert_eq!(night.due_time.as_deref(), Some("01:30"));
        assert_eq!(night.due_date.as_deref(), Some("2026-12-18"));

        // Morning 7.30 stays 07:30
        let morning =
            parse_and_classify_task("Yarın sabah 7.30'da koşu", Some("2026-12-18"), &[], &[]);
        assert_eq!(morning.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(morning.due_time.as_deref(), Some("07:30"));
        assert_eq!(morning.clean_title, "Koşu");

        // Relative offset + "saat 2 buçukta"
        let half = parse_and_classify_task(
            "3 gün sonra saat 2 buçukta dişçi randevusu",
            Some("2026-12-18"),
            &[],
            &[],
        );
        assert_eq!(half.due_date.as_deref(), Some("2026-12-21"));
        assert_eq!(half.due_time.as_deref(), Some("14:30"));
        assert_eq!(half.clean_title, "Dişçi randevusu");

        // Measurements & currencies must NOT trigger clock time
        let milk = parse_and_classify_task("1.5 litre süt al", Some("2026-12-18"), &[], &[]);
        assert_eq!(milk.due_date, None);
        assert_eq!(milk.due_time, None);
        assert_eq!(milk.clean_title, "1.5 litre süt al");

        let price =
            parse_and_classify_task("2.50 TL bozuk para ayır", Some("2026-12-18"), &[], &[]);
        assert_eq!(price.due_time, None);

        let version =
            parse_and_classify_task("v3.10 sürümünü yayınla", Some("2026-12-18"), &[], &[]);
        assert_eq!(version.due_time, None);
    }

    #[test]
    fn nlp_parses_multilingual_dates_times_priorities_and_tags() {
        // English
        let en = parse_and_classify_task(
            "Tomorrow at 5:30pm review Q4 deck p1 #work",
            Some("2026-12-18"),
            &[],
            &[],
        );
        assert_eq!(en.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(en.due_time.as_deref(), Some("17:30"));
        assert_eq!(en.priority.as_deref(), Some("high"));
        assert!(en.important);
        assert_eq!(en.tags, vec!["work"]);
        assert_eq!(en.clean_title, "Review Q4 deck");

        // German
        let de = parse_and_classify_task(
            "Morgen um 14:15 dringend Kundenbericht senden",
            Some("2026-12-18"),
            &[],
            &[],
        );
        assert_eq!(de.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(de.due_time.as_deref(), Some("14:15"));
        assert_eq!(de.priority.as_deref(), Some("high"));

        // Explicit DD Month YYYY & ISO dates
        let dec = parse_and_classify_task(
            "25 Aralık 2026 09:15 vergi ödemesi #finans",
            Some("2026-12-18"),
            &[],
            &[],
        );
        assert_eq!(dec.due_date.as_deref(), Some("2026-12-25"));
        assert_eq!(dec.due_time.as_deref(), Some("09:15"));
        assert_eq!(dec.tags, vec!["finans"]);
        assert_eq!(dec.clean_title, "Vergi ödemesi");

        // Japanese & Korean & Chinese & Arabic
        let ja = parse_and_classify_task("明日 15時30分 会議", Some("2026-12-18"), &[], &[]);
        assert_eq!(ja.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(ja.due_time.as_deref(), Some("15:30"));

        let ko = parse_and_classify_task("내일 3시30분 치과 예약", Some("2026-12-18"), &[], &[]);
        assert_eq!(ko.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(ko.due_time.as_deref(), Some("15:30"));

        let ar = parse_and_classify_task("غدا 10:00 اجتماع عاجل", Some("2026-12-18"), &[], &[]);
        assert_eq!(ar.due_date.as_deref(), Some("2026-12-19"));
        assert_eq!(ar.due_time.as_deref(), Some("10:00"));
        assert_eq!(ar.priority.as_deref(), Some("high"));

        // Low priority
        let low =
            parse_and_classify_task("Acelesi yok garajı düzenle", Some("2026-12-18"), &[], &[]);
        assert_eq!(low.priority.as_deref(), Some("low"));
        assert_eq!(low.clean_title, "Garajı düzenle");
    }

    #[test]
    fn adaptive_classifier_learns_custom_categories_and_uses_lexicon_and_gates_uncertainty() {
        let cats = vec![
            cat("c-tecton", "tecton"),
            cat("c-work", "İş"),
            cat("c-shop", "Alışveriş"),
            cat("c-school", "Okul"),
        ];
        let history = vec![
            todo(
                "1",
                "tecton mimari sunumunu hazırla",
                Some("c-tecton"),
                &["mimari"],
            ),
            todo(
                "2",
                "tecton müşteri demosu için slaytlar",
                Some("c-tecton"),
                &["demo"],
            ),
            todo("3", "migros süt ekmek peynir", Some("c-shop"), &["market"]),
            todo(
                "4",
                "matematik final sınavına çalış",
                Some("c-school"),
                &["sınav"],
            ),
        ];

        // Exact custom category name match
        let r_exact = parse_and_classify_task(
            "Yarın tecton toplantısı",
            Some("2026-12-18"),
            &cats,
            &history,
        );
        assert_eq!(r_exact.suggested_category_id.as_deref(), Some("c-tecton"));
        assert_eq!(r_exact.suggested_category_source.as_deref(), Some("exact"));

        // Learned from user history without mentioning category name
        let r_hist = parse_and_classify_task(
            "Yeni mimari demosu hazırla",
            Some("2026-12-18"),
            &cats,
            &history,
        );
        assert_eq!(r_hist.suggested_category_id.as_deref(), Some("c-tecton"));
        assert!(r_hist.suggested_category_score >= 0.55);

        // Domain lexicon match (even with zero history!)
        let r_lex =
            parse_and_classify_task("Domates ve yumurta al", Some("2026-12-18"), &cats, &[]);
        assert_eq!(r_lex.suggested_category_id.as_deref(), Some("c-shop"));

        // Uncertain nonsense must return None (strict anti-noise gate)
        let r_none =
            parse_and_classify_task("qwerty zxcvbn asdfgh", Some("2026-12-18"), &cats, &history);
        assert_eq!(r_none.suggested_category_id, None);
    }

    #[test]
    fn windows_com_spellchecker_protects_urls_tags_and_builds_clean_proposals() {
        // Test deterministic proposal reconstruction on UTF-16 offsets (including Turkish & surrogate pair \u{1D400})
        let orig = "Yarın okula gidicem \u{1D400} #okul https://vellium.dev";
        let start_u16 = "Yarın okula ".encode_utf16().count();
        let end_u16 = start_u16 + "gidicem".encode_utf16().count();
        let issues = vec![spellcheck::SpellIssue {
            word: "gidicem".to_string(),
            start_utf16: start_u16,
            end_utf16: end_u16,
            action: "replace".to_string(),
            suggestions: vec!["gideceğim".to_string()],
        }];
        let proposed = spellcheck::build_proposed_text(orig, &issues);
        assert_eq!(
            proposed,
            "Yarın okula gideceğim \u{1D400} #okul https://vellium.dev"
        );

        // Live Windows COM test (gracefully passes whether tr-TR or en-US language pack is installed)
        let res = spellcheck::check_text(
            "Teh quik brwn fox #vellium https://vellium.dev API tecton",
            "en",
            &["tecton".to_string()],
        );
        if res.available {
            assert!(
                res.issues
                    .iter()
                    .all(|i| i.word != "API" && i.word != "tecton" && !i.word.contains("vellium")),
                "Protected tokens must never be flagged: {:?}",
                res.issues
            );
            assert!(
                res.issues
                    .iter()
                    .any(|i| i.word == "Teh" || i.word == "quik" || i.word == "brwn"),
                "Expected real English typos to be caught by Windows ISpellChecker: {:?}",
                res.issues
            );
        }
        // Live Windows COM batch proofreader test (read-only proposal generation)
        let batch_todos = vec![Todo {
            notes: "Pleaze reviev teh documnt before friday.".to_string(),
            ..todo("b-1", "Check release", None, &[])
        }];
        let batch = spellcheck::check_batch(&batch_todos, &[], "en", 50);
        assert_eq!(batch.scanned_todos, 1);
        if batch.available {
            assert!(
                !batch.items.is_empty(),
                "Expected batch proofreader to propose fixes for misspelled notes"
            );
            assert_eq!(batch.items[0].field, "notes");
            assert_ne!(batch.items[0].original_text, batch.items[0].proposed_text);
        }
    }
}
