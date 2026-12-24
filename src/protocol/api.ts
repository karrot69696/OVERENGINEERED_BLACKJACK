/** What the JSON routes return. Column names are the database's own. */

export interface Me {
  id: string;
  name: string;
  portrait: string;
  guest: boolean;
}

export interface Stats {
  matches: number;
  wins: number;
  points: number;
  best_points: number;
  blackjacks: number;
  five_cards: number;
  battles_won: number;
  battles_lost: number;
  battles_tied: number;
  busts: number;
  skills_used: number;
}

export interface LeaderboardRow {
  name: string;
  portrait: string;
  matches: number;
  wins: number;
  points: number;
}

export interface HistoryRow {
  ended_at: number;
  place: number;
  points: number;
  rounds: number;
  /** The other three names, joined with commas. */
  rivals: string;
}
