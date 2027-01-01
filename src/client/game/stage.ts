/**
 * The canvas. It holds no rules: `show` lays the table out from the current
 * state and springs carry everything there, and `play` adds the drama for one
 * event on top.
 */
import { Application, Container, Sprite, Texture } from 'pixi.js';
import {
  battleValue, bonusHand, BUST_OVER, DEFAULT_RULES, flawOf, HALF_LIMIT, handValue, leastOf, type Disguise, type EventOf, type Face, type Played, type Seat, type Secret, type SkillId, type Table, type TableCard, type TableEvent, type Tag,
} from '../../engine/index.ts';
import type { SeatView as SeatInfo } from '../../protocol/messages.ts';
import { countPace } from '../audio/melody.ts';
import { rhythm } from '../audio/rhythm.ts';
import { sfx, type Manner, type SoundId } from '../audio/sfx.ts';
import { vi } from '../i18n/vi.ts';
import { BAR, BEAT, CROWNED, EFFECTS, isJackpot, JACKPOT, LATE, playTime, UNMASKED } from '../../protocol/pacing.ts';
import { isCalm } from '../settings.ts';
import { Store } from '../store.ts';
import { cutIn } from './art/cutins.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { C, hex } from './art/palette.ts';
import { sunburst } from './art/light.ts';
import { PORTRAIT, portraitTexture } from './art/portraits.ts';
import { berth, contract, link, talisman, wand } from './art/props.ts';
import { CARD, RANK_TEXT } from './art/cards.ts';
import { ANTU, CHEMIST, CIRCLES, CLOCK, EXPLOSION, GRAPPLER, GUN, KEEPER, MAID, OFFICER, reach, SEER, STRIKE, Walker, type Cast, type Way } from './art/figure.ts';
import { EYE, MEMORY, ZODIAC } from './art/film.ts';
import { Background } from './background.ts';
import { BLAST, Chemist } from './chemist.ts';
import { CardView, type Spot } from './cardView.ts';
import { Fx, type Point } from './fx.ts';
import {
  arena, battleSpots, battleTitle, blastSpot, courtSpots, cuffSpot, deckSpot, lookSpot, mySpots, pickScale, placeOf, poolSpots, rowSpots, seatSpot, seerSpot, showSpots, theirSpots, throneSpot, throwSpot, visionSpots, volleyCards, waitSpot, type Bounds, type Place,
} from './layout.ts';
import type { Person } from './minigame/cube.ts';
import type { Contest } from './minigame/contest.ts';
import { Show } from './minigame/show.ts';
import { GRAB, Grappler, type Lie } from './grappler.ts';
import { Gunslinger, lastShotBeats, singleBeats, volleyBeats, type Beats } from './gunslinger.ts';
import { CALM, comboBeats, Maid } from './maid.ts';
import { ARREST, CUFFS, Police } from './police.ts';
import { Reaper, reaperBeats, type Stand } from './reaper.ts';
import { FRAME, RAISED, SeatView } from './seatView.ts';
import { Keeper, racing, TURN } from './keeper.ts';
import { FOLD, Seer, VISION, type Cue } from './seer.ts';
import { clamp } from './spring.ts';
import { PixelText, popIn, type TextLook } from './text.ts';
import type { Swaps, Zone } from './trade.ts';
import { TurnTag } from './turnTag.ts';

/** One beat of the music, in seconds. */
const B = BEAT / 1000;
/** The first whole beat from then on, counted from the beginning of an event. */
const onBeat = (seconds: number): number => Math.ceil(seconds / B - 0.05) * B;

export interface StageView {
  table: Table | null;
  you: Seat | null;
  seats: readonly SeatInfo[];
  /** Without any skills on show. */
  plain: boolean;
  goal: number;
  /** What can be chosen right now, and what already is. */
  cards: ReadonlySet<number>;
  targets: ReadonlySet<Seat>;
  chosenCards: readonly number[];
  chosenSeats: readonly Seat[];
  /** The card the question is about. */
  about: number | null;
  /** The top of the deck, while you are being shown it. Blank for somebody who only pretends to look. */
  peek: readonly (Face | null)[] | null;
  /** Tiên Tri and Chiếm Hữu: where the cards lie that you can swap. null when there are none. */
  swaps: Swaps | null;
  clocks: readonly { seat: Seat; ends: number; ms: number }[];
  /** You, while you choose a card for Đoạt Mệnh to steal. */
  tempted: Seat | null;
  /** Xoá Sổ: you may look at every card there is right now, so they all lie open for you. */
  sees: boolean;
  /** The minigame that hides the table, until its results have been shown. */
  contest: Contest | null;
}

export interface StageHooks {
  onCard(id: number): void;
  onSeat(seat: Seat): void;
  /** One of the cards held up from the deck, by its number. */
  onPeeked(index: number): void;
  /** An empty place in one of the two rows, by its number among all the places there are. */
  onSlot(slot: number): void;
}

const NOTHING: StageView = {
  table: null, you: null, seats: [], plain: false, goal: 0, cards: new Set(), targets: new Set(), chosenCards: [], chosenSeats: [], about: null, peek: null, swaps: null, clocks: [], tempted: null, sees: false, contest: null,
};
/** Biến Hình's colours. */
const STARS = [C.gold, C.pink, C.cream, C.violet] as const;
const WARM: [number, number, number] = [1, 0.85, 0.35];
const COOL: [number, number, number] = [0.35, 0.8, 1];
/** Events that belong to a battle, or to cards held up for everyone, without ending it. */
const DURING_BATTLE = new Set<TableEvent['t']>(['cardsRevealed', 'battleResolved', 'duelResolved', 'pointsGained', 'pointsLost', 'pointsMoved']);
const DURING_SHOW = new Set<TableEvent['t']>(['cardsRevealed', 'contractSigned', 'pointsLent', 'thinking']);
/** What a card counts for, for somebody who can see its face. */
const played = (c: TableCard): Played => ({ ...c, face: c.face! });
/** Giao Kèo's hearts. */
const HEARTS = ['#ff7fb6', C.white, '#ffd9ea', '#f0468e'] as const;
/** In a minigame everyone is a cube in the colour of their place at the table. */
const TEAM: Record<Place, Omit<Person, 'name' | 'portrait'>> = {
  me: { colour: C.gold, shade: C.amber, suit: 'D' },
  right: { colour: C.sky, shade: C.navy, suit: 'S' },
  top: { colour: C.pink, shade: C.wine, suit: 'H' },
  left: { colour: C.jade, shade: C.pine, suit: 'C' },
};
/** Browsers draw nothing while their page is in the background. After this many milliseconds, what was missed is not worth showing. */
const AWAY = 1000;

/** A hero who gets the whole table's attention: a new host, or somebody found out. */
interface Entrance {
  seat: Seat;
  /** In the middle of the table, or in their seat. */
  forward: boolean;
  /** A new host gets the crown halfway. */
  crowned: boolean;
  /** The false skill, until it comes off. */
  mask: Disguise | null;
}

/** Something big in the middle of the table: who stands in the light while it goes on, and what ends it. */
interface Scene {
  lit: readonly Seat[];
  readonly end: () => void;
  /** It goes on in the middle of the table, and all around it. */
  across?: true;
}

/** Chí Mạng or Đoạt Mệnh is about to stop a card in the middle of the table, in so many milliseconds. */
export type Stop = EventOf<'cardParried' | 'cardTied'> & { due: number };

/** A card that changes hands. */
interface Passed {
  cardId: number;
  from: Seat;
  to: Seat;
}
/** The theme of Tiên Tri's girl begins this much earlier than the burst that it leads to, in milliseconds. And when her second film has its own great moment. */
const THEME = 800;
const STARS_HIT = 827;
/** Catching up at more than this speed, her film would be a flicker. And this many seconds nobody can skip, or the tap that called her would. */
const HASTE = 2.5;
const SKIPS = 0.4;
const SEEN_ENOUGH = ['seerEye', 'seerTheme', 'seerGather', 'seerBeams', 'seerZodiac', 'seerLight', 'seerShimmer', 'memorySpark', 'memoryFlash', 'memoryFilm'] as const;
/** How high above the table a card flies from hand to hand. */
const ABOVE = 6;

interface Act {
  age: number;
  group: string | undefined;
  update(age: number): boolean;
  end(): void;
}

export class Stage {
  bounds: Bounds = { w: 640, h: 360, left: 0, right: 0 };
  /** Screen pixels per art pixel. */
  scale = 1;
  /** Runs effects faster when the table has to catch up. */
  speed = 1;
  readonly fx = new Fx();

  readonly #app: Application;
  readonly #hooks: StageHooks;
  readonly #world = new Container();
  /** Everything but minigames and effects. */
  readonly #tableTop = new Container();
  readonly #background = new Background();
  readonly #seatLayer = new Container();
  readonly #cardLayer = new Container({ sortableChildren: true });
  readonly #totalLayer = new Container();
  readonly #veil = new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), alpha: 0 });
  readonly #focusLayer = new Container({ sortableChildren: true });
  readonly #signs = new Container();
  /** In front of everything there is. */
  readonly #curtain = new Container({ eventMode: 'none' });
  readonly #cards = new Map<number, CardView>();
  readonly #leaving = new Set<CardView>();
  readonly #seats: SeatView[] = [];
  readonly #totals: PixelText[] = [];
  readonly #deck: CardView[] = [];
  readonly #deckCount = new PixelText('', { colour: C.cream });
  readonly #turnTag = new TurnTag();
  readonly #points: number[] = [];
  #view = NOTHING;
  #time = 0;
  #later: { at: number; run: () => void }[] = [];
  #acts: Act[] = [];
  #battle: { host: Seat; foe: Seat; secret?: true } | null = null;
  /** Cards held up in the middle for everyone to see. */
  #showing: number[] = [];
  /** The cards everyone put in the middle, and whether it is you who gets to choose one. */
  #pooled: ReadonlySet<number> = new Set();
  #choosing = false;
  /** New cards from the middle, still being shuffled. */
  #shuffling: ReadonlySet<number> = new Set();
  /** The last card that went on top of the deck rather than back into it. */
  #onTop: number | null = null;
  #scores: Partial<Record<Seat, PixelText>> = {};
  #ornaments: CardView[] = [];
  #thinking: { seat: Seat; from: number; until: number } | null = null;
  /** From the moment they get up until they are back in their seat. */
  #entrance: Entrance | null = null;
  #peeked: CardView[] = [];
  /** Cards that an effect is about to move: they stay where they were in a hand until then, or out of sight if they had no place yet. */
  #held = new Map<number, { seat: Seat; index: number; open: boolean } | null>();
  /** Án Tử on her way, or Chí Mạng's maid at work. */
  #scene: Scene | null = null;
  /** Whoever escaped her is choosing one of the cards she cut off. */
  #claiming = false;
  /** While a blade hits, everything stands still for this many seconds. */
  #still = 0;
  /** Án Tử, waiting beside her player for the host's first battle. */
  #omen: Walker | null = null;
  #omenSince = 0;
  /** Chí Mạng's maid, from the moment she sets out for a card until she is gone. */
  #maid: Maid | null = null;
  /** The card she is taking apart, the way it looked before. It says nothing about whoever gets it until it is with them. */
  #handled: { card: TableCard; own: boolean } | null = null;
  /** Quyết Đấu's gunslinger, from the moment she comes until the battle is over. */
  #gun: Gunslinger | null = null;
  /** The cards that hang in the middle while she shoots at them. */
  #hanging = new Set<number>();
  /** Those she has blown away. They stay in the hand until the table hears that they went back. */
  #blown = new Set<number>();
  /** Đoạt Mệnh's girl, from the moment her player thinks about a card until it is with them. */
  #grappler: Grappler | null = null;
  /** The skill is paid for, and she has yet to do something for it. */
  #hired = false;
  /** Cards that fly the way somebody says and not on their springs: the one on her string, the one that is given for it, and what the chemist hits. */
  readonly #flying = new Map<number, 'pulled' | 'given' | 'blasted'>();
  /** One of the two girls has let go of this card, and the other one is on her way to it. */
  #adrift: { cardId: number; spot: Spot } | null = null;
  /** Giả Kim Thuật's chemist, from the first time she is used in a turn until it is over. */
  #chemist: Chemist | null = null;
  /** She has made room for others, and comes back when they are done. */
  #aside = false;
  /** Tiên Tri's girl, from the moment she is used until the turn is over, and whether she has made room for others. */
  #seer: Seer | null = null;
  #offstage = false;
  /** The skill that is being used may still be cancelled. Its girl waits until it is clear who needs the room. */
  #doubted = false;
  /** Vùng Ký Ức's girl, from the first time she is used until the turn is over. She stands in the same place, so there is never more than one of them. */
  #keeper: Keeper | null = null;
  /** The film of one of them hides the table. Nothing that belongs to it may lie on top. */
  readonly film = new Store(false);
  /** The card she is shooting at. It lies in the light alone, and does not count as a card of the deck before it has landed there. */
  #target: { cardId: number; returns: boolean } | null = null;
  /** Giao Kèo: a contract on its way to whoever holds it now, or to a card, which looks the way it did before until then. */
  #signing: Seat | null = null;
  #sticking: TableCard | null = null;
  /** Tố Giác's girl, from the moment she comes for a portrait until she is gone, and whether its seat is empty. */
  #police: Police | null = null;
  #emptied = false;
  /** The whole picture jumps at you when a blow lands. */
  #punch = 0;
  readonly #minigame = new Show(this.fx);

  private constructor(app: Application, hooks: StageHooks) {
    this.#app = app;
    this.#hooks = hooks;
    this.#tableTop.addChild(
      this.#background.sprite, this.#seatLayer, this.#cardLayer, this.#totalLayer, this.#turnTag.root, this.#veil, this.#focusLayer, this.#signs,
    );
    this.#world.addChild(this.#tableTop, this.#minigame.root, this.fx.root, this.#curtain);
    this.#signs.eventMode = 'none';
    app.stage.addChild(this.#world);
    app.ticker.add(({ deltaMS, elapsedMS }) => {
      try {
        if (elapsedMS > AWAY) this.#wake();
        this.#frame(Math.min(0.05, deltaMS / 1000));
      } catch (error) {
        reportError(error); // uncaught, it would stop PixiJS from ever drawing another frame
      }
    });
  }

  static async create(host: HTMLElement, hooks: StageHooks): Promise<Stage> {
    const app = new Application();
    await app.init({ preference: 'webgl', width: 640, height: 360, backgroundColor: C.ink, antialias: false, powerPreference: 'high-performance' });
    app.canvas.setAttribute('aria-hidden', 'true');
    host.append(app.canvas);
    return new Stage(app, hooks);
  }

  /** `insets` are the notch margins in CSS pixels. */
  resize(cssW: number, cssH: number, ratio: number, insets: { left: number; right: number }): void {
    const [w, h] = [Math.round(cssW * ratio), Math.round(cssH * ratio)];
    this.#app.renderer.resize(w, h);
    this.#app.canvas.style.width = `${cssW}px`;
    this.#app.canvas.style.height = `${cssH}px`;
    this.scale = pickScale(w, h);
    const unit = this.scale / ratio;
    this.bounds = { w: w / this.scale, h: h / this.scale, left: insets.left / unit, right: insets.right / unit };
    this.#background.resize(this.bounds.w, this.bounds.h);
    this.#veil.setSize(this.bounds.w + 40, this.bounds.h + 40);
    this.#veil.position.set(-20, -20);
    this.#minigame.resize(this.bounds, 1 / this.scale);
    this.#placeDeck();
    const row = this.#peekSpots(this.#peeked.length);
    this.#peeked.forEach((card, i) => card.go(row[i]!));
    this.#arrange();
    this.#arrangeOrnaments();
  }

  // ----------------------------------------------------------------- state

  show(view: StageView): void {
    this.#view = view;
    if (!view.swaps) this.#fated = null;
    if (!view.table) this.#later = []; // it was all about cards that are gone now
    if (view.table?.seats.some((s) => s.skill === 'chemDau')) void ANTU.load(); // so that she is there when she is called
    const seats = view.table?.seats ?? [];
    this.#prepare(MAID, seats.some((s) => s.skill === 'beLai'));
    this.#prepare(GRAPPLER, seats.some((s) => (s.disguise?.skill ?? s.skill) === 'latKeo'));
    for (const cast of [CHEMIST, CIRCLES, EXPLOSION]) this.#prepare(cast, seats.some((_, seat) => this.#skillOf(seat) === 'traHang'));
    // Only its owner has heard of a Quyết Đấu that is still in disguise, so nobody else's browser fetches her before the mask is off.
    this.#prepare(GUN, seats.some((s) => s.skill === 'liDon'));
    for (const cast of [OFFICER, STRIKE]) this.#prepare(cast, seats.some((s) => s.skill === 'batBai'));
    this.#prepare(SEER, seats.some((s) => s.skill === 'tienTri'));
    const keeps = seats.some((s) => s.skill === 'quayXe');
    for (const cast of [KEEPER, CLOCK]) this.#prepare(cast, keeps);
    if (!isCalm() && keeps) void MEMORY.load();
    if (!isCalm() && seats.some((s) => s.skill === 'tienTri')) for (const film of [EYE, ZODIAC]) void film.load();
    for (const { skill } of view.table?.seats ?? []) if (skill) void cutIn(skill); // the same for the girls of the stripe
    this.#court(view.swaps?.other ?? null);
    this.#arrange();
    if (view.peek && this.#peeked.length === 0 && !this.#seer?.covers) {
      this.#holdUp(view.peek);
      this.#arrange();
    }
    if (!view.peek && this.#peeked.length > 0) this.#putBack();
    if (!view.swaps && this.#settled.length > 0) this.#toDeck(this.#settled.splice(0)); // the answer came too late, and nothing has changed places
    if (!view.peek && this.#seer?.holds) this.#closeCircle();
    if (view.contest === this.#minigame.contest) return;
    if (view.contest) this.#minigame.open(view.contest, view.seats.map((s, seat) => ({ name: s.name, portrait: this.#face(seat), ...TEAM[this.#place(seat)] })), view.you);
    else this.#minigame.close();
  }

  /**
   * Call before the event is applied to the table. Some of them must not show until their effect has got that far.
   * `stop` is what is about to stop the card that is being drawn, or let go. `doubted`: somebody may cancel the skill that is being used.
   */
  brace(e: TableEvent, stop: Stop | null = null, doubted = false): void {
    this.#endScene();
    this.#signing = this.#sticking = null;
    this.#doubted = doubted;
    const { table, you } = this.#view;
    if (!table) return;
    if (e.t === 'cardDrawn' && stop?.t === 'cardParried') this.#callMaid(e.cardId, stop.seat);
    if (e.t === 'cardDrawn' && stop?.t === 'cardTied') this.#callToCatch(stop, e.seat, stop.due / 1000);
    if (e.t === 'cardReleased') {
      const spot = this.#midair(e.cardId);
      this.#adrift = stop && spot && { cardId: e.cardId, spot: { ...spot } };
      this.#maid?.letGo();
      this.#grappler?.letGo();
      this.#flying.delete(e.cardId);
    }
    const holder = (e.t === 'cardParried' || e.t === 'cardTied') && e.late ? table.seats.findIndex((s) => s.hand.some((c) => c.id === e.cardId)) : -1;
    if (e.t === 'cardParried' && holder >= 0) {
      this.#callMaid(e.cardId, e.seat, 'late');
      this.#adrift = null;
    }
    if (e.t === 'cardTied' && holder >= 0) {
      if (!this.#adrift) this.#keep(holder, e.cardId);
      this.#callToCatch(e, holder, null);
    }
    if (e.t === 'cardMoved' && !e.stolen && this.#maid?.card === e.cardId) {
      const card = table.seats[e.from]!.hand.find((c) => c.id === e.cardId)!;
      this.#handled = { card: { ...card }, own: e.from === you };
      this.#maid.attack(this.#place(e.to) === 'right' ? 1 : -1);
    }
    if (e.t === 'skillUsed' && e.skill === 'traHang' && this.#chemist?.seat !== e.seat) {
      if (doubted) this.#aside = true; // somebody else needs the room first
      else this.#callChemist(e.seat, 3 * B); // the stripe is about to close
    }
    if (e.t === 'skillUsed' && e.skill === 'tienTri' && this.#seer?.seat !== e.seat) {
      if (doubted) this.#offstage = true;
      else this.#callSeer(e.seat, 3 * B);
    }
    if (e.t === 'skillUsed' && e.skill === 'quayXe' && e.mode === 'rewind' && this.#keeper?.seat !== e.seat) {
      if (doubted) this.#offstage = true;
      else this.#callKeeper(e.seat, 3 * B);
    }
    if (e.t === 'deckPeeked' && e.laid !== undefined) this.#foresee(e.viewer);
    if (e.t === 'timeTurned') this.#turnBack(e.seat, table.seats[e.seat]!.hand.filter((c) => !c.zero));
    if (e.t === 'contractSigned' && !isCalm()) this.#signing = e.seat;
    if (e.t === 'contractStuck' && !isCalm()) this.#sticking = { ...table.seats[e.seat]!.hand.find((c) => c.id === e.cardId)! };
    if (e.t === 'seatCuffed') this.#callPolice(e.seat, false);
    if (e.t === 'seatFreed') this.#police?.free();
    if (e.t === 'skillCancelled') this.#police?.arrest();
    if ((e.t === 'cardReturned' && e.reason === 'blast') || (e.t === 'fakeBroken' && e.blast)) {
      this.#keep(e.seat, e.cardId);
      this.#target = { cardId: e.cardId, returns: e.t === 'cardReturned' };
    }
    if (e.t === 'gunDrawn') this.#callGun(e.seat, 'comes');
    if (e.t === 'handShot') this.#callGun(e.seat, 'volley');
    if (e.t === 'skillUsed' && e.skill === 'latKeo') {
      this.#hired = true;
      if (this.#grappler?.leaves !== false) this.#callGrappler(e.seat);
    } else if (e.t !== 'skillUsed' && e.t !== 'possessed' && e.t !== 'thinking') this.#hired = false; // cancelled, or about to be done
    if (e.t === 'cardMoved' && e.stolen) this.#keep(e.from, e.cardId);
    if (e.t === 'handsTraded') this.#rename(e, table);
    if (e.t === 'cardTransformed') this.#keep(e.seat, e.cardId);
    if (e.t === 'cardsSwapped') {
      this.#keep(e.a.seat, e.a.cardId);
      this.#held.set(e.b.cardId, null); // on her string, where it has been
    }
    if (e.t === 'fakeAdded') this.#held.set(e.cardId, null);
    if (e.t === 'fakeBroken') this.#broken = e.cardId;
    if (e.t === 'severedBuried') this.#broken = e.cards.find((c) => c.fake)?.cardId ?? null;
    if (e.t !== 'scytheSwung') return;
    for (const { seat, cardId } of e.cuts) this.#keep(seat, cardId);
  }

  /**
   * Chiếm Hữu: the cards on screen belong to new ids now. Whoever has swapped them knows which is which. For everybody else the two hands just trade
   * places, as far as they go, because nobody may see which cards have moved.
   */
  #rename({ by, with: crush, cards }: EventOf<'handsTraded'>, table: Table): void {
    const views = new Map(table.seats.flatMap(({ hand }) => hand.map((c) => [c.id, this.#cards.get(c.id)] as const)));
    const fresh = cards.filter((c) => c.was !== c.cardId);
    const kept = new Set(cards.map((c) => c.cardId));
    const free = (seat: Seat): number[] => table.seats[seat]!.hand.map((c) => c.id).filter((id) => !kept.has(id));
    const old = { [by]: free(by), [crush]: free(crush) };
    const was = new Map<number, number | undefined>();
    for (const c of fresh) was.set(c.cardId, c.was ?? old[c.seat === by ? crush : by]!.shift());
    for (const c of fresh) if (c.was === null && was.get(c.cardId) === undefined) was.set(c.cardId, old[c.seat]!.shift());
    for (const id of was.values()) if (id !== undefined) this.#cards.delete(id);
    for (const [id, from] of was) {
      const view = from === undefined ? undefined : views.get(from);
      if (!view) continue;
      view.id = id;
      view.face = null; // it is another card for all that somebody else can tell
      this.#cards.set(id, view);
    }
  }

  /** This card stays where it is until an effect moves it. */
  #keep(seat: Seat, cardId: number): void {
    const { hand } = this.#view.table!.seats[seat]!;
    const index = hand.findIndex((c) => c.id === cardId);
    this.#held.set(cardId, { seat, index, open: hand[index]!.faceUp });
  }

  /** Where a card hangs that has been stopped on its way to somebody. null if it has not. */
  #midair(cardId: number): Spot | null {
    if (this.#adrift?.cardId === cardId) return this.#adrift.spot;
    return this.#maid?.card === cardId ? this.#maid.spot : this.#grappler?.card === cardId ? this.#grappler.spot : null;
  }

  /** It is not in the hand it belongs to yet, or not any more. */
  #away(cardId: number): boolean {
    return this.#midair(cardId) !== null || this.#flying.has(cardId) || this.#hanging.has(cardId) || this.#blown.has(cardId);
  }

  /** Has every card of this hand arrived? */
  landed(seat: Seat): boolean {
    if (this.#held.size > 0 || this.#sticking) return false; // what the hand has become is still a secret
    if (this.#view.table?.seats[seat]?.hand.some((c) => this.#away(c.id))) return false;
    if (this.#view.swaps?.seat === seat && ![...this.#peeked, ...this.#settled].every((card) => card.landed)) return false;
    return this.#view.table?.seats[seat]?.hand.every((c) => this.#cards.get(c.id)?.landed) ?? true;
  }

  /** Forget anything in progress. Used when the whole table arrives at once. */
  reset(table: Table | null): void {
    this.#later = [];
    this.#endScene();
    this.#dropMaid();
    this.#dropGun();
    this.#dropGrappler();
    this.#dropChemist();
    this.#dropSeer();
    this.#dropKeeper();
    this.#dropPolice();
    this.#hired = false;
    this.#adrift = null;
    this.#signing = this.#sticking = null;
    this.#blown.clear();
    for (const act of this.#acts.splice(0)) act.end();
    this.#endBattle();
    this.#endShow();
    this.#endShuffle();
    this.#endEntrance();
    this.#choosing = this.#claiming = false; // so that `show` sets it up again
    for (const card of [...this.#peeked.splice(0), ...this.#settled.splice(0)]) this.#discard(card);
    for (const place of this.#berths.splice(0)) place.destroy();
    this.#court(null);
    this.#lastCame = null;
    this.#swapped = '';
    this.#veilTo(0);
    this.#thinking = null;
    this.fx.clear();
    this.#points.length = 0;
    this.#background.mood = table?.phase === 'players' || table?.phase === 'host' ? table.phase : 'calm';
  }

  /** Back from another tab. The match went on, and everything it wanted to show meanwhile would now happen at once. */
  #wake(): void {
    this.reset(this.#view.table);
    this.show(this.#view);
  }

  #arrange(delays?: ReadonlyMap<number, number>): void {
    const { table, you } = this.#view;
    const b = this.bounds;
    this.#seatLayer.visible = this.#cardLayer.visible = this.#totalLayer.visible = table !== null;
    this.#deckCount.visible = table !== null;
    for (const d of this.#deck) d.root.visible = table !== null;
    this.#seats.forEach((view, seat) => (view.root.visible = table !== null && seat < table.seats.length));
    this.#turnTag.show(table && table.turn !== null ? this.#place(table.turn) : null, b);
    if (!table) {
      for (const [id, card] of this.#cards) this.#leave(id, card);
      return;
    }
    const { cards: options, chosenCards, about: subject } = this.#view;
    const alive = new Set<number>();
    const swaps = this.#view.swaps && (this.#view.swaps.other !== null || this.#peeked.length > 0) ? this.#view.swaps : null;
    const places = swaps ? this.#tradeSpots(swaps) : [];
    /** Where the cards lie that somebody is swapping, by their ids. */
    const moved = new Map(swaps?.slots.flatMap(({ zone, holds }, i) => (holds && 'card' in holds ? [[holds.card, { zone, ...places[i]! }] as const] : [])));
    if (swaps) for (const { id, ...spot } of this.#fixedSpots(swaps)) moved.set(id, spot);
    const ownTrade = swaps !== null && swaps.seat === you;
    const secret = this.#battle?.secret === true && (this.#battle.host === you || this.#battle.foe === you);
    const lay = (now: TableCard, spot: Spot, o: { own: boolean; focus: boolean; marked: boolean; z: number }): void => {
      const card = this.#drawn(now);
      alive.add(card.id);
      const view = this.#cards.get(card.id) ?? this.#deal(card.id);
      const chosen = chosenCards.includes(card.id);
      const about = card.id === subject;
      const can = options.has(card.id);
      const layer = o.focus ? this.#focusLayer : this.#cardLayer;
      if (view.root.parent !== layer) layer.addChild(view.root);
      view.show(card.id === this.#fated ? { ...card, fate: true } : card, o.own, delays?.get(card.id));
      view.go(chosen ? { ...spot, y: spot.y - 7, lift: 8 } : about ? { ...spot, lift: 9, scale: Math.max(1.12, spot.scale ?? 1) } : spot);
      view.root.zIndex = o.z + (view.hovered || about ? 50 : 0);
      view.slab.outline.on = chosen || about || (can && o.marked);
      view.slab.outline.colour = chosen ? [1, 1, 1] : about ? COOL : WARM;
      view.slab.dim = options.size > 0 && !can && !o.focus && !about ? 0.75 : 0;
    };
    const { parry, tied } = table;
    if (parry && !this.#maid) this.#callMaid(parry.cardId, parry.by, 'waiting');
    else if (!parry && this.#maid?.waits) this.#dropMaid();
    const maid = this.#maid;
    if (maid) maid.place(b, this.scale, this.#maidHome);
    // She waits for as long as there is a battle to come, also for somebody who has just sat down.
    const guarded = table.gun ?? null;
    if (guarded !== null && !this.#gun) this.#callGun(guarded, 'guard');
    if (this.#gun && guarded !== null) this.#gun.expected = true;
    else if (this.#gun?.expected && this.#gun.waits) this.#dropGun();
    this.#gun?.place(b, this.scale, this.#place(this.#gun.seat));
    if (tied) {
      const holder = table.seats.findIndex((s) => s.hand.some((c) => c.id === tied.cardId));
      if (holder < 0) this.#grappler?.lose();
      else if (this.#grappler?.card !== tied.cardId) {
        this.#callGrappler(tied.by).tie({ card: tied.cardId, side: this.#sideFor(tied.by, holder) });
        this.#flying.set(tied.cardId, 'pulled');
      }
    }
    const { tempted } = this.#view;
    if (tempted !== null && this.#grappler?.leaves !== false) this.#callGrappler(tempted);
    if (this.#grappler) this.#grappler.wanted = tempted !== null || this.#hired;
    this.#grappler?.place(b, this.scale, this.#place(this.#grappler.seat));
    const cuffed = table.cuffed ?? null;
    if (cuffed && !this.#police) this.#callPolice(cuffed.seat, true);
    else if (!cuffed && this.#police?.waits) this.#dropPolice();
    this.#placePolice();
    this.#keepChemist();
    this.#chemist?.place(b, this.scale, this.#blastFrom(this.#chemist.seat));
    this.#keepSeer();
    this.#seer?.place(b, this.scale, seerSpot(b));
    this.#keepKeeper();
    this.#keeper?.place(b, this.scale, seerSpot(b));
    for (const [id, from] of this.#held) if (!from) alive.add(id); // in no hand at all, for all we show
    const pile = poolSpots(this.#shuffling.size, true, b);
    const cut = table.severed?.cards ?? [];
    table.seats.forEach((s, seat) => {
      const place = this.#place(seat);
      const fighting = this.#battle !== null && (seat === this.#battle.host || seat === this.#battle.foe);
      const lit = this.#scene?.lit.includes(seat) ?? false;
      const stopped = s.hand.find((c) => !this.#held.has(c.id) && this.#midair(c.id));
      if (stopped) lay(this.#handled?.card ?? stopped, this.#midair(stopped.id)!, { own: this.#handled?.own ?? seat === you, focus: true, marked: false, z: 45 });
      const hand: (TableCard | null)[] = s.hand.filter((c) => !this.#held.has(c.id) && !this.#hanging.has(c.id) && !this.#blown.has(c.id) && c !== stopped);
      const hanging = s.hand.filter((c) => this.#hanging.has(c.id));
      volleyCards(hanging.length, b).forEach((spot, i) => lay(hanging[i]!, spot, { own: seat === you, focus: true, marked: true, z: 20 + i }));
      const kept = [...this.#held].flatMap(([id, from]) => (from?.seat === seat ? [{ id, ...from }] : []));
      for (const { id, index } of kept) {
        // Still theirs, for all we show. So it lies in the light with the others, or it would be plain to see which one it is.
        hand.splice(index, 0, null);
        alive.add(id);
        const root = this.#cards.get(id)?.root;
        const layer = lit || id === this.#target?.cardId ? this.#focusLayer : this.#cardLayer;
        if (root && root.parent !== layer) layer.addChild(root);
      }
      const spots = fighting
        ? battleSpots(this.#side(seat), hand.length, b)
        : this.#handSpots(seat, hand.length, s.hand.some((c) => c.faceUp) || kept.some((c) => c.open));
      hand.forEach((card, i) => {
        if (!card) return;
        const held = this.#showing.indexOf(card.id);
        const mixed = [...this.#shuffling].indexOf(card.id);
        const spot = held >= 0 ? showSpots(this.#showing.length, b)[held]! : mixed >= 0 ? pile[mixed]! : (moved.get(card.id) ?? spots[i]!);
        // In the deck it is a card like any other.
        const gone = ['top', 'bottom'].includes(moved.get(card.id)?.zone ?? '');
        const plain: TableCard = gone ? { id: card.id, face: card.face, bonus: 0, faceUp: card.faceUp, ...(card.fake && { fake: true }) } : card;
        const trades = swaps !== null && (seat === swaps.seat || seat === swaps.other);
        const own = (seat === you || (fighting && secret) || (trades && ownTrade) || this.#view.sees) && mixed < 0;
        lay(plain, spot, { own, focus: fighting || lit || held >= 0 || trades, marked: !fighting || held >= 0, z: moved.get(card.id)?.z ?? i });
      });
      this.#seat(seat, place === 'me' ? 'right' : place === 'top' ? 'center' : place, fighting);
      this.#total(seat, spots, fighting || place === 'me' || swaps?.other === seat);
    });
    if (swaps) this.#layTrade(swaps, places);
    const { pool } = table;
    const taken = this.#showing.length > 0;
    this.#chooseFromPool(pool !== null && pool.by === you && !taken);
    const pooled = !pool ? [] : this.#choosing ? showSpots(pool.cards.length, b) : poolSpots(pool.cards.length, taken, b);
    pool?.cards.forEach((card, i) => lay(card, pooled[i]!, { own: this.#choosing, focus: this.#choosing, marked: true, z: 40 + i }));
    const severed = cut.filter((c) => !this.#held.has(c.id));
    const claiming = severed.some((c) => options.has(c.id));
    if (claiming !== this.#claiming) this.#veilTo((this.#claiming = claiming) ? 0.5 : 0);
    const block = showSpots(severed.length, b);
    severed.forEach((card, i) => lay(card, { ...block[i]!, scale: 0.82, lift: 10 }, { own: true, focus: claiming || this.#scene !== null, marked: true, z: 40 + i }));
    for (const [id, card] of this.#cards) {
      if (alive.has(id)) continue;
      if (this.#pooled.has(id)) this.#cards.delete(id), card.destroy(); // shuffled: another one comes out of the pile for it
      else this.#leave(id, card);
    }
    this.#pooled = new Set(pool?.cards.map((c) => c.id));
    if (table.scythe !== null) {
      const spot = waitSpot(this.#place(table.scythe), b);
      if (!this.#omen) {
        this.#omen = new Walker();
        this.#seatLayer.addChildAt(this.#omen.root, 0);
        this.#omenSince = this.#time;
      }
      this.#omen.place(spot, spot.way, this.scale);
    } else if (this.#omen) {
      this.#omen.root.destroy({ children: true });
      this.#omen = null;
    }
    this.#stampTags(table.tags);
    this.#deckCount.set(String(table.deckCount - (this.#target?.returns ? 1 : 0)));
    this.#deck.forEach((d, i) => (d.root.visible = table.deckCount > i * 8));
  }

  #handSpots(seat: Seat, count: number, open: boolean): Spot[] {
    const place = this.#place(seat);
    if (place === 'me') return mySpots(count, this.bounds);
    const spots = theirSpots(place, count, open, this.bounds);
    const { swaps } = this.#view;
    if (place !== 'top' || swaps?.seat !== seat || swaps.other !== null || count === 0) return spots;
    // Quỷ Nhập swaps cards for whoever sits at the top, and the rows of Tiên Tri lie right there.
    const room = CARD.big.w / 2 + 8 + CARD[spots[0]!.size ?? 'small'].w / 2;
    const shift = Math.max(0, Math.max(...rowSpots('top', this.#peeked.length, this.bounds).map((s) => s.x)) + room - Math.min(...spots.map((s) => s.x)));
    return spots.map((spot) => ({ ...spot, x: spot.x + shift }));
  }

  /** The skill somebody shows the table: none in the tutorial's first round, and none while everyone is still picking. */
  /** Khô Máu: what is on each hand. On the portrait until the cards are on the table, and next to the total then. */
  #tags: { at: Seat; sign: PixelText }[] = [];
  #tagged = '';
  #stampTags(tags: readonly Tag[]): void {
    if (this.#battle && tags.length === 0) return; // they have been counted, and stay as long as the result does
    const key = JSON.stringify([tags, this.#battle, this.bounds]);
    if (key === this.#tagged) return;
    this.#tagged = key;
    for (const { sign } of this.#tags.splice(0)) sign.destroy({ children: true });
    this.#tags = tags.map(({ seat, amount }) => {
      const sign = this.#signs.addChild(new PixelText(vi.table.tag(amount), { size: this.#battle ? 2 : 3, colour: amount > 0 ? C.jade : C.red }));
      const { x, y } = this.#battle ? battleTitle(this.#side(seat), this.bounds) : seatSpot(this.#place(seat), this.bounds);
      const row = tags.filter((t) => t.seat === seat).findIndex((t) => t.amount === amount);
      if (this.#battle) sign.position.set(x + 52, y - 8 + row * 18);
      else sign.position.set(x + (tags.filter((t) => t.seat === seat).length > 1 ? row * 44 - 22 : 0), y + 8);
      return { at: seat, sign };
    });
  }

  #skillOf(seat: Seat): SkillId | null {
    const { table, plain } = this.#view;
    if (!table || plain || table.round === 0 || table.phase === 'draft') return null;
    return (this.#entrance?.seat === seat ? this.#entrance.mask : null)?.skill ?? table.seats[seat]!.skill;
  }

  /** Whose face it is: the girl of their skill, or else the portrait they chose. */
  #face(seat: Seat): string {
    return this.#skillOf(seat) ?? this.#view.seats[seat]?.portrait ?? '';
  }

  #seat(seat: Seat, side: 'left' | 'center' | 'right', fighting: boolean): void {
    const { table, seats, goal, targets, chosenSeats } = this.#view;
    const entrance = this.#entrance?.seat === seat ? this.#entrance : null;
    const s = table!.seats[seat]!;
    const info = seats[seat];
    let view = this.#seats[seat];
    if (!view) {
      view = this.#seats[seat] = new SeatView();
      this.#seatLayer.addChild(view.root);
      const at = seatSpot(this.#place(seat), this.bounds);
      view.slab.x.snap(at.x);
      view.slab.y.snap(at.y);
      view.slab.interactive();
      const hover = (scale: number) => (): void => void (this.#entrance?.seat !== seat && (view!.slab.scale.to = scale));
      view.slab.root.on('pointertap', () => this.#hooks.onSeat(seat));
      view.slab.root.on('pointerover', hover(1.05));
      view.slab.root.on('pointerout', hover(1));
    }
    this.#points[seat] ??= s.points;
    const open = !fighting && s.hand.length > 0 && s.hand.every((c) => c.faceUp); // in a battle the cards tell it
    const hand = s.hand.map((c) => played(this.#drawn(c)));
    const flaw = open ? flawOf(hand, battleValue(hand, s.halved).value, leastOf(table!, seat)) : null;
    const { uses } = entrance?.mask ?? s;
    [view.detail, view.calm] = [this.scale, isCalm()];
    view.set({
      name: info?.name ?? '',
      portrait: this.#face(seat),
      ai: info?.kind === 'ai',
      online: info?.online ?? true,
      skill: this.#skillOf(seat),
      uses,
      points: this.#points[seat],
      goal,
      host: table!.round > 0 && seat === table!.host && entrance?.crowned !== false,
      acting: table!.turn === seat,
      battled: s.battled && table!.phase === 'host' && !entrance, // no tag over a face that everyone should see
      status: entrance ? 'waiting' : s.status,
      invincible: s.invincible && !entrance,
      blackjack: open && !s.battled && !entrance && bonusHand(hand) === 'blackjack',
      flaw,
      snapshot: s.snapshot !== null,
      talisman: s.talisman?.count ?? 0,
      crush: table!.seats.some((o) => o.crush?.seat === seat),
      contracts: this.#signing === seat ? s.contracts.slice(0, -1) : s.contracts,
      state: this.#police?.seat === seat && this.#police.away ? 'taken' : s.wrecked && !entrance ? 'wrecked' : 'whole',
      side,
    });
    const throne = entrance?.forward ? throneSpot(this.bounds, this.scale) : null;
    const at = throne ?? seatSpot(this.#place(seat), this.bounds);
    view.slab.x.to = at.x;
    view.slab.y.to = at.y;
    if (entrance) view.slab.scale.to = throne?.zoom ?? 1;
    view.slab.lift.to = chosenSeats.includes(seat) ? 8 : table!.turn === seat ? 2 : 0; // the tag needs its room
    view.slab.outline.on = targets.has(seat);
    view.slab.outline.colour = chosenSeats.includes(seat) ? [1, 1, 1] : WARM;
    view.slab.dim = targets.size > 0 && !targets.has(seat) ? 0.6 : 0;
  }

  /** How a card looks for now: as before, until the contract that is flying to it has landed. */
  #drawn(card: TableCard): TableCard {
    return card.id === this.#sticking?.id ? this.#sticking : card;
  }

  /** What is known of someone else's total, above their cards. */
  #total(seat: Seat, spots: readonly Point[], hide: boolean): void {
    if (this.#held.size > 0 || this.#sticking) return; // the old one stays until the cards have moved
    const text = (this.#totals[seat] ??= this.#totalLayer.addChild(new PixelText('')));
    const { hand: all, halved, invincible } = this.#view.table!.seats[seat]!;
    const { swaps } = this.#view;
    const given = new Set(swaps?.seat === seat ? swaps.given : []);
    const hand = all.filter((c) => !this.#away(c.id)).map((c) => (given.has(c.id) ? { ...c, face: null } : c));
    const seen = hand.filter((c) => c.face).map(played);
    text.visible = !hide && hand.length > 0 && (seen.length > 0 || halved);
    if (!text.visible) return;
    const { value, total } = battleValue(seen, halved);
    if (invincible) text.set(vi.table.twoAces, C.gold);
    else if (seen.length === 0) text.set(vi.table.halved, SKILL_COLOUR.liDon);
    else if (seen.length < hand.length) text.set(`${total}+?`, C.ash);
    else {
      const flaw = flawOf(seen, value, leastOf(this.#view.table!, seat));
      text.set(halved ? vi.table.half(total, value) : vi.table.points(value, flaw === 'young'), flaw === 'bust' ? C.red : flaw ? C.ash : C.gold);
    }
    const [first, last] = [spots[0]!, spots.at(-1)!];
    const raised = hand.some((c) => c.id === this.#view.about) ? 11 : 0;
    const [middle, reach] = [(first.x + last.x) / 2, (text.wide - CARD.small.w) / 2];
    // A label wider than the hand grows away from its owner's portrait.
    const x = this.#place(seat) === 'right' ? Math.min(middle, last.x - reach) : Math.max(middle, first.x + reach);
    text.position.set(x, Math.min(first.y, last.y) - 30 - raised);
  }

  #deal(id: number): CardView {
    const settled = this.#settled.shift(); // it has been in this hand for a while, for all its owner has seen
    if (settled) {
      if (this.#settled.length === 0) this.#fated = id;
      this.#leaving.delete(settled);
      settled.root.removeAllListeners();
    }
    const view = settled ?? new CardView(deckSpot(this.bounds));
    view.id = id;
    this.#cards.set(id, view);
    this.#cardLayer.addChild(view.root);
    view.slab.interactive();
    const { root } = view;
    root.on('pointerover', () => (view.hover(true), sfx.play('hover'), (root.zIndex += 50)));
    root.on('pointerout', () => (view.hover(false), (root.zIndex %= 50)));
    root.on('pointermove', (e) => {
      const at = e.getLocalPosition(root);
      view.lean(clamp((at.x / view.slab.w) * 2, -1, 1), clamp((at.y / view.slab.h) * 2, -1, 1));
    });
    root.on('pointertap', () => this.#hooks.onCard(view.id));
    return view;
  }

  /** Off the table: back to the deck, burning up on the way unless it stays on top. */
  #leave(id: number, view: CardView): void {
    this.#cards.delete(id);
    this.#leaving.add(view);
    view.root.eventMode = 'none';
    view.hover(false);
    view.slab.outline.on = false;
    if (id === this.#broken) return this.#burst(view);
    view.turn(false);
    view.go({ ...deckSpot(this.bounds), size: 'small' });
    this.#act(0.55, (t) => (view.slab.dissolve = id === this.#onTop ? 0 : Math.max(0, t * 1.5 - 0.5)), () => {
      this.#leaving.delete(view);
      view.destroy();
    });
  }

  /** Biến Hình's ace has no deck to go back to: it breaks into stars where it lies. */
  #broken: number | null = null;
  #burst(view: CardView): void {
    const at = { x: view.slab.x.x, y: view.slab.y.x };
    if (!isCalm()) this.fx.stars(at, STARS, 22, 110);
    view.slab.scale.to = isCalm() ? 1 : 1.25;
    this.#act(0.45, (t) => (view.root.alpha = 1 - t), () => {
      this.#leaving.delete(view);
      view.destroy();
    });
  }

  #placeDeck(): void {
    const at = deckSpot(this.bounds);
    if (this.#deck.length === 0) {
      for (let i = 0; i < 4; i++) {
        const card = new CardView(at);
        card.slab.float = 0.25;
        card.root.eventMode = 'none';
        this.#deck.push(card);
        this.#cardLayer.addChild(card.root);
        card.root.zIndex = -10 + i;
      }
      this.#signs.addChild(this.#deckCount);
    }
    this.#deck.forEach((d, i) => {
      d.go({ x: at.x - i, y: at.y - i * 1.5 });
      d.slab.x.snap();
      d.slab.y.snap();
    });
    this.#deckCount.position.set(at.x - 2, at.y + 13); // on the pile itself: the turn tag needs the room below it
  }

  #place(seat: Seat): Place {
    return placeOf(seat, this.#view.you, this.#view.table!.seats.length);
  }

  #side(seat: Seat): -1 | 1 {
    const { host, foe } = this.#battle!;
    const left = this.#view.you === foe ? foe : host;
    return seat === left ? -1 : 1;
  }

  // --------------------------------------------------------------- events

  /** Call after the event has been applied to the table. `name` is each player's name. */
  play(e: TableEvent, nameOf: (seat: Seat) => string): void {
    const name = (seat: Seat): string => nameOf(seat).toLocaleUpperCase('vi');
    const { you, table } = this.#view;
    const b = this.bounds;
    const middle = arena(b);
    const seatAt = (seat: Seat): Point => seatSpot(this.#place(seat), b);
    const handAt = (seat: Seat): Point => {
      const mine = this.#place(seat) === 'me';
      const s = mine ? mySpots(1, b)[0]! : seatAt(seat);
      return { x: s.x, y: s.y - (mine ? 66 : 10) }; // clear of your total, which lies over the canvas
    };
    const banner = (text: string, colour: string, life = 1.2, y = 0): void =>
      void this.fx.say({ x: middle.x, y: middle.y + y }, text, { size: 3, colour, wave: 1.2, maxWidth: b.w - 190 }, life, 4);
    if (!DURING_BATTLE.has(e.t)) this.#endBattle();
    if (!DURING_SHOW.has(e.t)) this.#endShow();
    this.#dismiss('stripe'); // a slow device may still be showing it
    this.#endShuffle();
    this.#endEntrance();

    switch (e.t) {
      case 'roundStarted': {
        this.#background.mood = 'calm';
        this.#background.pulse = 1;
        sfx.play('shuffle');
        banner(vi.table.round(e.round), C.gold, 0.95);
        this.#enthrone(e.host, vi.shouts.newHost(name(e.host)));
        break;
      }
      case 'skillsDealt':
        this.#arrange();
        if (!this.#view.plain) e.skills.forEach((skill, seat) => this.#transform(seat, skill));
        if (!this.#view.plain) sfx.play('unmask');
        break;
      case 'cardDrawn': {
        this.#arrange();
        if (this.#view.swaps) break; // you have put it there yourself
        const card = this.#cards.get(e.cardId);
        if (e.reason === 'fate' && card) {
          // The thread leads to another one.
          this.fx.beam(deckSpot(b), handAt(e.seat), '#ff3b52');
          this.#about(e.seat, e.face ? vi.shouts.echo(RANK_TEXT[e.face.rank]) : vi.shouts.echoHidden, { colour: '#ff5a6e' }, 1.3, 8);
          card.slab.hit([1, 0.3, 0.4], 0.9);
          sfx.play('sparkle');
        }
        if (e.from === 'bottom' && card) this.#pullOut(card);
        else this.#deck.at(-1)?.slab.juice(0.5);
        sfx.play('card');
        if (e.reason === 'hit') card?.slab.juice(0.5);
        if (this.#maid && e.reason === 'hit') this.#after(0.12, () => sfx.play('whoosh'));
        break;
      }
      case 'cardParried':
        this.#arrange();
        if (!e.late) this.#parry(e.cardId);
        else {
          sfx.play('whoosh');
          this.#after(LATE / 1000, () => this.#parry(e.cardId));
        }
        break;
      case 'cardTied':
        this.#arrange();
        if (!e.late) this.#tieUp(e.cardId);
        else this.#after(LATE / 1000, () => this.#tieUp(e.cardId));
        break;
      case 'cardReleased': {
        if (this.#adrift) sfx.play('whoosh');
        else this.#travel([e.cardId]);
        if (this.#grappler?.leaves && !isCalm()) this.#shatter(e.cardId, 14, 150, 0.15);
        const maid = this.#maid;
        this.#after(EFFECTS.release.leave / 1000, () => maid && this.#maid === maid && this.#dropMaid());
        break;
      }
      case 'dealtBlackjack':
      case 'handsDealt':
      case 'playStarted':
        break; // the cards turning over and the first turn say it better
      case 'turnStarted':
      case 'turnResumed': {
        this.#arrange();
        const again = e.t === 'turnResumed';
        const host = again || e.role === 'host';
        this.#background.mood = host ? 'host' : 'players';
        this.#background.pulse = 0.6;
        this.#seats[e.seat]?.slab.juice(1);
        const mine = e.seat === you;
        sfx.play(mine ? 'yourTurn' : 'turn');
        const line = vi.shouts[again ? 'hostAgain' : host ? 'hostTurn' : 'turnOf'](name(e.seat));
        if (mine) banner(vi.shouts.yourTurn, C.gold, 1);
        else this.fx.say(middle, line, { size: 2, colour: host ? C.red : C.cream, maxWidth: b.w - 190 }, 0.9, 6);
        break;
      }
      case 'stood':
        this.#arrange();
        this.#seats[e.seat]?.slab.juice(1);
        this.fx.rumble(0.22);
        sfx.play('thud');
        break;
      case 'battleStarted':
        this.#battle = { host: e.host, foe: e.foe };
        this.#background.mood = 'battle';
        this.#gunEnters(e.host, e.foe);
        this.#arrange();
        this.#veilTo(0.58);
        this.#battleSigns(name);
        sfx.play('whoosh');
        break;
      case 'cardsRevealed':
        this.#reveal(e, handAt, name);
        break;
      case 'battleResolved':
        this.#fight(e);
        break;
      case 'pointsGained':
        this.#gain(e, handAt(e.seat), seatAt(e.seat));
        break;
      case 'bonusRefused':
        if (e.seat !== you) break; // it lies open, and the log says enough
        // No sound: whoever sits next to you must not find out.
        this.fx.say(middle, vi.shouts.refused[e.hand], { size: 2, colour: C.ash, maxWidth: b.w - 190 }, 2.6, 6);
        this.fx.say({ x: middle.x, y: middle.y + 22 }, vi.shouts.refusedWhy, { maxWidth: b.w - 190 }, 2.6, 6);
        break;
      case 'roundEnded':
        this.#arrange();
        banner(e.overtime ? vi.shouts.overtime : e.left > 0 ? vi.shouts.lastLap(e.left) : vi.shouts.roundOver, e.left > 0 ? C.gold : C.cream, 1.3);
        sfx.play('turn');
        break;
      case 'matchEnded':
        this.#background.mood = 'win';
        this.#background.pulse = 1.5;
        banner(vi.shouts.champion(name(e.winner)), C.gold, 1.9);
        this.fx.confetti(b.w);
        this.fx.rumble(0.5);
        sfx.play(e.winner === you ? 'win' : 'over');
        break;
      case 'cardReturned':
        this.#onTop = e.to === 'top' ? e.cardId : null;
        if (e.reason === 'rewind') this.#keeper?.go();
        this.#arrange();
        this.#blown.delete(e.cardId);
        if (e.reason === 'blast') {
          this.#blast(e.seat, e.cardId);
          break;
        }
        if (e.reason === 'rematch' || e.reason === 'rage') break; // shot to pieces already
        if (this.#view.swaps && this.#view.swaps.given[0] !== e.cardId) break; // they all go back at once
        sfx.play('whoosh');
        if (e.to === 'bottom' || e.reason === 'trade') break;
        this.#atDeck(vi.table.onTop);
        this.#after(B, () => (this.#deck.at(-1)?.slab.juice(1.2), sfx.play('card')));
        break;
      case 'cardMoved':
        if (this.#maid?.done) {
          this.#takeApart(e);
          break;
        }
        if (e.stolen) {
          this.#snatch(e.to, e, null);
          break;
        }
        this.#travel([e.cardId]);
        this.fx.beam(seatAt(e.from), seatAt(e.to), SKILL_COLOUR.beLai);
        break;
      case 'cardsSwapped':
        this.#snatch(e.a.seat, { cardId: e.b.cardId, from: e.b.seat, to: e.a.seat }, { cardId: e.a.cardId, from: e.a.seat, to: e.b.seat });
        break;
      case 'handsTraded': {
        const all = e.cards.map((c) => c.cardId);
        this.#travel(all);
        for (const id of all) this.#cards.get(id)?.slab.juice(0.8);
        this.fx.beam(seatAt(e.by), seatAt(e.with), C.pink);
        banner(vi.shouts.courted, C.pink, 1.1);
        for (const seat of [e.by, e.with]) this.#after(B, () => this.#seats[seat]?.slab.hit([1, 0.4, 0.65], 0.7));
        this.#after(B, () => sfx.play('card'));
        break;
      }
      case 'cardsHidden':
        this.#arrange();
        sfx.play('flip');
        break;
      case 'contractSigned':
        this.#signed(e.seat, e.amount);
        break;
      case 'contractStuck':
        this.#stick(e);
        break;
      case 'contractLost': {
        this.#arrange();
        const at = seatSpot(this.#place(e.seat), this.bounds);
        if (!isCalm()) this.#shed({ x: at.x - FRAME.w / 2, y: at.y + 18 }, contract.big());
        this.#about(e.seat, vi.shouts.scrapped, { colour: C.pink }, 1.2, 8);
        sfx.play('card');
        break;
      }
      case 'pointsLent':
        this.#lend(e);
        break;
      case 'cardsPooled': {
        this.#travel(e.cards.map((c) => c.cardId));
        if (e.by !== you) break;
        const spots = showSpots(e.cards.length, b);
        e.cards.forEach((c, i) => this.#sign(name(c.seat), { x: spots[i]!.x, y: spots[i]!.y - 77 }, { pop: true, maxWidth: 80 }, 'pool'));
        break;
      }
      case 'poolTaken': {
        this.#showing = [e.cardId];
        this.#arrange();
        this.#veilTo(0.5);
        const [{ x, y }] = showSpots(1, b) as [Point];
        this.#sign(name(e.seat), { x: x - 44, y: y - 16 }, { pop: true, align: 'right' }, 'show');
        this.#cards.get(e.cardId)?.slab.juice(1.3);
        this.fx.burst({ x, y }, [SKILL_COLOUR.daoLua, C.red, C.cream], 30, 160);
        sfx.play('boost');
        break;
      }
      case 'poolDealt':
        this.#shuffle(e.cards.map((c) => c.cardId));
        break;
      case 'skillUsed':
        this.#arrange();
        if (e.mode === 'snapshot') break; // the snapshot itself is the show
        this.#cutIn(e);
        for (const target of e.seats) {
          if (target === e.seat) continue;
          this.fx.beam(seatAt(e.seat), seatAt(target), SKILL_COLOUR[e.skill]);
          this.#after(B, () => (this.#seats[target]?.slab.juice(1), this.#seats[target]?.slab.hit([1, 1, 1], 0.7)));
        }
        sfx.play(e.skill);
        break;
      case 'seatCuffed':
        this.#arrange();
        this.#cuff();
        break;
      case 'seatFreed':
        this.#arrange();
        sfx.play('giveBack');
        this.#after(EFFECTS.acquit.back / 1000, () => (this.#seats[e.seat]?.slab.juice(0.8), sfx.play('card')));
        break;
      case 'skillCancelled':
        this.#arrange();
        this.#wreck(e, () => banner(vi.shouts.cancelled(vi.skills[e.skill].name.toUpperCase()), SKILL_COLOUR.batBai, 1.2));
        break;
      case 'unmasked':
        this.#unmask(e);
        break;
      case 'gunDrawn':
        this.#arrange();
        sfx.play('whoosh');
        break;
      case 'cardShot':
        this.#about(e.seat, vi.shouts.rage, { size: 2, colour: SKILL_COLOUR.liDon }, 0.9, 8);
        this.#seats[e.seat]?.slab.angle.kick(6);
        this.#shootAway(e.seat, [e.cardId], singleBeats(), EFFECTS.shot.leave);
        break;
      case 'handShot':
        this.#shootAway(e.seat, table!.seats[e.seat]!.hand.filter((c) => !c.zero).map((c) => c.id), volleyBeats(), EFFECTS.volley.leave);
        break;
      case 'rematch':
        this.#arrange();
        this.#seats[e.seat]?.slab.juice(1.2);
        banner(vi.shouts.rematch(name(e.seat)), SKILL_COLOUR.liDon, 0.85);
        // Over the hidden cards of anyone else the same words appear by themselves, see `#total`.
        if (this.#place(e.seat) === 'me') this.fx.say(handAt(e.seat), vi.table.halved, { size: 2, colour: SKILL_COLOUR.liDon }, 0.85, 10);
        this.fx.rumble(0.3);
        sfx.play('hit');
        break;
      case 'usesGained':
        this.#arrange();
        this.#seats[e.seat]?.slab.juice(0.7);
        this.fx.say({ x: this.#crest(e.seat).x + 34, y: this.#crest(e.seat).y }, vi.shouts.uses(e.amount), { colour: C.jade }, 0.9, 12);
        sfx.play('tick', 7);
        break;
      case 'snapshotTaken': {
        this.#arrange();
        for (const c of table?.seats[e.seat]?.hand ?? []) this.#cards.get(c.id)?.slab.hit([1, 1, 1], 1.2);
        this.fx.say(handAt(e.seat), vi.shouts.saved, { colour: C.violet }, 0.9, 14);
        sfx.play('camera');
        break;
      }
      case 'timeTurned':
        this.#arrange();
        break;
      case 'timeStopped':
        this.#arrange();
        this.#after(EFFECTS.standStill.gone / 1000, () => {
          this.#keeper?.stop();
          if (!isCalm()) this.fx.rumble(0.35);
          sfx.play('clockStop');
          sfx.play('clockTick', 0, { rate: 0.7 });
        });
        break;
      case 'timeResumed':
        this.#arrange();
        this.#after(EFFECTS.goOn.landed / 1000, () => {
          this.#keeper?.finish();
          sfx.play('clockOpen');
        });
        break;
      case 'cardPeeked': {
        const card = this.#cards.get(e.cardId);
        this.#arrange();
        if (!e.face) break; // a disguise shows you nothing
        card?.glance(0.75);
        card?.slab.juice(0.6);
        sfx.play('flip');
        break;
      }
      case 'deckPeeked':
        this.#arrange();
        // Its owner is holding the cards already, see `peek`. Tiên Tri's girl says it when her film is over.
        if (!e.faces && e.laid === undefined) this.fx.say({ x: deckSpot(b).x - 50, y: 60 }, `${nameOf(e.viewer)} ${vi.table.peeking}`, { colour: C.sky, align: 'right' }, 1.6, 6);
        break;
      case 'handPeeked':
        // Only for whoever is shown them. A small note stays on each of these cards.
        this.#arrange();
        e.cards.forEach(({ cardId }, i) => {
          const card = this.#cards.get(cardId);
          this.#after((i / 4) * B, () => (card?.glance(1), card?.slab.juice(0.6), sfx.play('flip', i)));
        });
        break;
      case 'tablePeeked':
        // The same for all of them. They stay open until their owner has chosen one.
        this.#arrange();
        e.cards.forEach(({ cardId }, i) => {
          const card = this.#cards.get(cardId);
          this.#after((i / 4) * B, () => (card?.glance(((e.cards.length - i) / 4 + 3) * B), card?.slab.juice(0.6), sfx.play('flip', i)));
        });
        break;
      case 'pointsMoved':
        this.#collect(e, seatAt(e.from), seatAt(e.to));
        if (e.reason === 'contract') this.#about(e.from, vi.shouts.dues, { colour: C.pink }, 1.2, 8);
        break;
      case 'pointsLost':
        this.#points[e.seat] = e.points;
        this.#arrange();
        this.#seats[e.seat]?.slab.angle.kick(5);
        this.#seats[e.seat]?.slab.hit([1, 0.25, 0.3], 0.9);
        this.fx.say({ x: seatAt(e.seat).x, y: Math.max(54, seatAt(e.seat).y - 30) }, `-${e.amount}`, { size: 3, colour: C.red }, 1, 20);
        this.#about(e.seat, vi.shouts.heartbroken, { colour: C.pink }, 1.2, 8);
        sfx.play('lose');
        break;
      case 'cardVoided': {
        this.#arrange();
        const card = this.#cards.get(e.cardId)?.slab;
        if (!card) break;
        const at = { x: card.x.to, y: card.y.to };
        card.juice(1.4);
        card.hit([1, 0.4, 0.15], 1);
        this.fx.burst(at, [SKILL_COLOUR.xoaSo, C.ink, C.cream], 24, 130);
        this.fx.say({ x: at.x, y: at.y - (this.#place(e.seat) === 'me' ? 80 : 40) }, vi.table.struckOut, { size: 2, colour: C.red }, 1, 14);
        this.fx.rumble(0.3);
        sfx.play('hit');
        break;
      }
      case 'fakeAdded':
        this.#conjure(e);
        break;
      case 'cardTransformed':
        this.#conjure(e);
        this.#about(e.seat, vi.shouts.transformed, { colour: SKILL_COLOUR.bienHinh }, 1.4, 8);
        break;
      case 'fakeBroken':
        this.#blown.delete(e.cardId);
        this.#keeper?.go(); // a false card of a hand that goes back
        this.#arrange();
        if (e.blast) {
          this.#blast(e.seat, e.cardId);
          break;
        }
        sfx.play('sparkle');
        break;
      case 'crushPicked':
        this.#arrange();
        this.#about(e.seat, vi.shouts.crushPicked, { colour: C.pink }, 1.2, 10);
        if (e.target !== null) this.#seats[e.target]?.slab.juice(1);
        break;
      case 'crushShown':
        this.#arrange();
        this.fx.beam(seatAt(e.seat), seatAt(e.target), C.pink);
        banner(vi.shouts.crushShown(name(e.target)), C.pink, 1.1);
        this.#after(B, () => (this.#seats[e.target]?.slab.juice(1.2), this.#seats[e.target]?.slab.hit([1, 0.4, 0.65], 0.9)));
        sfx.play('chiemHuu');
        break;
      case 'talismanSet': {
        this.#arrange();
        const slab = this.#seats[e.seat]?.slab;
        slab?.juice(1.5);
        slab?.hit([1, 0.85, 0.35], 0.9);
        this.fx.burst({ x: seatAt(e.seat).x, y: seatAt(e.seat).y - 34 }, ['#ffe27a', C.red, C.ink], 18, 110);
        this.#about(e.seat, vi.shouts.haunted, { size: 2, colour: '#ffe27a' }, 0.9, 8);
        this.fx.rumble(0.2);
        sfx.play('thud');
        break;
      }
      case 'possessed': {
        this.#arrange();
        this.#shed(seatAt(e.seat));
        if (e.deed) banner(vi.shouts.possessed[e.deed](name(e.seat)), SKILL_COLOUR.quyNhap, 1.1);
        else this.fx.say(middle, vi.shouts.possessed.none, { size: 2, colour: C.ash, maxWidth: b.w - 190 }, 1.1, 6);
        if (e.deed) this.#seats[e.seat]?.slab.angle.kick(6);
        sfx.play(e.deed ? 'quyNhap' : 'whoosh');
        break;
      }
      case 'duelAnswered':
      case 'battleFolded': {
        this.#arrange();
        const accepted = e.t === 'duelAnswered' && e.accepted;
        const who = e.t === 'duelAnswered' ? e.seat : e.foe;
        banner(accepted ? vi.shouts.duelOn : vi.shouts.duelOff(name(who)), accepted ? SKILL_COLOUR.khoMau : C.ash, 1.05);
        this.#seats[who]?.slab.juice(1.3);
        if (accepted) this.fx.rumble(0.35);
        sfx.play(accepted ? 'thud' : 'lose');
        break;
      }
      case 'duelStarted':
        this.#battle = { host: e.by, foe: e.foe, secret: true };
        this.#paid = false;
        this.#background.mood = 'battle';
        this.#gunEnters(e.by, e.foe);
        this.#arrange();
        this.#veilTo(0.58);
        this.#battleSigns(name);
        this.fx.say({ x: middle.x, y: middle.y + (this.#gun?.fights ? -98 : 46) }, vi.table.duel, { size: 2, colour: SKILL_COLOUR.khoMau }, 2.4, 4);
        sfx.play('khoMau');
        break;
      case 'duelResolved':
        this.#fight({ host: e.by, foe: e.foe, hostValue: e.byValue, foeValue: e.foeValue, halfOf: null, young: e.young, ...(e.invincible && { invincible: e.invincible }), winner: e.winner });
        {
          // Nobody pays after a tie, or with no points left, and then the next question is already open.
          const battle = this.#battle;
          this.#after(playTime(e) / 1000 + B, () => battle && this.#battle === battle && !this.#paid && this.#endBattle());
        }
        break;
      case 'scytheRaised':
        this.#arrange();
        {
          const { x, y } = waitSpot(this.#place(e.seat), b);
          this.fx.burst({ x, y: y - 40 }, [SKILL_COLOUR.chemDau, C.ink, C.cream], 20, 120);
        }
        this.fx.say({ x: middle.x, y: middle.y + 40 }, vi.shouts.scythe, { colour: SKILL_COLOUR.chemDau }, 1.1, 6);
        this.fx.rumble(0.25);
        sfx.play('thud');
        break;
      case 'scytheSwung':
        this.#execute(e);
        break;
      case 'severedTaken':
        this.#travel([e.cardId]);
        this.#drag(e.cardId, handAt(e.seat));
        this.#about(e.seat, vi.shouts.severed, { colour: SKILL_COLOUR.chemDau }, 1, 8);
        sfx.play('chains');
        break;
      case 'severedBuried':
        this.#arrange();
        sfx.play('whoosh');
        break;
      case 'accused': {
        this.#arrange();
        this.fx.beam(seatAt(e.seat), seatAt(e.target), SKILL_COLOUR.suyLuan);
        this.fx.say({ x: middle.x, y: middle.y - 46 }, `${name(e.target)}:`, { size: 2, maxWidth: b.w - 190 }, 1.8, 2);
        this.fx.say(middle, vi.table.bubble[e.guess], { size: 3, colour: SKILL_COLOUR.suyLuan, maxWidth: b.w - 190 }, 1.8, 2);
        this.#after(3 * B, () => {
          this.fx.say({ x: middle.x, y: middle.y + 40 }, e.right ? vi.table.right : vi.table.wrong, { size: 3, colour: e.right ? C.jade : C.red, wave: e.right ? 1.5 : 0 }, 1.05, 2);
          const slab = this.#seats[e.right ? e.target : e.seat]?.slab;
          slab?.angle.kick(5);
          slab?.hit([1, 0.25, 0.3], 0.9);
          this.fx.rumble(0.3);
          sfx.play(e.right ? 'hit' : 'error');
        });
        break;
      }
      case 'usesLost':
        this.#arrange();
        this.#seats[e.seat]?.slab.juice(0.8);
        this.#about(e.seat, vi.shouts.usesLost, { colour: C.red }, 1, 8);
        this.fx.burst(this.#crest(e.seat), [C.red, C.ink, C.cream], 16, 110);
        sfx.play('error');
        break;
      case 'handsTagged':
        this.#arrange();
        banner(vi.shouts.tagged, SKILL_COLOUR.khoMau, 1.1);
        for (const { seat, amount } of e.tags) {
          if (seat !== e.by) this.fx.beam(seatAt(e.by), seatAt(seat), SKILL_COLOUR.khoMau);
          this.#seats[seat]?.slab.juice(1.4);
          this.#seats[seat]?.slab.hit(amount > 0 ? [0.3, 1, 0.6] : [1, 0.25, 0.3], 0.9);
          this.fx.burst(seatAt(seat), [amount > 0 ? C.jade : C.red, C.cream, C.ink], 20, 130);
        }
        this.fx.rumble(0.3);
        sfx.play('thud');
        break;
      case 'cardFated': {
        this.#arrange();
        const slab = this.#cards.get(e.cardId)?.slab;
        if (slab) {
          slab.juice(1.3);
          slab.hit([1, 0.3, 0.4], 0.9);
          this.fx.burst({ x: slab.x.to, y: slab.y.to }, ['#ff3b52', C.pink, C.cream], 16, 100);
        }
        this.#about(e.seat, vi.shouts.fated, { size: 2, colour: '#ff5a6e' }, 0.9, 8);
        sfx.play('sparkle');
        break;
      }
      case 'deckTraded':
        this.#arrange();
        for (const d of this.#deck) d.slab.lift.kick(e.count > 0 ? 150 : 60);
        this.fx.say({ x: deckSpot(b).x - 24, y: 60 }, e.count === 0 && e.sunk > 0 ? vi.shouts.sunk(e.sunk) : vi.shouts.exchanged(e.count), { colour: SKILL_COLOUR.tienTri, align: 'right' }, 1.2, 6);
        sfx.play('card');
        break;
      case 'minigameStarted':
        this.#minigame.announce();
        break;
      case 'minigameEnded':
        this.#minigame.finish(e);
        break;
      case 'skillFizzled':
        break; // nothing to see, and that is the point
      case 'thinking':
        this.#thinking = { seat: e.seat, from: this.#time, until: this.#time + e.ms / 1000 };
        break;
      default:
        e satisfies never;
    }
  }

  /** Everyone turns into the girl of their skill at the same moment, in a flash. */
  #transform(seat: Seat, skill: SkillId): void {
    const place = this.#place(seat);
    const at = seatSpot(place, this.bounds);
    const slab = this.#seats[seat]?.slab;
    slab?.hit([1, 1, 1], 1);
    slab?.juice(1.4);
    this.fx.burst(at, [SKILL_COLOUR[skill], C.cream, C.ink], 26, 150);
    if (place === 'me') return; // the panel beside you says it already
    // Beside them, because next to the edge of the screen there is no room above.
    const side = place === 'left' || place === 'top' ? 1 : -1;
    const look = { size: 2, colour: SKILL_COLOUR[skill], align: side > 0 ? 'left' : 'right', maxWidth: this.bounds.w / 2 - 70 } as const;
    this.fx.say({ x: at.x + side * 50, y: at.y }, vi.skills[skill].name.toLocaleUpperCase('vi'), look, 1.7, 6);
  }

  #crest(seat: Seat): Point {
    const at = seatSpot(this.#place(seat), this.bounds);
    return { x: at.x - 30, y: at.y - 40 };
  }

  /** A few words about somebody, beside them: towards the middle of the table, where there is room. */
  #about(seat: Seat, text: string, look: TextLook, life: number, rise: number): void {
    const place = this.#place(seat);
    const { x, y } = seatSpot(place, this.bounds);
    const side = place === 'top' ? 0 : place === 'left' ? 1 : -1;
    const at = side === 0 ? { x, y: y + 62 } : { x: x + side * 44, y: y - 40 };
    this.fx.say(at, text, { align: side === 0 ? 'center' : side > 0 ? 'left' : 'right', maxWidth: 170, ...look }, life, rise);
  }

  /** The paper comes off and sails away. So does a contract that nobody wants. */
  #shed(from: Point, texture = talisman()): void {
    const paper = this.#signs.addChild(new Sprite({ texture, anchor: 0.5 }));
    this.#act(0.9, (t, age) => {
      paper.position.set(from.x + Math.sin(age * 6) * 14, from.y - 30 + t * t * 90);
      paper.rotation = Math.sin(age * 5) * 0.6;
      paper.alpha = 1 - t * t;
    }, () => paper.destroy());
  }

  /** Somebody pays somebody else: as many stars as there are points, from one portrait to the other. */
  #collect(e: EventOf<'pointsMoved'>, from: Point, to: Point): void {
    const update = (seat: Seat, points: number, change: string, colour: string, at: Point, flash: [number, number, number]): void => {
      this.#points[seat] = points;
      this.#seats[seat]?.slab.juice(1.2);
      this.#seats[seat]?.slab.hit(flash, 0.8);
      this.fx.say({ x: at.x, y: Math.max(54, at.y - 30) }, change, { size: 3, colour }, 1, 20);
      this.#arrange();
    };
    this.#paid = true;
    update(e.from, e.left, `-${e.amount}`, C.red, from, [1, 0.25, 0.3]);
    if (e.reason === 'contract' && !isCalm()) this.#carry(from, to, B, () => this.fx.burst(to, HEARTS, 12, 100));
    else this.#shower(e.amount, from, to);
    this.#after(B, () => update(e.to, e.points, `+${e.amount}`, C.gold, to, WARM));
    this.#after(3 * B, () => this.#endBattle());
  }

  /** Giao Kèo: a heart flies in an arc, and turns on its way. */
  #carry(from: Point, to: Point, seconds: number, landed: () => void): void {
    const heart = this.#signs.addChild(new Sprite({ texture: contract.big(), anchor: 0.5 }));
    this.#act(seconds, (t) => {
      const ease = t * t * (3 - 2 * t);
      heart.position.set(from.x + (to.x - from.x) * ease, from.y + (to.y - from.y) * ease - Math.sin(t * Math.PI) * 40);
      heart.rotation = Math.sin(t * Math.PI * 2) * 0.5;
      heart.scale.set(1.2 + Math.sin(t * Math.PI) * 0.9);
    }, () => (heart.destroy(), landed()));
  }

  /** What lies between the two cards that everybody is looking at becomes a contract, and goes to whoever holds it. */
  #signed(seat: Seat, amount: number): void {
    this.#arrange();
    const from = { ...arena(this.bounds) };
    const spot = seatSpot(this.#place(seat), this.bounds);
    const to = { x: spot.x - FRAME.w / 2, y: spot.y - 12 };
    for (const id of this.#showing) this.#cards.get(id)?.slab.hit([1, 0.5, 0.75], 0.8);
    this.fx.say({ x: from.x, y: from.y + 78 }, vi.shouts.signed(amount), { size: 2, colour: C.pink, maxWidth: this.bounds.w - 190 }, 1.1, 8);
    this.fx.burst(from, HEARTS, 22, 130);
    sfx.play('boost');
    const arrive = (): void => {
      this.#signing = null;
      this.#arrange();
      this.#seats[seat]?.slab.juice(1);
      this.#seats[seat]?.slab.hit([1, 0.5, 0.75], 0.7);
      this.fx.burst(to, HEARTS, 10, 90);
      sfx.play('tick', 7);
    };
    if (this.#signing !== null) this.#after(B, () => this.#signing === seat && this.#carry(from, to, 1.5 * B, () => this.#signing === seat && arrive()));
    this.#after(4 * B - 0.05, () => this.#endShow()); // cards that were already face-up get no cardsHidden
  }

  /** It is slapped on a card, and only then is the card worth something else. */
  #stick({ by, seat, cardId, amount }: EventOf<'contractStuck'>): void {
    this.#arrange();
    const waiting = this.#sticking;
    const from = seatSpot(this.#place(by), this.bounds);
    const land = (): void => {
      const card = this.#cards.get(cardId);
      if (waiting) this.#sticking = null;
      this.#arrange();
      if (!card) return;
      const at = { x: card.slab.x.to, y: card.slab.y.to };
      card.slap();
      card.slab.juice(1.5);
      card.slab.hit([1, 0.5, 0.75], 1);
      this.fx.burst(at, HEARTS, 26, 150);
      const mine = this.#place(seat) === 'me';
      this.fx.say({ x: at.x, y: at.y - (mine ? 80 : 40) }, vi.shouts.stuck(amount), { size: 2, colour: amount < 0 ? C.red : amount > 0 ? C.gold : C.pink }, 1, 14);
      this.fx.rumble(0.3);
      sfx.play('boost');
    };
    const target = this.#cards.get(cardId)?.slab;
    if (!waiting || !target) return land();
    sfx.play('whoosh');
    this.#carry({ x: from.x - FRAME.w / 2, y: from.y - 12 }, { x: target.x.to - 12, y: target.y.to }, 1.5 * B, () => this.#sticking === waiting && land());
  }

  /** A chain pulls the card to its new owner. */
  #drag(cardId: number, to: Point): void {
    const card = this.#cards.get(cardId);
    if (!card || isCalm()) return;
    const links = Array.from({ length: 26 }, () => this.#signs.addChild(new Sprite({ texture: link(), anchor: 0.5 })));
    this.#act(0.75, (t) => {
      const [x, y] = [card.slab.x.x, card.slab.y.x];
      const angle = Math.atan2(to.y - y, to.x - x);
      const count = Math.floor(Math.hypot(to.x - x, to.y - y) / 11);
      links.forEach((l, i) => {
        l.visible = i < count;
        l.position.set(to.x - Math.cos(angle) * i * 11, to.y - Math.sin(angle) * i * 11 + Math.sin(i * 1.3 + t * 30) * 1.5);
        l.rotation = angle + Math.PI / 2;
        l.alpha = 1 - Math.max(0, t - 0.8) * 5;
      });
    }, () => links.forEach((l) => l.destroy()));
  }

  /**
   * Her pictures go to the graphics chip ahead of time as well, and stay there as long as somebody has her skill. Otherwise the table would stop
   * for a moment just when she sets out, and again whenever nobody has seen her for a minute.
   */
  readonly #ready = new Set<Cast<string>>();
  #prepare(cast: Cast<string>, needed: boolean): void {
    if (this.#ready.has(cast) === needed) return;
    if (needed) this.#ready.add(cast);
    else this.#ready.delete(cast);
    void cast.load().then((art) => {
      if (!art) return void this.#ready.delete(cast);
      const wanted = this.#ready.has(cast);
      for (const source of new Set(Object.values(art).flatMap((list) => list.map((t) => t.source)))) {
        source.autoGarbageCollect = !wanted;
        if (wanted) this.#app.renderer.texture.initSource(source);
      }
    });
  }

  /** Where the maid comes from, and goes back to. */
  #maidHome: Point = { x: 0, y: 0 };
  #callMaid(cardId: number, by: Seat, how: 'comes' | 'late' | 'waiting' = 'comes'): void {
    this.#dropMaid();
    const card = how === 'late' ? this.#cards.get(cardId)?.slab : undefined;
    const { x, y } = seatSpot(this.#place(by), this.bounds);
    this.#maidHome = { x, y: y + 44 };
    this.#maid = new Maid(cardId, isCalm(), how === 'waiting', card ? { x: card.x.x, y: card.y.x } : null);
    this.#maid.place(this.bounds, this.scale, this.#maidHome);
    this.#maid.root.zIndex = 30; // in front of every hand, and behind the card she is after
    this.#focusLayer.addChild(this.#maid.root);
  }

  #dropMaid(): void {
    this.#maid?.destroy();
    this.#maid = this.#handled = null;
  }

  /** Chí Mạng: the card runs into the maid's blade. Everything stands still, and then it hangs in the air before her. */
  #parry(cardId: number): void {
    const maid = this.#maid;
    const slab = this.#cards.get(cardId)?.slab;
    if (!maid || !slab) return;
    maid.strike();
    sfx.play('parry');
    if (isCalm()) return;
    slab.x.snap(maid.spot.x);
    slab.y.snap(maid.spot.y);
    this.#still = EFFECTS.parry.freeze / 1000;
    this.#punch = 1;
    this.#after(this.#still, () => {
      if (this.#maid !== maid) return;
      this.fx.burst({ x: slab.x.x, y: slab.y.x }, [SKILL_COLOUR.beLai, C.white, C.cream], 34, 230);
      slab.flip.snap(slab.flip.to + Math.PI * 4);
      slab.x.kick(260);
      slab.y.kick(-520);
      slab.angle.kick(16);
      this.fx.rumble(0.55);
      this.#background.pulse = 0.9;
    });
  }

  /** Four blows, and the card lands with somebody else. It has been theirs since the first one, but nobody can tell yet. */
  #takeApart(e: EventOf<'cardMoved'>): void {
    const maid = this.#maid!;
    const calm = isCalm();
    const { blows, stop, thawed, gone } = comboBeats();
    const lit = [e.to];
    const scene: Scene = { lit, end: () => this.#light(scene, [], lit) };
    this.#scene = scene;
    this.#act(calm ? CALM.gone : gone + EFFECTS.combo.leave / 1000, () => {}, () => this.#scene === scene && this.#endScene());
    this.#light(scene, lit, lit);
    this.#veilTo(0.62);
    this.#arrange();
    const slab = this.#cards.get(e.cardId)?.slab;
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#scene === scene && run());
    if (!calm) {
      blows.forEach((at, i) => {
        const last = i === blows.length - 1;
        beat(at - 0.09, () => sfx.play('slash', i)); // the air comes before the steel
        beat(at, () => {
          if (!slab) return;
          slab.x.snap(maid.spot.x); // its spring is never quite there, and a blade has to hit something
          slab.y.snap(maid.spot.y);
          this.#still = last ? thawed - at : stop;
          this.#punch = last ? 1 : 0.35;
          if (last) return sfx.play('parry');
          slab.hit([0.6, 0.92, 1], 1);
          this.fx.burst({ x: slab.x.x, y: slab.y.x }, [SKILL_COLOUR.beLai, C.white, C.navy], 14, 150);
          slab.angle.kick(i % 2 ? -13 : 13);
          slab.scale.kick(3);
          if (i === 2) slab.flip.snap(slab.flip.to + Math.PI * 6); // up it goes
          this.fx.rumble(0.18);
        });
      });
    }
    const over = calm ? CALM.hand : thawed;
    beat(over, () => {
      if (slab && !calm) {
        this.fx.burst({ x: slab.x.x, y: slab.y.x }, [SKILL_COLOUR.beLai, C.white, C.cream], 40, 260);
        this.fx.rumble(0.6);
        this.#background.pulse = 1;
      }
      maid.card = this.#handled = null;
      this.#arrange();
      sfx.play('whoosh');
      if (calm) return this.fx.beam(seatSpot(this.#place(e.from), this.bounds), seatSpot(this.#place(e.to), this.bounds), SKILL_COLOUR.beLai);
      if (!slab) return;
      slab.angle.kick(20);
      this.#act(0.3, () => {
        this.fx.trail({ x: slab.x.x, y: slab.y.x }, SKILL_COLOUR.beLai);
        this.fx.trail({ x: slab.x.x + (Math.random() - 0.5) * 18, y: slab.y.x + (Math.random() - 0.5) * 18 }, C.white);
      }, () => {});
    });
    beat(over + 0.22, () => {
      this.#seats[e.to]?.slab.juice(1.2);
      this.#seats[e.to]?.slab.hit([0.45, 0.85, 1], 0.8);
      slab?.juice(1.1);
      if (!calm) this.fx.rumble(0.3);
      sfx.play('thud');
    });
  }

  #callGun(seat: Seat, how: 'comes' | 'volley' | 'guard'): void {
    this.#dropGun();
    this.#gun = new Gunslinger(seat, isCalm(), how);
    this.#gun.root.zIndex = 30; // in front of every hand
    this.#gun.place(this.bounds, this.scale, this.#place(seat));
    this.#seatLayer.addChildAt(this.#gun.root, 0);
    this.#focusLayer.addChild(this.#gun.light);
  }

  #dropGun(): void {
    this.#gun?.destroy();
    this.#gun = null;
  }

  /** If this is what she has come for, she stands between the two of them. */
  #gunEnters(a: Seat, b: Seat): void {
    const seat = this.#gun?.seat;
    if (seat === a || seat === b) this.#gun!.enter(this.#side(seat === a ? b : a));
  }

  /** Quyết Đấu: cards of her player come to the middle. The last shot blows them back into the deck, and those before it knock them about. */
  #shootAway(seat: Seat, ids: readonly number[], { fired, hits, stop, thawed }: Beats, leave: number): void {
    if (!this.#gun) this.#callGun(seat, 'guard');
    const gun = this.#gun!;
    const calm = isCalm();
    const hand = this.#view.table!.seats[seat]!.hand.filter((c) => ids.includes(c.id)).map(({ id, fake }) => ({ id, fake }));
    const scene: Scene = { lit: [], end: () => (this.#hanging.clear(), this.#light(scene, [], [seat])) };
    this.#scene = scene;
    this.#hanging = new Set(calm ? [] : ids);
    this.#act(thawed + leave / 1000, () => {}, () => this.#scene === scene && this.#endScene());
    this.#light(scene, [seat], [seat]);
    this.#veilTo(0.62);
    this.#arrange();
    const middle = volleyCards(1, this.bounds)[0]!;
    const mark = { x: middle.x, y: middle.y - middle.lift! };
    if (hits.length === 1) gun.fire(mark);
    else gun.aim(mark);
    const slabs = hand.flatMap(({ id }) => this.#cards.get(id)?.slab ?? []);
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#scene === scene && run());
    if (!calm) {
      beat(0.08, () => sfx.play('whoosh'));
      beat(EFFECTS.volley.arrive / 1000, () => sfx.play('gunSpin'));
      fired.forEach((at, i) => beat(at, () => sfx.play('shot', i === fired.length - 1 ? 2 : i)));
      hits.forEach((at, i) => beat(at, () => {
        const last = i === hits.length - 1;
        this.#still = last ? thawed - at : stop;
        this.#punch = last ? 1 : 0.4;
        for (const [n, slab] of slabs.entries()) {
          slab.hit(last ? [1, 0.9, 0.85] : [1, 0.45, 0.4], 1);
          if (last) continue;
          slab.x.kick(150 + n * 25);
          slab.y.kick((n % 2 ? 1 : -1) * (120 + i * 90));
          slab.angle.kick((n % 2 ? -1 : 1) * (12 + i * 5));
          slab.scale.kick(2);
        }
        this.fx.burst(mark, [SKILL_COLOUR.liDon, C.red, C.cream], last ? 0 : 16, 170);
        this.fx.rumble(last ? 0 : 0.25);
      }));
    } else beat(fired.at(-1)!, () => sfx.play('shot', 2));
    beat(thawed, () => {
      this.#hanging.clear();
      this.#blown = new Set(ids);
      this.#broken = hand.find((c) => c.fake)?.id ?? null; // that one has no deck to go back to
      this.#arrange();
      if (calm) return;
      for (const slab of slabs) {
        slab.x.kick(420 + Math.random() * 260);
        slab.y.kick(-180 - Math.random() * 320);
        slab.angle.kick((Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 14));
      }
      this.fx.burst(mark, [SKILL_COLOUR.liDon, C.red, C.cream, C.white], 46, 280);
      this.fx.rumble(0.65);
      this.#background.pulse = 1;
    });
  }

  /** Her player has won: a shot at the cards of whoever they have beaten. */
  #lastShot(gun: Gunslinger, loser: Seat, beat: (seconds: number, run: () => void) => void, from: number): void {
    const calm = isCalm();
    const { fired, hit, thawed } = lastShotBeats();
    const way = this.#side(loser);
    const spots = battleSpots(way, 1, this.bounds);
    const mark = { x: spots[0]!.x, y: spots[0]!.y - 12 };
    const slabs = this.#view.table!.seats[loser]!.hand.flatMap((c) => this.#cards.get(c.id)?.slab ?? []);
    beat(from, () => gun.shoot(mark));
    beat(from + fired, () => sfx.play('shot', 2));
    beat(from + hit, () => {
      for (const slab of slabs) slab.hit([1, 0.9, 0.85], 1);
      if (calm) return;
      this.#still = thawed - hit;
      this.#punch = 1;
    });
    if (!calm) beat(from + thawed, () => {
      for (const [i, slab] of slabs.entries()) {
        slab.x.kick(way * (1000 + i * 160));
        slab.y.kick(i % 2 ? 520 : -760);
        slab.angle.kick(way * (i % 2 ? -30 : 30));
        slab.flip.snap(slab.flip.to + Math.PI * 4);
      }
      this.fx.burst(mark, [SKILL_COLOUR.liDon, C.red, C.cream, C.white], 46, 280);
      this.fx.rumble(0.7);
      this.#background.pulse = 1;
    });
  }

  #callGrappler(seat: Seat): Grappler {
    this.#dropGrappler();
    const grappler = (this.#grappler = new Grappler(seat, isCalm()));
    grappler.root.zIndex = 30; // in front of every hand, and behind the card on her string
    grappler.front.zIndex = 50;
    this.#seatLayer.addChildAt(grappler.root, 0);
    this.#focusLayer.addChild(grappler.front, grappler.light);
    grappler.place(this.bounds, this.scale, this.#place(seat));
    return grappler;
  }

  /** On which side of a card in the middle she stands: out of its way, whether her player takes it or not. */
  #sideFor(owner: Seat, holder: Seat): Way {
    const [to, back] = [this.#place(owner), this.#place(holder)];
    if (this.#chemist && this.#place(this.#chemist.seat) === 'me') return -1; // the other side is taken
    return to === 'left' || (back === 'left' && to !== 'right') ? -1 : 1;
  }

  /** She sets out to stop a card. `due`: it is on its way from the deck, and she has so many seconds. Otherwise it lies somewhere already. */
  #callToCatch({ seat, cardId }: { seat: Seat; cardId: number }, holder: Seat, due: number | null): void {
    const view = this.#cards.get(cardId);
    const from = this.#lie(view && due === null ? view.spot : { ...deckSpot(this.bounds), size: 'small' });
    this.#callGrappler(seat).catch(cardId, this.#sideFor(seat, holder), from, due);
    if (due !== null) this.#flying.set(cardId, 'pulled');
    this.#after((due ?? GRAB.caught) - GRAB.caught + GRAB.thrown, () => sfx.play('whoosh'));
  }

  /** Đoạt Mệnh: the string closes around a card. Everything stands still, and then it hangs there and struggles. */
  #tieUp(cardId: number): void {
    const grappler = this.#grappler;
    if (grappler?.card !== cardId) return;
    this.#held.delete(cardId);
    this.#adrift = null;
    this.#flying.set(cardId, 'pulled');
    if (!grappler.holds) grappler.tie();
    this.#arrange();
    sfx.play('snatch');
    if (isCalm()) return;
    const { wrap, freeze } = EFFECTS.tie;
    this.#after(wrap / 1000, () => {
      if (this.#grappler !== grappler) return;
      this.#still = freeze / 1000;
      this.#punch = 0.5;
    });
    this.#after((wrap + freeze) / 1000, () => this.#grappler === grappler && this.#shatter(cardId, 26, 210, 0.4));
  }

  /** Pieces fly off a card that Đoạt Mệnh's string has hold of. */
  #shatter(cardId: number, count: number, power: number, rumble: number): void {
    const slab = this.#cards.get(cardId)?.slab;
    if (slab) this.fx.burst({ x: slab.x.x, y: slab.y.x - ABOVE }, [SKILL_COLOUR.latKeo, C.white, C.cream, C.navy], count, power);
    this.fx.rumble(rumble);
    this.#background.pulse = rumble * 1.5;
  }

  #dropGrappler(): void {
    this.#flying.clear();
    this.#grappler?.destroy();
    this.#grappler = null;
  }

  /** How a card lies there: the way it looks, wherever it hangs above the table. */
  #lie({ x, y, angle = 0, scale = 1, lift = 0, size = 'small' }: Spot): Lie {
    return { x, y: y - lift, w: CARD[size].w * scale, angle };
  }

  /**
   * Đoạt Mệnh: she takes a card for her player. If she gives another one for it, she has had this one on her string since it was drawn.
   * Nobody can tell yet whose they are.
   */
  #snatch(owner: Seat, pulled: Passed, given: Passed | null): void {
    const { table } = this.#view;
    const calm = isCalm();
    const grappler = this.#grappler?.leaves === false ? this.#grappler : this.#callGrappler(owner);
    /** How much of it has happened already. */
    const past = given ? GRAB.tight : 0;
    const lit = [pulled.from, pulled.to];
    const scene: Scene = {
      lit,
      end: () => {
        this.#flying.clear();
        this.#light(scene, [], lit);
        grappler.leave();
      },
    };
    this.#scene = scene;
    this.#act(GRAB.over - past, () => {}, () => this.#scene === scene && this.#endScene());
    this.#light(scene, lit, lit);
    this.#veilTo(0.5);
    this.#arrange();
    const route = ({ cardId, to }: Passed): { from: Lie; to: Lie } => {
      const { hand } = table!.seats[to]!;
      const spots = this.#handSpots(to, hand.length, hand.some((c) => c.faceUp));
      const view = this.#cards.get(cardId);
      const goal = this.#lie(spots[hand.findIndex((c) => c.id === cardId)]!);
      return { from: view ? this.#lie(view.spot) : goal, to: goal };
    };
    const pull = route(pulled);
    if (given) {
      if (!grappler.holds) grappler.tie({ card: pulled.cardId, side: this.#sideFor(owner, pulled.from) }); // it should be there already
      grappler.reel(pull.to, route(given));
      this.#flying.set(pulled.cardId, 'pulled');
    } else grappler.take(throwSpot(this.#place(pulled.from), this.#place(pulled.to), pull.from, this.bounds), pull);
    const victim = this.#seats[pulled.from]?.slab;
    const beat = (seconds: number, run: () => void): void => void (seconds >= past && this.#after(seconds - past, () => this.#scene === scene && run()));
    if (!calm) {
      beat(GRAB.thrown, () => sfx.play('whoosh'));
      beat(GRAB.caught, () => {
        this.#flying.set(pulled.cardId, 'pulled');
        sfx.play('snatch');
      });
      beat(GRAB.tight, () => {
        this.#punch = 0.35;
        this.#shatter(pulled.cardId, given ? 8 : 22, 190, 0.3);
      });
      beat(GRAB.pulls, () => {
        if (!given) victim?.angle.kick(6);
        this.#shatter(pulled.cardId, 10, 130, 0.2);
      });
      beat(GRAB.breaks, () => {
        this.#punch = 0.6;
        this.#shatter(pulled.cardId, 38, 260, 0.45);
      });
    }
    beat(GRAB.breaks, () => {
      this.#held.clear();
      if (given && !calm) this.#flying.set(given.cardId, 'given');
      this.#arrange();
      sfx.play('whoosh');
      if (!given && pulled.to === owner) {
        victim?.hit([1, 0.25, 0.3], 0.8);
        this.#about(owner, vi.shouts.robbed, { size: 2, colour: SKILL_COLOUR.latKeo }, 0.9, 8);
      }
      if (calm) this.fx.beam(seatSpot(this.#place(pulled.to), this.bounds), seatSpot(this.#place(pulled.from), this.bounds), SKILL_COLOUR.latKeo);
    });
    beat(GRAB.lands, () => {
      const landed = [...this.#flying.keys()].flatMap((id) => this.#cards.get(id) ?? []);
      this.#flying.clear();
      for (const view of landed) {
        view.slab.angle.snap(view.spot.angle ?? 0); // it has turned once all the way round
        view.slab.juice(0.8);
      }
      if (!calm) this.#shatter(pulled.cardId, 12, 120, 0.15);
      this.#arrange();
      this.#seats[pulled.to]?.slab.juice(0.8);
      this.#veilTo(0);
      sfx.play('card');
    });
  }

  /**
   * She stands there until the turn is over. Only while others need the middle of the table she is gone for a moment, or their cards would lie
   * in front of her face. In your own turn she stands far enough away from a card that is being stopped, but not from a battle.
   */
  #keepChemist(): void {
    const seat = this.#view.table?.chemist ?? null;
    const stopped = (this.#maid ?? this.#grappler) !== null;
    const guarded = this.#police?.away === true || this.#police?.waits === true;
    const crowded = seat !== null && (this.#doubted || this.#battle !== null || this.#seer !== null || this.#keeper !== null || this.#scene?.across === true || (stopped && guarded) || ((stopped || guarded) && (this.#lesson || this.#place(seat) !== 'me')));
    if (this.#chemist) {
      if (this.#chemist.seat === seat && !crowded) return;
      this.#chemist.leave();
      this.#aside = crowded;
    } else if (seat !== null && !crowded) this.#callChemist(seat, this.#aside ? 0 : null);
  }

  /** `delay`: in so many seconds she is there. null: she has been for a while. */
  #callChemist(seat: Seat, delay: number | null): void {
    this.#dropChemist();
    this.#aside = false;
    const chemist = (this.#chemist = new Chemist(seat, isCalm(), delay));
    chemist.root.zIndex = 30; // in front of every hand while she shoots
    chemist.front.zIndex = 40;
    chemist.flash.zIndex = 60;
    this.#seatLayer.addChildAt(chemist.root, 0);
    this.#focusLayer.addChild(chemist.front, chemist.flash);
    chemist.place(this.bounds, this.scale, this.#blastFrom(seat));
  }

  /** She stands in the middle of the table, so she makes room for everybody who has something to do there, and for a battle. Not while she is asked about her cards. */
  #keepSeer(): void {
    const { seat, held } = this.#view.table?.seer ?? { seat: null, held: 0 };
    const crowded = seat !== null && held === 0 && (this.#doubted || this.#battle !== null || this.#scene !== null || this.#maid !== null || this.#grappler !== null || this.#police !== null);
    if (this.#seer) {
      if (this.#seer.level !== 'back' || (this.#seer.seat === seat && !crowded)) return; // she finishes what she has begun
      this.#seer.leave();
      this.#offstage = crowded;
    } else if (seat !== null && !crowded) {
      this.#callSeer(seat, this.#offstage ? 0 : null);
      if (held > 0) this.#seer!.hold();
    }
  }

  /** `delay`: in so many seconds she is there. null: she has been for a while. */
  #callSeer(seat: Seat, delay: number | null): Seer {
    this.#dropSeer();
    this.#offstage = false;
    const seer = (this.#seer = new Seer(seat, isCalm(), delay));
    this.#seatLayer.addChildAt(seer.root, 0);
    seer.place(this.bounds, this.scale, seerSpot(this.bounds));
    return seer;
  }

  #dropSeer(): void {
    this.#seer?.destroy();
    this.#seer = null;
    this.film.set(false);
  }

  /** Tiên Tri: she looks into the future. When the light fades, the next cards lie next to her. */
  #foresee(seat: Seat): void {
    const seer = this.#seer?.seat === seat && !this.#seer.leaves ? this.#seer : this.#callSeer(seat, null);
    const sound = (at: number, id: SoundId, n = 0): Cue => ({ at, run: () => sfx.play(id, n) });
    const { eye, swings, over, whirls, bursts, beams, hits, stars, widens, shown } = VISION;
    this.#veilTo(0.5);
    seer.cast([
      sound(eye, 'seerEye'), sound(bursts - THEME, 'seerTheme'), sound(swings - 50, 'seerSwing'), sound(over + 20, 'seerSwing', 1), sound(whirls[0] - 65, 'seerWhirl'), sound(whirls[1] - 60, 'seerWhirl', 1),
      sound(bursts - 620, 'seerGather'), sound(bursts - 35, 'seerBurst'), sound(beams, 'seerBeams'), sound(hits - 25, 'seerImpact'), sound(stars, 'seerZodiac'), sound(widens, 'seerLight'), sound(shown - 1000, 'seerShimmer'),
      { at: bursts, run: () => this.#jolt(0.35, 0.6) },
      { at: beams, run: () => this.#jolt(0.45, 0.8) },
      { at: hits, run: () => this.#jolt(0.6, 1) },
      { at: stars + STARS_HIT, run: () => this.#jolt(0.3, 0) },
      { at: shown, run: () => this.#layOut(seat) },
    ]);
    if (this.speed > HASTE) seer.skip(); // nobody who is that far behind has the time for a film
  }

  /** Like Tiên Tri's girl, she makes room for whoever has something to do in the middle. */
  #keepKeeper(): void {
    const seat = this.#view.table?.keeper ?? null;
    const crowded = seat !== null && (this.#doubted || this.#battle !== null || this.#scene !== null || this.#maid !== null || this.#grappler !== null || this.#police !== null);
    if (this.#keeper) {
      if (this.#keeper.level !== 'back' || (this.#keeper.seat === seat && !crowded)) return; // she finishes what she has begun
      this.#keeper.leave();
      this.#offstage = crowded;
    } else if (seat !== null && !crowded) this.#callKeeper(seat, this.#offstage ? 0 : null);
  }

  /** `delay`: in so many seconds she is there. null: she has been for a while. */
  #callKeeper(seat: Seat, delay: number | null): Keeper {
    this.#dropKeeper();
    this.#offstage = false;
    const keeper = (this.#keeper = new Keeper(seat, isCalm(), delay));
    this.#tableTop.addChildAt(keeper.behind, 1); // right in front of the background
    this.#seatLayer.addChildAt(keeper.root, 0);
    this.#curtain.addChild(keeper.over);
    keeper.place(this.bounds, this.scale, seerSpot(this.bounds));
    return keeper;
  }

  #dropKeeper(): void {
    this.#keeper?.destroy();
    this.#keeper = null;
    this.film.set(false);
  }

  /** Vùng Ký Ức: she turns back time. Her clock runs for as long as it takes until the last card of this hand is in the deck. */
  #turnBack(seat: Seat, hand: readonly TableCard[]): void {
    const keeper = this.#keeper?.seat === seat && !this.#keeper.leaves ? this.#keeper : this.#callKeeper(seat, null);
    const { flashes, film, scene, away } = TURN;
    const { ticks } = EFFECTS.turnBack;
    const flight = hand.reduce((sum, { id, fake }) => sum + playTime(fake ? { t: 'fakeBroken', seat, cardId: id } : { t: 'cardReturned', seat, cardId: id, to: 'bottom', reason: 'rewind' }), EFFECTS.standStill.gone);
    const sound = (at: number, id: SoundId, manner?: Manner): Cue => ({ at, run: () => sfx.play(id, 0, manner) });
    // Without the film there is only the storm. Nobody who is far behind has the time for one.
    const filmed = !isCalm() && MEMORY.texture !== null && this.speed <= HASTE;
    this.#veilTo(filmed ? 0.55 : 0);
    keeper.turn(flight, filmed, (stops) => [
      sound(0, 'memorySpark'), sound(flashes - 60, 'memoryFlash'), sound(film, 'memoryFilm'), ...[0, 1, 2].map((i) => sound(scene + (i * ticks) / 3, 'clockTick')),
      // It ends when the clock stops, so it begins when it is known how long that takes.
      ...[scene, away].map((at) => ({ at, run: () => void (keeper.cut === (at === away) && sfx.play('clockRewind', 0, { within: (stops - at) / 1000 / this.speed })) })),
      ...racing(stops).map((at) => sound(at, 'clockTick', { loud: 0.5, rate: 1.25 })),
      { at: flashes, run: () => this.#veilTo(0) },
    ]);
  }

  #jolt(rumble: number, pulse: number): void {
    this.fx.rumble(rumble);
    this.#background.pulse = Math.max(this.#background.pulse, pulse);
  }

  /** The cards lie there already. Whoever may not see them sees their backs. */
  #layOut(seat: Seat): void {
    const { peek, you } = this.#view;
    if (peek && this.#peeked.length === 0) this.#holdUp(peek);
    this.#arrange(); // a slow device may have been asked already
    if (seat !== you) this.fx.say({ x: deckSpot(this.bounds).x - 50, y: 60 }, `${this.#view.seats[seat]?.name ?? ''} ${vi.table.peeking}`, { colour: C.sky, align: 'right' }, 1.6, 6);
  }

  /** Her player has decided: the circle folds up into her orb, and the cards go back. */
  #closeCircle(): void {
    this.#seer!.close([{ at: FOLD.folds + 90, run: () => sfx.play('seerFold') }]);
  }

  /** You have seen enough of a film. The cards are there at once, but only for you. Returns false if there is nothing to skip. */
  skip(): boolean {
    if (this.#keeper?.covers) this.#keeper.skip();
    else if (this.#seer?.covers && this.#seer.age >= SKIPS) this.#seer.skip();
    else return false;
    for (const id of SEEN_ENOUGH) sfx.stop(id);
    return true;
  }

  /** Only the tutorial is for two. */
  get #lesson(): boolean {
    return this.#view.table!.seats.length === 2;
  }

  #blastFrom(seat: Seat): ReturnType<typeof blastSpot> {
    return blastSpot(this.#place(seat), this.bounds, this.#lesson);
  }

  #dropChemist(): void {
    this.#chemist?.destroy();
    this.#chemist = null;
  }

  /**
   * Giả Kim Thuật: the chemist shoots a card back into the deck. The rules have it there already, but on the table it stays in the hand until
   * she hits it, and nobody's total and no pile changes before it has landed.
   */
  #blast(seat: Seat, cardId: number): void {
    const { hand } = this.#view.table!.seats[seat]!;
    const view = this.#cards.get(cardId);
    if (this.#chemist?.seat !== seat) this.#callChemist(seat, null);
    const chemist = this.#chemist!;
    const calm = isCalm();
    const target = this.#target;
    const deck = target?.returns ? this.#lie({ ...deckSpot(this.bounds), size: 'small' }) : null;
    const scene: Scene = {
      lit: [],
      end: () => {
        this.#flying.delete(cardId);
        this.#target = null;
        for (const [i, d] of this.#deck.entries()) this.#cardLayer.addChild(d.root).zIndex = -10 + i;
      },
    };
    this.#scene = scene;
    const over = (target?.returns ? playTime({ t: 'cardReturned', seat, cardId, to: 'bottom', reason: 'blast' }) : playTime({ t: 'fakeBroken', seat, cardId, blast: true })) / 1000;
    this.#act(over - 0.03, () => {}, () => this.#scene === scene && this.#endScene());
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#scene === scene && run());
    const lie = this.#lie(view?.spot ?? deckSpot(this.bounds));
    chemist.blast(lie, deck);
    this.#veilTo(0.55);
    // The pile is in the light as well, because that is where the card goes.
    if (deck) for (const [i, d] of this.#deck.entries()) this.#focusLayer.addChild(d.root).zIndex = -4 + i;
    const others = hand.filter((c) => c.id !== cardId).flatMap((c) => this.#cards.get(c.id)?.slab ?? []);
    const at = { x: lie.x, y: lie.y };
    beat(BLAST.rises, () => sfx.play('sparkle'));
    beat(BLAST.shoots, () => sfx.play('whoosh'));
    beat(BLAST.hits, () => {
      sfx.play('thud');
      if (calm) return this.#gone(cardId, false); // it finds its way by itself, or breaks
      for (const slab of others) {
        const way = Math.sign(slab.x.to - lie.x) || 1;
        slab.x.kick(way * 120);
        slab.y.kick(-90);
        slab.angle.kick(way * 5);
      }
      this.fx.burst(at, [SKILL_COLOUR.traHang, C.white, C.cream, C.ink], 34, 240);
      this.fx.rumble(0.5);
      this.#punch = 0.5;
      this.#background.pulse = 0.9;
      view?.slab.hit([0.85, 0.7, 1], 1);
      if (!deck) return;
      this.#flying.set(cardId, 'blasted');
      view?.turn(false, 0.11);
      this.#held.set(cardId, null); // in no hand any more, and not in the deck yet
      this.#arrange();
    });
    beat(BLAST.turns, () => {
      sfx.play(deck ? 'whoosh' : 'sparkle');
      if (!deck && !calm) this.#gone(cardId, false); // it breaks, now that the explosion no longer hides that
    });
    if (deck && !calm) beat(BLAST.lands, () => {
      this.#gone(cardId, true);
      sfx.play('card');
      this.fx.burst({ x: deck.x, y: deck.y }, [SKILL_COLOUR.traHang, C.white, C.cream], 10, 90);
    });
  }

  /** The card that the chemist has shot at has left the hand for good. `landed`: she has seen it all the way to the deck. */
  #gone(cardId: number, landed: boolean): void {
    const view = this.#cards.get(cardId);
    this.#flying.delete(cardId);
    this.#held.clear();
    this.#target = null;
    if (view && landed) {
      this.#cards.delete(cardId); // it is one of the pile, and nobody can tell which
      view.destroy();
      for (const d of this.#deck) d.slab.scale.kick(2.2);
    }
    this.#veilTo(0);
    this.#arrange();
  }

  /** `waiting`: she has had it for a while. Otherwise she comes for it now. */
  #callPolice(seat: Seat, waiting: boolean): void {
    this.#dropPolice();
    this.#police = new Police(seat, isCalm(), waiting);
    this.#police.root.zIndex = 46; // in front of every hand, and of a card that has been stopped
    this.#police.flash.zIndex = 60;
    this.#focusLayer.addChild(this.#police.root, this.#police.flash);
    this.#placePolice();
    const view = this.#seats[seat];
    if (view?.look) this.#police.take(view.pieces());
  }

  #placePolice(): void {
    const police = this.#police;
    if (!police) return;
    const place = this.#place(police.seat);
    const held = this.#maid ? 'left' : !this.#grappler?.card ? null : this.#grappler.spot.x > this.bounds.w / 2 ? 'right' : 'left';
    const { x, y } = seatSpot(place, this.bounds);
    police.place(this.bounds, this.scale, cuffSpot(place, held, this.bounds), { x, y: y - RAISED });
  }

  #dropPolice(): void {
    this.#police?.destroy();
    this.#police = null;
    this.#emptied = false;
  }

  /** Tố Giác: she fetches the portrait of whoever has just used a skill. */
  #cuff(): void {
    const police = this.#police;
    if (!police) return;
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#police === police && police.waits && run());
    if (isCalm()) return;
    this.#veilTo(0.45);
    beat(CUFFS.throws, () => sfx.play('cuffThrow'));
    beat(CUFFS.clamps, () => {
      sfx.play('cuffSnap');
      this.fx.rumble(0.25);
    });
    beat(CUFFS.yanks, () => sfx.play('cuffPull'));
    beat(CUFFS.holds, () => this.#veilTo(0)); // now somebody has to choose a card
  }

  /** And if the skill is cancelled, she beats it to pieces. `tell` says so once it is back. */
  #wreck({ seat, skill }: EventOf<'skillCancelled'>, tell: () => void): void {
    const calm = isCalm();
    const police = this.#police;
    const scene: Scene = { lit: [], end: () => police && this.#police === police && police.away && this.#dropPolice() };
    this.#scene = scene;
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#scene === scene && run());
    const at = seatSpot(this.#place(seat), this.bounds);
    const landed = (): void => {
      const slab = this.#seats[seat]?.slab;
      this.#veilTo(0);
      this.fx.say({ x: at.x, y: at.y - RAISED }, vi.table.cancelled, { size: 3, colour: C.red }, 0.9, 6);
      sfx.play('error');
      tell();
      if (calm) return;
      slab?.angle.kick(5);
      slab?.y.kick(90);
      this.fx.burst(this.#crest(seat), [SKILL_COLOUR[skill], C.red, C.cream], 18, 140);
      this.fx.rumble(0.4);
      sfx.play('wreckLands');
    };
    if (calm) return beat(B, landed);
    this.#veilTo(0.5);
    beat(ARREST.hits, () => {
      sfx.play('tiger');
      this.fx.rumble(0.5);
      this.#punch = 0.7;
      this.#background.pulse = 0.9;
    });
    beat(ARREST.slams, () => sfx.play('slam'));
    beat(ARREST.erupts, () => {
      sfx.play('firePillar');
      this.fx.rumble(0.45);
      this.#punch = 0.4;
    });
    beat(ARREST.returns, () => sfx.play('wreckFlies'));
    beat(ARREST.lands, landed);
  }

  /** Everyone else is left in the dark. `among` are the ones who could stand in the light of this scene. */
  #light(scene: Scene, seats: readonly Seat[], among: readonly Seat[]): void {
    scene.lit = seats;
    for (const seat of among) {
      const layer = seats.includes(seat) ? this.#focusLayer : this.#seatLayer;
      const { root } = this.#seats[seat]!;
      if (this.#entrance?.seat !== seat && root.parent !== layer) layer.addChild(root);
    }
  }

  /** Án Tử: see `Reaper` for what she does. The cards do what they do when her blade comes down, and not before. */
  #execute(e: EventOf<'scytheSwung'>): void {
    const b = this.bounds;
    const calm = isCalm();
    const at = reaperBeats(e.checked.length);
    const hits = e.cuts.map((c) => c.seat);
    const reaper = new Reaper({
      bounds: b, pixel: this.scale, calm,
      from: waitSpot(this.#place(e.by), b),
      stops: e.checked.map((seat) => lookSpot(this.#place(seat), b)),
      hits: e.cuts.map(({ seat, cardId }) => this.#strikeSpot(seat, cardId, hits)),
    });
    const scene: Scene = { lit: [], across: true, end: () => (sfx.stop('step'), reaper.destroy(), light([])) };
    const light = (seats: readonly Seat[]): void => this.#light(scene, seats, e.checked);
    this.#scene = scene;
    reaper.root.zIndex = 30; // in front of every hand, and behind the cards she has cut off
    this.#focusLayer.addChild(reaper.root);
    this.#veilTo(0.66);
    if (calm) light(e.checked);
    this.#arrange();
    sfx.play('chains');
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#scene === scene && run());
    this.#act(at.gone, (_, age) => this.#scene === scene && reaper.update(age), () => this.#scene === scene && this.#endScene());
    if (!calm) {
      e.checked.forEach((seat, i) => beat(at.stops[i]! - 0.09, () => {
        light([seat]);
        this.#seats[seat]!.slab.juice(0.8);
        this.#arrange();
      }));
      if (at.stops.length > 0) {
        beat(0.1, () => sfx.play('step')); // one recording for the whole way
        beat(at.stops.at(-1)!, () => sfx.stop('step'));
      }
      beat(at.walked, () => (light([]), this.#arrange()));
      beat(at.vanished, () => (light(hits), this.#arrange()));
    }

    if (hits.length === 0) return beat(at.walked + 0.1, () => {
      const place = this.#place(e.checked.at(-1) ?? e.by);
      const { x, y } = lookSpot(place, b);
      const line = place === 'me' ? y - 112 : y + 20; // over her head when she stands right above your cards
      this.fx.say({ x: clamp(x, 130, b.w - 130), y: line }, vi.shouts.nobody, { size: 2, colour: SKILL_COLOUR.chemDau, maxWidth: 240 }, 1.3, 6);
    });
    beat(at.struck - 0.12, () => sfx.play('slash')); // the air comes before the steel
    beat(at.struck, () => {
      for (const { cardId } of e.cuts) {
        const slab = this.#cards.get(cardId)?.slab;
        if (calm && slab) [slab.outline.on, slab.outline.colour] = [true, [1, 0.25, 0.3]];
        else slab?.hit([1, 1, 1], 1);
      }
      if (!calm) this.#still = EFFECTS.scythe.freeze / 1000;
    });
    beat(at.thawed + (calm ? 0.3 : 0), () => {
      const cut = e.cuts.map((c) => this.#cards.get(c.cardId)?.slab);
      this.#held.clear();
      this.#arrange();
      if (calm) return;
      for (const slab of cut) {
        if (!slab) continue;
        this.fx.burst({ x: slab.x.x, y: slab.y.x }, [SKILL_COLOUR.chemDau, C.red, C.cream], 18, 170);
        slab.lift.kick(520);
        slab.angle.kick(14);
      }
      this.fx.rumble(0.5);
    });
    beat(at.thawed + 0.35, () => sfx.play('card'));
  }

  /** In front of the card she cuts, on the side where there is room for her. */
  #strikeSpot(seat: Seat, cardId: number, hits: readonly Seat[]): Stand {
    const b = this.bounds;
    const place = this.#place(seat);
    const card = this.#cards.get(cardId)?.slab;
    const [x, y] = card ? [card.x.to, card.y.to] : [seatSpot(place, b).x, seatSpot(place, b).y];
    const far = reach(this.scale);
    const crowded = hits.some((other) => this.#place(other) === 'right'); // that one would stand where she does
    const usual = place === 'left' || (place === 'top' && !crowded) ? -1 : 1;
    const fits = (way: Way): boolean => x - way * far > 40 && x - way * far < b.w - 40;
    const way = fits(usual) ? usual : usual === 1 ? -1 : 1;
    const { h } = CARD[place === 'me' ? 'big' : 'small'];
    return { x: x - way * far, y: clamp(y + h / 2 + 12, 150, b.h - 8), way };
  }

  #endScene(): void {
    this.#still = 0;
    const scene = this.#scene;
    this.#scene = null;
    const waiting = this.#held.size > 0;
    this.#held.clear();
    if (this.#maid?.done) this.#dropMaid();
    if (scene) {
      scene.end();
      this.#veilTo(0);
    }
    if ((scene || waiting) && this.#view.table) this.#arrange();
  }

  /** Biến Hình: she swings her wand, a trail of stars finds its way to a hand, and there is one more card in it, or a card that used to be another one. */
  #conjure(e: EventOf<'fakeAdded' | 'cardTransformed'>): void {
    const { hand: cards } = this.#view.table!.seats[e.seat]!;
    const place = this.#place(e.seat);
    const at = cards.findIndex((c) => c.id === e.cardId);
    const spot = this.#handSpots(e.seat, cards.length, cards.some((c) => c.faceUp))[at]!;
    const high = place === 'me' ? 92 : 26;
    /** Where the card appears: right above its place, and on the screen. */
    const hand = { x: spot.x, y: Math.max(44, spot.y - high) };
    const { wand: swing, trail, spin, land } = EFFECTS.star;
    const [cast, there, down] = [swing / 1000, (swing + trail) / 1000, (swing + trail + spin) / 1000];
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#cards.has(e.cardId) || this.#held.has(e.cardId) ? run() : undefined);
    const by = this.#view.table!.seats.findIndex((s) => s.skill === 'bienHinh');
    const calm = isCalm();
    const middle = arena(this.bounds);
    const root = this.#signs.addChild(new Container({ x: middle.x, y: middle.y }));
    for (const [size, tint] of [[4, C.ink], [2, C.pink]] as const) {
      const edge = root.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(tint), anchor: 0.5 }));
      edge.setSize(PORTRAIT.w + size * 2, PORTRAIT.h + size * 2);
    }
    const stick = new Sprite({ texture: wand(), anchor: { x: 0.5, y: 0.95 }, position: { x: 44, y: 34 }, scale: 1.2 });
    void portraitTexture(this.#face(Math.max(0, by))).then((texture) => {
      if (root.destroyed) return;
      root.addChild(new Sprite({ texture, anchor: 0.5 })).setSize(PORTRAIT.w, PORTRAIT.h);
      root.addChild(stick);
    });
    const tip = { x: middle.x + 66, y: middle.y - 20 };
    let drawn = 0;
    this.#act(down, (_, age) => {
      root.alpha = calm ? Math.min(1, age * 4, (down - age) * 4) : Math.min(1, (down - age) * 6);
      if (calm) return;
      root.scale.set(Math.max(0.01, popIn(age / 0.22)));
      stick.rotation = -0.9 + 1.7 * popIn(clamp((age - 0.18) / 0.27, 0, 1));
      // A ribbon that winds around the line from the wand to the hand, with stars in it.
      for (const goal = clamp((age - cast) / (there - cast), 0, 1); drawn < goal; drawn += 0.035) {
        const along = { x: tip.x + (hand.x - tip.x) * drawn, y: tip.y + (hand.y - tip.y) * drawn - Math.sin(drawn * Math.PI) * 46 };
        const wave = Math.sin(drawn * 16) * 9;
        this.fx.trail({ x: along.x, y: along.y + wave }, C.pink);
        this.fx.trail({ x: along.x, y: along.y - wave }, C.violet);
        this.fx.stars(along, STARS, 1, 16);
      }
    }, () => root.destroy({ children: true }));
    beat(cast, () => sfx.play('sparkle'));
    beat(there, () => {
      this.#held.delete(e.cardId);
      this.#arrange();
      const card = this.#cards.get(e.cardId);
      if (!card) return;
      const { slab } = card;
      if (calm) {
        for (const s of [slab.x, slab.y, slab.scale]) s.snap(s.to);
        this.#act(0.4, (t) => !card.root.destroyed && (card.root.alpha = t), () => {});
        return;
      }
      slab.x.snap(hand.x);
      slab.y.snap(hand.y);
      slab.flip.snap(slab.flip.to + Math.PI * 6);
      slab.lift.kick(500);
    });
    beat(down, () => {
      const slab = this.#cards.get(e.cardId)?.slab;
      if (!slab || calm) return;
      this.fx.stars({ x: slab.x.to, y: slab.y.to }, STARS, 20, 105);
      slab.hit([1, 0.85, 0.97], 0.8);
      slab.juice(1.2);
      this.fx.rumble(land / 1500);
    });
  }

  /** A few words beside the deck. */
  #atDeck(text: string): void {
    this.fx.say({ x: deckSpot(this.bounds).x - 24, y: 60 }, text, { colour: SKILL_COLOUR.gatGio, align: 'right' }, 0.9, 6);
  }

  /** A card comes out from under the deck. */
  #pullOut(card: CardView): void {
    const { slab, root } = card;
    const { to } = slab.y;
    slab.y.snap(deckSpot(this.bounds).y + 14);
    slab.y.to = to;
    root.zIndex = -20;
    this.#after(0.14, () => this.#arrange());
    for (const d of this.#deck) d.slab.lift.kick(150);
    this.#atDeck(vi.table.fromBottom);
  }

  /** Points leave one of the two cards held up, and land on the other. */
  #lend(e: EventOf<'pointsLent'>): void {
    this.#arrange();
    const [from, to] = [this.#cards.get(e.from.cardId), this.#cards.get(e.to.cardId)];
    if (!from || !to) return;
    const middleOf = ({ slab }: CardView): Point => ({ x: slab.x.to, y: slab.y.to });
    const [a, b] = [middleOf(from), middleOf(to)];
    const apart = Math.sign(b.x - a.x) * 16; // side by side, the two words need more room than the cards
    from.slab.hit([1, 0.25, 0.3], 1);
    from.slab.angle.kick(-4);
    this.fx.say({ x: a.x - apart, y: a.y - 60 }, vi.shouts.lent(e.amount), { size: 2, colour: C.red }, 1, 10);
    this.fx.beam(a, b, SKILL_COLOUR.choVay);
    for (let i = 0; i < e.amount; i++) this.#after((0.5 + i / 4) * B, () => sfx.play('coin', i));
    this.#after(1.5 * B, () => {
      to.slab.juice(1.5);
      to.slab.hit(WARM, 1);
      this.fx.say({ x: b.x + apart, y: b.y - 60 }, vi.shouts.boosted(e.amount), { size: 2, colour: C.gold }, 0.85, 14);
      this.fx.burst(b, [C.gold, C.jade, C.cream], 26, 150);
      this.fx.rumble(0.25);
    });
    this.#after(4 * B - 0.05, () => this.#endShow()); // cards that were already face-up get no cardsHidden
  }

  /** Whoever gets to pick from the middle sees nothing else. */
  #chooseFromPool(on: boolean): void {
    if (on === this.#choosing) return;
    this.#choosing = on;
    this.#veilTo(on ? 0.5 : 0);
    if (!on) this.#dismiss('pool');
  }

  /** The new cards take the place of the pile, which nobody can follow with their eyes, and then go to their owners. */
  #shuffle(ids: readonly number[]): void {
    const spots = poolSpots(ids.length, true, this.bounds);
    ids.forEach((id, i) => {
      const { slab } = this.#cards.get(id)!;
      slab.x.snap(spots[i]!.x);
      slab.y.snap(spots[i]!.y);
    });
    const deal = (): void => {
      this.#endShuffle();
      for (const id of ids) this.#cards.get(id)?.slab.juice(0.8);
      sfx.play('card');
    };
    if (ids.length === 1) return deal(); // nothing to mix it up with
    const mixing = (this.#shuffling = new Set(ids));
    this.#arrange();
    for (let i = 0; i < 8; i++) this.#after((i / 4) * B, () => sfx.play('flip', i));
    this.#act(2 * B, (_, age) => {
      if (this.#shuffling !== mixing) return;
      ids.forEach((id, i) => {
        const turn = age * 14 + (i / ids.length) * Math.PI * 2;
        const slab = this.#cards.get(id)?.slab;
        if (!slab) return;
        slab.x.to = spots[i]!.x + Math.cos(turn) * 17;
        slab.y.to = spots[i]!.y + Math.sin(turn) * 6;
      });
    }, () => this.#shuffling === mixing && deal());
  }

  #endShuffle(): void {
    if (this.#shuffling.size === 0) return;
    this.#shuffling = new Set();
    this.#arrange();
  }

  #travel(ids: readonly number[]): void {
    this.#arrange();
    for (const id of ids) {
      const card = this.#cards.get(id);
      if (!card) continue;
      card.slab.lift.kick(420);
      card.slab.juice(0.8);
      card.root.zIndex += 60;
    }
    sfx.play('whoosh');
  }

  #reveal(e: EventOf<'cardsRevealed'>, handAt: (seat: Seat) => Point, name: (seat: Seat) => string): void {
    const delays = new Map(e.cards.map((c, i) => [c.cardId, (i / 4) * B]));
    if (e.reason === 'skill') {
      this.#showing = e.cards.map((c) => c.cardId);
      this.#veilTo(0.5);
      // Whose card is whose, written on the outer side of each.
      showSpots(e.cards.length, this.bounds).forEach(({ x, y }, i) => {
        const left = i < e.cards.length / 2;
        this.#sign(name(e.cards[i]!.seat), { x: x + (left ? -42 : 42), y: y - 16 }, { pop: true, align: left ? 'right' : 'left' }, 'show');
      });
    }
    this.#arrange(delays);
    e.cards.forEach((_, i) => this.#after((i / 4) * B, () => sfx.play('flip', i)));
    if (e.reason === 'expose') this.#about(e.cards[0]!.seat, vi.table.bared, { size: 2, colour: C.red }, 1.3, 8);
    const { reason } = e;
    if (!isJackpot(reason)) return;

    const { seat } = e.cards[0]!;
    const { host, seats } = this.#view.table!;
    const wins = reason !== 'fiveCards' && seat === host && seats[seat]!.status === 'stood'; // dealt, which ends the round
    const middle = arena(this.bounds);
    this.#after(JACKPOT[reason] * B, () => {
      const width = this.bounds.w - 190;
      this.fx.say({ x: middle.x, y: middle.y - 50 }, name(seat), {}, 1.7, 4);
      this.fx.say(middle, vi.shouts.bonus[reason], { size: 4, colour: C.gold, wave: 2, maxWidth: width }, 1.7, 4);
      this.fx.say({ x: middle.x, y: middle.y + 47 }, wins ? vi.shouts.hostWins[reason] : vi.shouts[reason](), { size: 2, maxWidth: width }, 1.7, 4);
      const at = handAt(seat);
      this.fx.burst(at, [C.gold, C.red, C.jade, C.cream], 44, 190);
      this.fx.rumble(0.6);
      this.#background.pulse = 1.4;
      for (const c of e.cards) this.#cards.get(c.cardId)?.slab.juice(1.4);
      sfx.play('jackpot');
    });
  }

  // --------------------------------------------------------------- battles

  /** Lettering that stays up until its group is dismissed. */
  #sign(text: string, at: Point, look: TextLook, group: string): PixelText {
    const sign = this.#signs.addChild(new PixelText(text, look));
    sign.position.set(at.x, at.y);
    this.#act(Infinity, () => sign.update(this.#dt), () => sign.destroy({ children: true }), group);
    return sign;
  }

  #dismiss(group: string): void {
    const [out, stay] = [this.#acts.filter((a) => a.group === group), this.#acts.filter((a) => a.group !== group)];
    this.#acts = stay;
    for (const act of out) act.end();
  }

  #endShow(): void {
    if (this.#showing.length === 0) return;
    this.#showing = [];
    this.#dismiss('show');
    this.#veilTo(0);
    this.#arrange();
  }

  #battleSigns(name: (seat: Seat) => string): void {
    const { host, foe } = this.#battle!;
    for (const seat of [host, foe]) {
      const at = battleTitle(this.#side(seat), this.bounds);
      this.#sign(name(seat), { x: at.x, y: at.y - 24 }, { pop: true }, 'battle');
      this.#scores[seat] = this.#sign('?', at, { size: 3, pop: true }, 'battle');
    }
    const middle = arena(this.bounds);
    this.#sign(vi.table.vs, { x: middle.x, y: middle.y - (this.#gun?.fights ? 58 : 0) }, { size: 3, colour: C.red, wave: 1.5, pop: true }, 'battle');
  }

  /** Both hands count up card by card, then one side wins. Of a duel between two others nobody gets to see more than who that is. */
  #fight(e: Omit<EventOf<'battleResolved'>, 't' | 'hostValue' | 'foeValue'> & { hostValue: Secret<number>; foeValue: Secret<number> }): void {
    const { table } = this.#view;
    const battle = this.#battle;
    // On a slow device the battle can be over before the last of these are due.
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => battle && this.#battle === battle && run());
    // Of a halved hand the whole is counted first, and then it is cut.
    const sides = [
      { seat: e.host, final: e.hostValue },
      { seat: e.foe, final: e.foeValue },
    ].map(({ seat, final }) => {
      const { hand, halved, invincible } = table!.seats[seat]!;
      return { seat, final, half: halved && !invincible && final !== null ? battleValue(hand.map(played), true).total : null };
    }).map((s) => ({ ...s, hand: table!.seats[s.seat]!.hand, limit: s.half === null ? BUST_OVER : HALF_LIMIT }));
    const longest = Math.max(...sides.map((s) => s.hand.length));
    const pause = countPace(longest);
    for (let i = 0; i < longest; i++) {
      beat(B / 2 + i * pause, () => {
        for (const { seat, final, half, hand, limit } of sides) {
          const card = hand[i];
          if (!card) continue;
          this.#cards.get(card.id)?.slab.juice(0.9);
          if (final === null || !card.face) continue;
          const soFar = i === hand.length - 1 ? (half ?? battleValue(hand.map(played), false).value) : handValue(hand.slice(0, i + 1).map(played), limit);
          this.#scores[seat]?.set(String(soFar), soFar > limit ? C.red : C.cream);
        }
        sfx.play('count', i);
      });
    }
    const verdict = onBeat(B / 2 + longest * pause);
    const gun = this.#gun;
    if (gun?.fights && e.winner === gun.seat) this.#lastShot(gun, gun.seat === e.host ? e.foe : e.host, beat, onBeat(verdict + 0.15 + lastShotBeats().hit) - lastShotBeats().hit);
    else if (gun?.fights) beat(verdict + B, () => gun.sigh());
    beat(verdict, () => {
      for (const { seat, final, half, hand } of sides) {
        const won = e.winner === seat;
        const tie = e.winner === null;
        const at = battleTitle(this.#side(seat), this.bounds);
        const bust = final !== null && final > BUST_OVER;
        if (e.invincible?.includes(seat)) this.#scores[seat]?.set(vi.table.twoAces, C.gold);
        else if (final !== null) this.#scores[seat]?.set(half === null ? String(final) : vi.table.half(half, final), bust ? C.red : won ? C.gold : e.young.includes(seat) ? C.ash : C.cream);
        const verdict = bust ? vi.shouts.bust() : e.young.includes(seat) ? vi.shouts.young() : tie ? vi.table.tie : won ? vi.table.win : vi.table.lose;
        this.fx.say({ x: at.x, y: at.y + 122 }, verdict, { size: 2, colour: won ? C.gold : tie ? C.sky : C.ash, wave: won ? 2 : 0, maxWidth: 230 }, 1.7, 6);
        for (const card of hand) {
          const view = this.#cards.get(card.id);
          if (!view) continue;
          if (won) {
            view.slab.juice(1.5);
            view.slab.hit(WARM, 0.9);
          } else if (!tie) {
            view.slab.dim = 0.85;
            view.slab.angle.kick((Math.random() - 0.5) * 6);
          }
        }
        if (won) this.fx.burst({ x: at.x, y: at.y + 60 }, [C.gold, C.amber, C.cream], 40, 200);
      }
      this.fx.rumble(0.7);
      this.#background.pulse = 1;
      const { you } = this.#view;
      const mine = you === e.host || you === e.foe;
      sfx.play(e.winner === null ? 'tie' : !mine || e.winner === you ? 'hit' : 'lose');
    });
  }

  /** The loser of a duel is paying, and that ends the scene. */
  #paid = false;
  #endBattle(): void {
    if (!this.#battle) return;
    this.#battle = null;
    if (this.#gun?.fights) this.#gun.leave();
    this.#scores = {};
    this.#dismiss('battle');
    this.#veilTo(0);
    this.#background.mood = this.#view.table?.phase === 'players' ? 'players' : 'host';
    this.#arrange();
  }

  /** Points fly to the portrait, and the beads fill up when they land. */
  #gain(e: EventOf<'pointsGained'>, from: Point, to: Point): void {
    this.#shower(e.amount, this.#battle ? { ...battleTitle(this.#side(e.seat), this.bounds) } : from, to);
    this.#after(B, () => {
      this.#points[e.seat] = e.points;
      const seat = this.#seats[e.seat];
      seat?.slab.juice(1.2);
      seat?.slab.hit(WARM, 0.8);
      this.fx.say({ x: to.x, y: Math.max(54, to.y - 30) }, `+${e.amount}`, { size: 3, colour: C.gold }, 1, 20);
      // A tie pays both sides, the host first.
      if (this.#battle && (e.reason === 'battle' || e.seat === this.#battle.foe)) this.#endBattle();
      this.#arrange();
    });
  }

  /** One star for every point. */
  #shower(amount: number, start: Point, to: Point): void {
    for (let i = 0; i < Math.min(amount, 9); i++) {
      const star = this.#signs.addChild(new PixelText('★', { colour: C.gold }));
      const [sx, sy] = [start.x + (Math.random() - 0.5) * 50, start.y + (Math.random() - 0.5) * 26];
      const delay = (i / 4) * B;
      this.#act(B + delay, (t, age) => {
        const u = clamp((age - delay) / B, 0, 1);
        const ease = u * u * (3 - 2 * u);
        star.visible = age >= delay;
        star.position.set(sx + (to.x - sx) * ease, sy + (to.y - sy) * ease - Math.sin(u * Math.PI) * 46);
        star.rotation = u * 5;
      }, () => {
        star.destroy({ children: true });
        this.fx.burst(to, [C.gold, C.cream], 5, 80);
        sfx.play('coin', i);
      });
    }
  }

  // ------------------------------------------------------------ set pieces

  /**
   * A stripe across the table with the name of a skill, a shout and its girl. She stands on the lower edge of the stripe and rises
   * high above it.
   */
  #cutIn(e: EventOf<'skillUsed'>): void {
    const { seat, skill } = e;
    const b = this.bounds;
    const { x, y } = arena(b);
    const calm = isCalm();
    const root = this.#signs.addChild(new Container());
    const dusk = root.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), alpha: 0, x: -20, y: -20 }));
    dusk.setSize(b.w + 40, b.h + 40);
    // Squashed around its own middle to open and close like an eye.
    const band = root.addChild(new Container({ y, pivot: { x: 0, y } }));
    const stripe = (h: number, tint: string, dy: number): Sprite => {
      const s = new Sprite({ texture: Texture.WHITE, tint: hex(tint), anchor: 0.5 });
      s.setSize(b.w * 1.3, h);
      s.position.set(b.w / 2, y + dy);
      s.skew.x = -0.25;
      return band.addChild(s);
    };
    stripe(74, C.ink, 0);
    stripe(66, SKILL_COLOUR[skill], 0);
    stripe(4, C.white, -29).alpha = 0.45;
    stripe(20, C.ink, 21);
    const ground = y + 33;
    const girl = root.addChild(new Container());
    void cutIn(skill).then((texture) => {
      if (root.destroyed) return;
      const size = (ground - 8) / texture.height;
      // Her own shape in black behind her, or she would get lost in front of cards and portraits.
      girl.addChild(new Sprite({ texture, anchor: { x: 0.5, y: 1 }, scale: size, tint: 0, alpha: 0.6, x: -5 }), new Sprite({ texture, anchor: { x: 0.5, y: 1 }, scale: size }));
    });
    const words = { x: x + 104, maxWidth: b.w / 2 - 30 };
    const name = root.addChild(new PixelText(vi.skills[skill].name.toLocaleUpperCase('vi'), { size: 3, colour: C.cream, pop: true, maxWidth: words.maxWidth }));
    const line = root.addChild(new PixelText(vi.skills[skill].shout, { colour: C.cream, pop: true }));
    const LIFE = playTime(e) / 1000 - 0.05;
    this.#act(LIFE, (_, age) => {
      const enter = popIn(age / 0.2);
      const exit = clamp((age - LIFE + 0.16) / 0.16, 0, 1);
      dusk.alpha = 0.45 * clamp(age / 0.15, 0, 1) * (1 - exit);
      band.scale.y = Math.max(0.001, enter * (1 - exit));
      // Fast at first, then slower until it stands still. It never passes its place, so nothing is pulled back.
      const slide = calm ? 0 : (1 - clamp(age / 0.5, 0, 1)) ** 4 * -220 + exit * 260;
      girl.position.set(x - clamp(b.w * 0.24, 150, 210) + slide, ground);
      girl.alpha = Math.min(clamp(age / 0.1, 0, 1), 1 - exit);
      name.position.set(words.x - slide * 0.6, y - 10);
      line.position.set(words.x - slide * 0.9, y + 21);
      name.alpha = line.alpha = 1 - exit;
      name.update(this.#dt);
      line.update(this.#dt);
    }, () => root.destroy({ children: true }), 'stripe');
    this.#seats[seat]?.slab.juice(1.3);
    this.fx.rumble(0.25);
    this.#background.pulse = 0.8;
  }

  /** Somebody gets up, and everything else goes dark. What `beat` runs is dropped once it is over, which a slow device can be late for. */
  #enter(entrance: Entrance): (seconds: number, run: () => void) => void {
    this.#entrance = entrance;
    this.#arrange();
    this.#veilTo(0.7);
    return (seconds, run) => this.#after(seconds, () => this.#entrance === entrance && run());
  }

  /** Their hero comes to the middle of the table, larger than life, with the sun behind them. */
  #stepForward(entrance: Entrance, light: string): void {
    const b = this.bounds;
    const at = throneSpot(b, this.scale);
    entrance.forward = true;
    const sun = this.#focusLayer.addChild(new Sprite({ texture: sunburst(), anchor: 0.5, tint: hex(light), alpha: 0, blendMode: 'add', zIndex: -1 }));
    sun.position.set(at.x, at.y);
    sun.scale.set((b.w / sun.texture.width) * 0.95);
    this.#act(Infinity, (_, age) => {
      sun.rotation = age * 0.25;
      sun.alpha = clamp((age - 0.45) * 3, 0, 1) * 0.8;
    }, () => sun.destroy(), 'throne');
    this.#focusLayer.addChild(this.#seats[entrance.seat]!.root);
    this.#arrange();
    sfx.play('whoosh');
  }

  /** The moment it was all for: a flash, sparks, and what it is in big letters below. */
  #present(seat: Seat, title: string, colours: readonly [string, ...string[]]): void {
    const at = throneSpot(this.bounds, this.scale);
    this.#arrange();
    const { slab } = this.#seats[seat]!;
    slab.hit(WARM, 1);
    slab.juice(1.1);
    this.fx.burst({ x: at.x, y: at.y - 20 }, colours, 60, 260);
    this.fx.rumble(0.5);
    this.#background.pulse = 1.3;
    this.#caption(title, 29, { size: 4, colour: colours[0], wave: 1.5 });
  }

  #caption(text: string, below: number, look: TextLook): PixelText {
    const at = throneSpot(this.bounds, this.scale);
    return this.#sign(text, { x: at.x, y: at.y + at.reach + below }, { pop: true, maxWidth: this.bounds.w - 40, ...look }, 'throne');
  }

  #goBack(entrance: Entrance): void {
    entrance.forward = false;
    this.#dismiss('throne');
    this.#veilTo(0);
    this.#arrange();
    sfx.play('whoosh');
  }

  /** A new host is crowned in front of everyone, and goes back to a gilded seat. */
  #enthrone(seat: Seat, line: string): void {
    const entrance: Entrance = { seat, forward: false, crowned: false, mask: null };
    const beat = this.#enter(entrance);
    beat((CROWNED - 2) * B, () => this.#stepForward(entrance, C.amber));
    beat(CROWNED * B, () => {
      entrance.crowned = true;
      this.#present(seat, vi.table.hostTitle, [C.gold, C.amber, C.cream, C.red]);
      sfx.play('crown');
    });
    beat(6 * B, () => this.#caption(line, 68, { size: 2 }));
    beat(12 * B, () => this.#goBack(entrance));
    beat(13 * B, () => this.#endEntrance());
  }

  /** Somebody is not who everyone thought. They step forward with the false skill, and it turns into the real one. */
  #unmask({ seat, skill, was }: EventOf<'unmasked'>): void {
    const entrance: Entrance = { seat, forward: false, crowned: true, mask: { skill: was, uses: DEFAULT_RULES.uses[was] } };
    const beat = this.#enter(entrance);
    let doubt: PixelText | undefined;
    beat(0, () => {
      this.#stepForward(entrance, SKILL_COLOUR[skill]);
      doubt = this.#caption(vi.shouts.suspicious, 29, { size: 2 });
    });
    beat(UNMASKED * B, () => {
      if (doubt) doubt.visible = false;
      entrance.mask = null;
      this.#present(seat, vi.skills[skill].name.toUpperCase(), [SKILL_COLOUR[skill], C.red, C.cream, SKILL_COLOUR[was]]);
      sfx.play('unmask');
    });
    beat((UNMASKED + 1) * B, () => this.#caption(vi.shouts.wasFake(vi.skills[was].name.toUpperCase()), 68, { size: 2 }));
    beat(8 * B, () => this.#goBack(entrance));
    beat(9 * B, () => this.#endEntrance());
  }

  #endEntrance(): void {
    if (!this.#entrance) return;
    const { seat } = this.#entrance;
    this.#entrance = null;
    this.#dismiss('throne');
    this.#veilTo(0);
    const view = this.#seats[seat];
    if (!view) return;
    view.slab.scale.to = 1;
    this.#seatLayer.addChild(view.root);
    if (this.#view.table) this.#arrange();
  }

  /** The next cards of the deck, for your eyes only. They stay up until `peek` is over. Somebody in disguise only sees their backs. */
  #holdUp(faces: readonly (Face | null)[]): void {
    if (faces.length === 0) return;
    const b = this.bounds;
    this.#veilTo(0.55);
    const spots = this.#peekSpots(faces.length);
    const laid = this.#laid;
    // Next to her nobody has to be told what they are, and somebody's name would be below it.
    if (!laid) this.#sign(vi.table.deckTop, { x: arena(b).x, y: spots[0]!.y - 84 }, { size: 2, colour: C.sky, pop: true, wave: 1 }, 'peek');
    this.#peeked = faces.map((face, i) => {
      const view = new CardView(laid ? spots[i]! : deckSpot(b), laid ? 'big' : 'small');
      view.face = face;
      view.root.eventMode = 'none';
      view.root.on('pointertap', () => this.#hooks.onPeeked(i));
      this.#focusLayer.addChild(view.root);
      this.#leaving.add(view);
      view.go(spots[i]!);
      if (laid) {
        view.turn(face !== null);
        for (const spring of [view.slab.scale, view.slab.lift]) spring.snap();
        if (face) view.slab.flip.snap(0);
        return view;
      }
      view.turn(face !== null, 0.2 + i * 0.15);
      this.#after(0.2 + i * 0.15, () => sfx.play('flip', i));
      return view;
    });
  }

  /** Tiên Tri's girl has laid them on the table, and they lie next to her. Chí Mạng's are held up in the middle. */
  get #laid(): boolean {
    return (this.#view.table?.seer?.held ?? 0) > 0;
  }

  #peekSpots(count: number): Spot[] {
    return this.#laid ? visionSpots(count, this.bounds) : showSpots(count, this.bounds);
  }

  /** Every place there is for the cards that somebody swaps. */
  #tradeSpots(swaps: Swaps): (Spot & { z: number })[] {
    const { slots } = swaps;
    const spots = this.#zoneSpots(swaps);
    return slots.map(({ zone }, i) => {
      const z = slots.slice(0, i).filter((s) => s.zone === zone).length;
      return { ...spots[zone][z]!, z };
    });
  }

  #zoneSpots({ seat, other, slots }: Swaps): Record<Zone, Spot[]> {
    const size = (zone: Zone): number => slots.filter((s) => s.zone === zone).length;
    return {
      hand: this.#handSpots(seat, size('hand') + this.#fixed(seat).length, this.#view.table!.seats[seat]!.hand.some((c) => c.faceUp)),
      theirs: courtSpots(size('theirs') + (other === null ? 0 : this.#fixed(other).length), this.bounds),
      top: rowSpots('top', size('top'), this.bounds),
      bottom: rowSpots('bottom', size('bottom'), this.bounds),
    };
  }

  /** What Xoá Sổ has erased cannot be swapped. It lies next to the cards that can. */
  #fixed(seat: Seat): TableCard[] {
    return this.#view.table!.seats[seat]!.hand.filter((c) => c.zero);
  }

  #fixedSpots(swaps: Swaps): (Spot & { id: number; zone: Zone; z: number })[] {
    const spots = this.#zoneSpots(swaps);
    return ([['hand', swaps.seat], ['theirs', swaps.other]] as const).flatMap(([zone, seat]) => {
      if (seat === null) return [];
      const before = swaps.slots.filter((s) => s.zone === zone).length;
      return this.#fixed(seat).map(({ id }, i) => ({ id, zone, ...spots[zone][before + i]!, z: before + i }));
    });
  }

  /** The empty places of the two rows. */
  #berths: Sprite[] = [];
  /** Chiếm Hữu: whose hand is held up, and the line above it. */
  #courting: Seat | null = null;
  #courtSign: PixelText | null = null;

  /** Somebody's hand is held up to choose from, or not any more. */
  #court(seat: Seat | null): void {
    if (seat === this.#courting) return;
    this.#courting = seat;
    this.#dismiss('court');
    this.#courtSign = null;
    this.#swapped = '';
    this.#veilTo(seat === null ? 0 : 0.55);
    if (seat === null) return;
    const { y } = courtSpots(1, this.bounds)[0]!;
    this.#courtSign = this.#sign('', { x: arena(this.bounds).x, y: y - 76 }, { size: 2, colour: C.pink, pop: true }, 'court');
  }

  /** The cards of the deck in their places, and what there is to say about the places themselves. The last card that was taken gets Duyên. */
  #layTrade({ other, slots, picked, came, open }: Swaps, places: readonly (Spot & { z: number })[]): void {
    const b = this.bounds;
    const fated = came.at(-1) ?? null;
    const at = (index: number): number => slots.findIndex(({ holds }) => holds !== null && 'index' in holds && holds.index === index);
    if (this.#peeked.length > 0 && this.#berths.length === 0) {
      this.#dismiss('peek');
      for (const zone of ['top', 'bottom'] as const) {
        const { x, y } = rowSpots(zone, this.#peeked.length, b)[0]!;
        const look = { colour: zone === 'top' ? C.sky : SKILL_COLOUR.tienTri, align: 'right', maxWidth: 84, pop: true } as const;
        this.#sign(vi.table.rows[zone], { x: x - 42, y: y + 12 }, look, 'peek'); // below the last lines of the log
        this.#sign(vi.table.rowOrder, { x: x - 42, y: y + 29 }, { ...look, colour: C.ash }, 'peek');
      }
      this.#berths = slots.flatMap(({ zone }, i) => {
        if (zone !== 'top' && zone !== 'bottom') return [];
        const place = this.#focusLayer.addChildAt(new Sprite({ texture: berth(), anchor: 0.5, zIndex: -1 }), 0);
        place.eventMode = 'static';
        place.cursor = 'pointer';
        place.on('pointertap', () => this.#hooks.onSlot(i));
        return [place];
      });
    }
    const rows = slots.flatMap(({ zone }, i) => (zone === 'top' || zone === 'bottom' ? [i] : []));
    this.#berths.forEach((place, k) => {
      const i = rows[k]!;
      place.position.set(places[i]!.x, places[i]!.y);
      place.tint = picked === i ? 0xffffff : 0x9aa4c8;
      place.eventMode = open && slots[i]!.holds === null ? 'static' : 'none';
    });
    this.#peeked.forEach((view, index) => {
      const i = at(index);
      const spot = places[i]!;
      if (open && view.root.eventMode !== 'static') view.slab.interactive();
      view.root.zIndex = slots[i]!.zone === 'hand' ? spot.z : 0;
      view.go(picked === i ? { ...spot, y: spot.y - 7, lift: 14 } : spot);
      view.slab.outline.on = open;
      view.slab.outline.colour = picked === i ? [1, 1, 1] : WARM;
      view.tie(index === fated);
    });
    if (this.#courtSign && other !== null) {
      const { table, seats } = this.#view;
      const cards = new Map(table!.seats.flatMap((s) => s.hand.map((c) => [c.id, c])));
      const hand = [...slots.flatMap(({ zone, holds }) => (zone === 'theirs' && holds && 'card' in holds ? [cards.get(holds.card)!] : [])), ...this.#fixed(other)];
      const known = hand.every((c) => c?.face);
      const { value } = known ? battleValue(hand.map(played), table!.seats[other]!.halved) : { value: 0 };
      const flaw = known ? flawOf(hand.map(played), value, leastOf(table!, other)) : null;
      const who = (seats[other]?.name ?? '').toLocaleUpperCase('vi');
      this.#courtSign.set(vi.table.handOf(who, known ? vi.table.points(value, flaw === 'young') : null), flaw === 'bust' ? C.red : C.pink);
    }
    const made = JSON.stringify(slots);
    const key = JSON.stringify([slots, b]);
    if (key === this.#swapped) return;
    const changed = this.#swapped !== '' && !this.#swapped.startsWith(`[${made},`);
    this.#swapped = key;
    this.#dismiss('fate');
    const home = fated === null ? null : places[at(fated)]!;
    if (home) this.#sign(vi.table.fate, { x: home.x, y: home.y + 26 }, { colour: '#ff5a6e', pop: true, maxWidth: 82 }, 'fate');
    if (changed) sfx.play('card');
    const fresh = fated !== null && fated !== this.#lastCame;
    this.#lastCame = fated;
    if (!changed || !fresh || !home || isCalm()) return;
    this.#after(0.16, () => this.fx.burst(home, [SKILL_COLOUR.tienTri, C.sky, C.cream], 9, 80));
  }
  /** Which card had Duyên when `#layTrade` last looked. */
  #lastCame: number | null = null;
  /** What `#layTrade` has shown last. */
  #swapped = '';
  /** Cards that you have swapped into your hand. They wait there until the table hears that they have been drawn. */
  #settled: CardView[] = [];
  /** The one of them that is about to get Duyên. It wears the thread already. */
  #fated: number | null = null;

  /** Whoever has swapped some of them keeps those. */
  #putBack(): void {
    this.#veilTo(0);
    this.#dismiss('peek');
    this.#dismiss('fate');
    this.#swapped = '';
    this.#lastCame = null;
    for (const place of this.#berths.splice(0)) place.destroy();
    this.#settled = this.#view.swaps?.came.map((index) => this.#peeked[index]!) ?? [];
    for (const card of this.#settled) [card.root.eventMode, card.slab.outline.on] = ['none', false];
    this.#toDeck(this.#peeked.splice(0).filter((card) => !this.#settled.includes(card)));
  }

  #toDeck(cards: readonly CardView[]): void {
    for (const card of cards) {
      card.turn(false);
      card.go({ ...deckSpot(this.bounds), size: 'small' });
    }
    this.#act(0.4, () => {}, () => cards.forEach((card) => this.#discard(card)));
  }

  #discard(card: CardView): void {
    this.#leaving.delete(card);
    card.destroy();
  }

  /** Cards drifting behind the menu. */
  ornaments(on: boolean): void {
    if (on === this.#ornaments.length > 0) return;
    if (!on) {
      for (const card of this.#ornaments.splice(0)) card.destroy();
      return;
    }
    const faces = [[1, 'H'], [13, 'S'], [12, 'D'], [11, 'C'], [10, 'H'], [7, 'S']] as const;
    this.#ornaments = faces.map(([rank, suit], i) => {
      const card = new CardView({ x: this.bounds.w / 2, y: this.bounds.h + 80 }, 'big');
      card.face = { rank, suit };
      card.turn(i !== 3, 0.3 + i * 0.12);
      card.slab.float = 2.2;
      card.slab.interactive('default');
      card.root.on('pointerover', () => (card.hover(true), card.slab.juice(1), sfx.play('card')));
      card.root.on('pointerout', () => card.hover(false));
      card.root.on('pointertap', () => card.turn(card.slab.flip.to !== 0));
      this.#cardLayer.addChild(card.root);
      return card;
    });
    this.#cardLayer.visible = true;
    this.#arrangeOrnaments();
  }

  #arrangeOrnaments(): void {
    const { w, h } = this.bounds;
    const spots = [[0.1, 0.3, -0.3], [0.9, 0.28, 0.28], [0.17, 0.74, 0.2], [0.84, 0.76, -0.22], [0.035, 0.6, 0.5], [0.965, 0.55, -0.5]] as const;
    this.#ornaments.forEach((card, i) => {
      const [x, y, angle] = spots[i]!;
      card.go({ x: x * w, y: y * h, angle, size: 'big', lift: 10 });
    });
    if (this.#ornaments.length > 0) this.#cardLayer.visible = true;
  }

  // ------------------------------------------------------------------ time

  #dt = 0;

  #after(seconds: number, run: () => void): void {
    this.#later.push({ at: this.#time + seconds, run });
  }

  #act(seconds: number, update: (t: number, age: number) => unknown, end: () => void, group?: string): void {
    const act = { age: 0, group, update: (age: number) => (update(Math.min(1, age / seconds), age), age < seconds), end };
    this.#acts.push(act);
    act.update(0);
  }

  /** The last beat they nodded to. */
  #nod = 0;
  #veilGoal = 0;
  #veilTo(alpha: number): void {
    this.#veilGoal = alpha;
  }

  /** The table moves with the music: a light behind it on every second beat, and everybody nods. Harder where a bar begins. */
  #dance(): void {
    const beat = isCalm() ? null : rhythm.beat();
    if (beat === null) return void (this.#background.beat = 0);
    const strong = beat % BAR < 2;
    this.#background.beat = Math.exp(-(beat % 2) * 1.8) * (strong ? 0.42 : 0.25);
    const now = Math.floor(beat / 2);
    if (now === this.#nod) return;
    this.#nod = now;
    const by = strong ? 1 : 0.6;
    for (const seat of this.#seats) seat.slab.scale.kick(0.45 * by);
    this.#deck.at(-1)?.slab.lift.kick(55 * by);
    for (const { slab } of this.#cards.values()) slab.lift.kick(38 * by);
  }

  #frame(real: number): void {
    const dt = real * this.speed;
    this.#dt = dt;
    this.#time += dt;
    const due = this.#later.filter((l) => l.at <= this.#time);
    this.#later = this.#later.filter((l) => l.at > this.#time);
    for (const { run } of due) run();
    const over = this.#acts.filter((a) => !a.update((a.age += dt)));
    this.#acts = this.#acts.filter((a) => !over.includes(a));
    for (const act of over) act.end();

    const frozen = this.#still > 0;
    if (!frozen) this.#dance();
    this.#still -= dt;
    const quick = frozen ? 0 : real * Math.min(2.5, this.speed);
    this.#omen?.idle(isCalm() ? 0 : this.#time - this.#omenSince);
    this.#maid?.update(dt);
    const gun = this.#gun;
    if (gun) {
      gun.update(dt);
      if (gun.gone) this.#dropGun();
      // Beside her player she stands behind the cards, and anywhere else in front of them.
      else if (gun.waits !== (gun.root.parent === this.#seatLayer)) gun.waits ? this.#seatLayer.addChildAt(gun.root, 0) : this.#focusLayer.addChild(gun.root);
    }
    const grappler = this.#grappler;
    if (grappler) {
      grappler.update(dt);
      if (grappler.gone) this.#dropGrappler();
      else if (grappler.aside !== (grappler.root.parent === this.#seatLayer)) grappler.aside ? this.#seatLayer.addChildAt(grappler.root, 0) : this.#focusLayer.addChild(grappler.root);
    }
    const police = this.#police;
    if (police) {
      police.update(dt);
      if (police.gone) this.#dropPolice();
      if (police.away !== this.#emptied) {
        this.#emptied = police.away;
        this.#arrange();
      }
    }
    this.#keepChemist();
    const chemist = this.#chemist;
    if (chemist) {
      chemist.update(dt);
      if (chemist.gone) this.#dropChemist();
      // As long as she stands there she is behind the cards and in the dark with everybody else. When she shoots she is in front of them.
      else if (chemist.busy === (chemist.root.parent === this.#seatLayer)) chemist.busy ? this.#focusLayer.addChild(chemist.root) : this.#seatLayer.addChildAt(chemist.root, 0);
    }
    this.#keepSeer();
    const seer = this.#seer;
    if (seer) {
      seer.update(dt, this.speed);
      const home = { back: this.#seatLayer, front: this.#focusLayer, top: this.#curtain }[seer.level];
      if (seer.gone) this.#dropSeer();
      else if (seer.root.parent !== home) home.addChildAt(seer.root, 0);
    }
    this.#keepKeeper();
    const keeper = this.#keeper;
    if (keeper) {
      keeper.update(dt, this.speed);
      const home = { back: this.#seatLayer, front: this.#focusLayer }[keeper.level];
      if (keeper.gone) this.#dropKeeper();
      else if (keeper.root.parent !== home) home.addChildAt(keeper.root, keeper.level === 'back' ? 0 : home.children.length);
    }
    this.film.set((this.#seer?.covers || this.#keeper?.covers) ?? false);
    for (const [id, which] of this.#flying) {
      const view = this.#cards.get(id);
      const lie = which === 'blasted' ? chemist?.card : grappler?.[which];
      if (!view || !lie) continue;
      const { slab, root, size } = view;
      slab.lift.snap(ABOVE);
      slab.x.snap(lie.x);
      slab.y.snap(lie.y + ABOVE);
      slab.angle.snap(lie.angle);
      slab.scale.snap(lie.w / CARD[size].w);
      root.zIndex = which === 'given' ? 44 : 45;
    }
    const caught = this.#maid && this.#maid.card !== null ? this.#cards.get(this.#maid.card)?.slab : undefined;
    if (caught) {
      const { spot, flash } = this.#maid!;
      [caught.x.to, caught.y.to] = [spot.x, spot.y];
      if (flash) caught.hit(flash, 1);
    }
    for (const card of [...this.#cards.values(), ...this.#leaving, ...this.#deck, ...this.#ornaments]) card.update(quick, this.#time);
    const now = performance.now();
    this.#seats.forEach((view, seat) => {
      const clock = this.#view.clocks.find((c) => c.seat === seat);
      const thought = this.#thinking?.seat === seat && this.#time < this.#thinking.until ? this.#thinking : null;
      // A bot has no clock to run out of, so its bar only shows that the table is waiting for it.
      const left = clock ? (clock.ends - now) / clock.ms : thought ? 1 - 0.45 * ((this.#time - thought.from) / (thought.until - thought.from)) : null;
      view.timer(left === null ? null : clamp(left, 0, 1));
      view.slab.angle.to = thought ? Math.sin(this.#time * 9) * 0.035 : 0;
      view.update(quick, this.#time);
    });
    this.#turnTag.update(real);
    this.#minigame.update(real, dt, now);
    this.fx.update(frozen ? 0 : dt);
    this.#veil.alpha += (this.#veilGoal - this.#veil.alpha) * Math.min(1, real * 9);
    this.#tableTop.visible = !this.#minigame.covers;
    if (this.#tableTop.visible) this.#background.update(real, this.#app.renderer);

    if (!frozen) this.#punch *= Math.exp(-dt * 11);
    const { x, y, angle } = this.fx.shake;
    this.#world.scale.set(this.scale * (1 + (this.fx.shakeOn ? this.#punch * 0.07 : 0)));
    this.#world.pivot.set(this.bounds.w / 2, this.bounds.h / 2);
    this.#world.rotation = angle;
    this.#world.position.set((this.bounds.w / 2 + x) * this.scale, (this.bounds.h / 2 + y) * this.scale);
  }

  /** What the player is being asked to pick. For tests. */
  wants(): { cards: number[]; seats: Seat[]; peeked: number[]; slots: number[]; chosen: number } {
    const { cards, targets, chosenCards, chosenSeats, swaps } = this.#view;
    const slots = swaps?.open ? swaps.slots.flatMap(({ holds }, i) => (holds ? [] : [i])) : [];
    return { cards: [...cards], seats: [...targets], peeked: swaps?.open ? [...this.#peeked.keys()] : [], slots, chosen: chosenCards.length + chosenSeats.length };
  }

  /** Where something is on the page, in CSS pixels. For tests. */
  locate(what: { card: number } | { seat: Seat } | { peeked: number } | { slot: number }): Point | null {
    if ('slot' in what) {
      const spot = this.#view.swaps && this.#tradeSpots(this.#view.swaps)[what.slot];
      return spot ? this.#onPage(spot) : null;
    }
    const slab = 'card' in what ? this.#cards.get(what.card)?.slab : 'peeked' in what ? this.#peeked[what.peeked]?.slab : this.#seats[what.seat]?.slab;
    return slab ? this.#onPage({ x: slab.x.to, y: slab.y.to }) : null;
  }

  #onPage({ x, y }: Point): Point {
    const css = this.scale / (this.#app.renderer.width / this.#app.canvas.getBoundingClientRect().width);
    return { x: x * css, y: y * css };
  }
}
