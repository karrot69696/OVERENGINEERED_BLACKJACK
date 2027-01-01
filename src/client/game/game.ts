/**
 * The client's copy of the game. Messages go in; the table on screen, the
 * prompts and the log come out.
 *
 * The server sends events in batches and may be many seconds ahead of what is
 * on screen. They wait in a queue and play one at a time, and a question only
 * appears once everything before it has been shown.
 */
import { applyEvent, findCard, isRace, type Face, type Minigame, type Seat, type SkillId, type Table, type TableAnswer, type TableCard, type TableAsk, type TableEvent } from '../../engine/index.ts';
import type { Turn } from '../../engine/minigames/grid.ts';
import type { Runner } from '../../engine/minigames/runner.ts';
import type { ChatLine, ClientMessage, RoomView, ServerMessage, Waiting } from '../../protocol/messages.ts';
import { BAR, beats, cueOf, durationOf, EFFECTS, leadOf, NETWORK_GRACE, playTime } from '../../protocol/pacing.ts';
import { rhythm } from '../audio/rhythm.ts';
import { sfx } from '../audio/sfx.ts';
import { hush, speak } from '../audio/voice.ts';
import { MEMORY } from './art/film.ts';
import { isCalm, settings } from '../settings.ts';
import { Store } from '../store.ts';
import { Controls, type Panel } from './controls.ts';
import { describe } from './log.ts';
import type { Contest } from './minigame/contest.ts';
import { CrownHunt } from './minigame/crownHunt.ts';
import { LandRush } from './minigame/landRush.ts';
import { Race } from './minigame/race.ts';
import { Scramble } from './minigame/scramble.ts';
import type { Stage, Stop } from './stage.ts';
import { isTrade, type Swaps, type Zone } from './trade.ts';

type Step = { event: TableEvent } | { waiting: Waiting; at: number } | { room: RoomView } | { line: ChatLine };

export interface Clock {
  seat: Seat;
  ends: number;
  ms: number;
  /** What they are being asked about. Everyone knows, also when it is only a disguise. */
  skill?: SkillId | null;
}

/** What React draws. A new object each time something changes. */
export interface Snapshot {
  room: RoomView | null;
  table: Table | null;
  panel: Panel | null;
  clock: Clock | null;
  waitingFor: Seat[];
  autoPass: boolean;
  /** Events are still playing out, and this is the one on screen. */
  busy: boolean;
  showing: TableEvent['t'] | null;
  /** Skills are left out, see `Game.plain`. */
  plain: boolean;
  /** Chí Mạng's glimpse of the deck: the cards still to come, next one first. null is one you know nothing about. */
  foresight: readonly (Face | null)[];
  /** Your hand, the way it would be with what you have swapped so far. */
  swapped: readonly TableCard[] | null;
  /** A minigame has taken over the screen. */
  contest: Contest | null;
  log: readonly { id: number; text: string; strong: boolean }[];
}

const EMPTY: Snapshot = { room: null, table: null, panel: null, clock: null, waitingFor: [], autoPass: false, busy: false, showing: null, plain: false, foresight: [], swapped: null, contest: null, log: [] };
const LOG_LENGTH = 80;
/** If the server stays silent this long after an answer, ask it where things stand. */
const ANSWER_TIMEOUT = 3000;
/** A device that is this far behind, in milliseconds, goes on from now instead of hurrying after the beat. */
const BEHIND = 200;
/** For how long this screen shows an event. Without a girl's film there is nothing to wait for but the cards that come after it. */
const shownFor = (e: TableEvent): number => {
  if (e.t === 'deckPeeked' && isCalm()) return playTime({ t: e.t, viewer: e.viewer, faces: null });
  if (e.t === 'timeTurned' && (isCalm() || MEMORY.texture === null)) return beats(1);
  return playTime(e);
};
/** What there still is to see of it for somebody who has seen enough of her film. */
const restOf = (e: TableEvent): number => (e.t === 'timeTurned' ? EFFECTS.turnBack.ticks : EFFECTS.vision.clear);

/** What the table will look like once a trade has gone through. */
interface Preview {
  swaps: Swaps;
  hand: readonly TableCard[];
  foresight: readonly (Face | null)[];
}

export class Game {
  readonly view = new Store<Snapshot>(EMPTY);
  readonly chat = new Store<readonly ChatLine[]>([]);
  /** The line that somebody is just saying. */
  readonly spoken = new Store<ChatLine | null>(null);
  /** Whoever you do not want to hear, by `ChatLine.who`. */
  readonly muted = new Store<ReadonlySet<number>>(new Set());
  /** Returns false when there is no line to send it on. */
  send: (message: ClientMessage) => boolean = () => false;
  /** Leaves skills out of the picture. The tutorial starts that way. */
  plain = false;

  readonly #stage: Stage;
  readonly #controls: Controls;
  #room: RoomView | null = null;
  #table: Table | null = null;
  #queue: Step[] = [];
  #running = false;
  #showing: TableEvent['t'] | null = null;
  #generation = 0;
  #clocks: Clock[] = [];
  #ask: TableAsk | null = null;
  /** The minigame everyone is in, and the question it is the answer to. */
  #contest: Contest | null = null;
  #contestAsk: number | null = null;
  /** The last news about who is being waited for. It may still be in the queue. */
  #latest: Waiting | null = null;
  #autoPass = false;
  #foresight: readonly (Face | null)[] = [];
  /** The cards you are being shown right now. They go away once you have seen enough. */
  #peek: readonly (Face | null)[] | null = null;
  #log: Snapshot['log'] = [];
  #nextId = 1;
  #watchdog = 0;
  /** Ends the wait for the event on screen, for somebody who has seen enough of it. */
  #enough: (() => void) | null = null;
  /** What you have swapped and sent off. It stays that way until the table says the same. */
  #sent: Preview | null = null;
  /** The question that was the answer to. */
  #sentFor: number | null = null;
  /** Rings when the time for swapping is up. */
  #bell = 0;

  constructor(stage: Stage) {
    this.#stage = stage;
    this.#controls = new Controls(
      () => (sfx.play('click'), this.#publish()),
      (ask, answer) => this.#submit(ask, answer),
    );
    settings.subscribe(() => (this.#stage.fx.shakeOn = settings.value.shake));
    this.#stage.fx.shakeOn = settings.value.shake;
  }

  // ----------------------------------------------------------------- input

  receive(message: ServerMessage): void {
    // Many times a second, and only the canvas cares.
    if (message.t === 'run') return void (this.#contest instanceof Race && this.#contest.heard(message.seat, message.run));
    if (message.t === 'turn') return this.#turned(message.seat, message.turn);
    clearTimeout(this.#watchdog);
    if ('waiting' in message) this.#latest = message.waiting;
    switch (message.t) {
      case 'room':
        // The bots leave as soon as the server has played the match to its end. On screen they are
        // still playing the last round, so news about the room waits until everything before it was shown.
        if (this.#running) this.#queue.push({ room: message.room });
        else this.#enter(message.room);
        break;
      case 'sync':
        for (const step of this.#queue) {
          if ('room' in step) this.#enter(step.room);
          else if ('line' in step) this.#hear(step.line);
        }
        this.#halt();
        this.#table = message.table;
        this.#foresight = message.foreseen ?? [];
        this.#stage.reset(message.table);
        this.#settle(message.waiting, performance.now());
        break;
      case 'events':
        this.#autoPass = message.waiting.autoPass;
        this.#queue.push(...message.events.map((event) => ({ event })), { waiting: message.waiting, at: performance.now() });
        void this.#run();
        break;
      case 'chat':
        if (message.history) this.chat.set(message.lines);
        else {
          for (const line of message.lines) {
            // An AI is as far ahead as the server. It must not cheer about a card that nobody here has seen yet.
            if (line.ai && this.#running) this.#queue.push({ line });
            else this.#hear(line);
          }
        }
        return;
    }
    this.#publish();
  }

  tapCard = (id: number): void => this.#controls.tapCard(id);
  tapSeat = (seat: Seat): boolean => this.#controls.tapSeat(seat);
  tapPeeked = (index: number): void => this.#controls.tapPeeked(index);
  tapSlot = (slot: number): void => this.#controls.tapSlot(slot);

  /** The button with this key, if there is one to press. */
  press(key: string): boolean {
    const button = this.view.value.panel?.buttons.find((b) => b.key.toLowerCase() === key.toLowerCase());
    if (!button || button.blocked !== undefined || (button.skill && this.plain)) return false;
    button.press();
    return true;
  }

  /** Tiên Tri's film, or Vùng Ký Ức's. Only this screen skips it. The question may come sooner for it, and its time only starts when it does for everybody. */
  get film(): Store<boolean> {
    return this.#stage.film;
  }

  skip = (): void => {
    if (this.#stage.skip()) this.#enough?.();
  };

  setAutoPass(on: boolean): void {
    this.#autoPass = on;
    this.send({ t: 'autoPass', on });
    this.#publish();
  }

  leave(): void {
    this.send({ t: 'leave' });
    this.clear();
  }

  /** Not to hear somebody any more, or to hear them again. */
  mute(who: number): void {
    const muted = new Set(this.muted.value);
    if (!muted.delete(who)) {
      muted.add(who);
      hush();
    }
    this.muted.set(muted);
  }

  #hear(line: ChatLine): void {
    if (this.chat.value.some((l) => l.id === line.id)) return;
    this.chat.set([...this.chat.value, line].slice(-LOG_LENGTH));
    if (this.muted.value.has(line.who)) return;
    this.spoken.set(line);
    if (line.who === this.#room?.who) return;
    sfx.play('join');
    speak(line);
  }

  /** Drops whatever was still going to be shown. */
  #halt(): void {
    this.#generation++;
    this.#running = false;
    this.#showing = null;
    this.#queue = [];
    this.#enough = this.#sent = null;
    clearTimeout(this.#bell);
  }

  clear(): void {
    clearTimeout(this.#watchdog);
    this.#halt();
    this.#room = this.#table = this.#ask = this.#peek = this.#contest = this.#contestAsk = this.#latest = null;
    this.#clocks = [];
    this.#log = [];
    this.chat.set([]);
    this.spoken.set(null);
    this.muted.set(new Set());
    hush();
    this.#controls.ask(null, null, this.name);
    this.#stage.reset(null);
    this.#publish();
  }

  #enter(room: RoomView): void {
    const people = (r: RoomView): number => r.seats.filter((s) => s.kind === 'human' || s.kind === 'ai').length;
    if (this.#room && people(room) > people(this.#room)) sfx.play('join');
    this.#room = room;
    this.#rollCall();
  }

  name = (seat: Seat): string => this.#room?.seats[seat]?.name ?? '';

  myCardsLanded = (): boolean => this.#stage.landed(this.#room?.you ?? -1);

  // -------------------------------------------------------------- playback

  async #run(): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    const mine = ++this.#generation;
    /** When the event before is over. Counted on from the last one and not from now, or every late timer would add up. */
    let due = performance.now();
    let first = true;
    const until = async (at: number): Promise<void> => {
      const wait = at - performance.now();
      if (wait >= 4) await new Promise((r) => setTimeout(r, wait));
    };
    /** Like that, but the event can be cut short. Returns when it was over. */
    const over = async (at: number, rest: number): Promise<number> => {
      const wait = at - performance.now();
      if (wait < 4) return at;
      const cut = await new Promise<boolean>((done) => {
        const timer = setTimeout(() => done(false), wait);
        this.#enough = () => (clearTimeout(timer), done(true));
      });
      this.#enough = null;
      if (!cut) return at;
      const now = Math.min(at, performance.now() + rest);
      await until(now);
      return now;
    };
    while (this.#queue.length > 0) {
      const speed = this.#speed();
      const step = this.#queue.shift()!;
      if (!('event' in step)) {
        if ('room' in step) this.#enter(step.room);
        else if ('line' in step) this.#hear(step.line);
        else this.#settle(step.waiting, step.at);
        this.#publish();
        continue;
      }
      this.#ask = null;
      this.#clocks = [];
      this.#stage.speed = Math.min(speed, 12);
      if (performance.now() - due > BEHIND) due = performance.now();
      const lasts = this.#lasts(step.event);
      const begins = lasts === 0 ? due : this.#onBeat(step.event, due, speed, first);
      const at = begins + leadOf(step.event) / speed;
      if (at - performance.now() >= 4) {
        this.#publish(); // or a question that has been answered could still be clicked
        await until(at);
        if (mine !== this.#generation) return;
      }
      first = false;
      this.#perform(step.event);
      due = await over(begins + lasts / speed, restOf(step.event) / speed);
      if (step.event.t === 'deckTraded') this.#sent = null;
      if (mine !== this.#generation) return; // a fresh table arrived meanwhile
      // Written down afterwards, so the log never gives away how a battle ends.
      const line = describe(step.event, this.name);
      if (line) this.#log = [...this.#log, { id: this.#nextId++, ...line }].slice(-LOG_LENGTH);
    }
    this.#stage.speed = 1;
    this.#running = false;
    this.#showing = null;
    this.#publish();
  }

  /** For how long this screen shows an event. What you have swapped is where it belongs already, and only the others still have to see it go there. */
  #lasts(event: TableEvent): number {
    const { t } = event;
    if (this.#sent?.swaps.other === null && (t === 'cardReturned' || t === 'fakeBroken' || t === 'cardDrawn') && event.seat === this.#sent.swaps.seat) return 0;
    return shownFor(event);
  }

  /**
   * When an event may begin that could begin at `due`: on the next half beat, and what starts it all on a whole one. The great moments
   * wait for a bar. Nothing waits when there is no music, or when this device has to catch up.
   */
  #onBeat(event: TableEvent, due: number, speed: number, first: boolean): number {
    const { pace } = settings.value;
    if (speed !== pace || playTime(event) === 0) return due;
    const cue = cueOf(event);
    if (cue !== null && pace === 1) return rhythm.next(due, BAR, cue);
    return rhythm.next(due, (first ? 1 : 0.5) / pace);
  }

  /**
   * Normal speed, unless what is queued would still be playing when the next
   * question opens. A phone that was asleep catches up instead of running late.
   */
  #speed(): number {
    let queued = 0;
    for (const step of this.#queue) {
      if ('event' in step) {
        queued += durationOf(step.event);
        continue;
      }
      if (!('waiting' in step) || step.waiting.clocks.length === 0) continue;
      const opens = Math.min(...step.waiting.clocks.map((c) => step.at + c.endsIn - c.ms - NETWORK_GRACE));
      const left = opens - performance.now();
      if (left < -NETWORK_GRACE) return Infinity;
      return Math.max(settings.value.pace, queued / Math.max(left + NETWORK_GRACE / 2, 1));
    }
    return settings.value.pace;
  }

  #perform(event: TableEvent): void {
    const table = this.#table;
    if (!table) return;
    const foresight = this.#recall(event, table);
    const next = this.#queue.find((step) => 'event' in step);
    this.#stage.brace(event, this.#stopper(event), next !== undefined && 'event' in next && next.event.t === 'seatCuffed');
    applyEvent(table, event);
    if (event.t === 'handsTraded') this.#sent = null; // now the cards are where they belong
    if (event.t === 'minigameStarted') this.#contest = this.#newContest(event);
    else if (event.t !== 'minigameEnded') this.#contest = null; // its results have been seen
    this.#showing = event.t === 'skillUsed' && event.mode === 'snapshot' ? null : event.t; // saving a hand is no show
    this.#foresight = foresight.slice(0, table.deckCount);
    this.#peek = event.t === 'deckPeeked' ? (event.faces ?? this.#backs()) : table.seer?.held ? this.#peek : null;
    this.#publish();
    this.#stage.play(event, this.name);
  }

  /**
   * Is Chí Mạng or Đoạt Mệnh about to stop this card, right from the deck or when the other one has let it go? The server says so
   * before anybody is asked again, and the table has to know while the card is still in the air.
   */
  #stopper(e: TableEvent): Stop | null {
    if (e.t !== 'cardDrawn' && e.t !== 'cardReleased') return null;
    const long = (event: TableEvent): number => (this.#lasts(event) === 0 ? 0 : durationOf(event));
    let due = long(e);
    for (const step of this.#queue) {
      if ('waiting' in step && step.waiting.clocks.length > 0) return null;
      if (!('event' in step)) continue;
      const { event } = step;
      if (event.t === 'cardParried' || event.t === 'cardTied') return event.cardId === e.cardId && (e.t === 'cardReleased' || !event.late) ? { ...event, due } : null;
      due += long(event);
    }
    return null;
  }

  /** Keeps the glimpse honest: draws use it up, a new card can go on top, and a rewind may have dug up any of them. */
  #recall(e: TableEvent, before: Table): readonly (Face | null)[] {
    const known = this.#foresight;
    if (e.t === 'deckPeeked') return e.faces ? [...e.faces, ...known.slice(e.faces.length)] : known;
    if (e.t === 'deckTraded') {
      // Whoever traded knows what lies there now. The others cannot tell which of these cards are new.
      const now = [...e.top, ...known.slice(e.top.length + e.sunk)];
      return now.some(Boolean) ? now : [];
    }
    if (e.t === 'cardDrawn' && e.reason === 'fate' && e.face) {
      // The one that lay closest to the top came out, wherever that was. One that they do not know could have been it.
      const { rank } = e.face;
      const at = known.findIndex((f) => f === null || f.rank === rank);
      return at < 0 ? known : known[at] ? known.toSpliced(at, 1) : [];
    }
    if (e.t === 'roundStarted' || (e.t === 'cardDrawn' && e.from === null)) return [];
    if (e.t === 'cardDrawn' && e.from === 'top') return known.slice(1);
    if (e.t === 'cardReturned' && e.to === 'top') {
      const face = findCard(before, e.cardId)?.card.face ?? null;
      return face || known.length > 0 ? [face, ...known] : known;
    }
    return known;
  }

  /** Everything before this question has been shown, so now it can be asked. */
  #settle(waiting: Waiting, at: number): void {
    this.#autoPass = waiting.autoPass;
    if (!waiting.asks.some((a) => a.id === this.#sentFor)) this.#sent = null; // answered, or the answer came too late
    const ask = waiting.asks[0] ?? null;
    this.#contestAsk = ask?.kind === 'game' ? ask.id : null;
    this.#ask = ask?.kind === 'game' ? null : ask;
    this.#settleContest(waiting, at);
    if (this.#ask?.kind === 'look') this.#foresight = this.#peek = this.#ask.faces; // after a reload the question is all there is
    else if (this.#ask?.kind === 'pick' && this.#ask.faces) this.#peek = this.#ask.faces;
    else this.#peek = this.#backs() && (this.#peek ?? this.#backs()); // somebody else is choosing from them
    this.#clocks = waiting.clocks.map((c) => ({ seat: c.seat, ends: at + c.endsIn - NETWORK_GRACE, ms: c.ms, skill: c.skill }));
    clearTimeout(this.#bell);
    const mine = this.#clocks.find((c) => c.seat === ask?.seat);
    if (mine && this.#ask?.kind === 'pick' && isTrade(this.#ask.choices)) {
      const { id } = this.#ask;
      this.#bell = window.setTimeout(() => this.#controls.timeUp(id), mine.ends - performance.now());
    }
  }

  /** What Tiên Tri's girl has laid on the table, for somebody who may not see it. */
  #backs(): readonly null[] | null {
    const held = this.#table?.seer?.held ?? 0;
    return held > 0 ? Array.from({ length: held }, () => null) : null;
  }

  #newContest(game: Minigame): Contest {
    const { seats, you } = this.#room ?? { seats: [], you: null };
    const tell = (news: { run: Runner } | { turn: Turn }): boolean => {
      const ask = this.#contestAsk;
      return ask !== null && this.send('run' in news ? { t: 'run', ask, ...news } : { t: 'turn', ask, ...news });
    };
    if (!isRace(game)) {
      const bots = seats.map((s) => s.kind !== 'human'); // an AI cannot steer, so it plays the way a bot does
      const turned = (turn: Turn): boolean => tell({ turn });
      return game.game === 'sotDat' ? new LandRush(game, bots, you, turned) : new CrownHunt(game, bots, you, turned);
    }
    const drivers = seats.map((s, seat) => (seat === you ? 'you' : s.kind !== 'human' ? 'bot' : s.online ? 'other' : 'away'));
    return new Race(game, drivers, (run) => tell({ run }));
  }

  /** The minigame that is on, or the one that this page came too late for. The server knows when it ends. */
  #settleContest({ clocks }: Waiting, at: number): void {
    const game = this.#table?.minigame;
    if (!game) {
      this.#contest = null;
      return;
    }
    const clock = clocks.find((c) => c.kind === 'game');
    const ends = clock && at + clock.endsIn - NETWORK_GRACE;
    if (!this.#contest || (ends !== undefined && !this.#contest.is(game, ends))) this.#contest = this.#newContest(game);
    if (ends !== undefined) this.#contest.start(ends, this.#table!.seats.map((_, seat) => clocks.find((c) => c.seat === seat)), performance.now());
    this.#rollCall();
  }

  /** On a board nobody can tell from somebody's silence whether they are gone. */
  #rollCall(): void {
    if (this.#contest instanceof Scramble) this.#contest.lost = this.#room?.seats.map((s) => !s.online) ?? [];
  }

  /** A turn is said only once, so it also has to reach a board that this page has yet to open. */
  #turned(seat: Seat, turn: Turn): void {
    const clock = this.#latest?.clocks.find((c) => c.kind === 'game' && c.seat === seat);
    if (clock) (clock.turns ??= []).push(turn);
    if (!this.#running && this.#contest instanceof Scramble) this.#contest.heard(seat, turn);
  }

  // ---------------------------------------------------------------- output

  #submit(ask: TableAsk, answer: TableAnswer): void {
    clearTimeout(this.#bell);
    const { traded } = this.#controls;
    if (traded && answer.do === 'pick') [this.#sent, this.#sentFor] = [this.#preview(traded), ask.id];
    if (!traded || traded.other !== null || answer.do !== 'pick') this.#peek = null;
    this.#ask = null;
    this.#clocks = this.#clocks.filter((c) => c.seat !== ask.seat);
    this.send({ t: 'answer', ask: ask.id, answer });
    clearTimeout(this.#watchdog);
    this.#watchdog = window.setTimeout(() => this.send({ t: 'sync' }), ANSWER_TIMEOUT);
    sfx.play('click');
    this.#publish();
  }

  /** The hand and the top of the deck, the way they would be after these swaps. */
  #preview(swaps: Swaps): Preview {
    const { seat } = swaps;
    const { seats } = this.#table!;
    const cards = [seat, ...(swaps.other === null ? [] : [swaps.other])].flatMap((seat) => seats[seat]!.hand);
    const lying = (zone: Zone): TableCard[] => swaps.slots.flatMap(({ zone: z, holds }): TableCard[] => {
      if (z !== zone || !holds) return [];
      return 'card' in holds ? cards.filter((c) => c.id === holds.card) : [{ id: -1 - holds.index, face: this.#peek?.[holds.index] ?? null, bonus: 0, faceUp: false }];
    });
    const held = this.#peek?.length ?? 0;
    return {
      swaps,
      hand: [...lying('hand'), ...seats[seat]!.hand.filter((c) => c.zero)], // what is erased stays out of it
      // A false one leaves a gap.
      foresight: swaps.other === null ? [...lying('top').filter((c) => !c.fake).map((c) => c.face), ...this.#foresight.slice(held)] : this.#foresight,
    };
  }

  #publish(): void {
    const room = this.#room;
    const table = this.#table;
    const you = room?.you ?? null;
    this.#controls.ask(this.#ask, table, this.name);
    const { spec, cards, seats } = this.#controls;
    const visible = room?.playing ? table : null;
    const { swaps } = this.#controls;
    const preview = visible && (swaps ? this.#preview(swaps) : this.#sent);
    this.#stage.show({
      table: visible,
      you,
      seats: room?.seats ?? [],
      plain: this.plain,
      goal: room?.winPoints ?? 0,
      cards: new Set(spec?.kind === 'swap' ? [...spec.mine, ...spec.theirs] : spec && 'cards' in spec ? spec.cards : []),
      targets: new Set(spec?.kind === 'seats' || spec?.kind === 'target' ? spec.seats : []),
      chosenCards: cards,
      chosenSeats: seats,
      about: this.#controls.about,
      peek: this.#peek,
      swaps: preview?.swaps ?? null,
      clocks: this.#clocks,
      tempted: this.#controls.trying === 'latKeo' ? you : null, // nobody else sees that you are choosing
      sees: this.#controls.sees,
      contest: this.#contest,
    });
    this.view.set({
      room,
      table: visible && { ...visible },
      panel: this.#controls.panel,
      clock: this.#clocks.find((c) => c.seat === you) ?? null,
      waitingFor: this.#clocks.map((c) => c.seat).filter((s) => s !== you),
      autoPass: this.#autoPass,
      busy: this.#running,
      showing: this.#showing,
      plain: this.plain,
      foresight: preview?.foresight ?? this.#foresight,
      swapped: preview?.swaps.seat === you ? preview.hand : null,
      contest: this.#contest,
      log: this.#log,
    });
  }
}
