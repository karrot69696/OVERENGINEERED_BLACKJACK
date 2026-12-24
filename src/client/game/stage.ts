/**
 * The canvas. It holds no rules: `show` lays the table out from the current
 * state and springs carry everything there, and `play` adds the drama for one
 * event on top.
 */
import { Application, Container, Sprite, Texture } from 'pixi.js';
import { BUST_OVER, handValue, type EventOf, type Face, type Seat, type Table, type TableEvent } from '../../engine/index.ts';
import type { SeatView as SeatInfo } from '../../protocol/messages.ts';
import { sfx } from '../audio/sfx.ts';
import { vi } from '../i18n/vi.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { C, hex } from './art/palette.ts';
import { sunburst } from './art/light.ts';
import { portrait } from './art/portraits.ts';
import { Background } from './background.ts';
import { CardView } from './cardView.ts';
import { Fx, type Point } from './fx.ts';
import {
  arena, battleSpots, battleTitle, deckSpot, mySpots, pickScale, placeOf, seatSpot, showSpots, theirSpots, throneSpot, type Bounds, type Place,
} from './layout.ts';
import { SeatView } from './seatView.ts';
import { clamp } from './spring.ts';
import { PixelText, popIn, type TextLook } from './text.ts';
import { TurnTag } from './turnTag.ts';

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
  /** The top of the deck, while you are being shown it. */
  peek: readonly Face[] | null;
  clocks: readonly { seat: Seat; ends: number; ms: number }[];
}

export interface StageHooks {
  onCard(id: number): void;
  onSeat(seat: Seat): void;
}

const NOTHING: StageView = {
  table: null, you: null, seats: [], plain: false, goal: 0, cards: new Set(), targets: new Set(), chosenCards: [], chosenSeats: [], about: null, peek: null, clocks: [],
};
const WARM: [number, number, number] = [1, 0.85, 0.35];
const COOL: [number, number, number] = [0.35, 0.8, 1];
/** Events that belong to a battle, or to cards held up for everyone, without ending it. */
const DURING_BATTLE = new Set<TableEvent['t']>(['cardsRevealed', 'battleResolved', 'pointsGained']);
const DURING_SHOW = new Set<TableEvent['t']>(['cardsRevealed', 'cardBoosted', 'thinking']);
/** Browsers draw nothing while their page is in the background. After this many milliseconds, what was missed is not worth showing. */
const AWAY = 1000;

interface Entrance {
  seat: Seat;
  /** In the middle of the table, or in their seat. */
  forward: boolean;
  crowned: boolean;
}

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
  readonly #background = new Background();
  readonly #seatLayer = new Container();
  readonly #cardLayer = new Container({ sortableChildren: true });
  readonly #totalLayer = new Container();
  readonly #veil = new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), alpha: 0 });
  readonly #focusLayer = new Container({ sortableChildren: true });
  readonly #signs = new Container();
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
  #battle: { host: Seat; foe: Seat } | null = null;
  /** Cards held up in the middle for everyone to see. */
  #showing: number[] = [];
  #scores: Partial<Record<Seat, PixelText>> = {};
  #ornaments: CardView[] = [];
  #thinking: { seat: Seat; from: number; until: number } | null = null;
  /** The new host, from the start of the round until they are back in their seat. */
  #entrance: Entrance | null = null;
  #peeked: CardView[] = [];

  private constructor(app: Application, hooks: StageHooks) {
    this.#app = app;
    this.#hooks = hooks;
    this.#world.addChild(
      this.#background.sprite, this.#seatLayer, this.#cardLayer, this.#totalLayer, this.#turnTag.root, this.#veil, this.#focusLayer, this.#signs, this.fx.root,
    );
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
    this.#placeDeck();
    this.#arrange();
    this.#arrangeOrnaments();
  }

  // ----------------------------------------------------------------- state

  show(view: StageView): void {
    this.#view = view;
    if (!view.table) this.#later = []; // it was all about cards that are gone now
    this.#arrange();
    if (view.peek && this.#peeked.length === 0) this.#holdUp(view.peek);
    if (!view.peek && this.#peeked.length > 0) this.#putBack();
  }

  /** Has every card of this hand arrived? */
  landed(seat: Seat): boolean {
    return this.#view.table?.seats[seat]?.hand.every((c) => this.#cards.get(c.id)?.landed) ?? true;
  }

  /** Forget anything in progress. Used when the whole table arrives at once. */
  reset(table: Table | null): void {
    this.#later = [];
    for (const act of this.#acts.splice(0)) act.end();
    this.#endBattle();
    this.#endShow();
    this.#endEntrance();
    for (const card of this.#peeked.splice(0)) this.#discard(card);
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
    const choosing = this.#view.cards.size > 0;
    const alive = new Set<number>();
    table.seats.forEach((s, seat) => {
      const place = this.#place(seat);
      const fighting = this.#battle !== null && (seat === this.#battle.host || seat === this.#battle.foe);
      const spots = fighting
        ? battleSpots(this.#side(seat), s.hand.length, b)
        : place === 'me'
          ? mySpots(s.hand.length, b)
          : theirSpots(place, s.hand.length, s.hand.some((c) => c.faceUp), b);
      s.hand.forEach((card, i) => {
        alive.add(card.id);
        const view = this.#cards.get(card.id) ?? this.#deal(card.id);
        const held = this.#showing.indexOf(card.id);
        const spot = held >= 0 ? showSpots(this.#showing.length, b)[held]! : spots[i]!;
        const chosen = this.#view.chosenCards.includes(card.id);
        const focus = fighting || held >= 0;
        const layer = focus ? this.#focusLayer : this.#cardLayer;
        if (view.root.parent !== layer) layer.addChild(view.root);
        view.show(card, seat === you, delays?.get(card.id));
        const about = card.id === this.#view.about;
        view.go(chosen ? { ...spot, y: spot.y - 7, lift: 8 } : about ? { ...spot, lift: 9, scale: 1.12 } : spot);
        view.root.zIndex = i + (view.hovered || about ? 50 : 0);
        const can = this.#view.cards.has(card.id);
        view.slab.outline.on = chosen || about || (can && (!focus || held >= 0));
        view.slab.outline.colour = chosen ? [1, 1, 1] : about ? COOL : WARM;
        view.slab.dim = choosing && !can && !focus && !about ? 0.75 : 0;
      });
      this.#seat(seat, place === 'me' ? 'right' : place === 'top' ? 'center' : place, fighting);
      this.#total(seat, spots, fighting || place === 'me');
    });
    for (const [id, card] of this.#cards) if (!alive.has(id)) this.#leave(id, card);
    this.#deckCount.set(String(table.deckCount));
    this.#deck.forEach((d, i) => (d.root.visible = table.deckCount > i * 8));
  }

  #seat(seat: Seat, side: 'left' | 'center' | 'right', fighting: boolean): void {
    const { table, seats, plain, goal, targets, chosenSeats } = this.#view;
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
    view.set({
      name: info?.name ?? '',
      portrait: info?.portrait ?? '',
      bot: info?.kind === 'bot',
      online: info?.online ?? true,
      skill: table!.round > 0 && !plain ? s.skill : null,
      uses: s.uses,
      points: this.#points[seat],
      goal,
      host: table!.round > 0 && seat === table!.host && entrance?.crowned !== false,
      acting: table!.turn === seat,
      battled: s.battled && table!.phase === 'host',
      status: s.status,
      bust: open && handValue(s.hand.map((c) => ({ face: c.face!, bonus: c.bonus }))) > BUST_OVER,
      snapshot: s.snapshot !== null,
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

  /** What is known of someone else's total, above their cards. */
  #total(seat: Seat, spots: readonly Point[], hide: boolean): void {
    const text = (this.#totals[seat] ??= this.#totalLayer.addChild(new PixelText('')));
    const { hand } = this.#view.table!.seats[seat]!;
    const seen = hand.flatMap((c) => (c.face ? [{ face: c.face, bonus: c.bonus }] : []));
    text.visible = !hide && seen.length > 0;
    if (!text.visible) return;
    const value = handValue(seen);
    const all = seen.length === hand.length;
    text.set(all ? vi.table.points(value) : `${value}+?`, all && value > BUST_OVER ? C.red : all ? C.gold : C.ash);
    const [first, last] = [spots[0]!, spots.at(-1)!];
    const raised = hand.some((c) => c.id === this.#view.about) ? 11 : 0;
    text.position.set((first.x + last.x) / 2, Math.min(first.y, last.y) - 30 - raised);
  }

  #deal(id: number): CardView {
    const from = deckSpot(this.bounds);
    const view = new CardView(from);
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
    root.on('pointertap', () => this.#hooks.onCard(id));
    return view;
  }

  /** Off the table: back to the deck, burning up on the way. */
  #leave(id: number, view: CardView): void {
    this.#cards.delete(id);
    this.#leaving.add(view);
    view.root.eventMode = 'none';
    view.hover(false);
    view.slab.outline.on = false;
    view.turn(false);
    view.go({ ...deckSpot(this.bounds), size: 'small' });
    this.#act(0.55, (t) => (view.slab.dissolve = Math.max(0, t * 1.5 - 0.5)), () => {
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
      return { x: s.x, y: s.y - (mine ? 40 : 10) };
    };
    const banner = (text: string, colour: string, life = 1.2, y = 0): void =>
      void this.fx.say({ x: middle.x, y: middle.y + y }, text, { size: 3, colour, wave: 1.2, maxWidth: b.w - 190 }, life, 4);
    if (!DURING_BATTLE.has(e.t)) this.#endBattle();
    if (!DURING_SHOW.has(e.t)) this.#endShow();
    this.#endEntrance();

    switch (e.t) {
      case 'roundStarted': {
        this.#background.mood = 'calm';
        this.#background.pulse = 1;
        sfx.play('shuffle');
        banner(vi.table.round(e.round), C.gold, 0.95);
        this.#enthrone(e.host, vi.shouts.newHost(name(e.host)));
        if (this.#view.plain) break;
        e.skills.forEach((skill, seat) =>
          this.#after(4.15 + seat * 0.16, () => {
            this.#seats[seat]?.slab.juice(0.9);
            this.fx.burst(this.#crest(seat), [SKILL_COLOUR[skill], C.cream], 8, 70);
            sfx.play('tick', seat * 2);
          }),
        );
        break;
      }
      case 'cardDrawn':
        this.#arrange();
        this.#deck.at(-1)?.slab.juice(0.5);
        sfx.play('card');
        if (e.reason === 'hit') this.#cards.get(e.cardId)?.slab.juice(0.5);
        break;
      case 'dealtBlackjack':
      case 'playStarted':
        break; // the cards turning over and the first turn say it better
      case 'turnStarted': {
        this.#arrange();
        this.#background.mood = e.role === 'host' ? 'host' : 'players';
        this.#background.pulse = 0.6;
        this.#seats[e.seat]?.slab.juice(1);
        const mine = e.seat === you;
        sfx.play(mine ? 'yourTurn' : 'turn');
        if (mine) banner(vi.shouts.yourTurn, C.gold, 1);
        else this.fx.say(middle, e.role === 'host' ? vi.shouts.hostTurn(name(e.seat)) : vi.shouts.turnOf(name(e.seat)), { size: 2, colour: e.role === 'host' ? C.red : C.cream, maxWidth: b.w - 190 }, 0.9, 6);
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
      case 'roundEnded':
        this.#arrange();
        banner(e.overtime ? vi.shouts.overtime : vi.shouts.roundOver, C.cream, 1.3);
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
        this.#arrange();
        sfx.play('whoosh');
        break;
      case 'cardMoved':
        this.#travel([e.cardId]);
        this.fx.beam(seatAt(e.from), seatAt(e.to), SKILL_COLOUR.beLai);
        break;
      case 'cardsSwapped':
        this.#travel([e.a.cardId, e.b.cardId]);
        break;
      case 'cardsHidden':
        this.#arrange();
        sfx.play('flip');
        break;
      case 'cardBoosted': {
        const card = this.#cards.get(e.cardId);
        this.#arrange();
        if (!card) break;
        card.slab.juice(1.5);
        card.slab.hit(WARM, 1);
        const at = { x: card.slab.x.x, y: card.slab.y.x };
        this.fx.say({ x: at.x, y: at.y - 60 }, vi.shouts.boosted(e.amount), { size: 2, colour: C.gold }, 1, 14);
        this.fx.burst(at, [C.gold, C.pink, C.cream], 26, 150);
        this.fx.rumble(0.3);
        sfx.play('boost');
        this.#after(1.05, () => this.#endShow()); // cards that were already face-up get no cardsHidden
        break;
      }
      case 'skillUsed':
        this.#arrange();
        if (e.mode === 'snapshot') break; // the snapshot itself is the show
        this.#cutIn(e.seat, vi.skills[e.skill].name.toUpperCase(), vi.skills[e.skill].shout, SKILL_COLOUR[e.skill]);
        for (const target of e.seats) {
          if (target === e.seat) continue;
          this.fx.beam(seatAt(e.seat), seatAt(target), SKILL_COLOUR[e.skill]);
          this.#after(0.3, () => (this.#seats[target]?.slab.juice(1), this.#seats[target]?.slab.hit([1, 1, 1], 0.7)));
        }
        sfx.play(e.skill);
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
      case 'cardPeeked': {
        const card = this.#cards.get(e.cardId);
        this.#arrange();
        card?.glance(0.75);
        card?.slab.juice(0.6);
        sfx.play('flip');
        break;
      }
      case 'deckPeeked':
        // Its owner is holding the cards already, see `peek`.
        if (!e.faces) this.fx.say({ x: deckSpot(b).x - 50, y: 60 }, `${nameOf(e.viewer)} ${vi.table.peeking}`, { colour: C.sky, align: 'right' }, 1.6, 6);
        break;
      case 'thinking':
        this.#thinking = { seat: e.seat, from: this.#time, until: this.#time + e.ms / 1000 };
        break;
      default:
        e satisfies never;
    }
  }

  #crest(seat: Seat): Point {
    const at = seatSpot(this.#place(seat), this.bounds);
    return { x: at.x - 30, y: at.y - 40 };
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
    const delays = new Map(e.cards.map((c, i) => [c.cardId, 0.05 + i * 0.09]));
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
    e.cards.forEach((_, i) => this.#after(0.05 + i * 0.09, () => sfx.play('flip', i)));
    if (e.reason !== 'blackjack' && e.reason !== 'fiveCards') return;

    const { seat } = e.cards[0]!;
    const { host, seats } = this.#view.table!;
    const wins = e.reason === 'blackjack' && seat === host && seats[seat]!.status === 'out';
    const middle = arena(this.bounds);
    this.#after(0.35, () => {
      const width = this.bounds.w - 190;
      this.fx.say({ x: middle.x, y: middle.y - 50 }, name(seat), {}, 1.7, 4);
      this.fx.say(middle, vi.shouts.bonus[e.reason as 'blackjack' | 'fiveCards'], { size: 4, colour: C.gold, wave: 2, maxWidth: width }, 1.7, 4);
      this.fx.say({ x: middle.x, y: middle.y + 47 }, wins ? vi.shouts.hostBlackjack : vi.shouts[e.reason as 'blackjack' | 'fiveCards'](), { size: 2, maxWidth: width }, 1.7, 4);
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
    this.#sign(vi.table.vs, arena(this.bounds), { size: 3, colour: C.red, wave: 1.5, pop: true }, 'battle');
  }

  /** Both hands count up card by card, then one side wins. */
  #fight(e: EventOf<'battleResolved'>): void {
    const { table } = this.#view;
    const battle = this.#battle;
    // On a slow device the battle can be over before the last of these are due.
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => battle && this.#battle === battle && run());
    const sides = [
      { seat: e.host, final: e.hostValue },
      { seat: e.foe, final: e.foeValue },
    ].map((s) => ({ ...s, hand: table!.seats[s.seat]!.hand }));
    const longest = Math.max(...sides.map((s) => s.hand.length));
    const pause = Math.min(0.17, 1 / longest);
    for (let i = 0; i < longest; i++) {
      beat(0.1 + i * pause, () => {
        for (const { seat, final, hand } of sides) {
          const card = hand[i];
          if (!card?.face) continue;
          const view = this.#cards.get(card.id);
          view?.slab.juice(0.9);
          const soFar = i === hand.length - 1 ? final : handValue(hand.slice(0, i + 1).map((c) => ({ face: c.face!, bonus: c.bonus })));
          this.#scores[seat]?.set(String(soFar), soFar > BUST_OVER ? C.red : C.cream);
        }
        sfx.play('count', i);
      });
    }
    beat(0.25 + longest * pause, () => {
      for (const { seat, final, hand } of sides) {
        const won = e.winner === seat;
        const tie = e.winner === null;
        const at = battleTitle(this.#side(seat), this.bounds);
        this.#scores[seat]?.set(String(final), final > BUST_OVER ? C.red : won ? C.gold : C.cream);
        const verdict = final > BUST_OVER ? vi.shouts.bust() : tie ? vi.table.tie : won ? vi.table.win : vi.table.lose;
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

  #endBattle(): void {
    if (!this.#battle) return;
    this.#battle = null;
    this.#scores = {};
    this.#dismiss('battle');
    this.#veilTo(0);
    this.#background.mood = 'host';
    this.#arrange();
  }

  /** Points fly to the portrait, and the beads fill up when they land. */
  #gain(e: EventOf<'pointsGained'>, from: Point, to: Point): void {
    const start = this.#battle ? { ...battleTitle(this.#side(e.seat), this.bounds) } : from;
    for (let i = 0; i < Math.min(e.amount, 9); i++) {
      const star = this.#signs.addChild(new PixelText('★', { colour: C.gold }));
      const [sx, sy] = [start.x + (Math.random() - 0.5) * 50, start.y + (Math.random() - 0.5) * 26];
      const delay = i * 0.05;
      this.#act(0.42 + delay, (t, age) => {
        const u = clamp((age - delay) / 0.42, 0, 1);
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
    this.#after(0.44, () => {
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

  // ------------------------------------------------------------ set pieces

  /** A stripe across the table with the hero, their skill and a shout. */
  #cutIn(seat: Seat, title: string, shout: string, colour: string): void {
    const b = this.bounds;
    const { y } = arena(b);
    // Squashed around its own middle to open and close like an eye.
    const root = this.#signs.addChild(new Container({ y, pivot: { x: 0, y } }));
    const stripe = (h: number, tint: string, dy: number): Sprite => {
      const s = new Sprite({ texture: Texture.WHITE, tint: hex(tint), anchor: 0.5 });
      s.setSize(b.w * 1.3, h);
      s.position.set(b.w / 2, y + dy);
      s.skew.x = -0.25;
      return root.addChild(s);
    };
    stripe(74, C.ink, 0);
    stripe(66, colour, 0);
    stripe(4, C.white, -29).alpha = 0.45;
    stripe(20, C.ink, 21);
    const name = root.addChild(new PixelText(title, { size: 3, colour: C.cream, pop: true, maxWidth: b.w - 260 }));
    const line = root.addChild(new PixelText(shout, { colour: C.cream, pop: true }));
    const hero = root.addChild(new Container());
    void portrait(this.#view.seats[seat]?.portrait ?? '').then((art) => {
      if (root.destroyed) return;
      const face = hero.addChild(new Sprite({ texture: Texture.from(art), anchor: 0.5 }));
      face.texture.source.scaleMode = 'nearest';
    });
    const LIFE = 0.95;
    this.#act(LIFE, (_, age) => {
      const enter = popIn(age / 0.2);
      const exit = clamp((age - LIFE + 0.16) / 0.16, 0, 1);
      root.scale.y = Math.max(0.001, enter * (1 - exit));
      const slide = (1 - enter) * -220 + exit * 260;
      hero.position.set(b.w / 2 - Math.min(190, b.w * 0.28) + slide, y - 7);
      hero.alpha = 1 - exit;
      name.position.set(b.w / 2 + 28 - slide * 0.6, y - 10);
      line.position.set(b.w / 2 + 28 - slide * 0.9, y + 21);
      name.alpha = line.alpha = 1 - exit;
      name.update(this.#dt);
      line.update(this.#dt);
    }, () => root.destroy({ children: true }));
    this.#seats[seat]?.slab.juice(1.3);
    this.fx.rumble(0.25);
    this.#background.pulse = 0.8;
  }

  /**
   * A new host. Their hero comes to the middle of the table, larger than life,
   * is crowned there, and goes back to a gilded seat.
   */
  #enthrone(seat: Seat, line: string): void {
    const b = this.bounds;
    const at = throneSpot(b, this.scale);
    const entrance: Entrance = (this.#entrance = { seat, forward: false, crowned: false });
    // On a slow device the next event can begin before the last of these are due.
    const beat = (seconds: number, run: () => void): void => this.#after(seconds, () => this.#entrance === entrance && run());
    this.#arrange();
    this.#veilTo(0.7);

    beat(0.75, () => {
      entrance.forward = true;
      const sun = this.#focusLayer.addChild(new Sprite({ texture: sunburst(), anchor: 0.5, tint: hex(C.amber), alpha: 0, blendMode: 'add', zIndex: -1 }));
      sun.position.set(at.x, at.y);
      sun.scale.set((b.w / sun.texture.width) * 0.95);
      this.#act(Infinity, (_, age) => {
        sun.rotation = age * 0.25;
        sun.alpha = clamp((age - 0.45) * 3, 0, 1) * 0.8;
      }, () => sun.destroy(), 'throne');
      this.#focusLayer.addChild(this.#seats[seat]!.root);
      this.#arrange();
      sfx.play('whoosh');
    });
    beat(1.4, () => {
      entrance.crowned = true;
      this.#arrange();
      const { slab } = this.#seats[seat]!;
      slab.hit(WARM, 1);
      slab.juice(1.1);
      this.fx.burst({ x: at.x, y: at.y - 20 }, [C.gold, C.amber, C.cream, C.red], 60, 260);
      this.fx.rumble(0.5);
      this.#background.pulse = 1.3;
      sfx.play('crown');
      this.#sign(vi.table.hostTitle, { x: at.x, y: at.y + at.reach + 29 }, { size: 4, colour: C.gold, wave: 1.5, pop: true, maxWidth: b.w - 40 }, 'throne');
    });
    beat(1.85, () => this.#sign(line, { x: at.x, y: at.y + at.reach + 65 }, { size: 2, pop: true, maxWidth: b.w - 40 }, 'throne'));
    beat(3.75, () => {
      entrance.forward = false;
      this.#dismiss('throne');
      this.#veilTo(0);
      this.#arrange();
      sfx.play('whoosh');
    });
    beat(4.1, () => this.#endEntrance());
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

  /** The next cards of the deck, for your eyes only. They stay up until `peek` is over. */
  #holdUp(faces: readonly Face[]): void {
    const b = this.bounds;
    this.#veilTo(0.55);
    const spots = showSpots(faces.length, b);
    this.#sign(vi.table.deckTop, { x: arena(b).x, y: spots[0]!.y - 78 }, { size: 2, colour: C.sky, pop: true, wave: 1 }, 'peek');
    this.#peeked = faces.map((face, i) => {
      const view = new CardView(deckSpot(b));
      view.face = face;
      view.root.eventMode = 'none';
      this.#focusLayer.addChild(view.root);
      this.#leaving.add(view);
      view.go(spots[i]!);
      view.turn(true, 0.2 + i * 0.15);
      this.#after(0.2 + i * 0.15, () => sfx.play('flip', i));
      return view;
    });
  }

  #putBack(): void {
    this.#veilTo(0);
    this.#dismiss('peek');
    const cards = this.#peeked.splice(0);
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

  #veilGoal = 0;
  #veilTo(alpha: number): void {
    this.#veilGoal = alpha;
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

    const quick = real * Math.min(2.5, this.speed);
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
    this.fx.update(dt);
    this.#veil.alpha += (this.#veilGoal - this.#veil.alpha) * Math.min(1, real * 9);
    this.#background.update(real, this.#app.renderer);

    const { x, y, angle } = this.fx.shake;
    this.#world.scale.set(this.scale);
    this.#world.pivot.set(this.bounds.w / 2, this.bounds.h / 2);
    this.#world.rotation = angle;
    this.#world.position.set((this.bounds.w / 2 + x) * this.scale, (this.bounds.h / 2 + y) * this.scale);
  }

  /** What the player is being asked to pick. For tests. */
  wants(): { cards: number[]; seats: Seat[]; chosen: number } {
    const { cards, targets, chosenCards, chosenSeats } = this.#view;
    return { cards: [...cards], seats: [...targets], chosen: chosenCards.length + chosenSeats.length };
  }

  /** Where something is on the page, in CSS pixels. For tests. */
  locate(what: { card: number } | { seat: Seat }): Point | null {
    const slab = 'card' in what ? this.#cards.get(what.card)?.slab : this.#seats[what.seat]?.slab;
    if (!slab) return null;
    const css = this.scale / (this.#app.renderer.width / this.#app.canvas.getBoundingClientRect().width);
    return { x: slab.x.to * css, y: slab.y.to * css };
  }
}
