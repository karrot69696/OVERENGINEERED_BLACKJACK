/** Who won: everyone stands on as many chips as they got points. The best one is shown last. */
import { Container, Sprite, Texture } from 'pixi.js';
import type { EventOf, Seat } from '../../../engine/index.ts';
import { placesOf } from '../../../engine/minigames/index.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { sunburst } from '../art/light.ts';
import { C, hex } from '../art/palette.ts';
import type { Fx } from '../fx.ts';
import type { Bounds } from '../layout.ts';
import { clamp, Spring } from '../spring.ts';
import { PixelText } from '../text.ts';
import { chip, METRE } from './art.ts';
import { Cube, type Person } from './cube.ts';

/** Cubes are larger here than in the race. */
const ZOOM = 1.7;
/** So much of a chip can be seen when another one lies on it. */
const STEP = 15;
/** When the last of them hears how it went, in seconds, and how long each better one waits after that. */
const FIRST = 0.8;
const NEXT = 0.55;

interface Column {
  cube: Cube;
  x: number;
  y: Spring;
  chips: { sprite: Sprite; size: Spring }[];
  tag: PixelText | null;
  prize: PixelText | null;
}

export class Podium {
  readonly root = new Container();
  readonly #fx: Fx;
  readonly #people: readonly Person[];
  readonly #base: number;
  readonly #columns: Column[] = [];
  readonly #texts: PixelText[] = [];
  readonly #suns: Sprite[] = [];
  #beats: { at: number; run: () => void }[] = [];
  #age = 0;

  constructor(people: readonly Person[], { game, scores, rewards }: EventOf<'minigameEnded'>, { w, h }: Bounds, fx: Fx) {
    this.#fx = fx;
    this.#people = people;
    this.#base = h - 62;
    const veil = this.root.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), alpha: 0.82 }));
    veil.setSize(w + 40, h + 40);
    veil.position.set(-20, -20);
    this.#write(vi.minigames[game].name, w / 2, 22, { colour: C.ash });
    this.#write(vi.minigame.results, w / 2, 50, { size: 3, colour: C.gold, wave: 1.2, maxWidth: w - 40 });

    const places = placesOf(scores);
    const order = [...scores.keys()].sort((a, b) => places[a]! - places[b]! || a - b);
    const gap = Math.min(150, (w - 60) / order.length);
    // Whoever is tied is shown together, the worst first.
    const steps = [...new Set(places)].sort((a, b) => b - a);
    order.forEach((seat, i) => {
      const x = Math.round(w / 2 + (i - (order.length - 1) / 2) * gap);
      const column: Column = { cube: new Cube(people[seat]!, false), x, y: new Spring(-60, 2.2, 0.55), chips: [], tag: null, prize: null };
      column.y.to = 0;
      column.cube.root.scale.set(ZOOM);
      this.#write(people[seat]!.name, x, this.#base + 18, { maxWidth: gap });
      this.#write(vi.minigames[game].score(scores[seat]!), x, this.#base + 38, { colour: C.ash });
      this.root.addChild(column.cube.root);
      this.#columns.push(column);
      this.#at(FIRST + steps.indexOf(places[seat]!) * NEXT, () => this.#reveal(column, seat, rewards[seat]!, places[seat]!));
    });
    this.#at(0.3, () => sfx.play('thud'));
  }

  #at(seconds: number, run: () => void): void {
    this.#beats.push({ at: seconds, run });
  }

  #write(text: string, x: number, y: number, look: ConstructorParameters<typeof PixelText>[1]): PixelText {
    const sign = this.root.addChild(new PixelText(text, { pop: true, ...look }));
    sign.position.set(Math.round(x), Math.round(y));
    this.#texts.push(sign);
    return sign;
  }

  #reveal(column: Column, seat: Seat, reward: number, place: number): void {
    const { colour } = this.#people[seat]!;
    const won = reward > 0;
    const rank = won ? place - 1 : vi.minigame.ranks.length - 1;
    column.tag = this.#write(vi.minigame.ranks[rank]!, column.x, 0, { colour: place === 1 && won ? C.gold : won ? C.cream : C.ash });
    if (!won) return void sfx.play('tick', 0);
    for (let n = 0; n < reward; n++) {
      this.#at(this.#age + n * 0.09, () => {
        const sprite = new Sprite({ texture: chip(colour), anchor: { x: 0.5, y: 1 } });
        sprite.position.set(column.x, this.#base - n * STEP);
        this.root.addChildAt(sprite, this.root.getChildIndex(column.cube.root));
        const size = new Spring(1.35, 4, 0.4);
        size.to = 1;
        column.chips.push({ sprite, size });
        column.y.to = -(n + 1) * STEP - 1;
        column.y.kick(-260);
        column.cube.hop();
        sfx.play('coin', n);
      });
    }
    this.#at(this.#age + reward * 0.09 + 0.05, () => {
      column.prize = this.#write(`+${reward}`, column.x, 0, { size: 3, colour: C.gold });
      const at = { x: column.x, y: this.#base - reward * STEP - (METRE * ZOOM) / 2 };
      this.#fx.burst(at, [colour, C.gold, C.cream], place === 1 ? 46 : 16, place === 1 ? 230 : 130);
      if (place !== 1) return;
      const sun = this.root.addChildAt(new Sprite({ texture: sunburst(), anchor: 0.5, tint: hex(C.gold), blendMode: 'add', scale: 2.6 }), 1);
      sun.position.set(at.x, at.y);
      this.#suns.push(sun);
      this.#fx.rumble(0.4);
      sfx.play('jackpot');
    });
  }

  update(dt: number): void {
    this.#age += dt;
    const due = this.#beats.filter((b) => b.at <= this.#age);
    this.#beats = this.#beats.filter((b) => b.at > this.#age);
    for (const { run } of due) run();
    for (const { cube, x, y, chips, tag, prize } of this.#columns) {
      for (const { sprite, size } of chips) sprite.scale.set(size.step(dt), 2 - size.x);
      cube.root.position.set(x, this.#base + y.step(dt) - (METRE * ZOOM) / 2);
      cube.idle(dt);
      const top = cube.root.y - (METRE * ZOOM) / 2 - 15;
      if (tag) tag.y = Math.round(top - 14);
      if (prize) prize.y = Math.round(top - 42);
    }
    for (const sun of this.#suns) {
      sun.rotation += dt * 0.4;
      sun.alpha = clamp(sun.alpha, 0, 0.55);
    }
    for (const text of this.#texts) text.update(dt);
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
