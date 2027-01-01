/**
 * Finds a real moment for every sound. It plays whole matches with the room's own rules, sees them as one player does, and
 * keeps the table and the events around the moment in which the game plays that sound.
 */
import { applyEvent, SKILL_IDS, type MinigameId, type SkillId, type Table, type TableEvent } from '../../src/engine/index.ts';
import { Arena, PLAYS } from '../../src/engine/minigames/arena.ts';
import type { Court } from '../../src/engine/minigames/court.ts';
import { courseOf } from '../../src/engine/minigames/course.ts';
import { BEATS_PER_SECOND, type Turn } from '../../src/engine/minigames/grid.ts';
import type { ArenaId, RaceId } from '../../src/engine/minigames/index.ts';
import type { Land } from '../../src/engine/minigames/land.ts';
import { pilotFor } from '../../src/engine/minigames/pilot.ts';
import { newRunner, step, type Runner } from '../../src/engine/minigames/runner.ts';
import type { RoomView, ServerMessage, Waiting } from '../../src/protocol/messages.ts';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { dice, randomAnswer } from '../../test/simulate.ts';
import { World } from '../../test/world.ts';
import type { GameScene, PageScene, Scene, Scenes, TableScene } from './types.ts';

const YOU = 0;
const NAME = 'Bạn';
const PLAY_MS = 25_000;

type Kind = TableEvent['t'];
interface Wanted {
  sound: string;
  label: string;
  t: Kind;
  test: (e: any, table: Table, next: TableEvent | undefined) => boolean;
  /** Is it about you? Those scenes show more, so they are taken if there are any. */
  mine: (e: any) => boolean;
  /** So many events before and after it are shown as well. */
  lead: number;
  tail: number;
}
const wanted: Wanted[] = [];
const on = (sound: string, label: string, t: Kind, test: (e: any, table: Table, next: TableEvent | undefined) => boolean = () => true, o: Partial<Pick<Wanted, 'mine' | 'lead' | 'tail'>> = {}): void => {
  wanted.push({ sound, label, t, test, mine: (e) => [e.seat, e.by, e.host, e.foe, e.to?.seat, e.to].includes(YOU), lead: 0, tail: 0, ...o });
};
const inBattle = (e: { host: number; foe: number }): boolean => e.host === YOU || e.foe === YOU;
const BATTLE = { lead: 2 };

on('card', 'You draw a card', 'cardDrawn', (e, _, next) => e.reason === 'hit' && e.seat === YOU && next?.t !== 'cardParried');
on('card', 'The first cards are dealt', 'cardDrawn', (e, t) => e.reason === 'deal' && t.seats.every((s) => s.hand.length === 0), { tail: 7 });
on('card', 'Tiên Tri swaps with the deck', 'deckTraded', (e) => e.count > 0);
on('flip', 'A battle opens the cards', 'cardsRevealed', (e) => e.reason === 'battle' && e.cards.length > 2, { lead: 1 });
on('flip', 'Shown cards turn back', 'cardsHidden', () => true, { lead: 1 });
on('shuffle', 'A round starts', 'roundStarted', (e) => e.round > 1);
on('whoosh', 'Two cards swap hands', 'cardsSwapped');
on('whoosh', 'A battle starts', 'battleStarted', inBattle);
on('whoosh', 'A card goes back to the deck', 'cardReturned', (e) => e.reason === 'skill');
on('tick', 'A skill gets uses back', 'usesGained');
on('thud', 'Somebody stands', 'stood');
on('thud', 'A talisman is put on somebody', 'talismanSet');
on('thud', 'A duel is accepted', 'duelAnswered', (e) => e.accepted);
on('thud', 'Khô Máu hands out +3 and −3', 'handsTagged');
on('thud', 'Án Tử takes her place', 'scytheRaised');
on('turn', "Somebody else's turn", 'turnStarted', (e) => e.seat !== YOU, { mine: () => true });
on('turn', 'The round is over', 'roundEnded');
on('yourTurn', 'Your turn', 'turnStarted', (e) => e.seat === YOU);
on('count', 'A battle is counted', 'battleResolved', (e, t) => inBattle(e) && t.seats[e.foe]!.hand.length > 2, BATTLE);
on('coin', 'Points for a battle', 'pointsGained', (e) => e.amount > 1 && e.reason === 'battle');
on('coin', 'Nợ Máu moves points between cards', 'pointsLent', () => true, { lead: 1 });
on('coin', 'Points are taken from somebody', 'pointsMoved');
on('hit', 'You win a battle', 'battleResolved', (e, t) => e.winner === YOU && t.gun == null, BATTLE);
on('hit', 'Somebody comes back for another battle', 'rematch');
on('hit', 'A card is erased', 'cardVoided');
on('hit', 'Suy Luận guesses right', 'accused', (e) => e.right);
on('tie', 'A battle is a tie', 'battleResolved', (e) => e.winner === null, BATTLE);
on('lose', 'You lose a battle', 'battleResolved', (e) => inBattle(e) && e.winner !== null && e.winner !== YOU, BATTLE);
on('lose', 'A duel is declined', 'duelAnswered', (e) => !e.accepted);
on('boost', 'Giao Kèo: a contract is signed', 'contractSigned', () => true, { lead: 1 });
on('boost', 'Giao Kèo: a contract lands on a card', 'contractStuck', () => true, { lead: 1 });
on('boost', "A card is taken from Lừa Đảo's pool", 'poolTaken', () => true, { lead: 1 });
on('boost', 'A minigame is announced', 'minigameStarted');
on('error', 'A skill is cancelled', 'skillCancelled', () => true, { lead: 1 });
on('error', 'Suy Luận guesses wrong', 'accused', (e) => !e.right);
on('error', 'A skill is lost', 'usesLost');
on('camera', 'Vùng Ký Ức saves a hand', 'snapshotTaken');
on('jackpot', 'Xì dách', 'cardsRevealed', (e) => e.reason === 'blackjack', { mine: (e) => e.cards[0].seat === YOU });
on('jackpot', 'Ngũ linh', 'cardsRevealed', (e) => e.reason === 'fiveCards', { mine: (e) => e.cards[0].seat === YOU });
on('crown', 'The new host is crowned', 'roundStarted', (e) => e.round > 1);
on('win', 'You win the match', 'matchEnded', (e) => e.winner === YOU);
on('over', 'Somebody else wins the match', 'matchEnded', (e) => e.winner !== YOU, { mine: () => true });
for (const id of SKILL_IDS) on(id, 'The skill is used', 'skillUsed', (e) => e.skill === id && e.mode !== 'snapshot');
on('chiemHuu', 'A crush is out in the open', 'crushShown');
on('quyNhap', 'Somebody is possessed', 'possessed', (e) => e.deed !== null);
on('khoMau', 'A duel starts', 'duelStarted');
on('sparkle', 'Biến Hình sends a star', 'fakeAdded');
on('sparkle', 'The star breaks', 'fakeBroken');
on('sparkle', 'A red thread is tied', 'cardFated');
on('sparkle', 'The red thread brings a card', 'cardDrawn', (e) => e.reason === 'fate');
const cuts = (e: { cuts: unknown[] }): boolean => e.cuts.length > 0;
on('chains', 'Án Tử comes', 'scytheSwung', cuts);
on('chains', 'She drags a card to her player', 'severedTaken');
on('step', 'Án Tử walks', 'scytheSwung', (e) => cuts(e) && e.checked.length > 1);
on('slash', "Án Tử's scythe", 'scytheSwung', cuts);
on('slash', "The maid's four blows", 'cardMoved', (e, t) => !e.stolen && t.parry !== null);
on('parry', 'The maid stops a card', 'cardParried', () => true, { lead: 1 });
on('parry', 'Her last blow', 'cardMoved', (e, t) => !e.stolen && t.parry !== null);
on('shot', 'Three shots at a lost hand', 'handShot');
on('shot', 'One card is shot away', 'cardShot');
on('shot', 'The shot after a win', 'battleResolved', (e, t) => t.gun !== null && e.winner === t.gun, BATTLE);
on('gunSpin', 'Before three shots', 'handShot');
on('gunSpin', 'Before a single shot', 'cardShot');
on('cuffThrow', 'Her handcuffs fly at a portrait', 'seatCuffed', () => true, { lead: 1 });
on('cuffSnap', 'They snap shut around it', 'seatCuffed', () => true, { lead: 1 });
on('cuffPull', 'She pulls it over', 'seatCuffed', () => true, { lead: 1 });
on('giveBack', 'She throws it back in one piece', 'seatFreed');
on('tiger', 'The uppercut, with a tiger of fire', 'skillCancelled', () => true, { lead: 1 });
on('slam', 'She slams it down', 'skillCancelled', () => true, { lead: 1 });
on('firePillar', 'The pillar of fire', 'skillCancelled', () => true, { lead: 1 });
on('wreckFlies', 'What is left of it flies home', 'skillCancelled', () => true, { lead: 1 });
on('wreckLands', 'And lands in its seat', 'skillCancelled', () => true, { lead: 1 });
/** Tiên Tri looks at the deck. With `lead` she would have to wait for Tố Giác in some of them. */
const vision = (sound: string, label: string): void => on(sound, label, 'deckPeeked', (e) => e.laid !== undefined, { mine: (e) => e.viewer === YOU });
vision('seerEye', 'Her eye opens');
vision('seerTheme', 'Her theme, from the eye to the zodiac');
vision('seerSwing', 'She swings the orb over her head');
vision('seerWhirl', 'The orb goes round twice');
vision('seerGather', 'It draws the light together');
vision('seerBurst', 'It bursts into the circle of stars');
vision('seerBeams', 'Beams break out of the circle');
vision('seerImpact', 'Everything turns black and white');
vision('seerZodiac', 'The zodiac over the whole screen');
vision('seerLight', 'Light pours out of it');
vision('seerShimmer', 'The cards appear in the light');
on('seerFold', 'The circle folds up into the orb', 'cardReturned', (e, t) => e.reason === 'trade' && (t.seer?.held ?? 0) > 0);
/** Vùng Ký Ức goes back. Her clock runs from the end of the film until so many events later. */
const memory = (sound: string, label: string, tail = 0): void => on(sound, label, 'timeTurned', (e, t) => t.seats[e.seat]!.hand.length === 3, { tail });
memory('memorySpark', 'Her eye lights up');
memory('memoryFlash', 'The light fills the screen');
memory('memoryFilm', 'Her film');
memory('clockTick', 'The clock ticks back, and then races', 4);
memory('clockRewind', 'Its hands race back, until it stops', 4);
memory('clockStop', 'It stops', 4);
memory('clockOpen', 'The table comes back', 7);
on('unmask', 'Quyết Đấu shows itself', 'unmasked');
on('unmask', 'Everyone turns into their skill', 'skillsDealt');
on('jackpot', 'The winner of a minigame', 'minigameEnded');
on('thud', 'Time is up in a minigame', 'minigameEnded');
on('coin', 'Chips pile up after a minigame', 'minigameEnded');
on('whoosh', 'The curtain of a minigame', 'minigameStarted');

interface Take {
  room: RoomView;
  start: Table;
  events: TableEvent[];
  asked: { waiting: Waiting; table: Table }[];
}

/** Every fourth match has the skills that rare moments need, and you try out anything that is allowed. */
const HUNT: SkillId[] = ['suyLuan', 'liDon', 'bienHinh', 'quayXe'];

/** One match, as you saw it. */
function watch(seed: number): Take {
  const random = dice(seed);
  const world = new World(seed, { sleepy: false });
  const client = world.join(NAME);
  const pool: SkillId[] = [...SKILL_IDS];
  const hunt = seed % 4 === 0;
  const gifts = hunt ? HUNT.map((_, i) => HUNT[(i + (seed / 4)) % 4]!) : Array.from({ length: 4 }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  world.tell(NAME, { t: 'rig', rig: { deal: null, gifts } });
  world.tell(NAME, { t: 'start' });
  if (hunt) {
    for (let i = 0; i < 2000 && world.core.state.match && !client.table?.minigame; i++) {
      const ask = client.waiting.asks[0];
      if (!ask) break;
      world.now += 1500;
      const liar = 'choices' in ask && ask.choices.kind === 'mode' && ask.choices.modes.includes('liar');
      if (liar) world.answer(NAME, { do: 'pick', choice: { kind: 'mode', mode: 'liar' } });
      else world.answer(NAME, random() < 0.6 ? (randomAnswer(ask, random) as never) : undefined);
    }
  } else world.play([NAME]);
  const take: Take = { room: null!, start: null!, events: [], asked: [] };
  let table: Table | null = null;
  for (const raw of client.raw) {
    const m = JSON.parse(raw) as ServerMessage;
    if (m.t === 'room' && m.room.playing) take.room = m.room;
    if (m.t === 'sync' && !take.start) [take.start, table] = [m.table, structuredClone(m.table)];
    if (m.t !== 'events' || !table) continue;
    for (const e of m.events) {
      applyEvent(table, structuredClone(e));
      if (e.t !== 'thinking') take.events.push(e);
    }
    if (take.asked.length < 40 && m.waiting.asks[0]?.kind === 'action') take.asked.push({ waiting: m.waiting, table: structuredClone(table) });
  }
  take.room = { ...take.room, rig: null, results: null, seats: take.room.seats.map((s, seat) => (seat === YOU ? { ...s, portrait: 'dark-blue' } : s)) };
  return take;
}

const after = (take: Take, count: number): Table => {
  const table = structuredClone(take.start);
  for (const e of take.events.slice(0, count)) applyEvent(table, structuredClone(e));
  return table;
};

/** How good a scene is for each entry of `wanted`: 2 is about you. */
type Finds = [index: number, worth: number, scene: TableScene][];

/** Looks through some of the matches, until nothing better can turn up. */
function search(first: number, stride: number, until: number): Finds {
  const best = new Map<number, [worth: number, scene: TableScene]>();
  for (let seed = first; seed <= until && [...best.values()].filter(([worth]) => worth === 2).length < wanted.length; seed += stride) {
    const take = watch(seed);
    const table = structuredClone(take.start);
    take.events.forEach((e, i) => {
      wanted.forEach((w, n) => {
        const worth = w.t === e.t ? (w.mine(e) ? 2 : 1) : 0;
        if (worth <= (best.get(n)?.[0] ?? 0) || i < w.lead || !w.test(e, table, take.events[i + 1])) return;
        best.set(n, [worth, { kind: 'table', label: w.label, room: take.room, table: after(take, i - w.lead), events: take.events.slice(i - w.lead, i + w.tail + 1) }]);
      });
      applyEvent(table, structuredClone(e));
    });
  }
  return [...best].map(([n, [worth, scene]]) => [n, worth, scene]);
}

/** The same matches give the same scenes, however many threads share them. */
const MATCHES = 240;
async function tableScenes(log: (line: string) => void): Promise<Map<Wanted, TableScene>> {
  const threads = Math.min(4, Math.max(1, availableParallelism() - 2));
  const parts = await Promise.all(Array.from({ length: threads }, (_, i) => new Promise<Finds>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { recorder: [i + 1, threads, MATCHES] } });
    worker.once('message', done).once('error', fail);
  })));
  const found = new Map<Wanted, TableScene>();
  const all = parts.flat().sort((a, b) => b[1] - a[1]);
  for (const [n, , scene] of all) if (!found.has(wanted[n]!)) found.set(wanted[n]!, scene);
  log(`${found.size} of ${wanted.length} table scenes found`);
  return found;
}

function pageScenes(takes: Take[]): [string, PageScene][] {
  const all = takes.flatMap((take) => take.asked.map((a) => ({ ...a, room: take.room })));
  const pick = (test: (ask: any) => boolean): Omit<PageScene, 'act' | 'label'> => {
    const { room, table, waiting } = all.find((a) => test(a.waiting.asks[0]))!;
    return { kind: 'page', room, table, waiting };
  };
  const free = pick((a) => a.hit && a.stand && 'choices' in a.skill);
  const blocked = pick((a) => a.hit && !('choices' in a.skill));
  return [
    ['hover', { ...free, act: 'hover', label: 'The pointer goes over buttons' }],
    ['click', { ...free, act: 'click', label: 'You press a button' }],
    ['error', { ...blocked, act: 'blocked', label: 'You press a button that is not allowed' }],
    ['warn', { ...free, act: 'clock', label: 'Your last five seconds' }],
    ['join', { ...free, act: 'phrase', label: 'Somebody sends a phrase' }],
  ];
}

function gameScenes(take: Take): [string, GameScene][] {
  const table = after(take, take.events.findIndex((e) => e.t === 'turnStarted') + 1);
  const scene = (label: string, game: MinigameId, seed: number, elapsed: number, ms: number, more: Partial<GameScene> = {}): GameScene => ({
    kind: 'game', label, room: take.room, table: { ...table, minigame: { game, seed, playMs: PLAY_MS } as Table['minigame'] }, elapsed, ms, steered: true, ...more,
  });

  /** The cube a moment before `at` first happens. */
  const race = (label: string, game: RaceId, early: number, ms: number, at: (now: Runner, before: Runner) => boolean, steered = true): GameScene => {
    for (let seed = 1; ; seed++) {
      const course = courseOf({ game, seed, playMs: PLAY_MS });
      const pilot = pilotFor(course);
      const runs = [structuredClone(newRunner(course))];
      const run = newRunner(course);
      while (runs.length < 1200) {
        step(run, course, pilot(run));
        runs.push({ ...run });
      }
      const found = runs.findIndex((r, i) => i > early + 60 && at(r, runs[i - 1]!));
      if (found < 0 || run.crashes > 0) continue;
      const from = runs[found - early]!;
      return scene(label, game, seed, (from.tick / 60) * 1000, ms, { run: from, steered });
    }
  };
  const leaps = (now: Runner, before: Runner): boolean => now.vy > before.vy + 3;

  /** A good player on the board, and the beat before which `at` first happens. */
  const board = <Id extends ArenaId>(label: string, game: Id, ms: number, at: (arena: Arena<Id>, beat: number) => boolean, soonest = 14): GameScene => {
    for (let seed = 1; ; seed++) {
      const arena = new Arena<Id>({ game, seed, playMs: PLAY_MS } as never, [false, true, true, true]);
      const turns: Turn[] = [];
      for (let beat = 0; beat < arena.beats; beat++) {
        const dir = PLAYS[game].bot(7, YOU, Array.from({ length: beat + 1 }, (_, i) => arena.at(i)) as never);
        if (!dir || dir === turns.at(-1)?.dir) continue;
        turns.push({ beat, dir });
        arena.steer(YOU, turns);
      }
      for (let beat = soonest; beat < arena.beats - 24; beat++) {
        if (at(arena, beat)) return scene(label, game, seed, (beat / BEATS_PER_SECOND) * 1000 - 1600, ms, { turns });
      }
      if (seed > 300) throw new Error(`no scene for ${label}`);
    }
  };
  const crown = (from: (w: number | null) => boolean, to: (w: number | null) => boolean, stays = 1) => (arena: Arena<'cuopNgoi'>, beat: number): boolean => {
    const wearer = (n: number): number | null => (arena.at(n) as Court).wearer;
    return from(wearer(beat)) && to(wearer(beat + 1)) && wearer(beat) !== wearer(beat + 1) && wearer(beat + stays) === wearer(beat + 1);
  };
  const plots = (robbed: boolean) => (arena: Arena<'sotDat'>, beat: number): boolean =>
    [0, 1, 2].every((n) => {
      const [before, now] = [arena.at(beat + n) as Land, arena.at(beat + n + 1) as Land];
      return now.owners.some((o, tile) => o === YOU && before.owners[tile] !== YOU && (before.owners[tile] !== null) === robbed);
    });
  const [you, other] = [(w: number | null) => w === YOU, (w: number | null) => w !== null && w !== YOU];

  return [
    ['go', scene('3, 2, 1, go', 'chayNo', 3, -3000, 4300)],
    ['count', scene('3, 2, 1 before a minigame', 'chayNo', 3, -3000, 4300)],
    ['jump', race('TRỐN NỢ', 'chayNo', 60, 3200, leaps)],
    ['flap', race('LÁCH LUẬT', 'lachLuat', 40, 3200, leaps)],
    ['crash', race('TRỐN NỢ', 'chayNo', 60, 2800, leaps, false)],
    ['crash', race('LÁCH LUẬT', 'lachLuat', 40, 2800, leaps, false)],
    ['flag', race('TRỐN NỢ', 'chayNo', 90, 3000, (now, before) => now.flag > before.flag)],
    ['plot', board('CƯỚP ĐẤT', 'sotDat', 3600, plots(false))],
    ['rob', board('CƯỚP ĐẤT', 'sotDat', 3600, plots(true))],
    ['usurp', board('You take it from somebody', 'cuopNgoi', 3600, crown(other, you))],
    ['usurp', board('You take it from the floor', 'cuopNgoi', 3600, crown((w) => w === null, you), 1)],
    ['dethroned', board('CƯỚP NGÔI', 'cuopNgoi', 3600, crown(you, other))],
    ['snatch', board('CƯỚP NGÔI', 'cuopNgoi', 3600, crown(other, other))],
    ['tick', board('You wear the crown', 'cuopNgoi', 6000, crown(() => true, you, 22))],
    ['warn', scene('The last seconds of a minigame', 'sotDat', 2, PLAY_MS - 6200, 6000)],
  ];
}

export async function record(log: (line: string) => void = console.log): Promise<Scenes> {
  const found = await tableScenes(log);
  const takes = [1, 2, 3, 5].map(watch);
  const scenes: Scenes = {};
  const add = (sound: string, scene: Scene): void => void (scenes[sound] ??= []).push(scene);
  for (const [sound, scene] of pageScenes(takes)) add(sound, scene);
  for (const w of wanted) {
    const scene = found.get(w);
    if (scene) add(w.sound, scene);
    else log(`  no scene: ${w.sound}, ${w.label}`);
  }
  for (const [sound, scene] of gameScenes(takes[0]!)) add(sound, scene);
  return scenes;
}

const part = (workerData as { recorder?: [number, number, number] } | null)?.recorder;
if (!isMainThread && part) parentPort!.postMessage(search(...part));
