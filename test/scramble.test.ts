import { describe, expect, it } from 'vitest';
import { ARENA_IDS, type ArenaGame, type ArenaId } from '../src/engine/index.ts';
import { finalScores, settleTurn } from '../src/engine/minigames/arena.ts';
import { DAZE, SAFE } from '../src/engine/minigames/court.ts';
import { beatsIn, COLUMNS, DIRS, ROWS, tileAt, type Turn } from '../src/engine/minigames/grid.ts';
import { chance } from '../src/engine/minigames/pilot.ts';
import { CrownHunt } from '../src/client/game/minigame/crownHunt.ts';
import { LandRush } from '../src/client/game/minigame/landRush.ts';

const PLAY = 30_000;
const START = 5000;
const BEAT = 1000 / 6;
const FRAME = 1000 / 60;
const BOTTOM = ROWS - 1;
const PEOPLE = [false, false, false, false];
const start = <Id extends ArenaId>(id: Id): ArenaGame<Id> => ({ game: id, seed: 5, playMs: PLAY }) as ArenaGame<Id>;
const game = start('sotDat');
/** How a page sees each of the games. */
const PAGES = {
  sotDat: (...rest: Rest) => new LandRush(game, ...rest),
  cuopNgoi: (...rest: Rest) => new CrownHunt(start('cuopNgoi'), ...rest),
} satisfies Record<ArenaId, unknown>;
type Rest = [bots: readonly boolean[], you: number | null, report: (turn: Turn) => boolean];
/** So many beats after the start, and a hair, so that whole beats are over. */
const at = (beat: number): number => START + beat * BEAT + 1e-6;

/** One page with the board on it. */
const page = (o: Options = {}) => pageOf('sotDat', o);
interface Options {
  you?: number | null;
  bots?: boolean[];
  line?: boolean;
}
function pageOf<Id extends ArenaId>(id: Id, { you = 0, bots = PEOPLE, line = true }: Options = {}) {
  const sent: Turn[] = [];
  const board = PAGES[id](bots, you, (turn) => line && sent.push(turn) > 0) as ReturnType<(typeof PAGES)[Id]>;
  board.start(START + PLAY, [], 0);
  const watch = (from: number, to: number): void => {
    for (let now = at(from); now <= at(to); now += FRAME) board.update(now);
    board.update(at(to));
  };
  const spot = (seat = 0): number[] => [board.spot(seat).x, board.spot(seat).y].map((n) => Number(n.toFixed(3)));
  return { board, sent, watch, spot };
}

describe('your own cube on the board', () => {
  it('turns in the next beat, without waiting for the server', () => {
    const { board, sent, watch, spot } = page();
    watch(-6, 2.3);
    expect(board.idle).toBe(true);
    board.turn('right');
    expect(sent).toEqual([{ beat: 3, dir: 'right' }]);
    expect(board).toMatchObject({ idle: false, heading: 'right' });
    watch(2.3, 3);
    expect(spot()).toEqual([0, BOTTOM]);
    watch(3, 4.5);
    expect(spot()).toEqual([1.5, BOTTOM]);
    expect(board.way(0)).toBe('right');
    expect(board.scores).toEqual([2, 0, 0, 0]);
  });

  it('goes at once where it was told to go during the countdown, and only the last word counts', () => {
    const { board, sent, watch, spot } = page();
    watch(-6, -3);
    board.turn('right');
    board.turn('up');
    expect(sent).toEqual([]);
    expect(board).toMatchObject({ idle: false, heading: 'up' });
    watch(-3, -1);
    expect(sent).toEqual([{ beat: 0, dir: 'up' }]); // early enough for the others to see it start in time
    watch(-1, 1);
    expect(spot()).toEqual([0, BOTTOM - 1]);
  });

  it('remembers a few quick turns, one for each beat, and forgets the rest', () => {
    const { board, sent, watch, spot } = page();
    watch(-1, 0.5);
    for (const dir of ['up', 'up', 'right', 'down', 'left', 'up'] as const) board.turn(dir);
    expect(sent).toEqual([{ beat: 1, dir: 'up' }, { beat: 2, dir: 'right' }, { beat: 3, dir: 'down' }]);
    watch(0.5, 4);
    expect(spot()).toEqual([1, BOTTOM]);
  });

  it('does as the server says when that is something else, but slides there', () => {
    const { board, watch, spot } = page();
    watch(-1, 0.5);
    board.turn('up');
    watch(0.5, 6);
    expect(spot()).toEqual([0, BOTTOM - 5]);
    board.heard(0, { beat: 3, dir: 'up' }); // that took a long time to get there
    expect(spot()).toEqual([0, BOTTOM - 5]);
    watch(6, 7.5);
    expect(board.spot(0).y).toBeCloseTo(BOTTOM - 4.5, 1);
    expect(board.scores[0]).toBe(5);
  });

  it('goes back to what it did before when the server never heard of a turn', () => {
    const { board, watch, spot } = page();
    watch(-1, 0.5);
    board.turn('right');
    board.heard(0, { beat: 1, dir: 'right' });
    watch(0.5, 5.2);
    board.turn('up');
    watch(5.2, 10);
    expect(spot()).toEqual([5, BOTTOM - 4]);
    watch(10, 22);
    expect(spot()).toEqual([COLUMNS - 1, BOTTOM]);
    expect(board.scores[0]).toBe(COLUMNS);
    expect(board.heading).toBe('right');
  });

  it('does not even try to leave the board', () => {
    const { board, sent, watch, spot } = page();
    watch(-6, -3);
    board.turn('left');
    expect(board).toMatchObject({ idle: true, heading: null });
    board.turn('up');
    board.turn('down');
    watch(-3, 3.5);
    for (const dir of ['left', 'up'] as const) board.turn(dir);
    expect(sent).toEqual([{ beat: 0, dir: 'up' }]);
    board.heard(0, sent[0]!);
    watch(3.5, 20);
    board.turn('up'); // it has been standing there for a while
    board.turn('left');
    board.turn('right');
    expect(sent.slice(1)).toEqual([{ beat: 21, dir: 'right' }]);
    watch(20, 22);
    expect(spot()).toEqual([1, 0]);
  });

  it('cannot turn without a line, or once it is over', () => {
    const cut = page({ line: false });
    cut.watch(-1, 1);
    cut.board.turn('right');
    cut.watch(1, 5);
    expect(cut.board).toMatchObject({ idle: true, scores: [0, 0, 0, 0] });
    const late = page();
    late.watch(-1, 179.2);
    late.board.turn('right');
    expect(late.sent).toEqual([]);
    late.watch(179.2, 185);
    expect(late.board.idle).toBe(true);
  });
});

describe('the board on a page', () => {
  it('follows from the turns so far, also after a reload', () => {
    const turns = [{ beat: 0, dir: 'up' }, { beat: 4, dir: 'right' }] as Turn[];
    const { board, sent, spot } = page();
    board.start(START + PLAY, [{ turns }, undefined, {}, { turns: [{ beat: 2, dir: 'down' }] }], at(9));
    turns.push({ beat: 8, dir: 'up' }); // whoever told us may go on using the list
    board.update(at(10));
    expect(board.scores).toEqual([6, 0, 0, 9]); // somebody has come down on your side since
    expect(spot()).toEqual([6, BOTTOM - 4]);
    board.turn('down');
    expect(sent).toEqual([{ beat: 11, dir: 'down' }]);
    // The server tells everything again. It has heard of the last turn, but the word about that got lost.
    board.start(START + PLAY + 30, [{ turns: [...turns.slice(0, 2), { beat: 11, dir: 'down' }] }], at(10.5));
    board.update(at(13));
    expect(spot()).toEqual([7, BOTTOM - 2]);
    expect(board.heading).toBe('down');
  });

  it('shows a tile as yours sooner than as somebody else\'s, who may be about to turn', () => {
    const { board } = page();
    for (const seat of [0, 1]) board.heard(seat, { beat: 0, dir: seat === 0 ? 'right' : 'left' });
    const [mine, theirs] = [tileAt(1, BOTTOM), tileAt(COLUMNS - 2, BOTTOM)];
    const seen = [0.2, 0.5, 0.95].map((beat) => (board.update(at(beat)), [board.owners[mine], board.owners[theirs]]));
    expect(seen).toEqual([[null, null], [0, null], [0, 1]]);
  });

  it('can be watched by somebody who is not playing', () => {
    const { board, sent, watch } = page({ you: null, bots: [true, true, true, true] });
    watch(-1, 3);
    board.turn('up');
    watch(3, 181);
    expect(sent).toEqual([]);
    expect(board).toMatchObject({ idle: false, heading: null, scores: finalScores(game, [true, true, true, true], [[], [], [], []]) });
  });
});

describe('the crown on a page', () => {
  /** Seat 0 fetches the crown in beat 11 and goes to the left with it. */
  const RUSH: Turn[] = [{ beat: 0, dir: 'right' }, { beat: 7, dir: 'up' }, { beat: 11, dir: 'left' }];
  /** Seat 1 waits in the corner until the crown has lost its protection, and comes up from there. */
  const THIEF: Turn[] = [{ beat: 0, dir: 'left' }, { beat: 20, dir: 'up' }];
  const crown = (o: Options = {}) => {
    const it = pageOf('cuopNgoi', o);
    const tell = (): void => [RUSH, THIEF].forEach((turns, seat) => turns.forEach((turn) => it.board.heard(seat, turn)));
    return { ...it, tell };
  };

  it('changes heads for everybody at the end of a beat, when late news can hardly undo it any more', () => {
    const { board, watch, tell } = crown({ you: 2 });
    tell();
    watch(-1, 10.85);
    expect(board.reign).toMatchObject({ wearer: null, safe: false });
    watch(10.85, 10.95);
    expect(board.reign).toMatchObject({ wearer: 0, since: 11, safe: true, beats: 0 });
    expect(board.scores).toEqual([0, 0, 0, 0]);
    watch(10.95, 11.05);
    expect(board.scores).toEqual([1, 0, 0, 0]);
  });

  it('makes its wearer slow down before every rest, instead of stopping dead', () => {
    const { board, watch, tell } = crown({ you: 2 });
    tell();
    watch(-1, 14.9);
    const steps: number[] = [];
    let last = board.spot(0).x;
    for (let beat = 15; beat <= 18; beat += 0.25) {
      watch(beat - 0.25, beat);
      steps.push(Number((last - board.spot(0).x).toFixed(3)));
      last = board.spot(0).x;
    }
    // A quarter of a tile in every quarter of a beat, then less and less over two beats, and off again.
    expect(steps.slice(1, 9)).toEqual([0.234, 0.203, 0.172, 0.141, 0.109, 0.078, 0.047, 0.016]);
    expect(steps.slice(9)).toEqual([0.25, 0.25, 0.25, 0.25]);
  });

  it('is gone after a touch, and the loser can already say where to go next', () => {
    const { board, sent, watch, tell } = crown();
    tell();
    const robbed = board.arena.at(180).since;
    expect(robbed).toBeGreaterThan(11 + SAFE);
    expect(board.arena.at(robbed)).toMatchObject({ wearer: 1 });
    watch(-1, robbed + 1.5);
    expect(board.reign).toMatchObject({ wearer: 1, dazed: [true, false, false, false] });
    const stands = board.spot(0);
    board.turn('down');
    board.turn('up'); // only the last word counts
    expect(sent).toEqual([]);
    expect(board.heading).toBe('up');
    watch(robbed + 1.5, robbed + DAZE - 1);
    expect(sent).toEqual([{ beat: robbed + DAZE, dir: 'up' }]);
    expect(board.spot(0)).toEqual(stands);
    watch(robbed + DAZE - 1, robbed + DAZE + 1);
    expect(board.spot(0).y).toBeCloseTo(stands.y - 1);
  });

  it('waits with a turn until a rest is over', () => {
    const { board, sent, watch, tell } = crown();
    tell();
    watch(-1, 15.5); // the rest is in beat 16
    board.turn('down');
    expect(sent).toEqual([{ beat: 17, dir: 'down' }]);
    watch(15.5, 18);
    expect(board.arena.at(18).sliders[0]).toMatchObject({ x: board.arena.at(17).sliders[0]!.x, dir: 'down' });
  });

  it('comes back when it turns out that nobody was there', () => {
    const { board, watch, tell } = crown({ you: 2 });
    tell();
    const robbed = board.arena.at(180).since;
    watch(-1, robbed + 0.5);
    expect(board.reign.wearer).toBe(1);
    board.heard(1, { beat: robbed - 2, dir: 'right' });
    expect(board.reign).toMatchObject({ wearer: 0, since: 11, dazed: [false, false, false, false] });
  });
});

describe.each([
  ['a good line', 25, 15],
  ['a phone somewhere in the country', 140, 60],
  ['a terrible line', 330, 200],
])('four pages on %s', (_, delay, jitter) => {
  const bots = [false, false, true, false];
  let n = 0;
  const travel = (): number => delay + jitter * chance(delay, n++);

  it.each(ARENA_IDS)('agree with the server about %s in the end, and nobody jumps about on the way', (id) => {
    const game = start(id);
    const settled: Turn[][] = [[], [], [], []];
    const mail: { due: number; read: () => void }[] = [];
    /** Whatever goes over a line comes out in the same order. */
    const lines = new Map<string, number>();
    const post = (line: string, now: number, read: () => void): void => {
      const due = Math.max(now + travel(), lines.get(line) ?? 0);
      lines.set(line, due);
      mail.push({ due, read });
    };
    let now = START - 3000;
    const people = [0, 1, 3].map((you) => {
      const board = PAGES[id](bots, you, (turn) => {
        post(`up ${you}`, now, () => {
          const turnThatCounts = settleTurn(game, settled[you]!, turn, now - START);
          if (!turnThatCounts) return;
          settled[you]!.push(turnThatCounts);
          for (const other of people) post(`down ${other.you}`, now, () => other.board.heard(you, turnThatCounts));
        });
        return true;
      });
      board.start(START + PLAY + travel(), [], 0); // its own idea of when it is over, a little too late like every message
      return { you, board, last: board.spot(you), jumps: [] as number[], beat: -1 };
    });

    for (; now < START + PLAY + 3000; now += FRAME) {
      for (const letter of mail.filter(({ due }) => due <= now).sort((a, b) => a.due - b.due)) letter.read();
      mail.splice(0, mail.length, ...mail.filter(({ due }) => due > now));
      for (const person of people) {
        const { you, board } = person;
        board.update(now);
        const beat = Math.floor(beatsIn(board.elapsed(now)));
        if (beat !== person.beat && chance(you, beat) < 0.35) board.turn(DIRS[Math.floor(chance(you, beat, 1) * 4)]!);
        person.beat = beat;
        const spot = board.spot(you);
        person.jumps.push(Math.hypot(spot.x - person.last.x, spot.y - person.last.y));
        person.last = spot;
      }
    }

    const truth = finalScores(game, bots, settled);
    for (const { board, jumps } of people) {
      expect(board.scores).toEqual(truth);
      expect(board.arena.at(180)).toEqual(people[0]!.board.arena.at(180));
      jumps.sort((a, b) => b - a);
      // It moves a tenth of a tile in every frame. On a terrible line it has to be put right now and then, but it slides.
      expect(jumps[0]).toBeLessThan(delay < 300 ? 0.15 : 1.2);
      expect(jumps[20]).toBeLessThan(delay < 300 ? 0.11 : 0.8);
    }
    expect(Math.min(...settled.filter((__, seat) => !bots[seat]).map((list) => list.length))).toBeGreaterThan(30);
  });
});
