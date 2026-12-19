-- One row per device that turned on reminders. last_week is the week its last freezer reminder covered.
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY, account_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  tz TEXT NOT NULL, created_at INTEGER, last_week TEXT
);
