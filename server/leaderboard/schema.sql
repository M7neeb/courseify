-- The public leaderboard. Applied once when the worker is set up; every statement can run again safely.
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tag TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#81b64c',
  joined TEXT NOT NULL,
  seen TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  stats TEXT,
  achievements TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS players_name_tag ON players (lower(name), tag);

CREATE TABLE IF NOT EXISTS results (
  id TEXT NOT NULL,
  player TEXT NOT NULL,
  board TEXT NOT NULL,
  value INTEGER NOT NULL,
  at TEXT NOT NULL,
  detail TEXT,
  PRIMARY KEY (player, id)
);
CREATE INDEX IF NOT EXISTS results_board_at ON results (board, at);
CREATE INDEX IF NOT EXISTS results_player_at ON results (player, at);
CREATE INDEX IF NOT EXISTS results_at ON results (at);

CREATE TABLE IF NOT EXISTS hits (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  until INTEGER NOT NULL
);
