/**
 * A minigame takes over the whole screen: a curtain falls over the table, the game is on when it lifts, then come the
 * results, and behind a second curtain the table is back.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { DEFAULT_RULES, type EventOf, type Seat } from '../../../engine/index.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { C, hex } from '../art/palette.ts';
import type { Fx } from '../fx.ts';
import type { Bounds } from '../layout.ts';
import { clamp } from '../spring.ts';
import { PixelText } from '../text.ts';
import type { Contest } from './contest.ts';
import { CrownHunt } from './crownHunt.ts';
import type { Person } from './cube.ts';
import { Field } from './field.ts';
import { LandRush } from './landRush.ts';
import { Podium } from './podium.ts';
import { Race } from './race.ts';
import { Throne } from './throne.ts';
import { Track } from './track.ts';

/** Seconds for the curtain to fall, and to lift. */
const SWEEP = 0.35;
/** From the end of the game to its results. */
const BREATH = 1;
/** When everyone has read them. `pacing.ts` leaves time for one more curtain after this. */
const READ = 4.85;

/** Where a minigame happens. */
export interface Scene {
  readonly root: Container;
  /** Where it happens, from left to right. Whatever is said to everybody is said there. */
  readonly middle: number;
  /** `pixel` is the size of a screen pixel in art pixels. */
  resize(bounds: Bounds, pixel: number): void;
  /** What to do, for as long as you have not done it. */
  remind(text: string): void;
  update(dt: number, now: number): void;
  /** The results are up. Nothing moves or makes a sound any more. */
  stop(): void;
  destroy(): void;
}

/** A wall of diamonds that grow until nothing can be seen between them. */
class Curtain {
  readonly root = new Container({ visible: false });
  #tiles: { sprite: Sprite; late: number }[] = [];
  #age = 0;
  #falls = true;

  resize({ w, h }: Bounds): void {
    for (const { sprite } of this.#tiles) sprite.destroy();
    this.#tiles = [];
    const cell = 40;
    for (let x = 0; x < w + cell; x += cell) {
      for (let y = 0; y < h + cell; y += cell) {
        const sprite = this.root.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), anchor: 0.5, angle: 45, x, y }));
        this.#tiles.push({ sprite, late: x / (w + cell) });
      }
    }
    this.#pose();
  }

  start(falls: boolean): void {
    [this.#falls, this.#age, this.root.visible] = [falls, 0, true];
    this.#pose();
  }

  update(dt: number): void {
    if (!this.root.visible) return;
    this.#age += dt;
    if (this.#age >= SWEEP && !this.#falls) this.root.visible = false;
    this.#pose();
  }

  #pose(): void {
    for (const { sprite, late } of this.#tiles) {
      const t = clamp(this.#age / SWEEP * 1.8 - late * 0.8, 0, 1);
      sprite.setSize(Math.max(0.01, (this.#falls ? t : 1 - t) * 60));
    }
  }
}

export class Show {
  readonly root = new Container();
  /** Nothing of the table can be seen. */
  covers = false;
  contest: Contest | null = null;
  readonly #fx: Fx;
  readonly #curtain = new Curtain();
  #bounds: Bounds = { w: 640, h: 360, left: 0, right: 0 };
  #pixel = 1;
  #people: readonly Person[] = [];
  #scene: Scene | null = null;
  #podium: Podium | null = null;
  /** Its name and how to play it, until the countdown starts. */
  #title: { root: Container; texts: PixelText[] } | null = null;
  #introducing = false;
  #beats: { at: number; run: () => void }[] = [];
  #age = 0;
  #count = 0;
  /** When time was up. */
  #over: number | null = null;

  constructor(fx: Fx) {
    this.#fx = fx;
    this.root.addChild(this.#curtain.root);
    this.root.eventMode = 'none';
  }

  resize(bounds: Bounds, pixel: number): void {
    [this.#bounds, this.#pixel] = [bounds, pixel];
    this.#curtain.resize(bounds);
    this.#scene?.resize(bounds, pixel);
  }

  open(contest: Contest, people: readonly Person[], you: Seat | null): void {
    this.close();
    this.contest = contest;
    this.#people = people;
    this.#scene = this.#sceneFor(contest, you);
    this.#scene.resize(this.#bounds, this.#pixel);
    this.#scene.remind(this.#how);
    this.root.addChildAt(this.#scene.root, 0);
    this.covers = true;
  }

  #sceneFor(contest: Contest, you: Seat | null): Scene {
    if (contest instanceof Race) return new Track(contest, this.#people, you, this.#fx);
    if (contest instanceof LandRush) return new Field(contest, this.#people, this.#fx);
    if (contest instanceof CrownHunt) return new Throne(contest, this.#people, this.#fx);
    throw new Error(`nobody knows how to draw ${contest.game.game}`);
  }

  get #how(): string {
    return vi.minigames[this.contest!.game.game].how(matchMedia('(pointer: coarse)').matches);
  }

  #after(seconds: number, run: () => void): void {
    this.#beats.push({ at: this.#age + seconds, run });
  }

  /** The table goes away, and everyone hears what is going to be played. */
  announce(): void {
    if (!this.#scene) return;
    this.#introducing = true;
    this.covers = this.#scene.root.visible = false;
    this.#scene.remind('');
    this.#curtain.start(true);
    sfx.play('whoosh');
    this.#after(SWEEP, () => {
      this.covers = this.#scene!.root.visible = true;
      this.#curtain.start(false);
    });
    this.#after(SWEEP + 0.15, () => this.#introduce());
  }

  #introduce(): void {
    const { w, h } = this.#bounds;
    const root = new Container({ x: w / 2, y: Math.round(h * 0.4) });
    const band = root.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), anchor: 0.5, alpha: 0.86 }));
    band.setSize(w + 40, 104);
    const name = root.addChild(new PixelText(vi.minigames[this.contest!.game.game].name, { size: 4, colour: C.gold, wave: 1.5, pop: true, maxWidth: w - 60 }));
    const how = root.addChild(new PixelText(this.#how, { maxWidth: w - 40 }));
    name.y = -14;
    how.y = 32;
    this.#title = { root, texts: [name, how] };
    this.root.addChildAt(root, 1);
    sfx.play('boost');
  }

  /** Everything is in place, however late this page may be. */
  #ready(): void {
    if (!this.#introducing) return;
    this.#introducing = false;
    this.#beats = [];
    this.#title?.root.destroy({ children: true });
    this.#title = null;
    this.covers = this.#scene!.root.visible = true;
    this.#scene!.remind(this.#how);
    this.#curtain.root.visible = false;
  }

  /** Time is up. `e` says who got what. */
  finish(e: EventOf<'minigameEnded'>): void {
    if (!this.#scene) return;
    this.#ready();
    this.#scene.stop();
    this.#scene.remind(''); // it is too late for that now
    this.#timeUp();
    this.#after(Math.max(0, this.#over! + BREATH - this.#age), () => {
      this.#podium = new Podium(this.#people, e, this.#bounds, this.#fx);
      this.root.addChildAt(this.#podium.root, 1);
    });
    this.#after(READ, () => (this.#curtain.start(true), sfx.play('whoosh')));
    this.#after(READ + SWEEP, () => {
      this.#clear();
      this.#curtain.start(false);
    });
  }

  /** The table can be seen again. */
  #clear(): void {
    this.covers = this.#introducing = false;
    this.#count = 0;
    this.#over = null;
    this.#beats = [];
    this.#title?.root.destroy({ children: true });
    this.#scene?.destroy();
    this.#podium?.destroy();
    this.#title = this.#scene = this.#podium = null;
  }

  close(): void {
    if (!this.contest) return;
    this.#clear();
    this.contest = null;
    this.#curtain.root.visible = false;
    this.#fx.clear(); // nothing that was said about the race belongs over the table
  }

  /** `real` is how long this frame took, and `dt` the same at the speed at which the table is catching up. */
  update(real: number, dt: number, now: number): void {
    if (!this.contest) return;
    this.#age += dt;
    const due = this.#beats.filter((b) => b.at <= this.#age);
    this.#beats = this.#beats.filter((b) => b.at > this.#age);
    for (const { run } of due) run();
    if (this.contest.elapsed(now) > -DEFAULT_RULES.countdownMs) this.#ready();
    this.#curtain.update(dt);
    for (const text of this.#title?.texts ?? []) text.update(dt);
    this.#scene?.update(real, now);
    if (this.#scene && !this.#podium) this.#call(now);
    this.#podium?.update(dt);
  }

  /** Three, two, one, go. And stop. */
  #call(now: number): void {
    const { game } = this.contest!;
    const elapsed = this.contest!.elapsed(now);
    const at = { x: this.#scene!.middle, y: Math.round(this.#bounds.h * 0.38) };
    const count = Math.ceil(-elapsed / 1000);
    if (count !== this.#count && count >= 0 && count <= DEFAULT_RULES.countdownMs / 1000) {
      if (count > 0) this.#fx.say(at, String(count), { size: 7, colour: C.gold }, 0.75, 0), sfx.play('count', 5 - count);
      else if (this.#count === 1) this.#fx.say(at, vi.minigames[game.game].go, { size: 5, colour: C.jade, wave: 2 }, 0.8, 0), sfx.play('go');
    }
    this.#count = count;
    if (elapsed >= game.playMs) this.#timeUp();
  }

  #timeUp(): void {
    if (this.#over !== null) return;
    this.#over = this.#age;
    this.#fx.say({ x: this.#scene!.middle, y: Math.round(this.#bounds.h * 0.4) }, vi.minigame.timeUp, { size: 5, colour: C.red, wave: 1.5, maxWidth: this.#bounds.w - 40 }, BREATH, 0);
    this.#fx.rumble(0.3);
    sfx.play('thud');
  }
}
