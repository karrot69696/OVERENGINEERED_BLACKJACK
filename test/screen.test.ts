import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { botAnswer, foreseen, handValue, MINIGAME_IDS, rewardsOf, viewOf, type Answer, type Ask, type Match, type Seat, type Table, type TableAnswer } from '../src/engine/index.ts';
import { DIRS } from '../src/engine/minigames/grid.ts';
import { pilotFor } from '../src/engine/minigames/pilot.ts';
import { PLAYS } from '../src/engine/minigames/arena.ts';
import { Race } from '../src/client/game/minigame/race.ts';
import { Scramble } from '../src/client/game/minigame/scramble.ts';
import type { StageView, Stop } from '../src/client/game/stage.ts';
import { LESSON } from '../src/client/i18n/lesson.ts';
import { vi as words } from '../src/client/i18n/vi.ts';
import type { RoomView, ServerMessage, Waiting } from '../src/protocol/messages.ts';
import { beats, NETWORK_GRACE } from '../src/protocol/pacing.ts';
import { newRoomState, RoomCore } from '../src/server/room-core.ts';
import { cardId, hit, pass, pickCard, pickMode, pickSeat, rig, say, show, skill, stand, swap, trade } from './helpers.ts';
import { dice, playMatch } from './simulate.ts';

// The few things the browser code asks of its surroundings before it draws anything.
vi.stubGlobal('window', globalThis);
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { Game } = await import('../src/client/game/game.ts');
const { Lesson } = await import('../src/client/game/lesson.ts');
const { MEMORY } = await import('../src/client/game/art/film.ts');

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/**
 * The browser's game with a canvas that only takes notes. `caught`: every drawn card, and whose Chí Mạng is said to stop it.
 * `stops`: every card that is drawn or let go, what stops it next, for whom, and after how long.
 */
function browser() {
  const shown: { view: StageView; table: Table }[] = [];
  const played: string[] = [];
  const caught: (Seat | null)[] = [];
  const stops: [string, string | null, Seat | null, number | null][] = [];
  const game = new Game({
    fx: { shakeOn: false },
    speed: 1,
    landed: () => true,
    brace: ({ t }: { t: string }, stop: Stop | null) => {
      if (t === 'cardDrawn') caught.push(stop?.t === 'cardParried' ? stop.seat : null);
      if (t === 'cardDrawn' || t === 'cardReleased') stops.push([t, stop?.t ?? null, stop?.seat ?? null, stop?.due ?? null]);
    },
    play: (e: { t: string }) => played.push(e.t),
    reset: () => {},
    skip: () => true,
    show: (view: StageView) => view.table && shown.push({ view, table: structuredClone(view.table) }),
  } as never);
  return { game, shown, played, caught, stops };
}

/** One player's screen, fed by a real room. `shown` is everything the table looked like, moment by moment. */
function seatedAt(seed: number) {
  const random = dice(seed);
  const { game, shown } = browser();
  let asks: Ask[] = [];
  const room = new RoomCore(newRoomState('ABCDE', Date.now()), {
    send: (_id, sent) => {
      const message = JSON.parse(JSON.stringify(sent)) as ServerMessage;
      if ('waiting' in message) asks = message.waiting.asks;
      game.receive(message);
    },
    close: () => {},
    finished: () => {},
    holding: () => false,
    brief: () => {},
    random,
    key: () => Array.from({ length: 8 }, () => Math.floor(random() * 2 ** 32)),
    letters: () => 'KEYS',
    newId: () => 'match',
    testing: true,
  });
  game.send = (message) => (room.receive('an', message, Date.now()), true);
  room.join({ id: 'an', name: 'An', portrait: 'hero-1', guest: true }, Date.now());
  setInterval(() => (room.nextWake() ?? Infinity) <= Date.now() && room.tick(Date.now()), 20); // its alarm

  /** Answers whatever is on screen the way a bot would. */
  const act = async (): Promise<void> => {
    const { panel, contest, table } = game.view.value;
    if (panel) game.send({ t: 'answer', ask: asks[0]!.id, answer: botAnswer(asks[0]!, table!, random) as TableAnswer });
    if (contest instanceof Race) (random() < 0.5 && contest.press()), contest.release();
    if (contest instanceof Scramble) contest.turn(DIRS[Math.floor(random() * 4)]!);
    contest?.update(performance.now());
    await vi.advanceTimersByTimeAsync(300);
  };
  return { game, room, shown, act };
}

it('keeps everyone at the table until the last round has played out', async () => {
  const { game, room, shown, act } = seatedAt(3);
  game.send({ t: 'start' });
  while (room.state.match) await act();
  expect(game.view.value.busy).toBe(true); // the room is done, the screen is not
  while (game.view.value.busy) await act();

  const rounds = new Set<number>();
  for (const { view, table } of shown) {
    if (table.round === 0) continue;
    if (view.seats.some((s) => s.name === '' || !s.online)) rounds.add(table.round);
  }
  expect([...rounds]).toEqual([]);
  expect(game.view.value.log.map((l) => l.text).filter((text) => /^ | {2}|^(rút|dùng|dằn)/.test(text))).toEqual([]);
  expect(game.view.value).toMatchObject({ table: null, room: { playing: false } });
});

it('lets an AI speak only when its moment has come on screen, and people at once', async () => {
  const { game, played } = browser();
  const from = { seat: null };
  const said = () => game.chat.value.map((l) => l.text);
  const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'] });
  game.receive({ t: 'sync', table: viewOf(m.state, 0), waiting: { asks: [], clocks: [], autoPass: false } });
  game.receive({ t: 'events', events: [{ t: 'turnStarted', seat: 1, role: 'player' }, { t: 'stood', seat: 1 }], waiting: { asks: [], clocks: [], autoPass: false } });
  game.receive({ t: 'chat', lines: [{ id: 1, who: 7, name: 'Claude', text: 'Dằn!', ai: 'vi', ...from }] });
  game.receive({ t: 'chat', lines: [{ id: 2, who: 8, name: 'Bình', text: 'nhanh lên', ...from }] });
  expect(said()).toEqual(['nhanh lên']);
  while (game.view.value.busy) await vi.advanceTimersByTimeAsync(50);
  expect(played.slice(-2)).toEqual(['turnStarted', 'stood']);
  expect(said()).toEqual(['nhanh lên', 'Dằn!']);

  // Somebody who is not listened to any more is still written down, but gets no bubble.
  game.mute(8);
  game.receive({ t: 'chat', lines: [{ id: 3, who: 8, name: 'Bình', text: 'alo', ...from }] });
  expect(game.spoken.value?.text).toBe('Dằn!');
});

/** Somebody who is good at it. */
function skilled(contest: Race | Scramble): () => void {
  if (contest instanceof Race) {
    const pilot = pilotFor(contest.course);
    return () => pilot(contest.racers[0]!.run) && (contest.press(), contest.release());
  }
  let beat = 0;
  return () => {
    if (contest.elapsed(performance.now()) < (beat * 1000) / 6 || beat >= contest.arena.beats) return;
    const way = PLAYS[contest.game.game].bot(1, 0, Array.from({ length: ++beat }, (_, i) => contest.arena.at(i)) as never);
    if (way) contest.turn(way);
  };
}

it.each(MINIGAME_IDS)('plays %s against the room, and both count the same', async (deal) => {
  const { game, room, shown, act } = seatedAt(deal === 'cuopNgoi' ? 9 : 5); // with 9, An gets hold of the crown within six seconds
  game.send({ t: 'rig', rig: { deal, playMs: 6000 } });
  game.send({ t: 'start' });
  const skill = () => game.view.value.panel?.buttons.find((b) => b.id === 'skill' && b.blocked === undefined);
  while (!skill()) await act();
  const before = game.view.value.table!.seats.map((s) => s.points);
  const [round, turn] = [game.view.value.table!.round, game.view.value.table!.turn];
  game.press('S');
  game.press('Enter');
  while (!game.view.value.contest) await vi.advanceTimersByTimeAsync(10);
  const contest = game.view.value.contest as Race | Scramble;
  const steer = skilled(contest);
  while (game.view.value.contest === contest) {
    expect(game.view.value.panel).toBeNull(); // S and D mean something else at the table
    steer();
    contest.update(performance.now());
    await vi.advanceTimersByTimeAsync(1000 / 60);
  }
  expect(shown.filter(({ view }) => view.contest === contest).length).toBeGreaterThan(0);
  while (game.view.value.busy) await vi.advanceTimersByTimeAsync(100);
  const { scores } = contest;
  const line = game.view.value.log.findLast((l) => / (m|lô|vàng), /.test(l.text))!;
  expect([...line.text.matchAll(/(\d+) (m|lô|vàng)/g)].map((m) => Number(m[1]))).toEqual(scores);
  // As far as anyone can get in six seconds, or about what a good player has by then.
  if (deal === 'chayNo' || deal === 'lachLuat') expect(scores[0]).toBe({ chayNo: 51, lachLuat: 39 }[deal]);
  else expect(scores[0]).toBeGreaterThan({ sotDat: 8, cuopNgoi: 3 }[deal]);
  expect(game.view.value.table!.seats[0]!.points - before[0]!).toBe(rewardsOf(scores, [3, 2, 1])[0]! + 1); // and one for the party
  expect(game.view.value.table).toMatchObject({ round, turn, minigame: null });
  expect(room.state).toMatchObject({ runs: {}, turns: {} });
  expect(game.view.value.panel).not.toBeNull(); // still An's turn
});

describe('what the page remembers for you', () => {
  /** One player's screen, fed by a match whose cards are known. */
  function screen(match: Match, you: Seat) {
    const { game, caught, shown, stops } = browser();
    const waiting = (): Waiting => ({ asks: match.asks.filter((a) => a.seat === you), clocks: [], autoPass: false });
    const seats = ['An', 'Bình', 'Chi', 'Dung'].map((name) => ({ kind: 'human' as const, name, portrait: 'hero-1', online: true }));
    game.receive({ t: 'room', room: { playing: true, you, seats } as RoomView });
    game.receive({ t: 'sync', table: viewOf(match.state, you), waiting: waiting() });
    match.takeOutput();
    const play = async (seat: Seat, answer: Answer): Promise<void> => {
      say(match, seat, answer);
      game.receive({ t: 'events', events: match.takeOutput().flatMap((o) => o.views[you] ?? []), waiting: waiting() });
      do await vi.advanceTimersByTimeAsync(200); while (game.view.value.busy);
    };
    return { game, shown, play, caught, stops, next: () => show(game.view.value.foresight), log: () => game.view.value.log.map((l) => l.text) };
  }

  it('keeps the glimpse of the deck honest while cards go on top and come from the bottom', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', bottom: '9D', skills: ['beLai', 'gatGio', 'gatGio', 'traHang'], stopAtLook: true });
    const { play, next } = screen(m, 0);
    expect(next()).toBe('2S 3S 4S');
    await play(0, pass);
    await play(0, hit);
    expect(next()).toBe('3S 4S');
    await play(0, pass); // about sending it away
    await play(0, stand);
    await play(1, skill(cardId(m, 1, '6H')));
    expect(next()).toBe('-- 3S 4S'); // a card went on top, and nobody but its owner knows which
    await play(1, hit);
    expect(next()).toBe('-- 3S 4S'); // drawn from the bottom
    await play(0, pass);
    expect(m.state.deck.slice(-3).reverse().map((f) => f.rank)).toEqual([6, 3, 4]);
  });

  it('recognises a card it has seen before when that one goes back on top', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S', skills: ['beLai', 'traHang', 'gatGio', 'hackNao'], stopAtLook: true });
    const { play, next } = screen(m, 0);
    await play(0, pass);
    await play(0, stand);
    await play(1, hit);
    expect(next()).toBe('3S 4S');
    await play(0, pickSeat(2));
    await play(1, stand);
    await play(2, skill(cardId(m, 2, '2S')));
    expect(next()).toBe('2S 3S 4S');
  });

  it('tells the table that a card will be stopped before it has left the deck, also to somebody who gets to see it on the way', async () => {
    for (const you of [0, 1, 2, 3]) {
      const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2S 2H 2D 3S', skills: ['traHang', 'beLai', 'latKeo', 'traHang'] });
      const { play, caught } = screen(m, you);
      await play(0, hit);
      expect(caught).toEqual([1]);
      await play(1, pass);
      await play(2, pass);
      await play(0, stand);
      m.table.seats[1]!.uses = 0;
      await play(1, hit);
      expect(caught).toEqual([1, null]);
    }
  });

  it('says who will stop a card next, the maid or the girl with the string, and when', async () => {
    const hands = ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'] as [string, string, string, string];
    for (const you of [0, 1, 2, 3]) {
      const m = rig({ hands, next: '2S 3S', skills: ['traHang', 'latKeo', 'beLai', 'traHang'], stopAtLook: true });
      const { play, stops } = screen(m, you);
      await play(2, pass); // has seen the top of the deck
      stops.length = 0;
      await play(0, hit);
      // Đoạt Mệnh's owner gets to look at the card first.
      expect(stops).toEqual([['cardDrawn', 'cardTied', 1, beats(you === 1 ? 3.5 : 2)]]);
      await play(1, pass);
      expect(stops.slice(1)).toEqual([['cardReleased', 'cardParried', 2, beats(0.5)]]); // so it stays where it is
      await play(2, pass);
      expect(stops.slice(2)).toEqual([['cardReleased', null, null, null]]);
    }
  });

  it('calls her for nobody else while you choose a card to steal in your own turn', async () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2S', skills: ['latKeo', 'traHang', 'hackNao', 'traHang'] });
    const { game, shown } = screen(m, 0);
    const now = (): Seat | null => shown.at(-1)!.view.tempted;
    expect(now()).toBeNull();
    expect(game.press('s')).toBe(true);
    expect(now()).toBe(0);
    expect(game.press('Escape')).toBe(true);
    expect(now()).toBeNull();
  });

  it('knows what Tiên Tri has left on the deck, while the others cannot tell any more', async () => {
    const match = (): Match => rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', skills: ['tienTri', 'beLai', 'gatGio', 'traHang'], stopAtLook: true });
    for (const [you, before, after] of [[0, '2S 3S 4S', 'TS 3S 4S'], [1, '2S 3S 4S', '']] as const) {
      const m = match();
      const { play, next } = screen(m, you);
      await play(1, pass);
      await play(0, skill('light'));
      expect(next()).toBe(before);
      await play(0, trade([cardId(m, 0, 'TS')], [0]));
      expect(next()).toBe(after);
    }
  });

  /** Without a swap: what goes back on top, and what sinks. */
  const sorted = (top: number[], bottom: number[] = []): TableAnswer => ({ do: 'pick', choice: { kind: 'exchange', give: [], take: [], top, bottom } });

  it.each([
    ['sunk the first one', sorted([1, 2], [0]), '3S 4S'],
    ['sunk all but the second one', sorted([1], [2, 0]), '3S'],
    ['sunk all of them', sorted([], [0, 1, 2]), ''],
    ['put them in another order', sorted([2, 0, 1]), '4S 2S 3S'],
    ['left them alone', pass, '2S 3S 4S'],
  ] as const)('knows what lies on the deck once Tiên Tri has %s, and never believes anything that is not so', async (_, answer, left) => {
    for (const you of [0, 1]) {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', skills: ['tienTri', 'beLai', 'gatGio', 'traHang'], stopAtLook: true });
      const { play, next, game } = screen(m, you);
      await play(1, pass);
      await play(0, skill('light'));
      await play(0, answer);
      if (you === 0) expect(next()).toBe(left);
      const deck = m.state.deck.toReversed();
      const believed = game.view.value.foresight.map((face, i) => face && show([face, deck[i]!]));
      expect(believed.filter((pair) => pair !== null && pair.slice(0, 2) !== pair.slice(3))).toEqual([]);
    }
  });

  it('never believes anything of the deck that is not so, whatever happens in a match', async () => {
    const seats = ['An', 'Bình', 'Chi', 'Dung'].map((name) => ({ kind: 'human' as const, name, portrait: 'hero-1', online: true }));
    const wrong: string[] = [];
    let looked = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const games = seats.map(() => browser().game);
      for (const { match, output } of playMatch(seed, { wild: 0.5, rules: { rigged: 'never' } })) {
        const deck = match.state.deck.toReversed();
        for (const [you, game] of games.entries()) {
          const waiting: Waiting = { asks: match.asks.filter((a) => a.seat === you), clocks: [], autoPass: false };
          if (!game.view.value.table) {
            game.receive({ t: 'room', room: { playing: true, you, seats } as RoomView });
            game.receive({ t: 'sync', table: viewOf(match.state, you), waiting });
          } else game.receive({ t: 'events', events: output.flatMap((o) => o.views[you] ?? []), waiting });
        }
        while (games.some((g) => g.view.value.busy)) await vi.advanceTimersByTimeAsync(1000);
        for (const [you, { view }] of games.entries()) {
          const { foresight } = view.value;
          if (foresight.length > 0) looked++;
          if (foresight.some((face, i) => face && show([face]) !== show([deck[i] ?? null]))) wrong.push(`match ${seed}, seat ${you}: ${show(foresight)} of ${show(deck.slice(0, foresight.length))}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(100);
  });

  it('remembers the cards that Giấu Bài has put on the deck for as long as they lie there, and knows them in the hand of whoever draws them', async () => {
    const match = (): Match => rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S', skills: ['gatGio', 'hackNao', 'traHang', 'traHang'] });
    for (const you of [0, 1, 2]) {
      const m = match();
      const { game, play, next } = screen(m, you);
      const faces = (seat: Seat): string => show(game.view.value.table!.seats[seat]!.hand.map((c) => c.face));
      const mine = you === 0;
      await play(0, skill(cardId(m, 0, 'TS')));
      expect(next()).toBe(mine ? 'TS' : '');
      await play(0, skill(cardId(m, 1, '5H')));
      await play(0, pickMode('top'));
      expect(next()).toBe(mine ? '5H TS' : you === 1 ? '5H' : ''); // whoever held it knows it as well
      await play(0, stand);
      await play(1, hit);
      expect(next()).toBe(mine ? 'TS' : '');
      expect(faces(1)).toBe(['-- 5H', '6H 5H', '-- --'][you]);
    }
  });

  it('shows a card that Giấu Bài sends to the bottom, and not among the next ones', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S', skills: ['gatGio', 'hackNao', 'traHang', 'traHang'] });
    const { play, next, log } = screen(m, 0);
    await play(0, skill(cardId(m, 1, '5H')));
    await play(0, pickMode('bottom'));
    expect(next()).toBe('');
    expect(log().at(-1)).toBe(words.log.stashed('Bình', 'bottom'));
    expect(m.state.deck[0]).toEqual({ rank: 5, suit: 'H' });
  });

  it('shows the hand and the deck the way they would be while you swap, and goes on showing them once you are done', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', skills: ['tienTri', 'traHang', 'hackNao', 'traHang'] });
    const { game, shown, play, next } = screen(m, 0);
    const mine = () => game.view.value.swapped && show(game.view.value.swapped.map((c) => c.face!));
    await play(0, skill('light'));
    const [ten, eight] = [cardId(m, 0, 'TS'), cardId(m, 0, '8S')];
    expect([mine(), next()]).toEqual(['TS 8S', '2S 3S 4S']);
    game.tapCard(ten);
    game.tapPeeked(2);
    expect([mine(), next()]).toEqual(['4S 8S', '2S 3S TS']);
    game.tapPeeked(0);
    game.tapCard(eight);
    expect([mine(), next()]).toEqual(['4S 2S', '8S 3S TS']);
    const sent = vi.fn(() => true);
    game.send = sent;
    expect(game.press('Enter')).toBe(true);
    const answer: TableAnswer = { do: 'pick', choice: { kind: 'exchange', give: [eight, ten], take: [2, 0], top: [2, 1, 0], bottom: [] } };
    expect(sent).toHaveBeenCalledWith({ t: 'answer', ask: expect.any(Number), answer });
    // Until the server has heard of it, and until the others have seen it.
    expect([mine(), next(), game.view.value.panel]).toEqual(['4S 2S', '8S 3S TS', null]);
    expect(shown.at(-1)!.view).toMatchObject({ peek: { length: 3 }, swaps: { open: false } });
    const from = shown.length;
    await play(0, answer);
    const after = shown.slice(from).map(({ view }) => view.swaps);
    expect(after.at(-1)).toBeNull();
    expect([mine(), next(), show(game.view.value.table!.seats[0]!.hand.map((c) => c.face!))]).toEqual([null, '8S 3S TS', '4S 2S']);
  });

  it('takes what you have put into the second row off the top of the deck', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', skills: ['tienTri', 'traHang', 'hackNao', 'traHang'] });
    const { game, play, next } = screen(m, 0);
    await play(0, skill('light'));
    const bottom = 2 + 3; // after the hand and the first row
    game.tapPeeked(0);
    game.tapSlot(bottom);
    expect(next()).toBe('3S 4S');
    game.tapCard(cardId(m, 0, 'TS'));
    game.tapPeeked(0);
    expect([next(), show(game.view.value.swapped!.map((c) => c.face!))]).toEqual(['3S 4S', '2S 8S']);
    const sent = vi.fn(() => true);
    game.send = sent;
    game.press('Enter');
    const answer = trade([cardId(m, 0, 'TS')], [0], [0]);
    expect(sent).toHaveBeenCalledWith({ t: 'answer', ask: expect.any(Number), answer });
    await play(0, answer);
    expect(next()).toBe('3S 4S');
    expect(m.state.deck[0]).toEqual({ rank: 10, suit: 'S' });
  });

  it("shows your hand and the crush's the way they would be while you swap, and nobody else which cards it was about", async () => {
    for (const you of [0, 1, 2]) {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['chiemHuu', 'traHang', 'hackNao', 'traHang'] });
      say(m, 0, pickSeat(1));
      const { game, shown, play, log } = screen(m, you);
      const faces = (seat: Seat): string => show(game.view.value.table!.seats[seat]!.hand.map((c) => c.face));
      const mine = () => game.view.value.swapped && show(game.view.value.swapped.map((c) => c.face));
      await play(0, skill('court'));
      expect([faces(0), faces(1), mine()]).toEqual([['TS 8S', '5H 6H', 'TS 8S'], ['-- --', '5H 6H', null], ['-- --', '-- --', null]][you]);
      const answer = swap([cardId(m, 0, 'TS')], [cardId(m, 1, '6H')]);
      if (you === 0) {
        for (const card of [cardId(m, 1, '6H'), cardId(m, 0, 'TS')]) game.tapCard(card);
        expect([mine(), faces(0)]).toEqual(['6H 8S', 'TS 8S']); // the table itself has yet to change
        const sent = vi.fn(() => true);
        game.send = sent;
        game.press('Enter');
        expect(sent).toHaveBeenCalledWith({ t: 'answer', ask: expect.any(Number), answer });
        expect([mine(), shown.at(-1)!.view.swaps]).toMatchObject(['6H 8S', { other: 1, open: false }]);
      }
      await play(0, answer);
      expect([faces(0), faces(1), mine()]).toEqual([['6H 8S', '5H TS', null], ['6H --', '5H TS', null], ['-- --', '-- --', null]][you]);
      expect(log().at(-1)).toBe(words.log.courted('An', 'Bình'));
      expect(shown.at(-1)!.view.swaps).toBeNull();
    }
  });

  it('writes down who has won a duel, and what the two had only for them', async () => {
    for (const you of [0, 1, 2]) {
      const m = rig({ hands: ['TS 8S', 'TH 9H', 'TD 4D', 'TC 9C'], skills: ['traHang', 'khoMau', 'hackNao', 'traHang'] });
      const { game, play, log } = screen(m, you);
      await play(0, stand);
      await play(1, skill([0]));
      await play(0, pickMode('accept'));
      await play(1, pass); // no Áp Chế
      expect(log()).toContain(you === 2 ? words.log.duelWon('Bình', 'An') : words.log.duel('Bình', '19', 'An', '18'));
      const cards = game.view.value.table!.seats.slice(0, 2).flatMap((s) => s.hand);
      expect(cards.every((c) => (c.face === null) === (you === 2) && !c.faceUp)).toBe(true);
    }
  });

  it('lets go of your swaps when they come too late', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['chiemHuu', 'traHang', 'hackNao', 'traHang'] });
    const { game, shown, play } = screen(m, 0);
    await play(0, pickSeat(1));
    await play(0, skill('court'));
    game.send = () => true; // on its way
    game.tapCard(cardId(m, 0, 'TS'));
    game.tapCard(cardId(m, 1, '5H'));
    game.press('Enter');
    expect(game.view.value.swapped).not.toBeNull();
    await play(0, pass); // what the server has answered for you
    expect(game.view.value.swapped).toBeNull();
    expect(shown.at(-1)!.view.swaps).toBeNull();
  });

  it('still knows after a reload what you have put on the deck', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['gatGio', 'traHang', 'hackNao', 'traHang'] });
    const { game, play, next } = screen(m, 0);
    await play(0, skill(cardId(m, 0, 'TS')));
    expect(next()).toBe('TS');
    game.receive({ t: 'sync', table: viewOf(m.state, 0), waiting: { asks: m.asks.filter((a) => a.seat === 0), clocks: [], autoPass: false }, foreseen: foreseen(m.state, 0) });
    expect(next()).toBe('TS');
  });

  it('shows what the match is played for, as the room has it', () => {
    const { game, shown } = browser();
    const seats = ['An', 'Bình', 'Chi', 'Dung'].map((name) => ({ kind: 'human' as const, name, portrait: 'hero-1', online: true }));
    game.receive({ t: 'room', room: { playing: true, you: 0, seats, winPoints: 25 } as RoomView });
    game.receive({ t: 'sync', table: viewOf(rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'] }).state, 0), waiting: { asks: [], clocks: [], autoPass: false } });
    expect(shown.at(-1)!.view.goal).toBe(25);
  });

  it('keeps your swaps to yourself, and takes no time to repeat them for you', async () => {
    const long: number[] = [];
    for (const you of [0, 1] as const) {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', skills: ['tienTri', 'traHang', 'hackNao', 'traHang'] });
      const { game, play } = screen(m, you);
      await play(0, skill('light'));
      const swap = trade([cardId(m, 0, 'TS'), cardId(m, 0, '8S')], [2, 0]);
      expect(game.view.value.swapped === null).toBe(you === 1);
      if (you === 0) {
        game.send = () => true;
        for (const [card, index] of [['TS', 2], ['8S', 0]] as const) game.tapCard(cardId(m, 0, card)), game.tapPeeked(index);
        game.press('Enter');
      }
      const from = performance.now();
      await play(0, swap);
      long.push(performance.now() - from);
    }
    expect(long[1]! - long[0]!).toBeGreaterThan(beats(4) - 200);
  });

  it('waits for the film of Vùng Ký Ức only where there is one, and no longer than you do', async () => {
    const long = async (film: boolean, skips: boolean): Promise<number> => {
      const there = vi.spyOn(MEMORY, 'texture', 'get').mockReturnValue(film ? ({} as never) : null);
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S', skills: ['quayXe', 'traHang', 'hackNao', 'traHang'] });
      say(m, 0, skill('snapshot'));
      say(m, 0, hit);
      const { game, play } = screen(m, 0);
      if (skips) setTimeout(() => game.skip(), 2500);
      const from = performance.now();
      await play(0, skill('rewind'));
      there.mockRestore();
      return performance.now() - from;
    };
    const [whole, skipped, without] = [await long(true, false), await long(true, true), await long(false, false)];
    expect(whole - without).toBeGreaterThan(beats(10.5));
    expect(whole - skipped).toBeGreaterThan(beats(6));
    expect(skipped).toBeGreaterThan(without);
  });

  it('answers with what you have swapped just before the time is up', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 4S 5S', skills: ['tienTri', 'traHang', 'hackNao', 'traHang'] });
    say(m, 0, skill('light'));
    const { game } = browser();
    const seats = ['An', 'Bình', 'Chi', 'Dung'].map((name) => ({ kind: 'human' as const, name, portrait: 'hero-1', online: true }));
    game.receive({ t: 'room', room: { playing: true, you: 0, seats } as RoomView });
    const waiting = { asks: m.asks, clocks: [{ seat: 0, ms: 16_000, endsIn: 16_000 + NETWORK_GRACE, kind: 'pick' }], autoPass: false } as Waiting;
    game.receive({ t: 'sync', table: viewOf(m.state, 0), waiting });
    const sent = vi.fn(() => true);
    game.send = sent;
    game.tapPeeked(1);
    game.tapCard(cardId(m, 0, '8S'));
    await vi.advanceTimersByTimeAsync(15_900);
    expect(sent).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200); // the server waits a little longer than the bar
    expect(sent).toHaveBeenCalledWith({ t: 'answer', ask: m.asks[0]!.id, answer: trade([cardId(m, 0, '8S')], [1]) });
  });

  it('does the same with the cards of a crush, and sends nothing when nothing has been swapped', async () => {
    for (const swapped of [true, false]) {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['chiemHuu', 'traHang', 'hackNao', 'traHang'] });
      say(m, 0, pickSeat(1));
      say(m, 0, skill('court'));
      const { game } = browser();
      const seats = ['An', 'Bình', 'Chi', 'Dung'].map((name) => ({ kind: 'human' as const, name, portrait: 'hero-1', online: true }));
      game.receive({ t: 'room', room: { playing: true, you: 0, seats } as RoomView });
      const waiting = { asks: m.asks, clocks: [{ seat: 0, ms: 16_000, endsIn: 16_000 + NETWORK_GRACE, kind: 'pick' }], autoPass: false } as Waiting;
      game.receive({ t: 'sync', table: viewOf(m.state, 0), waiting });
      const sent = vi.fn(() => true);
      game.send = sent;
      game.tapCard(cardId(m, 0, '8S'));
      if (swapped) game.tapCard(cardId(m, 1, '5H'));
      await vi.advanceTimersByTimeAsync(16_100);
      expect(sent.mock.calls).toEqual(swapped ? [[{ t: 'answer', ask: m.asks[0]!.id, answer: swap([cardId(m, 0, '8S')], [cardId(m, 1, '5H')]) }]] : []);
    }
  });

  it('knows which card Duyên pulled out of the ones it has seen', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S 3S 2H 5S', skills: ['tienTri', 'beLai', 'gatGio', 'traHang'] });
    const { play, next } = screen(m, 0);
    await play(0, skill('light'));
    await play(0, trade([cardId(m, 0, 'TS')], [0]));
    expect(next()).toBe('TS 3S 2H');
    await play(1, pickSeat(3)); // away goes the first two, and here comes the second
    expect(next()).toBe('TS 3S');
    expect(m.state.deck.slice(-3).reverse().map((f) => f.rank)).toEqual([10, 3, 5]);
  });

  it('writes down that a card was placed, drawn from the bottom or given up, but never which', async () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S', skills: ['gatGio', 'batBai', 'hackNao', 'traHang'] });
    const { play, log } = screen(m, 2);
    await play(1, pickCard(cardId(m, 1, '2S')));
    await play(0, skill(cardId(m, 0, 'TS')));
    await play(1, pass);
    await play(0, hit);
    expect(log()).toEqual(['Bình trả 1 lá về đáy', 'An dùng Giấu Bài', 'An úp 1 lá lên đầu chồng bài', 'An rút 1 lá từ đáy']);
  });
});

describe('the tutorial', () => {
  /** Goes through it the way a learner does: read, then press the only thing that can be pressed. */
  async function learn(returnFirst: 8 | 5) {
    const { game, shown, played } = browser();
    const lesson = new Lesson({ name: 'An', portrait: 'hero-1' }, game);
    game.send = lesson.send;
    lesson.start();
    const me = () => game.view.value.table!.seats[0]!;
    const story: { say: string; total: number; points: number; press: string }[] = [];
    while (!lesson.coach.value.over) {
      while (game.view.value.busy) await vi.advanceTimersByTimeAsync(200);
      const { say, more } = lesson.coach.value;
      const total = handValue(me().hand.map((c) => ({ face: c.face!, bonus: c.bonus })));
      const open = () => game.view.value.panel?.buttons.filter((b) => b.blocked === undefined).map((b) => b.id) ?? [];
      const press = async (id: string) => {
        game.view.value.panel!.buttons.find((b) => b.id === id)!.press();
        await vi.advanceTimersByTimeAsync(1);
      };
      expect(game.view.value.clock).toBeNull(); // nobody is rushed
      story.push({ say: say!, total, points: me().points, press: more ? 'next' : open().join() });
      if (more) {
        expect(open()).toEqual([]);
        lesson.next();
      } else {
        await press(open()[0]!);
        if (game.view.value.panel) {
          // Giả Kim Thuật: choose the card, unless there is only one to choose, and confirm.
          const { cards, chosenCards } = shown.at(-1)!.view;
          if (chosenCards.length === 0) game.tapCard([...cards].find((id) => me().hand.find((c) => c.id === id)!.face!.rank === returnFirst)!);
          expect(open()).toEqual(['confirm', 'cancel']);
          await press('confirm');
        }
      }
    }
    return { story, played, shown };
  }

  it.each([8, 5] as const)('tells the truth about the cards at every step, returning the %i first', async (returnFirst) => {
    const { story, played } = await learn(returnFirst);
    expect(story).toEqual([
      { say: LESSON.hello, total: 0, points: 0, press: 'next' },
      { say: LESSON.firstHit, total: 9, points: 0, press: 'hit' },
      { say: LESSON.secondHit, total: 15, points: 0, press: 'hit' },
      { say: LESSON.stand, total: 21, points: 0, press: 'stand' },
      { say: LESSON.battle, total: 21, points: 0, press: 'next' },
      { say: LESSON.won, total: 21, points: 2, press: 'next' },
      { say: LESSON.skills, total: 15, points: 2, press: 'next' },
      { say: LESSON.returnNine, total: 24, points: 2, press: 'skill' },
      { say: LESSON.thirdHit, total: 15, points: 2, press: 'hit' },
      { say: LESSON.returnMore, total: 23, points: 2, press: 'skill' },
      { say: LESSON.returnLast, total: returnFirst === 8 ? 15 : 18, points: 2, press: 'skill' },
      { say: LESSON.lastHit, total: 10, points: 2, press: 'hit' },
      { say: LESSON.blackjack, total: 21, points: 5, press: 'next' },
    ]);
    // Numbers the coach mentions out loud.
    for (const { say, total } of story) {
      const said = [...say.matchAll(/(\d+) nút/g)].map((m) => Number(m[1]));
      if (say !== LESSON.hello && say !== LESSON.won && said.length > 0) expect(said).toContain(total);
    }
    expect(played.filter((t) => t === 'roundStarted')).toHaveLength(2);
    expect(played).toContain('cardMoved');
  });

  it('shows the battle it talks about, and no skills before they are taught', async () => {
    const { shown } = await learn(8);
    const battles = shown.filter(({ table }) => table.seats[1]!.hand.length === 3 && table.seats[1]!.hand.every((c) => c.faceUp));
    expect(handValue(battles[0]!.table.seats[1]!.hand.map((c) => ({ face: c.face!, bonus: 0 })))).toBe(25);
    const plain = new Map<number, Set<boolean>>();
    for (const { view, table } of shown) plain.set(table.round, (plain.get(table.round) ?? new Set()).add(view.plain));
    expect([...plain.get(1)!]).toEqual([true]);
    expect([...plain.get(2)!]).toEqual([false]);
  });

  it('takes no other move than the one being taught', async () => {
    const { game } = browser();
    const lesson = new Lesson({ name: 'An', portrait: 'hero-1' }, game);
    lesson.start();
    lesson.next();
    while (game.view.value.busy) await vi.advanceTimersByTimeAsync(200);
    const before = structuredClone(game.view.value.table);
    for (let ask = 0; ask < 5; ask++) lesson.send({ t: 'answer', ask, answer: { do: 'stand' } });
    lesson.send({ t: 'sync' });
    lesson.next();
    await vi.advanceTimersByTimeAsync(5000);
    expect(game.view.value.table).toEqual(before);
    expect(lesson.coach.value.say).toBe(LESSON.firstHit);
  });
});
