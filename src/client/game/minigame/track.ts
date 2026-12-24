/** A race on screen. The camera runs along with you, and the others are faint, because nobody can touch anybody. */
import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { Seat } from '../../../engine/index.ts';
import { SKY } from '../../../engine/minigames/runner.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { C, hex } from '../art/palette.ts';
import { Fx } from '../fx.ts';
import type { Bounds } from '../layout.ts';
import { PixelText } from '../text.ts';
import { capital, depths, FLAG, flag, ground, heaven, layers, METRE, moon, pole, rope, shaft, sign, sky, spike, stack, type Layer } from './art.ts';
import { Ranking, TimeLeft } from './board.ts';
import { Cube, type Person } from './cube.ts';
import type { Race } from './race.ts';

/** Room below the line on which they run. */
const BELOW = 98;
/** How much of the others you can see. */
const FAINT = 0.42;
/** The others run a little behind you, so that nobody disappears when all are side by side. */
const LANE = { x: 5, y: -4 } as const;

/** Something standing in the course. It is only drawn while it is on screen. */
interface Prop {
  sprite: Container;
  from: number;
  to: number;
}

export class Track {
  readonly root = new Container();
  readonly #race: Race;
  readonly #people: readonly Person[];
  readonly #you: Seat | null;
  /** The whole screen's effects, for what shakes it. The ones in here scroll along with the course. */
  readonly #screen: Fx;
  readonly #sparks = new Fx();
  readonly #far = new Container();
  readonly #layers: { look: Layer; sprite: TilingSprite }[] = [];
  readonly #ground: TilingSprite;
  readonly #sky: TilingSprite;
  readonly #depths: Sprite;
  readonly #heaven: Sprite;
  readonly #moon: Sprite | null;
  /** Everything that is measured in metres. */
  readonly #world = new Container();
  readonly #things = new Container();
  readonly #props: Prop[] = [];
  readonly #flags: Sprite[] = [];
  readonly #record: Sprite;
  readonly #cubes: Cube[];
  readonly #clock = new TimeLeft();
  readonly #ranking: Ranking;
  readonly #how: PixelText;
  #bounds: Bounds = { w: 640, h: 360, left: 0, right: 0 };
  #pixel = 1;
  #floor = 0;
  #camera: number | null = null;
  /** What the camera still has to catch up on after a jump back to a flag. */
  #lag = 0;
  #trail = 0;
  #flag = 0;
  #second: number | null = null;
  #stopped = false;

  constructor(race: Race, people: readonly Person[], you: Seat | null, screen: Fx) {
    this.#race = race;
    this.#people = people;
    this.#you = you;
    this.#screen = screen;
    const { game } = race.game;
    const plain = (colour: string): Sprite => new Sprite({ texture: Texture.WHITE, tint: hex(colour) });
    const tiles = (texture: Texture): TilingSprite => new TilingSprite({ texture, width: 1, height: texture.height });
    this.#heaven = plain(heaven(game));
    this.#sky = tiles(sky(game));
    this.#moon = game === 'chayNo' ? new Sprite(moon()) : null;
    this.#ground = tiles(ground(game));
    this.#depths = plain(depths(game));
    this.#far.addChild(this.#heaven, this.#sky);
    for (const look of layers(game)) {
      const sprite = tiles(look.texture);
      sprite.alpha = look.alpha;
      this.#layers.push({ look, sprite });
      this.#far.addChild(sprite);
      if (this.#moon && this.#layers.length === 1) this.#far.addChild(this.#moon);
    }
    this.#record = plain(C.gold);
    this.#record.alpha = 0.4;
    this.#cubes = people.map((person) => new Cube(person, game === 'lachLuat'));
    this.#ranking = new Ranking(people, you);
    this.#how = new PixelText('', { align: 'center' });
    this.#world.addChild(this.#things, this.#record);
    // You are in front of everyone else.
    for (const seat of [...people.keys()].sort((a, b) => Number(a === you) - Number(b === you))) this.#world.addChild(this.#cubes[seat]!.root);
    this.#world.addChild(this.#sparks.root);
    this.root.addChild(this.#far, this.#depths, this.#ground, this.#world, this.#ranking.root, this.#clock.root, this.#how);
  }

  /** `pixel` is the size of a screen pixel in art pixels. Everything moves by whole ones, or it would shimmer. */
  resize(bounds: Bounds, pixel: number): void {
    [this.#bounds, this.#pixel] = [bounds, pixel];
    const { w, h, left } = bounds;
    const flying = this.#race.game.game === 'lachLuat';
    this.#floor = Math.round(flying ? (h + SKY * METRE) / 2 : h - BELOW);
    this.#heaven.setSize(w, h);
    this.#sky.width = this.#ground.width = w;
    this.#sky.y = this.#floor - this.#sky.height;
    this.#ground.y = this.#floor;
    this.#depths.position.y = this.#floor + 20;
    this.#depths.setSize(w, Math.max(1, h - this.#floor));
    this.#moon?.position.set(Math.round(w * 0.78), this.#floor - 236);
    for (const { look, sprite } of this.#layers) {
      sprite.width = w;
      sprite.y = this.#floor - look.up - look.texture.height;
    }
    this.#clock.root.position.set(Math.round(w / 2), 6);
    this.#ranking.root.position.set(left + 6, 8);
    this.#how.position.set(Math.round(w / 2), this.#floor + (flying ? -20 : 40));
    this.#build();
  }

  /** Puts everything where the course has it. */
  #build(): void {
    for (const child of this.#things.removeChildren()) child.destroy({ children: true });
    this.#props.length = this.#flags.length = 0;
    const ceiling = -this.#floor;
    const put = (texture: Texture, x: number, y: number, height?: number): Sprite => {
      const sprite = this.#things.addChild(new Sprite(texture));
      sprite.position.set(Math.round(x), Math.round(y));
      if (height !== undefined) sprite.height = Math.max(0, Math.round(height));
      this.#props.push({ sprite, from: x - 12, to: x + texture.width + 12 });
      return sprite;
    };
    const { flags, things } = this.#race.course;
    for (const { x, y } of flags) {
      const top = -(y + 1.9) * METRE;
      put(pole(), x * METRE, top, -top);
      this.#flags.push(put(flag(false), x * METRE + 3, top));
    }
    for (const t of things) {
      const [x, top, bottom] = [t.x * METRE, -(t.y + t.h) * METRE, -t.y * METRE];
      const middle = x + (t.w * METRE) / 2;
      if (t.kind === 'spike') put(spike(), middle - spike().width / 2, bottom - spike().height);
      else if (t.kind === 'stack') put(stack(t.w), x, top);
      else if (t.kind === 'sign') {
        for (const at of [0.2, 0.8]) put(rope(), x + t.w * METRE * at - 2, ceiling, top - ceiling + 2);
        put(sign(), x, top);
      } else {
        const lower = t.y === 0;
        put(shaft(), x, lower ? top : ceiling, lower ? 14 - top : bottom - ceiling);
        put(capital(), middle - capital().width / 2, lower ? top : bottom - capital().height);
      }
    }
    this.#record.setSize(2, this.#floor);
    this.#record.y = ceiling;
    this.#flag = -1; // so that the flags get their colours again
  }

  /** What to do, for as long as you have not done it. */
  remind(text: string): void {
    this.#how.set(text);
  }

  /** The results are up. Nothing moves or makes a sound any more. */
  stop(): void {
    this.#stopped = true;
  }

  update(dt: number, now: number): void {
    if (this.#stopped) return;
    const race = this.#race;
    race.update(now);
    this.#follow(dt, now);
    race.racers.forEach((_, seat) => this.#move(seat, dt, now));
    this.#sparks.update(dt);
    this.#scroll();
    const left = race.game.playMs - race.elapsed(now);
    this.#clock.show(left, race.game.playMs);
    this.#tick(left);
    this.#ranking.show(race.metres, vi.minigame.metres, race.racers.map((r) => r.lost), dt);
    const mine = this.#you === null ? null : race.racers[this.#you]!.run;
    this.#how.visible = mine !== null && !mine.steered && left > 0;
    this.#how.alpha = left < race.game.playMs - 1500 ? 0.6 + Math.sin(now / 90) * 0.4 : 1; // somebody has not noticed that it is on
  }

  /** The last seconds can be heard. */
  #tick(left: number): void {
    const second = Math.ceil(left / 1000);
    if (second !== this.#second && second > 0 && second <= 5) sfx.play('warn');
    this.#second = second;
  }

  /** Whoever is watching goes with the one in front. */
  get #star(): Seat {
    if (this.#you !== null) return this.#you;
    const xs = this.#race.racers.map(({ run }) => run.x);
    return xs.indexOf(Math.max(...xs));
  }

  #follow(dt: number, now: number): void {
    const { x } = this.#race.spot(this.#race.racers[this.#star]!, now);
    const before = this.#camera ?? x;
    if (Math.abs(x - before) > 1) this.#lag += before - x;
    this.#lag *= Math.exp(-dt * 7);
    this.#camera = x;
  }

  #scroll(): void {
    const { w, left } = this.#bounds;
    const whole = (n: number): number => Math.round(n / this.#pixel) * this.#pixel;
    const at = whole((this.#camera! + this.#lag) * METRE);
    const home = left + Math.min(170, w * 0.23);
    this.#world.position.set(whole(home) - at, this.#floor);
    this.#ground.tilePosition.x = whole(home) - at;
    for (const { look, sprite } of this.#layers) sprite.tilePosition.x = -whole(at * look.speed);
    const [from, to] = [-this.#world.x, w - this.#world.x];
    for (const prop of this.#props) prop.sprite.visible = prop.to > from && prop.from < to;
  }

  #move(seat: Seat, dt: number, now: number): void {
    const racer = this.#race.racers[seat]!;
    const { run } = racer;
    const cube = this.#cubes[seat]!;
    const mine = seat === this.#you;
    const { x, y } = this.#race.spot(racer, now);
    const lane = this.#you === null ? seat : mine ? 0 : (seat - this.#you + this.#cubes.length) % this.#cubes.length;
    const at = { x: (x + 0.5) * METRE + lane * LANE.x, y: -(y + 0.5) * METRE + lane * LANE.y };
    cube.root.position.set(at.x, at.y);
    cube.root.alpha = racer.lost ? 0.15 : mine || this.#you === null ? 1 : FAINT;
    const moment = cube.follow(run, dt);
    const { colour, shade } = this.#people[seat]!;
    if (moment === 'crash') {
      this.#sparks.burst(at, [colour, shade, C.cream, C.ink], mine ? 46 : 16, mine ? 230 : 130);
      if (mine) {
        this.#screen.rumble(0.55);
        this.#sparks.say({ x: at.x, y: Math.max(at.y - 40, 60 - this.#floor) }, vi.minigames[this.#race.game.game].oops, { size: 2, colour: C.red }, 0.7, 14);
        sfx.play('crash');
      }
    }
    if (!mine) return;
    const flying = this.#race.game.game === 'lachLuat';
    if (moment === 'jump') sfx.play(flying ? 'flap' : 'jump');
    if (moment === 'land') this.#sparks.burst({ x: at.x, y: at.y + METRE / 2 }, [C.cream, C.sand], 6, 46);
    this.#pass(run.flag);
    this.#trail += dt;
    if (run.down === 0 && !run.grounded && run.hang === 0 && this.#trail > 0.035) {
      this.#trail = 0;
      this.#sparks.trail({ x: at.x - METRE / 2, y: at.y + (Math.random() - 0.5) * 14 }, Math.random() < 0.5 ? colour : C.cream);
    }
    // Back at a flag, only metres beyond this line count again.
    this.#record.visible = run.best > x + 1;
    this.#record.x = (run.best + 1) * METRE;
  }

  /** Flags you have passed are green. */
  #pass(last: number): void {
    if (last === this.#flag) return;
    this.#flags.forEach((sprite, i) => (sprite.texture = flag(i <= last)));
    if (this.#flag >= 0 && last > this.#flag) {
      const { x, y } = this.#race.course.flags[last]!;
      this.#sparks.burst({ x: x * METRE + FLAG.w / 2, y: -(y + 1.6) * METRE }, [C.jade, C.gold, C.cream], 16, 110);
      sfx.play('flag');
    }
    this.#flag = last;
  }

  destroy(): void {
    this.#sparks.clear();
    this.root.destroy({ children: true });
  }
}
