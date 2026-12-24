/** CƯỚP NGÔI on screen: a palace floor and one crown, which flies from head to head. */
import { Container, Sprite } from 'pixi.js';
import type { Seat } from '../../../engine/index.ts';
import { MIDDLE, PACE } from '../../../engine/minigames/court.ts';
import { BEATS_PER_SECOND } from '../../../engine/minigames/grid.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { sunburst } from '../art/light.ts';
import { C, hex } from '../art/palette.ts';
import type { Fx, Point } from '../fx.ts';
import { clamp, lerp, Spring } from '../spring.ts';
import { crown, palace, rug, star } from './art.ts';
import type { CrownHunt, Reign } from './crownHunt.ts';
import type { Person } from './cube.ts';
import { Floor, HALF } from './floor.ts';

/** Seconds from one head to the next, and how high the crown flies on the way. */
const FLIGHT = 0.3;
const ARC = 30;
const STARS = 3;
/** The light around somebody who cannot be robbed goes out in so many beats. */
const FADE = 2;

export class Throne extends Floor<CrownHunt> {
  readonly #crown = new Sprite({ texture: crown(), anchor: { x: 0.5, y: 1 } });
  /** It sits up and settles whenever something happens to it. */
  readonly #size = new Spring(1, 4, 0.4);
  /** Whoever has just got the crown shines. */
  readonly #glory = new Sprite({ texture: sunburst(), anchor: 0.5, tint: hex(C.gold), blendMode: 'add' });
  /** Around everybody's head, for when they have been robbed. */
  readonly #stars: Container[];
  #seen: Pick<Reign, 'wearer' | 'since'> = { wearer: null, since: 0 };
  /** Where the crown has come from, and for how long it has been flying. */
  #from: Point = { x: 0, y: 0 };
  #flight = FLIGHT;
  /** Seconds they have been paid for, and rests they have had. */
  #paid = 0;
  #cycle = 0;

  constructor(contest: CrownHunt, people: readonly Person[], screen: Fx) {
    super(contest, people, screen, rug(), palace());
    this.ground.addChild(this.#glory);
    this.standing.addChild(this.#crown);
    this.#stars = people.map(() => {
      const ring = this.standing.addChild(new Container({ visible: false }));
      for (let i = 0; i < STARS; i++) ring.addChild(new Sprite({ texture: star(), anchor: 0.5 }));
      return ring;
    });
  }

  protected override play(dt: number): void {
    const { reign } = this.contest;
    this.cubes.forEach((cube, seat) => {
      if (reign.dazed[seat]) cube.reel(dt);
      else cube.slide(this.contest.way(seat), dt);
      this.#circle(seat, reign.dazed[seat]!);
    });
    if (reign.wearer !== this.#seen.wearer || reign.since !== this.#seen.since) this.#pass(reign);
    this.#heave(reign);
    this.#flight += dt;
    this.#carry(reign, dt);
    this.#shine(reign);
    this.#pay(reign);
  }

  /** Where the crown belongs: on somebody's head, or in the middle of the floor. */
  #home(wearer: Seat | null): Point {
    if (wearer === null) return { x: this.middleOf(MIDDLE).x + 3, y: this.middleOf(MIDDLE).y + HALF - 2 };
    const { x, y } = this.cubes[wearer]!.root;
    return { x: x + 4, y: y - HALF - 2 };
  }

  /** It is on another head now, unless that turns out to have been a mistake. Then it goes back without a word. */
  #pass({ wearer, since }: Reign): void {
    const { wearer: loser, since: before } = this.#seen;
    this.#seen = { wearer, since };
    this.#from = { x: this.#crown.x, y: this.#crown.y };
    if (this.age < 0.1) return; // the page has only just been loaded
    this.#flight = 0;
    if (since <= before || wearer === null) return;
    const { you } = this.contest;
    const at = this.cubes[wearer]!.root;
    this.sparks.burst(at, [C.gold, C.cream, this.people[loser ?? wearer]!.colour], loser === null ? 14 : 24, 150);
    if (wearer === you) {
      this.shout(at, loser === null ? vi.minigame.crowned : vi.minigame.usurped, C.gold, 0.35, loser);
      sfx.play('usurp');
    } else if (loser === you && loser !== null) {
      this.shout(this.cubes[loser]!.root, vi.minigame.dethroned, C.red, 0.55, wearer);
      sfx.play('dethroned');
    } else sfx.play('snatch');
  }

  /** With such a weight on your head, getting going again after a rest takes a push. */
  #heave({ wearer, beats }: Reign): void {
    const cycle = Math.floor(beats / PACE);
    if (wearer !== null && cycle > this.#cycle) {
      this.cubes[wearer]!.push();
      this.#size.snap(0.8);
    }
    this.#cycle = cycle;
  }

  #carry({ wearer }: Reign, dt: number): void {
    const home = this.#home(wearer);
    const t = clamp(this.#flight / FLIGHT, 0, 1);
    if (this.#flight - dt < FLIGHT && t === 1 && this.age > 0.1) this.#size.snap(0.6); // it has just landed
    this.#size.to = 1;
    const size = this.#size.step(dt);
    const lift = wearer === null ? Math.round(Math.sin(this.age * 4) * 2) : 0;
    this.#crown.position.set(lerp(this.#from.x, home.x, t), lerp(this.#from.y, home.y, t) - Math.sin(t * Math.PI) * ARC + lift);
    this.#crown.rotation = t < 1 ? t * Math.PI * 2 : 0;
    this.#crown.scale.set(2 - size, size);
    this.#crown.zIndex = wearer === null ? home.y : this.cubes[wearer]!.root.zIndex + 0.5;
  }

  #shine({ wearer, safe, beats }: Reign): void {
    this.#glory.visible = wearer === null || safe;
    if (!this.#glory.visible) return;
    const { x, y } = wearer === null ? this.middleOf(MIDDLE) : this.cubes[wearer]!.root;
    this.#glory.position.set(x + 3, y);
    this.#glory.rotation = this.age * 1.5;
    this.#glory.scale.set(wearer === null ? 0.9 : 1.05);
    this.#glory.alpha = wearer === null ? 0.35 : beats < FADE ? 0.9 : 0.6 + Math.sin(this.age * 24) * 0.25;
  }

  #circle(seat: Seat, dazed: boolean): void {
    const ring = this.#stars[seat]!;
    ring.visible = dazed;
    if (!dazed) return;
    const { x, y, zIndex } = this.cubes[seat]!.root;
    ring.position.set(x + 3, y - HALF - 7);
    ring.zIndex = zIndex + 0.6;
    ring.children.forEach((one, i) => {
      const turn = this.age * 7 + (i * Math.PI * 2) / STARS;
      one.position.set(Math.cos(turn) * 15, Math.sin(turn) * 5);
      one.scale.set(1 + Math.sin(turn) * 0.2);
    });
  }

  /** Every second under the crown can be heard, higher and higher. */
  #pay({ wearer, beats }: Reign): void {
    const seconds = wearer === null ? 0 : Math.floor(beats / BEATS_PER_SECOND);
    if (seconds > this.#paid && wearer !== null) {
      const { x, y } = this.cubes[wearer]!.root;
      this.sparks.burst({ x: x + 4, y: y - HALF - 8 }, [C.gold, C.amber], 5, 70);
      if (wearer === this.contest.you) sfx.play('tick', seconds);
    }
    this.#paid = seconds;
  }
}
