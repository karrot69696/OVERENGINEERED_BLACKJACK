-- What people and AIs think of the game after a match.
CREATE TABLE feedback (
  -- The match and the seat, so nobody can say it twice.
  id         TEXT PRIMARY KEY,
  -- Not a reference: a match between guests is never saved, and what they think of it is.
  match_id   TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  user_id    TEXT REFERENCES users (id) ON DELETE SET NULL,
  name       TEXT NOT NULL,
  -- For an AI: which one, and what it was told to be like. JSON.
  ai         TEXT,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text       TEXT NOT NULL,
  -- How their match went: place, points, rounds, who else played, their skills. JSON.
  context    TEXT NOT NULL
) STRICT;

CREATE INDEX feedback_by_time ON feedback (created_at);
