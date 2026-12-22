-- Wake-up calls for reminders. No names, no texts: only where a browser can be reached and when.
CREATE TABLE IF NOT EXISTS subs (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wakes (
  sub TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (sub, at)
);
CREATE INDEX IF NOT EXISTS wakes_at ON wakes (at);
