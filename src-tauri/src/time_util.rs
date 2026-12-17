use std::time::SystemTime;

use time::format_description::well_known::Rfc3339;
use time::macros::format_description;
use time::{Date, Duration, OffsetDateTime, UtcOffset};

pub fn format_utc_iso_millis(dt: OffsetDateTime) -> String {
    let utc = dt.to_offset(UtcOffset::UTC);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        utc.year(),
        u8::from(utc.month()),
        utc.day(),
        utc.hour(),
        utc.minute(),
        utc.second(),
        utc.millisecond(),
    )
}

pub fn now_utc_iso_millis() -> String {
    format_utc_iso_millis(OffsetDateTime::now_utc())
}

pub fn utc_iso_millis_days_ago(days: i64) -> String {
    let dt = OffsetDateTime::now_utc() - Duration::days(days);
    format_utc_iso_millis(dt)
}

pub fn local_date_ymd() -> String {
    let dt = OffsetDateTime::now_local().unwrap_or_else(|_| OffsetDateTime::now_utc());
    format!(
        "{:04}-{:02}-{:02}",
        dt.year(),
        u8::from(dt.month()),
        dt.day()
    )
}

pub fn system_time_to_utc_iso_millis(st: SystemTime) -> String {
    format_utc_iso_millis(OffsetDateTime::from(st))
}

pub fn parse_rfc3339_to_utc_millis(raw: &str) -> Option<String> {
    OffsetDateTime::parse(raw.trim(), &Rfc3339)
        .ok()
        .map(format_utc_iso_millis)
}

pub fn is_valid_iso_date(ymd: &str) -> bool {
    if ymd.len() != 10 {
        return false;
    }
    let fmt = format_description!("[year]-[month]-[day]");
    Date::parse(ymd, &fmt).is_ok()
}

pub fn crash_filename_stamp_and_iso() -> (String, String) {
    use std::sync::atomic::{AtomicU32, Ordering};
    static CRASH_SEQ: AtomicU32 = AtomicU32::new(0);
    let seq = CRASH_SEQ.fetch_add(1, Ordering::Relaxed) % 1000;
    let utc = OffsetDateTime::now_utc();
    let stamp = format!(
        "{:04}{:02}{:02}-{:02}{:02}{:02}-{:03}-{:03}",
        utc.year(),
        u8::from(utc.month()),
        utc.day(),
        utc.hour(),
        utc.minute(),
        utc.second(),
        utc.millisecond(),
        seq,
    );
    (stamp, format_utc_iso_millis(utc))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_and_parses_iso_timestamps_and_calendar_dates() {
        let iso = now_utc_iso_millis();
        assert_eq!(iso.len(), 24);
        assert!(iso.ends_with('Z'));
        assert_eq!(
            parse_rfc3339_to_utc_millis("2026-12-16T08:30:00+03:00").as_deref(),
            Some("2026-12-16T05:30:00.000Z")
        );
        assert_eq!(parse_rfc3339_to_utc_millis("not-a-timestamp"), None);

        assert!(is_valid_iso_date("2024-02-29"));
        assert!(!is_valid_iso_date("2026-02-29"));
        assert!(!is_valid_iso_date("2026-13-01"));
        assert_eq!(local_date_ymd().len(), 10);
    }
}
