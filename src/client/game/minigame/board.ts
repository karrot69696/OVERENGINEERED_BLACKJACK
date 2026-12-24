/** What hangs over every minigame: the time that is left, who is in front, and what to do. */
import { Container, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../../engine/index.ts';
import { placesOf } from '../../../engine/minigames/index.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { C, hex } from '../art/palette.ts';
import type { Bounds } from '../layout.ts';
import { clamp, Spring } from '../spring.ts';
import { PixelText } from '../text.ts';
import { CLOCK, clockPlate, ROW, rowPlate } from './art.ts';
import type { Contest } from './contest.ts';
import { faceOf, type Person } from './cube.ts';

/** From here on the clock is red. */
const LATE = 5;

class TimeLeft {
  readonly root = new Container();
  readonly #text = new PixelText('');
  readonly #bar = new Sprite({ texture: Texture.WHITE });

  constructor() {
    const { w, bar } = CLOCK;
    const plate = new Sprite(clockPlate());
    this.#bar.position.set(bar.x, bar.y);
    this.#text.position.set(w / 2, 11);
    this.root.addChild(plate, this.#bar, this.#text);
    this.root.pivot.x = w / 2;
  }

  show(left: number, all: number): void {
    const seconds = Math.ceil(clamp(left, 0, all) / 1000);
    const late = seconds <= LATE;
    this.#text.set(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, late ? C.red : C.cream);
    this.#bar.setSize(Math.max(0.01, CLOCK.bar.w * clamp(left / all, 0, 1)), CLOCK.bar.h);
    this.#bar.tint = hex(late ? C.red : C.jade);
  }
}

interface Row {
  root: Container;
  text: PixelText;
  y: Spring;
}

/** One line for each player. They change places as the game goes on. */
class Ranking {
  readonly root = new Container();
  readonly #rows: Row[];

  constructor(people: readonly Person[], you: Seat | null) {
    this.#rows = people.map((person, seat) => {
      const root = new Container();
      const mark = new Sprite({ texture: Texture.WHITE, tint: hex(person.colour), x: 2, y: 3 });
      const face = new Sprite({ texture: faceOf(person), x: 6, y: 2 });
      const text = new PixelText('', { align: 'left' });
      mark.setSize(2, ROW.h - 6);
      face.setSize(ROW.h - 4);
      text.position.set(31, 11);
      root.addChild(new Sprite(rowPlate(seat === you)), mark, face, text);
      this.root.addChild(root);
      return { root, text, y: new Spring(seat * (ROW.h + 2), 2.4, 0.75) };
    });
  }

  /** `gone` are those nobody has heard of for a while. */
  show(scores: readonly number[], textOf: (score: number) => string, gone: readonly boolean[], dt: number): void {
    const places = placesOf(scores);
    const order = [...scores.keys()].sort((a, b) => places[a]! - places[b]! || a - b);
    this.#rows.forEach(({ root, text, y }, seat) => {
      y.to = order.indexOf(seat) * (ROW.h + 2);
      root.y = Math.round(y.step(dt));
      root.alpha = gone[seat] ? 0.45 : 1;
      text.set(textOf(scores[seat]!), places[seat] === 1 && scores[seat]! > 0 ? C.gold : C.cream);
    });
  }
}

export class Overhead {
  readonly root = new Container();
  readonly #clock = new TimeLeft();
  readonly #ranking: Ranking;
  readonly #how = new PixelText('', { align: 'center' });
  #second: number | null = null;

  constructor(people: readonly Person[], you: Seat | null) {
    this.#ranking = new Ranking(people, you);
    this.root.addChild(this.#ranking.root, this.#clock.root, this.#how);
  }

  /** `how` is where to say what to do. The clock hangs above that. */
  place({ left }: Bounds, how: { x: number; y: number }): void {
    this.#clock.root.position.set(Math.round(how.x), 6);
    this.#ranking.root.position.set(left + 6, 8);
    this.#how.position.set(Math.round(how.x), Math.round(how.y));
  }

  remind(text: string): void {
    this.#how.set(text);
  }

  show(contest: Contest, dt: number, now: number): void {
    const { game, playMs } = contest.game;
    const left = playMs - contest.elapsed(now);
    this.#clock.show(left, playMs);
    this.#tick(left);
    this.#ranking.show(contest.scores, vi.minigames[game].score, contest.lost, dt);
    this.#how.visible = contest.idle && left > 0;
    this.#how.alpha = left < playMs - 1500 ? 0.6 + Math.sin(now / 90) * 0.4 : 1; // somebody has not noticed that it is on
  }

  /** The last seconds can be heard. */
  #tick(left: number): void {
    const second = Math.ceil(left / 1000);
    if (second !== this.#second && second > 0 && second <= LATE) sfx.play('warn');
    this.#second = second;
  }
}
