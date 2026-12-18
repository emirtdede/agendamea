//! Deterministic, zero-AI, `< 1 ms`, 73-language Natural Language Task Parser.
//! Extracts due dates, exact times (with smart daytime/nighttime disambiguation),
//! priority/importance flags, `#tags`, and clean task titles without ever mangling user text.

use time::{Date, Duration, Month, Weekday};

use super::lexicon::{
    OffsetUnit, PrioritySignal, RelativeDayKind, TimePeriodKind, is_clock_trigger,
    is_half_past_word, is_measurement_or_currency_unit, is_next_modifier, is_offset_after_word,
    is_offset_in_word, is_quarter_past_word, is_this_modifier, match_month, match_offset_unit,
    match_priority_pair, match_priority_single, match_relative_day_pair, match_relative_day_single,
    match_time_period, match_weekday,
};
use super::normalize::{Token, fold_text, split_apostrophe_suffix, tokenize};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedTaskDraft {
    pub raw_input: String,
    pub clean_title: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub priority: Option<String>,
    pub important: bool,
    pub tags: Vec<String>,
    pub matched_date_phrase: Option<String>,
    pub matched_time_phrase: Option<String>,
    pub matched_priority_phrase: Option<String>,
}

/// Parses an ISO `YYYY-MM-DD` string into a `time::Date`.
pub fn parse_iso_date(s: &str) -> Option<Date> {
    let mut parts = s.split('-');
    let y: i32 = parts.next()?.parse().ok()?;
    let m: u8 = parts.next()?.parse().ok()?;
    let d: u8 = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    let month = Month::try_from(m).ok()?;
    Date::from_calendar_date(y, month, d).ok()
}

pub fn format_iso_date(d: Date) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), u8::from(d.month()), d.day())
}

fn add_months_clamped(date: Date, months: i32) -> Date {
    let total_months = (date.year() * 12 + (u8::from(date.month()) as i32 - 1)) + months;
    let new_year = total_months.div_euclid(12);
    let new_month_num = (total_months.rem_euclid(12) + 1) as u8;
    let month = Month::try_from(new_month_num).unwrap_or(Month::January);
    let mut day = date.day();
    while day > 28 {
        if let Ok(d) = Date::from_calendar_date(new_year, month, day) {
            return d;
        }
        day -= 1;
    }
    Date::from_calendar_date(new_year, month, day).unwrap_or(date)
}

fn next_weekday_date(today: Date, target: Weekday, force_next_week_if_same: bool) -> Date {
    let today_idx = today.weekday().number_from_monday() as i64;
    let target_idx = target.weekday_num() as i64;
    let mut delta = (target_idx - today_idx).rem_euclid(7);
    if delta == 0 && force_next_week_if_same {
        delta = 7;
    }
    today + Duration::days(delta)
}

trait WeekdayExt {
    fn weekday_num(self) -> u8;
}
impl WeekdayExt for Weekday {
    fn weekday_num(self) -> u8 {
        self.number_from_monday()
    }
}

/// Applies daytime-smart hour disambiguation when no explicit AM/PM or 24h (`>= 13`) hour is given:
/// - `night` (`gece`): `1..=5` -> stays `01..=05`, `6..=11` -> `+12` (`18..=23`)
/// - `morning` (`sabah`/`am`): `12` -> `00`, `1..=11` -> stays `01..=11`
/// - `afternoon` / `evening` / `pm`: `1..=11` -> `+12` (`13..=23`)
/// - No period specified (bare `1.30'da` or `saat 2`): `1..=7` -> `+12` (`13..=19`, human daytime scheduling), `8..=23` -> as-is!
fn resolve_smart_hour(hour: u8, period: Option<TimePeriodKind>) -> u8 {
    if hour >= 13 || hour == 0 {
        return hour.min(23);
    }
    match period {
        Some(TimePeriodKind::Morning) => {
            if hour == 12 {
                0
            } else {
                hour
            }
        }
        Some(TimePeriodKind::Noon) => {
            if hour <= 5 {
                hour + 12
            } else {
                hour
            }
        }
        Some(TimePeriodKind::Afternoon | TimePeriodKind::Evening) => {
            if hour < 12 {
                hour + 12
            } else {
                12
            }
        }
        Some(TimePeriodKind::Night) => {
            if hour <= 5 {
                hour
            } else if hour == 12 {
                0
            } else {
                hour + 12
            }
        }
        None => {
            if (1..=7).contains(&hour) {
                hour + 12
            } else {
                hour
            }
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct ParsedClock {
    hour: u8,
    minute: u8,
    explicit_ampm: Option<TimePeriodKind>,
    explicit_24h: bool,
}

/// Parses a single token as an explicit clock time:
/// `13:30`, `1.30`, `1.30'da`, `5:30pm`, `9am`, `14h30`, `14시30분`, `14時30分`.
fn parse_clock_token(
    tok: &Token,
    next_tok: Option<&Token>,
    prev_is_clock_trigger: bool,
) -> Option<ParsedClock> {
    let raw_trimmed = tok.raw.trim();
    if raw_trimmed.is_empty() {
        return None;
    }

    // Reject version/price prefixes like `v1.30`, `$1.30`, `€2.50`, `₺10.00`, `#1.30`
    if raw_trimmed.starts_with(['v', 'V', '$', '€', '£', '¥', '₺', '#']) {
        return None;
    }

    let (stem, had_tr_suffix) = split_apostrophe_suffix(raw_trimmed);
    let folded_stem = fold_text(stem);

    // Reject if followed by a physical/currency unit (e.g. "1.30 kg", "2.50 TL") unless it had a Turkish time suffix
    if !had_tr_suffix
        && let Some(nxt) = next_tok
        && is_measurement_or_currency_unit(&nxt.folded)
    {
        return None;
    }

    // Check inline AM/PM suffix (`5:30pm`, `9am`, `11.30pm`)
    let (core, explicit_ampm) = if let Some(s) = folded_stem.strip_suffix("am") {
        (s, Some(TimePeriodKind::Morning))
    } else if let Some(s) = folded_stem.strip_suffix("pm") {
        (s, Some(TimePeriodKind::Afternoon))
    } else if let Some(s) = folded_stem.strip_suffix("a.m") {
        (s, Some(TimePeriodKind::Morning))
    } else if let Some(s) = folded_stem.strip_suffix("p.m") {
        (s, Some(TimePeriodKind::Afternoon))
    } else {
        (folded_stem.as_str(), None)
    };

    // Case A: `HH:MM`, `H:MM`, `HH.MM`, `H.MM`, `HHhMM`
    for sep in [':', '.', 'h'] {
        if let Some((h_str, m_str)) = core.split_once(sep) {
            // For `.`, require STRICTLY 2 minute digits (`1.30` yes, `1.5` NO!)
            if sep == '.' && m_str.len() != 2 {
                continue;
            }
            if sep == ':' && m_str.len() != 2 {
                continue;
            }
            if sep == 'h' && !m_str.is_empty() && m_str.len() != 2 {
                continue;
            }
            if !h_str.is_empty()
                && h_str.len() <= 2
                && h_str.bytes().all(|b| b.is_ascii_digit())
                && m_str.bytes().all(|b| b.is_ascii_digit())
            {
                let hour: u8 = h_str.parse().ok()?;
                let minute: u8 = if m_str.is_empty() {
                    0
                } else {
                    m_str.parse().ok()?
                };
                if hour <= 23 && minute <= 59 {
                    // Extra guard for bare `H.MM` without trigger, am/pm, or suffix:
                    // must still be plausible (already guaranteed 2-digit minute & non-unit next token)
                    let explicit_24h =
                        hour >= 13 || hour == 0 || (h_str.len() == 2 && h_str.starts_with('0'));
                    return Some(ParsedClock {
                        hour,
                        minute,
                        explicit_ampm,
                        explicit_24h,
                    });
                }
            }
        }
    }

    // Case B: CJK / Korean time (`14時30分`, `9時`, `3시30분`, `2시`, `14点30分`)
    if let Some(pos) = core.find(['時', '시', '点']) {
        let sep_len = core[pos..].chars().next()?.len_utf8();
        let h_str = &core[..pos];
        let rest = &core[pos + sep_len..];
        if !h_str.is_empty() && h_str.len() <= 2 && h_str.bytes().all(|b| b.is_ascii_digit()) {
            let hour: u8 = h_str.parse().ok()?;
            let minute: u8 = if rest.is_empty() {
                0
            } else if rest == "半" || rest == "반" {
                30
            } else {
                let m_digits = rest.trim_end_matches(['分', '분']);
                if !m_digits.is_empty()
                    && m_digits.len() <= 2
                    && m_digits.bytes().all(|b| b.is_ascii_digit())
                {
                    m_digits.parse().ok()?
                } else {
                    return None;
                }
            };
            if hour <= 23 && minute <= 59 {
                let explicit_24h = hour >= 13 || hour == 0;
                return Some(ParsedClock {
                    hour,
                    minute,
                    explicit_ampm,
                    explicit_24h,
                });
            }
        }
    }

    // Case C: Bare integer hour with explicit AM/PM (`9am`, `5pm`), Turkish locative suffix (`14'te`, `2'de`),
    // or preceded by clock trigger (`saat 2`, `at 5`, `um 14`)
    if !core.is_empty() && core.len() <= 2 && core.bytes().all(|b| b.is_ascii_digit()) {
        let hour: u8 = core.parse().ok()?;
        let has_trigger = explicit_ampm.is_some()
            || prev_is_clock_trigger
            || (had_tr_suffix && hour <= 23)
            || next_tok
                .is_some_and(|n| is_half_past_word(&n.folded) || is_quarter_past_word(&n.folded));
        if has_trigger && hour <= 23 {
            let explicit_24h = hour >= 13 || hour == 0;
            return Some(ParsedClock {
                hour,
                minute: 0,
                explicit_ampm,
                explicit_24h,
            });
        }
    }

    None
}

/// Parses an explicit numeric calendar date (`2026-12-25`, `25.12.2026`, `25/12/2026`, `25.12`).
fn parse_numeric_date(tok: &Token, today: Date) -> Option<Date> {
    let (stem, _) = split_apostrophe_suffix(&tok.raw);
    let s = stem.trim();

    // ISO YYYY-MM-DD
    if s.len() == 10 && s.as_bytes()[4] == b'-' && s.as_bytes()[7] == b'-' {
        return parse_iso_date(s);
    }

    // DD.MM.YYYY or DD/MM/YYYY
    for sep in ['.', '/'] {
        let parts: Vec<&str> = s.split(sep).collect();
        if parts.len() == 3
            && parts
                .iter()
                .all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        {
            let a: i32 = parts[0].parse().ok()?;
            let b: i32 = parts[1].parse().ok()?;
            let c: i32 = parts[2].parse().ok()?;
            let year = if c < 100 { 2000 + c } else { c };
            if !(2000..=2100).contains(&year) {
                continue;
            }
            // Prefer DD.MM.YYYY (standard globally); fall back to MM/DD/YYYY if a <= 12 && b > 12
            if (1..=31).contains(&a) && (1..=12).contains(&b) {
                if let Ok(m) = Month::try_from(b as u8)
                    && let Ok(d) = Date::from_calendar_date(year, m, a as u8)
                {
                    return Some(d);
                }
            } else if sep == '/'
                && (1..=12).contains(&a)
                && (1..=31).contains(&b)
                && let Ok(m) = Month::try_from(a as u8)
                && let Ok(d) = Date::from_calendar_date(year, m, b as u8)
            {
                return Some(d);
            }
        } else if parts.len() == 2
            && sep == '/'
            && parts
                .iter()
                .all(|p| !p.is_empty() && p.len() <= 2 && p.bytes().all(|b| b.is_ascii_digit()))
        {
            // DD/MM or MM/DD without year (note: `.` with 2 parts is reserved for clock times like `1.30`!)
            let a: u8 = parts[0].parse().ok()?;
            let b: u8 = parts[1].parse().ok()?;
            let (day, month_num) = if a > 12 && (1..=12).contains(&b) {
                (a, b)
            } else if (1..=12).contains(&a) && b > 12 {
                (b, a)
            } else if (1..=31).contains(&a) && (1..=12).contains(&b) {
                (a, b)
            } else {
                return None;
            };
            let month = Month::try_from(month_num).ok()?;
            let candidate = Date::from_calendar_date(today.year(), month, day).ok()?;
            return Some(if candidate < today {
                Date::from_calendar_date(today.year() + 1, month, day).unwrap_or(candidate)
            } else {
                candidate
            });
        }
    }

    None
}

/// Parses a small positive integer from digits or common Turkish/English number words (`1..=90`).
fn parse_small_number(folded: &str) -> Option<i64> {
    if let Ok(n) = folded.parse::<i64>()
        && (1..=365).contains(&n)
    {
        return Some(n);
    }
    match folded {
        "bir" | "one" | "ein" | "eine" | "un" | "une" | "uno" => Some(1),
        "iki" | "two" | "zwei" | "deux" | "dos" | "due" | "два" => Some(2),
        "uc" | "three" | "drei" | "trois" | "tres" | "tre" | "три" => Some(3),
        "dort" | "four" | "vier" | "quatre" | "cuatro" | "четыре" => Some(4),
        "bes" | "five" | "funf" | "cinq" | "cinco" | "пять" => Some(5),
        "alti" | "six" | "sechs" | "seis" => Some(6),
        "yedi" | "seven" | "sieben" | "sept" | "siete" => Some(7),
        "on" | "ten" | "zehn" | "dix" | "diez" => Some(10),
        _ => None,
    }
}

/// Main entry point: parses any task string in `< 1 ms` using strictly deterministic Rust rules.
pub fn parse_task_text(input: &str, today: Date) -> ParsedTaskDraft {
    let tokens = tokenize(input);
    let n = tokens.len();
    // Marks which token indices are removed when constructing the clean title.
    let mut consumed = vec![false; n];

    let mut due_date: Option<Date> = None;
    let mut due_time: Option<(u8, u8)> = None;
    let mut priority: Option<&'static str> = None;
    let mut important = false;
    let mut tags: Vec<String> = Vec::new();
    let mut date_span_range: Option<(usize, usize)> = None;
    let mut time_span_range: Option<(usize, usize)> = None;
    let mut priority_span_range: Option<(usize, usize)> = None;
    let mut detected_period: Option<(TimePeriodKind, usize)> = None;

    // Pass 1: Extract explicit `#tags` (skip numeric-only `#123`)
    for (idx, tok) in tokens.iter().enumerate() {
        if let Some(tag_raw) = tok.raw.strip_prefix('#') {
            let clean_tag: String = tag_raw
                .chars()
                .take_while(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
                .collect();
            if !clean_tag.is_empty()
                && !clean_tag.chars().all(|c| c.is_ascii_digit())
                && tags.len() < 12
            {
                let lower_tag = clean_tag.to_lowercase();
                if !tags.iter().any(|t| t == &lower_tag) {
                    tags.push(lower_tag);
                }
                consumed[idx] = true;
            }
        }
    }

    // Pass 2: Extract priority & importance signals (pairs first, then single tokens)
    let mut i = 0;
    while i < n {
        if consumed[i] {
            i += 1;
            continue;
        }
        if i + 1 < n
            && !consumed[i + 1]
            && let Some((sig, strip)) =
                match_priority_pair(&tokens[i].folded, &tokens[i + 1].folded)
        {
            match sig {
                PrioritySignal::HighImportant => {
                    priority = Some("high");
                    important = true;
                }
                PrioritySignal::ImportantOnly => {
                    important = true;
                }
                PrioritySignal::Low => {
                    if priority.is_none() {
                        priority = Some("low");
                    }
                }
            }
            priority_span_range = Some((tokens[i].start_byte, tokens[i + 1].end_byte));
            if strip {
                consumed[i] = true;
                consumed[i + 1] = true;
            }
            i += 2;
            continue;
        }
        if let Some((sig, strip)) = match_priority_single(&tokens[i].folded) {
            match sig {
                PrioritySignal::HighImportant => {
                    priority = Some("high");
                    important = true;
                }
                PrioritySignal::ImportantOnly => {
                    important = true;
                }
                PrioritySignal::Low => {
                    if priority.is_none() {
                        priority = Some("low");
                    }
                }
            }
            if priority_span_range.is_none() {
                priority_span_range = Some((tokens[i].start_byte, tokens[i].end_byte));
            }
            if strip {
                consumed[i] = true;
            }
        }
        i += 1;
    }

    // Pass 3: Extract Dates (explicit numeric, `DD Month [YYYY]`, `Month DD [YYYY]`, relative offsets, relative pairs, weekdays, single relative days)
    let mut i = 0;
    while i < n && due_date.is_none() {
        if consumed[i] {
            i += 1;
            continue;
        }

        // 3a. Explicit numeric date (`2026-12-25`, `25.12.2026`, `25/12`)
        if let Some(d) = parse_numeric_date(&tokens[i], today) {
            due_date = Some(d);
            date_span_range = Some((tokens[i].start_byte, tokens[i].end_byte));
            consumed[i] = true;
            break;
        }

        // 3b. `<N> <unit> sonra/later` (e.g. `3 gun sonra`, `2 hafta sonra`, `3 days later`)
        if i + 2 < n
            && !consumed[i + 1]
            && !consumed[i + 2]
            && let Some(num) = parse_small_number(&tokens[i].folded)
            && let Some(unit) = match_offset_unit(&tokens[i + 1].folded)
            && is_offset_after_word(&tokens[i + 2].folded)
        {
            match unit {
                OffsetUnit::Day => due_date = Some(today + Duration::days(num)),
                OffsetUnit::Week => due_date = Some(today + Duration::days(num * 7)),
                OffsetUnit::Month => due_date = Some(add_months_clamped(today, num as i32)),
                OffsetUnit::Hour => due_date = Some(today),
            }
            date_span_range = Some((tokens[i].start_byte, tokens[i + 2].end_byte));
            consumed[i] = true;
            consumed[i + 1] = true;
            consumed[i + 2] = true;
            break;
        }

        // 3c. `in <N> <unit>` (e.g. `in 3 days`, `dans 2 semaines`, `через 3 дня`)
        if i + 2 < n
            && !consumed[i + 1]
            && !consumed[i + 2]
            && is_offset_in_word(&tokens[i].folded)
            && let Some(num) = parse_small_number(&tokens[i + 1].folded)
            && let Some(unit) = match_offset_unit(&tokens[i + 2].folded)
        {
            match unit {
                OffsetUnit::Day => due_date = Some(today + Duration::days(num)),
                OffsetUnit::Week => due_date = Some(today + Duration::days(num * 7)),
                OffsetUnit::Month => due_date = Some(add_months_clamped(today, num as i32)),
                OffsetUnit::Hour => due_date = Some(today),
            }
            date_span_range = Some((tokens[i].start_byte, tokens[i + 2].end_byte));
            consumed[i] = true;
            consumed[i + 1] = true;
            consumed[i + 2] = true;
            break;
        }

        // 3d. `DD Month [YYYY]` (e.g. `25 Aralık`, `25 Aralık 2026`, `25 Dec`)
        if i + 1 < n
            && !consumed[i + 1]
            && let Ok(day_num) = tokens[i].folded.parse::<u8>()
            && (1..=31).contains(&day_num)
            && let Some(month_num) = match_month(&tokens[i + 1].folded)
        {
            let mut end_idx = i + 1;
            let explicit_year = if i + 2 < n
                && !consumed[i + 2]
                && tokens[i + 2].folded.len() == 4
                && let Ok(y) = tokens[i + 2].folded.parse::<i32>()
                && (2020..=2100).contains(&y)
            {
                end_idx = i + 2;
                Some(y)
            } else {
                None
            };
            if let Ok(month) = Month::try_from(month_num) {
                let year = explicit_year.unwrap_or(today.year());
                if let Ok(mut d) = Date::from_calendar_date(year, month, day_num) {
                    if explicit_year.is_none() && d < today {
                        d = Date::from_calendar_date(year + 1, month, day_num).unwrap_or(d);
                    }
                    due_date = Some(d);
                    date_span_range = Some((tokens[i].start_byte, tokens[end_idx].end_byte));
                    for c in &mut consumed[i..=end_idx] {
                        *c = true;
                    }
                    break;
                }
            }
        }

        // 3e. `Month DD [YYYY]` (e.g. `Dec 25`, `December 25 2026`)
        if i + 1 < n
            && !consumed[i + 1]
            && let Some(month_num) = match_month(&tokens[i].folded)
        {
            let day_clean = tokens[i + 1]
                .folded
                .trim_end_matches("st")
                .trim_end_matches("nd")
                .trim_end_matches("rd")
                .trim_end_matches("th");
            if let Ok(day_num) = day_clean.parse::<u8>()
                && (1..=31).contains(&day_num)
                && let Ok(month) = Month::try_from(month_num)
            {
                let mut end_idx = i + 1;
                let explicit_year = if i + 2 < n
                    && !consumed[i + 2]
                    && tokens[i + 2].folded.len() == 4
                    && let Ok(y) = tokens[i + 2].folded.parse::<i32>()
                    && (2020..=2100).contains(&y)
                {
                    end_idx = i + 2;
                    Some(y)
                } else {
                    None
                };
                let year = explicit_year.unwrap_or(today.year());
                if let Ok(mut d) = Date::from_calendar_date(year, month, day_num) {
                    if explicit_year.is_none() && d < today {
                        d = Date::from_calendar_date(year + 1, month, day_num).unwrap_or(d);
                    }
                    due_date = Some(d);
                    date_span_range = Some((tokens[i].start_byte, tokens[end_idx].end_byte));
                    for c in &mut consumed[i..=end_idx] {
                        *c = true;
                    }
                    break;
                }
            }
        }

        // 3f. `[gelecek/next/bu/this] <Weekday>` (e.g. `Gelecek Pazartesi`, `Next Monday`, `Bu Cuma`)
        if i + 1 < n
            && !consumed[i + 1]
            && (is_next_modifier(&tokens[i].folded) || is_this_modifier(&tokens[i].folded))
            && let Some(wd) = match_weekday(&tokens[i + 1].folded)
        {
            let is_next = is_next_modifier(&tokens[i].folded);
            let d = next_weekday_date(today, wd, is_next);
            due_date = Some(d);
            date_span_range = Some((tokens[i].start_byte, tokens[i + 1].end_byte));
            consumed[i] = true;
            consumed[i + 1] = true;
            break;
        }

        // 3g. Two-word relative dates (`gelecek hafta`, `hafta sonu`, `obur gun`, `bu aksam`)
        if i + 1 < n
            && !consumed[i + 1]
            && let Some(rel) = match_relative_day_pair(&tokens[i].folded, &tokens[i + 1].folded)
        {
            match rel {
                RelativeDayKind::Today => due_date = Some(today),
                RelativeDayKind::Tomorrow => due_date = Some(today + Duration::days(1)),
                RelativeDayKind::DayAfterTomorrow => due_date = Some(today + Duration::days(2)),
                RelativeDayKind::NextWeek => due_date = Some(today + Duration::days(7)),
                RelativeDayKind::Weekend => {
                    due_date = Some(next_weekday_date(today, Weekday::Saturday, false))
                }
                RelativeDayKind::NextMonth => due_date = Some(add_months_clamped(today, 1)),
                RelativeDayKind::Tonight => {
                    due_date = Some(today);
                    detected_period = Some((TimePeriodKind::Evening, i + 1));
                }
            }
            date_span_range = Some((tokens[i].start_byte, tokens[i + 1].end_byte));
            consumed[i] = true;
            consumed[i + 1] = true;
            break;
        }

        // 3h. Single-word relative day (`yarın`, `bugün`, `tomorrow`, `today`, `haftaya`, `tonight`)
        if let Some(rel) = match_relative_day_single(&tokens[i].folded) {
            match rel {
                RelativeDayKind::Today => due_date = Some(today),
                RelativeDayKind::Tomorrow => due_date = Some(today + Duration::days(1)),
                RelativeDayKind::DayAfterTomorrow => due_date = Some(today + Duration::days(2)),
                RelativeDayKind::NextWeek => due_date = Some(today + Duration::days(7)),
                RelativeDayKind::Weekend => {
                    due_date = Some(next_weekday_date(today, Weekday::Saturday, false))
                }
                RelativeDayKind::NextMonth => due_date = Some(add_months_clamped(today, 1)),
                RelativeDayKind::Tonight => {
                    due_date = Some(today);
                    detected_period = Some((TimePeriodKind::Evening, i));
                }
            }
            date_span_range = Some((tokens[i].start_byte, tokens[i].end_byte));
            consumed[i] = true;
            break;
        }

        // 3i. Standalone weekday (`Pazartesi`, `Cuma`, `Friday`)
        if let Some(wd) = match_weekday(&tokens[i].folded) {
            // Avoid matching common homonym "pazar" when clearly shopping context ("pazardan", "pazara git")
            let is_tr_market_context = tokens[i].folded == "pazardan";
            if !is_tr_market_context {
                due_date = Some(next_weekday_date(today, wd, false));
                date_span_range = Some((tokens[i].start_byte, tokens[i].end_byte));
                consumed[i] = true;
                break;
            }
        }

        i += 1;
    }

    // Pass 4: Detect time-of-day periods (`sabah`, `öğlen`, `öğleden sonra`, `akşam`, `gece`, `morning`, `evening`, `night`)
    for idx in 0..n {
        if consumed[idx] {
            continue;
        }
        // Two-word `ogleden sonra`
        if idx + 1 < n
            && !consumed[idx + 1]
            && tokens[idx].folded == "ogleden"
            && tokens[idx + 1].folded == "sonra"
        {
            detected_period = Some((TimePeriodKind::Afternoon, idx));
            break;
        }
        if let Some(period) = match_time_period(&tokens[idx].folded) {
            // Do not hijack standalone "am"/"pm" before we check if it follows a clock token
            if !matches!(tokens[idx].folded.as_str(), "am" | "pm") {
                detected_period = Some((period, idx));
                break;
            }
        }
    }

    // Pass 5: Extract exact Clock Time (`1.30'da`, `14:30`, `saat 2 buçuk`, `5:30 pm`, `gece 1.30`, `9am`)
    let mut i = 0;
    while i < n && due_time.is_none() {
        if consumed[i] {
            i += 1;
            continue;
        }

        let prev_trigger_idx =
            if i > 0 && !consumed[i - 1] && is_clock_trigger(&tokens[i - 1].folded) {
                Some(i - 1)
            } else {
                None
            };
        let next_tok = if i + 1 < n && !consumed[i + 1] {
            Some(&tokens[i + 1])
        } else {
            None
        };

        if let Some(mut clk) = parse_clock_token(&tokens[i], next_tok, prev_trigger_idx.is_some()) {
            let mut span_start_idx = prev_trigger_idx.unwrap_or(i);
            let mut span_end_idx = i;

            // Check following `buçuk` / `çeyrek` (`saat 2 buçuk` -> 14:30, `2 buçukta` -> 14:30)
            if clk.minute == 0
                && i + 1 < n
                && !consumed[i + 1]
                && is_half_past_word(&tokens[i + 1].folded)
            {
                clk.minute = 30;
                span_end_idx = i + 1;
            } else if clk.minute == 0
                && i + 1 < n
                && !consumed[i + 1]
                && is_quarter_past_word(&tokens[i + 1].folded)
            {
                clk.minute = 15;
                span_end_idx = i + 1;
            }

            // Check separate trailing `am` / `pm` token (`5:30 pm`)
            let mut period_to_use = clk.explicit_ampm;
            if period_to_use.is_none() && span_end_idx + 1 < n && !consumed[span_end_idx + 1] {
                match tokens[span_end_idx + 1].folded.as_str() {
                    "am" | "a.m" => {
                        period_to_use = Some(TimePeriodKind::Morning);
                        span_end_idx += 1;
                    }
                    "pm" | "p.m" => {
                        period_to_use = Some(TimePeriodKind::Afternoon);
                        span_end_idx += 1;
                    }
                    _ => {}
                }
            }

            // Check if a time period word directly precedes or follows (e.g. `gece 1.30`, `sabah 7.30`, `akşam 8`)
            if period_to_use.is_none()
                && let Some((period, p_idx)) = detected_period
            {
                period_to_use = Some(period);
                // Consume the period word if it's adjacent to the clock expression
                if p_idx + 1 == span_start_idx
                    || (p_idx + 2 == span_start_idx
                        && tokens[p_idx].folded == "ogleden"
                        && tokens[p_idx + 1].folded == "sonra")
                {
                    span_start_idx = p_idx;
                } else if p_idx == span_end_idx + 1 {
                    span_end_idx = p_idx;
                }
            }

            let resolved_hour = if clk.explicit_24h {
                clk.hour
            } else {
                resolve_smart_hour(clk.hour, period_to_use)
            };

            due_time = Some((resolved_hour, clk.minute));
            time_span_range = Some((
                tokens[span_start_idx].start_byte,
                tokens[span_end_idx].end_byte,
            ));
            for c in &mut consumed[span_start_idx..=span_end_idx] {
                *c = true;
            }
            break;
        }

        i += 1;
    }

    // Pass 6: If a date + standalone time-of-day word was given with no explicit clock (`bugün akşam`, `yarın sabah`),
    // assign sensible default time and consume the period word cleanly.
    if due_time.is_none()
        && due_date.is_some()
        && let Some((period, p_idx)) = detected_period
        && !consumed[p_idx]
    {
        let default_hm = match period {
            TimePeriodKind::Morning => (9, 0),
            TimePeriodKind::Noon => (12, 0),
            TimePeriodKind::Afternoon => (15, 0),
            TimePeriodKind::Evening => (19, 0),
            TimePeriodKind::Night => (22, 0),
        };
        due_time = Some(default_hm);
        let end_idx = if p_idx + 1 < n
            && tokens[p_idx].folded == "ogleden"
            && tokens[p_idx + 1].folded == "sonra"
        {
            p_idx + 1
        } else {
            p_idx
        };
        time_span_range = Some((tokens[p_idx].start_byte, tokens[end_idx].end_byte));
        for c in &mut consumed[p_idx..=end_idx] {
            *c = true;
        }
    }

    // If a clock time was specified without any date (`14:30 toplantı`), default date to today!
    if due_time.is_some() && due_date.is_none() {
        due_date = Some(today);
    }

    // Pass 7: Reconstruct clean title from remaining unconsumed tokens without losing user intent
    let clean_title = reconstruct_clean_title(input, &tokens, &consumed);

    ParsedTaskDraft {
        raw_input: input.to_string(),
        clean_title,
        due_date: due_date.map(format_iso_date),
        due_time: due_time.map(|(h, m)| format!("{h:02}:{m:02}")),
        priority: priority.map(str::to_string),
        important,
        tags,
        matched_date_phrase: date_span_range.map(|(s, e)| input[s..e].trim().to_string()),
        matched_time_phrase: time_span_range.map(|(s, e)| input[s..e].trim().to_string()),
        matched_priority_phrase: priority_span_range.map(|(s, e)| input[s..e].trim().to_string()),
    }
}

fn reconstruct_clean_title(input: &str, tokens: &[Token], consumed: &[bool]) -> String {
    let mut kept_parts: Vec<&str> = Vec::new();
    for (idx, tok) in tokens.iter().enumerate() {
        if !consumed[idx] {
            kept_parts.push(&input[tok.start_byte..tok.end_byte]);
        }
    }

    // Trim dangling connector prepositions left strictly at the start/end after stripping a date/time
    while kept_parts.len() > 1
        && matches!(
            fold_text(kept_parts.first().copied().unwrap_or("")).as_str(),
            "at" | "on" | "by" | "um" | "a" | "en" | "de" | "в" | "-" | ":" | ","
        )
    {
        kept_parts.remove(0);
    }
    while kept_parts.len() > 1
        && matches!(
            fold_text(kept_parts.last().copied().unwrap_or("")).as_str(),
            "at" | "on" | "by" | "saat" | "um" | "-" | ":" | ","
        )
    {
        kept_parts.pop();
    }

    let joined = kept_parts.join(" ");
    let trimmed = joined
        .trim()
        .trim_matches(|c: char| matches!(c, '-' | ',' | ';' | ':' | '·'))
        .trim();

    // Safety guard: never return an empty or 1-character mangled title
    let alnum_count = trimmed.chars().filter(|c| c.is_alphanumeric()).count();
    if alnum_count < 2 {
        return input.trim().to_string();
    }

    // Capitalize first letter gently (preserving Turkish `i` -> `İ` only if the input started uppercase or had Turkish chars)
    let mut chars = trimmed.chars();
    let Some(first) = chars.next() else {
        return input.trim().to_string();
    };
    if first.is_lowercase() {
        let mut out = String::with_capacity(trimmed.len() + 2);
        if first == 'i' && has_turkish_signal(input) {
            out.push('İ');
        } else {
            for uc in first.to_uppercase() {
                out.push(uc);
            }
        }
        out.push_str(chars.as_str());
        out
    } else {
        trimmed.to_string()
    }
}

fn has_turkish_signal(s: &str) -> bool {
    s.chars().any(|c| {
        matches!(
            c,
            'ç' | 'Ç' | 'ğ' | 'Ğ' | 'ı' | 'İ' | 'ö' | 'Ö' | 'ş' | 'Ş' | 'ü' | 'Ü'
        )
    })
}
