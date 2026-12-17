use std::collections::{HashSet, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use time::{Date, OffsetDateTime, PrimitiveDateTime, Time, macros::format_description};
use tokio::sync::Notify;

use crate::db::{AppDatabase, ReminderTodoRow};
use crate::icons;
use crate::models::{AppSettings, TrayLabels};
use crate::shell_win;

const SENT_REMINDERS_SETTING_KEY: &str = "sentReminderKeys";
const MAX_PERSISTED_REMINDER_KEYS: usize = 300;
const MAX_PENDING_UI_EVENTS: usize = 50;
const MAX_SLEEP_SECONDS: u64 = 6 * 60 * 60; // Cap sleep to handle DST / manual clock changes

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiredReminderEvent {
    pub event_type: String,
    pub reminder_key: String,
    pub title: String,
    pub body: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub todo_id: Option<String>,
    pub send_in_app: bool,
    pub send_desktop: bool,
    pub desktop_delivered: bool,
}

#[derive(Debug, Clone)]
pub struct ReminderEvalOutcome {
    pub fired: Vec<FiredReminderEvent>,
    pub new_sent_keys: Vec<String>,
    pub next_wake_delay: Option<Duration>,
}

struct BlockingEvalResult {
    outcome: ReminderEvalOutcome,
    sound_enabled: bool,
    icon_path: Option<PathBuf>,
}

struct SentKeyRing {
    queue: VecDeque<String>,
    set: HashSet<String>,
}

pub struct ReminderScheduler {
    notify: Notify,
    sent: Mutex<SentKeyRing>,
    pending_ui_events: Mutex<VecDeque<FiredReminderEvent>>,
}

impl ReminderScheduler {
    pub fn new(db: &AppDatabase) -> Self {
        let mut queue = VecDeque::new();
        let mut set = HashSet::new();
        if let Ok(Some(raw)) = db.read_raw_setting(SENT_REMINDERS_SETTING_KEY)
            && let Ok(list) = serde_json::from_str::<Vec<String>>(&raw)
        {
            for item in list.into_iter().filter(|s| !s.is_empty()) {
                if set.insert(item.clone()) {
                    queue.push_back(item);
                }
            }
            while queue.len() > MAX_PERSISTED_REMINDER_KEYS {
                if let Some(old) = queue.pop_front() {
                    set.remove(&old);
                }
            }
        }
        Self {
            notify: Notify::new(),
            sent: Mutex::new(SentKeyRing { queue, set }),
            pending_ui_events: Mutex::new(VecDeque::new()),
        }
    }

    pub fn notify_changed(&self) {
        self.notify.notify_one();
    }

    pub fn clear_sent_keys(&self, db: &AppDatabase) {
        if let Ok(mut ring) = self.sent.lock() {
            ring.queue.clear();
            ring.set.clear();
        }
        if let Ok(mut p) = self.pending_ui_events.lock() {
            p.clear();
        }
        let _ = db.write_raw_settings_tx(&[(SENT_REMINDERS_SETTING_KEY, None)]);
        self.notify_changed();
    }

    pub fn take_pending_ui_events(&self) -> Vec<FiredReminderEvent> {
        let Ok(mut pending) = self.pending_ui_events.lock() else {
            return Vec::new();
        };
        pending.drain(..).collect()
    }

    fn record_sent_key(&self, key: &str) -> bool {
        let Ok(mut ring) = self.sent.lock() else {
            return false;
        };
        if !ring.set.insert(key.to_string()) {
            return false;
        }
        ring.queue.push_back(key.to_string());
        while ring.queue.len() > MAX_PERSISTED_REMINDER_KEYS {
            if let Some(old) = ring.queue.pop_front() {
                ring.set.remove(&old);
            }
        }
        true
    }

    fn persist_sent_keys(&self, db: &AppDatabase) {
        let snapshot: Vec<String> = self
            .sent
            .lock()
            .map(|r| r.queue.iter().cloned().collect())
            .unwrap_or_default();
        if let Ok(json) = serde_json::to_string(&snapshot) {
            let _ = db.write_raw_settings_tx(&[(SENT_REMINDERS_SETTING_KEY, Some(json.as_str()))]);
        }
    }

    fn enqueue_pending_ui_event(&self, event: FiredReminderEvent) {
        if let Ok(mut pending) = self.pending_ui_events.lock() {
            pending.push_back(event);
            while pending.len() > MAX_PENDING_UI_EVENTS {
                pending.pop_front();
            }
        }
    }

    pub fn spawn_loop(self: Arc<Self>, app: AppHandle, db: Arc<AppDatabase>, data_dir: PathBuf) {
        tauri::async_runtime::spawn(async move {
            // Let initial startup & tray label sync settle before evaluating reminders
            let _ = tokio::time::timeout(Duration::from_secs(4), self.notify.notified()).await;

            loop {
                if app
                    .try_state::<crate::AppState>()
                    .is_some_and(|st| st.is_quitting())
                {
                    break;
                }
                let db_clone = Arc::clone(&db);
                let data_dir_clone = data_dir.clone();
                let labels = app
                    .try_state::<crate::AppState>()
                    .and_then(|st| st.tray_labels.lock().ok().map(|g| g.clone()))
                    .unwrap_or_default();
                let scheduler_clone = Arc::clone(&self);

                let eval = tokio::task::spawn_blocking(move || {
                    let Ok((candidates, settings)) = db_clone.get_reminder_candidates() else {
                        return BlockingEvalResult {
                            outcome: ReminderEvalOutcome {
                                fired: Vec::new(),
                                new_sent_keys: Vec::new(),
                                next_wake_delay: None,
                            },
                            sound_enabled: true,
                            icon_path: None,
                        };
                    };
                    let now =
                        OffsetDateTime::now_local().unwrap_or_else(|_| OffsetDateTime::now_utc());
                    let mut sent_snapshot = scheduler_clone
                        .sent
                        .lock()
                        .map(|s| s.set.clone())
                        .unwrap_or_default();
                    let outcome = evaluate_reminders_and_next_wake(
                        &candidates,
                        &settings,
                        &labels,
                        &mut sent_snapshot,
                        now,
                    );
                    let mut newly_added = false;
                    for key in &outcome.new_sent_keys {
                        if scheduler_clone.record_sent_key(key) {
                            newly_added = true;
                        }
                    }
                    if newly_added {
                        scheduler_clone.persist_sent_keys(&db_clone);
                    }
                    let sound_enabled = settings.notification_sound_enabled.unwrap_or(true);
                    let icon_path = if outcome.fired.iter().any(|item| item.send_desktop) {
                        icons::read_saved_active_icon(&data_dir_clone)
                            .map(|m| PathBuf::from(m.notif_png_path))
                            .filter(|p| p.exists())
                    } else {
                        None
                    };
                    BlockingEvalResult {
                        outcome,
                        sound_enabled,
                        icon_path,
                    }
                })
                .await;

                let Ok(BlockingEvalResult {
                    outcome,
                    sound_enabled,
                    icon_path,
                }) = eval
                else {
                    self.notify.notified().await;
                    continue;
                };

                if !outcome.fired.is_empty() {
                    let is_locked = app
                        .try_state::<crate::AppState>()
                        .is_some_and(|st| st.app_lock.is_app_locked());
                    let can_emit_live = !is_locked
                        && app.get_webview_window("main").is_some()
                        && !app
                            .try_state::<crate::AppState>()
                            .is_some_and(|st| st.is_webview_suspended());

                    for mut item in outcome.fired {
                        if item.send_desktop {
                            // Redact private task titles from native OS toasts while App Lock is active
                            let toast_body = if is_locked {
                                String::new()
                            } else {
                                item.body.clone()
                            };
                            let toast_todo_id = if is_locked {
                                None
                            } else {
                                item.todo_id.clone()
                            };
                            let app_toast = app.clone();
                            let title_owned = item.title.clone();
                            let icon_owned = icon_path.clone();
                            let ok = tokio::task::spawn_blocking(move || {
                                shell_win::show_native_notification(
                                    &app_toast,
                                    &title_owned,
                                    &toast_body,
                                    toast_todo_id,
                                    icon_owned.as_deref(),
                                    !sound_enabled,
                                )
                            })
                            .await
                            .unwrap_or(false);
                            item.desktop_delivered = ok;
                        }
                        if item.send_in_app || item.send_desktop {
                            if can_emit_live {
                                let _ = app.emit("app:reminder-fired", &item);
                            } else {
                                self.enqueue_pending_ui_event(item);
                            }
                        }
                    }
                }

                if app
                    .try_state::<crate::AppState>()
                    .is_some_and(|st| st.is_quitting())
                {
                    break;
                }

                // Pure event-driven sleep: if no upcoming reminders or digest exist, sleep
                // indefinitely on `Notify` with strictly ZERO CPU wakeups until data/settings change.
                match outcome.next_wake_delay {
                    None => {
                        self.notify.notified().await;
                    }
                    Some(delay) => {
                        let bounded = delay.clamp(
                            Duration::from_secs(1),
                            Duration::from_secs(MAX_SLEEP_SECONDS),
                        );
                        let _ = tokio::time::timeout(bounded, self.notify.notified()).await;
                    }
                }
            }
        });
    }
}

fn channel_delivery(settings: &AppSettings, event_key: &str) -> (bool, bool) {
    let default_for_profile = match settings.notification_profile.as_deref() {
        Some("silent_inapp") => "inApp",
        Some("focus") => match event_key {
            "taskDue" => "both",
            _ => "off",
        },
        _ => "both",
    };
    let mode = settings
        .notification_channels
        .as_ref()
        .and_then(|map| map.get(event_key))
        .map(String::as_str)
        .unwrap_or(default_for_profile);
    let in_app = matches!(mode, "both" | "inApp");
    let desktop = matches!(mode, "both" | "desktop");
    (in_app, desktop)
}

fn parse_hhmm(raw: &str) -> Option<(u8, u8)> {
    let trimmed = raw.trim();
    if trimmed.len() != 5 || !trimmed.as_bytes().get(2).is_some_and(|&b| b == b':') {
        return None;
    }
    let h: u8 = trimmed[0..2].parse().ok()?;
    let m: u8 = trimmed[3..5].parse().ok()?;
    if h < 24 && m < 60 { Some((h, m)) } else { None }
}

fn is_within_quiet_hours(now: OffsetDateTime, settings: &AppSettings) -> bool {
    if !settings.quiet_hours_enabled.unwrap_or(false) {
        return false;
    }
    let (sh, sm) = settings
        .quiet_hours_start
        .as_deref()
        .and_then(parse_hhmm)
        .unwrap_or((22, 0));
    let (eh, em) = settings
        .quiet_hours_end
        .as_deref()
        .and_then(parse_hhmm)
        .unwrap_or((8, 0));
    let start = u16::from(sh) * 60 + u16::from(sm);
    let end = u16::from(eh) * 60 + u16::from(em);
    if start == end {
        return false;
    }
    let cur = u16::from(now.hour()) * 60 + u16::from(now.minute());
    if start < end {
        cur >= start && cur < end
    } else {
        cur >= start || cur < end
    }
}

fn localized_titles(
    settings: &AppSettings,
    labels: &TrayLabels,
) -> (String, String, String, String, String) {
    let is_tr = settings.language.eq_ignore_ascii_case("tr");
    let upcoming = labels
        .upcoming_title
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(if is_tr {
            "Yaklaşan görev"
        } else {
            "Upcoming task"
        })
        .to_string();
    let due = labels
        .due_title
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(if is_tr {
            "Görev zamanı geldi"
        } else {
            "Task is due"
        })
        .to_string();
    let digest = labels
        .digest_title
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(if is_tr {
            "Günlük özet"
        } else {
            "Daily digest"
        })
        .to_string();
    let today = labels
        .today_label
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(if is_tr { "Bugün" } else { "Today" })
        .to_string();
    let overdue = labels
        .overdue_suffix
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(if is_tr { "Gecikmiş" } else { "Overdue" })
        .to_string();
    (upcoming, due, digest, today, overdue)
}

fn is_todo_scheduled_for_today(todo: &ReminderTodoRow, today_str: &str) -> bool {
    let start = todo.start_date.as_deref().unwrap_or("");
    let due = todo.due_date.as_deref().unwrap_or("");
    if !start.is_empty() && !due.is_empty() {
        start <= today_str && due >= today_str
    } else if !due.is_empty() {
        due == today_str
    } else if !start.is_empty() {
        start == today_str
    } else {
        false
    }
}

fn build_local_datetime(
    date_ymd: &str,
    h: u8,
    m: u8,
    offset: time::UtcOffset,
) -> Option<OffsetDateTime> {
    let fmt = format_description!("[year]-[month]-[day]");
    let date = Date::parse(date_ymd.trim(), &fmt).ok()?;
    let time_val = Time::from_hms(h, m, 0).ok()?;
    Some(PrimitiveDateTime::new(date, time_val).assume_offset(offset))
}

fn update_min_wake(current: &mut Option<Duration>, candidate_secs: i64) {
    if candidate_secs <= 0 {
        return;
    }
    let dur = Duration::from_secs(candidate_secs as u64);
    match current {
        Some(existing) if *existing <= dur => {}
        _ => *current = Some(dur),
    }
}

/// Pure, deterministic reminder evaluator matching `src/utils/notifications.ts` parity.
/// Operates exclusively on narrow `ReminderTodoRow` projections (zero notes/subtasks/trash).
pub fn evaluate_reminders_and_next_wake(
    todos: &[ReminderTodoRow],
    settings: &AppSettings,
    labels: &TrayLabels,
    sent_keys: &mut HashSet<String>,
    now: OffsetDateTime,
) -> ReminderEvalOutcome {
    let (due_in_app, due_desktop) = channel_delivery(settings, "taskDue");
    let (up_in_app, up_desktop) = channel_delivery(settings, "taskUpcoming");
    let digest_enabled = settings.daily_digest_enabled.unwrap_or(false);

    let any_due = due_in_app || due_desktop;
    let any_upcoming = up_in_app || up_desktop;
    if !digest_enabled && !any_due && !any_upcoming {
        return ReminderEvalOutcome {
            fired: Vec::new(),
            new_sent_keys: Vec::new(),
            next_wake_delay: None,
        };
    }

    let lead_minutes = settings
        .notification_lead_minutes
        .unwrap_or(15)
        .clamp(1, 180) as i64;
    let quiet_now = is_within_quiet_hours(now, settings);
    let offset = now.offset();
    let today_str = format!(
        "{:04}-{:02}-{:02}",
        now.year(),
        u8::from(now.month()),
        now.day()
    );
    let (upcoming_title, due_title, digest_title, today_label, overdue_suffix) =
        localized_titles(settings, labels);

    let mut fired = Vec::new();
    let mut new_sent_keys = Vec::new();
    let mut next_wake: Option<Duration> = None;

    for todo in todos {
        let target_date = todo
            .due_date
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| todo.start_date.as_deref().filter(|s| !s.trim().is_empty()));
        let Some(target_date) = target_date else {
            continue;
        };

        if let Some((hh, mm)) = todo.due_time.as_deref().and_then(parse_hhmm) {
            let Some(due_dt) = build_local_datetime(target_date, hh, mm, offset) else {
                continue;
            };
            let diff_secs = (due_dt - now).whole_seconds();
            let lead_secs = lead_minutes * 60;

            if diff_secs > lead_secs {
                if any_upcoming {
                    update_min_wake(&mut next_wake, diff_secs - lead_secs);
                } else if any_due {
                    update_min_wake(&mut next_wake, diff_secs);
                }
            } else if diff_secs > 0 && diff_secs <= lead_secs {
                if any_upcoming {
                    let key = format!(
                        "upcoming:{}:{}:{:02}:{:02}:{}",
                        todo.id, target_date, hh, mm, lead_minutes
                    );
                    if sent_keys.insert(key.clone()) {
                        new_sent_keys.push(key.clone());
                        fired.push(FiredReminderEvent {
                            event_type: "taskUpcoming".to_string(),
                            reminder_key: key,
                            title: upcoming_title.clone(),
                            body: format!("{} ({:02}:{:02})", todo.title, hh, mm),
                            todo_id: Some(todo.id.clone()),
                            send_in_app: up_in_app,
                            send_desktop: up_desktop && !quiet_now,
                            desktop_delivered: false,
                        });
                    }
                }
                if any_due {
                    update_min_wake(&mut next_wake, diff_secs);
                }
            } else if (-86_400..=0).contains(&diff_secs) && any_due {
                let key = format!("due:{}:{}:{:02}:{:02}", todo.id, target_date, hh, mm);
                if sent_keys.insert(key.clone()) {
                    new_sent_keys.push(key.clone());
                    fired.push(FiredReminderEvent {
                        event_type: "taskDue".to_string(),
                        reminder_key: key,
                        title: due_title.clone(),
                        body: format!("{} ({:02}:{:02})", todo.title, hh, mm),
                        todo_id: Some(todo.id.clone()),
                        send_in_app: due_in_app,
                        send_desktop: due_desktop && !quiet_now,
                        desktop_delivered: false,
                    });
                }
            } else if diff_secs < -86_400 && target_date < today_str.as_str() && any_due {
                let key = format!("overdue:{}:{}", todo.id, today_str);
                if sent_keys.insert(key.clone()) {
                    new_sent_keys.push(key.clone());
                    fired.push(FiredReminderEvent {
                        event_type: "taskDue".to_string(),
                        reminder_key: key,
                        title: due_title.clone(),
                        body: format!("{} ({:02}:{:02})", todo.title, hh, mm),
                        todo_id: Some(todo.id.clone()),
                        send_in_app: due_in_app,
                        send_desktop: due_desktop && !quiet_now,
                        desktop_delivered: false,
                    });
                }
            }
        } else if target_date < today_str.as_str() {
            if any_due {
                let key = format!("overdue:{}:{}", todo.id, today_str);
                if sent_keys.insert(key.clone()) {
                    new_sent_keys.push(key.clone());
                    fired.push(FiredReminderEvent {
                        event_type: "taskDue".to_string(),
                        reminder_key: key,
                        title: due_title.clone(),
                        body: todo.title.clone(),
                        todo_id: Some(todo.id.clone()),
                        send_in_app: due_in_app,
                        send_desktop: due_desktop && !quiet_now,
                        desktop_delivered: false,
                    });
                }
            }
        } else if any_due && target_date == today_str.as_str() {
            // Only wake at next midnight if a date-only task is actually due TODAY (becomes overdue tomorrow)
            if let Some(next_day) = now.date().next_day() {
                let next_midnight =
                    PrimitiveDateTime::new(next_day, Time::MIDNIGHT).assume_offset(offset);
                update_min_wake(&mut next_wake, (next_midnight - now).whole_seconds() + 1);
            }
        } else if any_due
            && let Some(overdue_start) = build_local_datetime(target_date, 0, 0, offset)
                .and_then(|dt| dt.date().next_day())
                .map(|d| PrimitiveDateTime::new(d, Time::MIDNIGHT).assume_offset(offset))
        {
            update_min_wake(&mut next_wake, (overdue_start - now).whole_seconds() + 1);
        }
    }

    // Daily digest check (fires once per day at configured HH:mm)
    if digest_enabled && any_upcoming {
        let raw_digest_time = settings.daily_digest_time.as_deref().unwrap_or("09:00");
        let (dh, dm) = parse_hhmm(raw_digest_time).unwrap_or((9, 0));
        let formatted_time = format!("{dh:02}:{dm:02}");
        let digest_key = format!("digest:{today_str}:{formatted_time}");
        let today_digest_dt = PrimitiveDateTime::new(
            now.date(),
            Time::from_hms(dh, dm, 0).unwrap_or(Time::MIDNIGHT),
        )
        .assume_offset(offset);
        let diff_secs = (today_digest_dt - now).whole_seconds();
        if diff_secs > 0 {
            update_min_wake(&mut next_wake, diff_secs);
        } else {
            if sent_keys.insert(digest_key.clone()) {
                new_sent_keys.push(digest_key.clone());
                let today_count = todos
                    .iter()
                    .filter(|item| is_todo_scheduled_for_today(item, &today_str))
                    .count();
                let overdue_count = todos
                    .iter()
                    .filter(|item| {
                        item.due_date
                            .as_deref()
                            .is_some_and(|d| !d.is_empty() && d < today_str.as_str())
                    })
                    .count();
                if today_count > 0 || overdue_count > 0 {
                    fired.push(FiredReminderEvent {
                        event_type: "taskUpcoming".to_string(),
                        reminder_key: digest_key,
                        title: digest_title,
                        body: format!(
                            "{today_label}: {today_count} · {overdue_suffix}: {overdue_count}"
                        ),
                        todo_id: None,
                        send_in_app: up_in_app,
                        send_desktop: up_desktop && !quiet_now,
                        desktop_delivered: false,
                    });
                }
            }
            if let Some(next_day) = now.date().next_day() {
                let tomorrow_digest = PrimitiveDateTime::new(
                    next_day,
                    Time::from_hms(dh, dm, 0).unwrap_or(Time::MIDNIGHT),
                )
                .assume_offset(offset);
                update_min_wake(&mut next_wake, (tomorrow_digest - now).whole_seconds() + 1);
            }
        }
    }

    ReminderEvalOutcome {
        fired,
        new_sent_keys,
        next_wake_delay: next_wake,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;
    use time::macros::datetime;

    fn sample_row(id: &str, due_date: Option<&str>, due_time: Option<&str>) -> ReminderTodoRow {
        ReminderTodoRow {
            id: id.to_string(),
            title: "Standup".to_string(),
            start_date: None,
            due_date: due_date.map(ToString::to_string),
            due_time: due_time.map(ToString::to_string),
        }
    }

    #[test]
    fn zero_dated_tasks_and_digest_off_returns_none_wake_for_zero_cpu_idle() {
        let settings = AppSettings {
            language: "tr".to_string(),
            daily_digest_enabled: Some(false),
            ..Default::default()
        };
        let mut sent = HashSet::new();
        let now = datetime!(2026-12-16 10:00:00 +03:00);

        let res = evaluate_reminders_and_next_wake(
            &[sample_row("t1", None, None)],
            &settings,
            &TrayLabels::default(),
            &mut sent,
            now,
        );
        assert!(res.fired.is_empty());
        assert_eq!(res.next_wake_delay, None);
    }

    #[test]
    fn schedules_exact_lead_wake_then_fires_upcoming_and_dedupes() {
        let settings = AppSettings {
            language: "tr".to_string(),
            notification_lead_minutes: Some(15),
            daily_digest_enabled: Some(false),
            ..Default::default()
        };
        let todo = sample_row("t1", Some("2026-12-16"), Some("10:30"));
        let mut sent = HashSet::new();

        // At 10:00, 15m lead starts at 10:15 -> exact 900s sleep, 0 fired
        let r1 = evaluate_reminders_and_next_wake(
            std::slice::from_ref(&todo),
            &settings,
            &TrayLabels::default(),
            &mut sent,
            datetime!(2026-12-16 10:00:00 +03:00),
        );
        assert!(r1.fired.is_empty());
        assert_eq!(r1.next_wake_delay, Some(Duration::from_secs(900)));

        // At 10:20, within lead window -> fires upcoming once, next wake is 10:30 (600s)
        let r2 = evaluate_reminders_and_next_wake(
            std::slice::from_ref(&todo),
            &settings,
            &TrayLabels::default(),
            &mut sent,
            datetime!(2026-12-16 10:20:00 +03:00),
        );
        assert_eq!(r2.fired.len(), 1);
        assert_eq!(r2.fired[0].event_type, "taskUpcoming");
        assert!(r2.fired[0].send_desktop);
        assert_eq!(r2.next_wake_delay, Some(Duration::from_secs(600)));

        // Re-evaluating 10s later must NOT duplicate the notification
        let r3 = evaluate_reminders_and_next_wake(
            &[todo],
            &settings,
            &TrayLabels::default(),
            &mut sent,
            datetime!(2026-12-16 10:20:10 +03:00),
        );
        assert!(r3.fired.is_empty());
    }

    #[test]
    fn quiet_hours_suppresses_desktop_while_keeping_in_app_and_daily_digest_fires_once() {
        let mut channels = BTreeMap::new();
        channels.insert("taskUpcoming".to_string(), "both".to_string());
        channels.insert("taskDue".to_string(), "both".to_string());
        let settings = AppSettings {
            language: "en".to_string(),
            notification_channels: Some(channels),
            quiet_hours_enabled: Some(true),
            quiet_hours_start: Some("22:00".to_string()),
            quiet_hours_end: Some("08:00".to_string()),
            daily_digest_enabled: Some(true),
            daily_digest_time: Some("07:30".to_string()),
            ..Default::default()
        };
        let todo = sample_row("t1", Some("2026-12-16"), None);
        let mut sent = HashSet::new();

        // At 07:35 (inside overnight quiet hours 22:00-08:00), digest fires in-app only
        let res = evaluate_reminders_and_next_wake(
            &[todo],
            &settings,
            &TrayLabels::default(),
            &mut sent,
            datetime!(2026-12-16 07:35:00 +03:00),
        );
        assert_eq!(res.fired.len(), 1);
        assert!(res.fired[0].send_in_app);
        assert!(!res.fired[0].send_desktop);
        assert!(res.next_wake_delay.is_some());
    }

    #[test]
    fn timed_task_overdue_more_than_24_hours_fires_overdue_reminder() {
        let mut channels = BTreeMap::new();
        channels.insert("taskUpcoming".to_string(), "both".to_string());
        channels.insert("taskDue".to_string(), "both".to_string());
        let settings = AppSettings {
            language: "en".to_string(),
            notification_channels: Some(channels),
            ..Default::default()
        };
        // Due 2 days ago at 09:30 -> diff_secs < -86_400
        let todo = sample_row("t-overdue", Some("2026-12-14"), Some("09:30"));
        let mut sent = HashSet::new();

        let res = evaluate_reminders_and_next_wake(
            std::slice::from_ref(&todo),
            &settings,
            &TrayLabels::default(),
            &mut sent,
            datetime!(2026-12-16 12:00:00 +03:00),
        );
        assert_eq!(res.fired.len(), 1);
        assert_eq!(res.fired[0].event_type, "taskDue");
        assert_eq!(res.fired[0].reminder_key, "overdue:t-overdue:2026-12-16");
        assert!(res.fired[0].body.contains("09:30"));

        // Second evaluation same day must not re-fire
        let res2 = evaluate_reminders_and_next_wake(
            &[todo],
            &settings,
            &TrayLabels::default(),
            &mut sent,
            datetime!(2026-12-16 14:00:00 +03:00),
        );
        assert!(res2.fired.is_empty());
    }
}
