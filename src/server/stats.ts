/** Finished matches, the totals behind the leaderboard, and what people thought of it. */
import type { HistoryRow, LeaderboardRow, Stats } from '../protocol/api.ts';
import type { FeedbackReport, MatchReport } from './room-core.ts';

export async function saveFeedback(db: D1Database, { id, matchId, at, userId, name, ai, rating, text, context }: FeedbackReport): Promise<void> {
  await db
    .prepare('INSERT OR IGNORE INTO feedback (id, match_id, created_at, user_id, name, ai, rating, text, context) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, matchId, at, userId, name, ai && JSON.stringify(ai), rating, text, JSON.stringify(context))
    .run();
}

/** Safe to repeat: a match that is already stored is left alone. */
export async function saveMatch(db: D1Database, report: MatchReport): Promise<void> {
  const known = await db.prepare('SELECT 1 FROM matches WHERE id = ?').bind(report.id).first();
  if (known) return;
  const humans = report.players.filter((p) => !p.bot).length;
  // A batch is one transaction, so totals can never get ahead of the match itself.
  await db.batch([
    db
      .prepare('INSERT INTO matches (id, room_code, started_at, ended_at, rounds, humans) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(report.id, report.code, report.startedAt, report.endedAt, report.rounds, humans),
    ...report.players.map((p, i) =>
      db
        .prepare(
          `INSERT INTO match_players (match_id, seat, user_id, name, is_bot, place, points)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(report.id, p.seat, p.userId, p.name, Number(p.bot), i + 1, p.points),
    ),
    ...report.players.flatMap((p, i) =>
      p.userId === null
        ? []
        : db
            .prepare(
              `INSERT INTO player_stats (user_id, matches, wins, points, best_points, blackjacks, five_cards,
                                         battles_won, battles_lost, battles_tied, busts, skills_used)
               VALUES (?1, 1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
               ON CONFLICT (user_id) DO UPDATE SET
                 matches = matches + 1,
                 wins = wins + ?2,
                 points = points + ?3,
                 best_points = max(best_points, ?3),
                 blackjacks = blackjacks + ?4,
                 five_cards = five_cards + ?5,
                 battles_won = battles_won + ?6,
                 battles_lost = battles_lost + ?7,
                 battles_tied = battles_tied + ?8,
                 busts = busts + ?9,
                 skills_used = skills_used + ?10`,
            )
            .bind(
              p.userId,
              Number(i === 0),
              p.points,
              p.tally.blackjacks,
              p.tally.fiveCards,
              p.tally.won,
              p.tally.lost,
              p.tally.tied,
              p.tally.busts,
              p.tally.skills,
            ),
    ),
  ]);
}

export const statsOf = (db: D1Database, userId: string): Promise<Stats | null> =>
  db.prepare('SELECT * FROM player_stats WHERE user_id = ?').bind(userId).first<Stats>();

export async function leaderboard(db: D1Database): Promise<LeaderboardRow[]> {
  const { results } = await db
    .prepare(
      `SELECT u.name, u.portrait, s.matches, s.wins, s.points
       FROM player_stats s JOIN users u ON u.id = s.user_id
       ORDER BY s.wins DESC, s.matches, s.user_id LIMIT 20`,
    )
    .all<LeaderboardRow>();
  return results;
}

export async function historyOf(db: D1Database, userId: string): Promise<HistoryRow[]> {
  const { results } = await db
    .prepare(
      `SELECT m.ended_at, mine.place, mine.points, m.rounds,
              (SELECT group_concat(name, ', ') FROM match_players WHERE match_id = m.id AND seat <> mine.seat) AS rivals
       FROM match_players mine JOIN matches m ON m.id = mine.match_id
       WHERE mine.user_id = ? ORDER BY m.ended_at DESC LIMIT 10`,
    )
    .bind(userId)
    .all<HistoryRow>();
  return results;
}
