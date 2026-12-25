/** CƯỚP ĐẤT on screen: a plan of building plots on the card table. Whoever slides over a plot gets it in their colour. */
import { Sprite } from 'pixi.js';
import type { Seat } from '../../../engine/index.ts';
import { COLUMNS, ROWS } from '../../../engine/minigames/grid.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { C } from '../art/palette.ts';
import type { Fx, Point } from '../fx.ts';
import { Spring } from '../spring.ts';
import { felt, owned, plan, PLOT } from './art.ts';
import type { Person } from './cube.ts';
import { Floor } from './floor.ts';
import type { LandRush } from './landRush.ts';

/** Without a new plot for so many seconds, a streak is over. */
const LULL = 0.3;
/** So many plots in a row that belonged to somebody are worth a shout. */
const ROBBERY = 4;

interface Plot {
  sprite: Sprite;
  owner: Seat | null;
  /** It jumps when it changes hands. */
  size: Spring;
}

export class Field extends Floor<LandRush> {
  readonly #plots: Plot[];
  #streak = 0;
  #robbed = 0;
  #lull = 0;

  constructor(contest: LandRush, people: readonly Person[], screen: Fx) {
    super(contest, people, screen, felt(), plan());
    this.#plots = Array.from({ length: COLUMNS * ROWS }, (_, tile) => {
      const sprite = this.ground.addChild(new Sprite({ anchor: 0.5, visible: false }));
      sprite.position.set((tile % COLUMNS + 0.5) * PLOT.w, (Math.floor(tile / COLUMNS) + 0.5) * PLOT.h);
      return { sprite, owner: null, size: new Spring(1, 4.5, 0.45) };
    });
  }

  /** Every plot looks like it belongs to its owner, and jumps when that has just changed. */
  protected override play(dt: number): void {
    const { you, owners } = this.contest;
    this.cubes.forEach((cube, seat) => cube.slide(this.contest.way(seat), dt));
    this.#lull += dt;
    if (this.#lull > LULL) this.#streak = this.#robbed = 0;
    this.#plots.forEach((plot, tile) => {
      const owner = owners[tile]!;
      const { sprite, size, owner: before } = plot;
      if (owner !== before) {
        plot.owner = owner;
        sprite.visible = owner !== null;
        if (owner !== null) sprite.texture = owned(this.people[owner]!);
        size.snap(0.45);
        size.to = 1;
        if (owner === you && owner !== null) this.#take(sprite, before);
      }
      if (size.x !== 1) {
        size.step(dt);
        if (Math.abs(size.x - 1) < 0.01 && Math.abs(size.v) < 0.1) size.snap(1);
        sprite.scale.set(size.x);
      }
    });
  }

  /** You have got one more. */
  #take(at: Point, from: Seat | null): void {
    if (this.age < 0.1) return; // the corner you start in, or what you had before the page was loaded
    this.#lull = 0;
    this.#streak++;
    const mine = this.people[this.contest.you!]!;
    if (from === null) {
      this.sparks.burst(at, [mine.colour, C.cream], 3, 60);
      return void sfx.play('plot', Math.min(this.#streak, 12));
    }
    this.#robbed++;
    this.sparks.burst(at, [this.people[from]!.colour, this.people[from]!.shade, C.cream], 9, 110);
    sfx.play('rob', Math.min(this.#robbed, 10));
    if (this.#robbed === ROBBERY) this.shout(at, vi.minigame.robbing, C.red, 0.35);
  }
}
