-- Accounts and finished matches. Live rooms are not here: each one keeps its own
-- state inside its Durable Object.

-- People who signed in with Google. No email is requested or stored.
CREATE TABLE users (
  id           TEXT PRIMARY KEY,
  google_sub   TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  portrait     TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
) STRICT;

CREATE TABLE matches (
  id         TEXT PRIMARY KEY,
  room_code  TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at   INTEGER NOT NULL,
  rounds     INTEGER NOT NULL,
  humans     INTEGER NOT NULL
) STRICT;

-- One row per seat. Guests and bots have no user_id.
CREATE TABLE match_players (
  match_id    TEXT NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  seat        INTEGER NOT NULL,
  user_id     TEXT REFERENCES users (id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  is_bot      INTEGER NOT NULL,
  place       INTEGER NOT NULL,
  points      INTEGER NOT NULL,
  PRIMARY KEY (match_id, seat)
) STRICT, WITHOUT ROWID;

CREATE INDEX match_players_by_user ON match_players (user_id, match_id) WHERE user_id IS NOT NULL;

-- Running totals, so the leaderboard never has to scan every match.
CREATE TABLE player_stats (
  user_id      TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  matches      INTEGER NOT NULL DEFAULT 0,
  wins         INTEGER NOT NULL DEFAULT 0,
  points       INTEGER NOT NULL DEFAULT 0,
  best_points  INTEGER NOT NULL DEFAULT 0,
  blackjacks   INTEGER NOT NULL DEFAULT 0,
  five_cards   INTEGER NOT NULL DEFAULT 0,
  battles_won  INTEGER NOT NULL DEFAULT 0,
  battles_lost INTEGER NOT NULL DEFAULT 0,
  battles_tied INTEGER NOT NULL DEFAULT 0,
  busts        INTEGER NOT NULL DEFAULT 0,
  skills_used  INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;

CREATE INDEX leaderboard ON player_stats (wins DESC, matches, user_id);
