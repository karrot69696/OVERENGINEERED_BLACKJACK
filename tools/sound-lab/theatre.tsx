/** Plays a scene on the game's own table, with the original sounds or with yours. */
import { createRoot } from 'react-dom/client';
import type { Seat } from '../../src/engine/index.ts';
import { BODY, STEPS_PER_SECOND } from '../../src/engine/minigames/runner.ts';
import { pilotFor } from '../../src/engine/minigames/pilot.ts';
import type { ServerMessage, Waiting } from '../../src/protocol/messages.ts';
import { durationOf, NETWORK_GRACE } from '../../src/protocol/pacing.ts';
import { master, playRecording, sfx, standIn, wakeAudio, type Recording, type SoundId } from '../../src/client/audio/sfx.ts';
import { beats } from '../../src/protocol/pacing.ts';
import { rhythm } from '../../src/client/audio/rhythm.ts';
import { Game } from '../../src/client/game/game.ts';
import { Race } from '../../src/client/game/minigame/race.ts';
import { Stage } from '../../src/client/game/stage.ts';
import { settings } from '../../src/client/settings.ts';
import { Store, useStore } from '../../src/client/store.ts';
import { Hud } from '../../src/client/ui/hud.tsx';
import '../../src/client/ui/ui.css';
import { viewport } from '../../src/client/viewport.ts';
import type { GameScene, PageScene, RowId, Scene } from './types.ts';

/** How loud effects are when nobody has touched the settings. */
const VOLUME = 0.7;
/** And the music. */
const MUSIC = 0.5;
/** The cards need this long to find their places before the scene begins. */
const SETTLE = 700;
/** And it stays for a moment, until the last sound has faded. */
const LINGER = 1300;
const NOBODY: Waiting = { asks: [], clocks: [], autoPass: false };

export type Voice = 'original' | 'mine' | 'fixed';
export type Mine = Recording;

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const original = sfx.playMade.bind(sfx);

function Table({ game }: { game: Game }) {
  const { w, h, unit } = useStore(viewport);
  const view = useStore(game.view);
  return (
    <>
      <div className="ui" style={{ width: w, height: h, transform: `scale(${unit})` }}>
        {view.room && view.table && !view.contest && <Hud game={game} view={view} room={view.room} inspected={inspected} onLeave={() => {}} />}
      </div>
      <div className="glass" aria-hidden />
    </>
  );
}
const inspected = new Store<Seat | null>(null);

export class Theatre {
  /** Every sound the scene makes, while it makes them. */
  onSound: (id: SoundId) => void = () => {};
  mine: (id: SoundId, voice: Voice) => Mine | null = () => null;
  readonly #game: Game;
  readonly #pointer: HTMLElement;
  readonly #host: HTMLElement;
  readonly #out: GainNode;
  readonly #band: GainNode;
  #song: AudioBufferSourceNode | null = null;
  /** The music was asked for by itself, and goes on when a scene ends. */
  #stays = false;
  #sources = new Set<AudioBufferSourceNode>();
  /** Which scene is on. Starting another one ends it. */
  #run = 0;
  #live: { voice: Voice; only: RowId | null } | null = null;

  private constructor(game: Game, host: HTMLElement, pointer: HTMLElement) {
    [this.#game, this.#host, this.#pointer] = [game, host, pointer];
    // The same way out as in the game, so that both are equally loud.
    const context = wakeAudio();
    this.#out = context.createGain();
    this.#out.gain.value = VOLUME;
    this.#out.connect(master(context));
    // Music does not go through the limiter of the effects.
    this.#band = context.createGain();
    this.#band.gain.value = MUSIC;
    this.#band.connect(context.destination);
    sfx.play = (id, n = 0) => {
      const live = this.#live;
      if (!live) return;
      this.onSound(id);
      if (live.only && id !== live.only) return;
      const mine = live.voice === 'original' ? null : this.mine(id, live.voice) ?? this.mine(standIn(id), live.voice);
      if (mine) this.#track(playRecording(id, mine, n, this.#out)); // the way the game plays it
      else original(id, n);
    };
  }

  static async open(host: HTMLElement): Promise<Theatre> {
    settings.set({ ...settings.value, music: 0, sfx: VOLUME, pace: 1, scanlines: false });
    await document.fonts.load('16px "LastDeal Pixel"', 'Ắ');
    const canvas = host.appendChild(Object.assign(document.createElement('div'), { id: 'table' }));
    const page = host.appendChild(document.createElement('div'));
    const pointer = host.appendChild(Object.assign(document.createElement('div'), { className: 'sl-pointer', hidden: true }));
    host.appendChild(Object.assign(document.createElement('div'), { className: 'sl-shield' })); // the real mouse would make sounds of its own
    const stage = await Stage.create(canvas, { onCard: () => {}, onSeat: () => {}, onPeeked: () => {} });
    const game = new Game(stage);
    new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1;
      if (host.clientWidth === 0) return;
      stage.resize(host.clientWidth, host.clientHeight, ratio, { left: 0, right: 0 });
      viewport.set({ ...stage.bounds, unit: stage.scale / ratio });
    }).observe(host);
    createRoot(page).render(<Table game={game} />);
    return new Theatre(game, host, pointer);
  }

  #sound({ buffer, volume }: Mine, from: number, length: number | undefined, music: boolean): AudioBufferSourceNode {
    const context = wakeAudio();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(music ? this.#band : this.#out);
    source.start(0, from, length);
    return this.#track(source);
  }

  #track(source: AudioBufferSourceNode): AudioBufferSourceNode {
    this.#sources.add(source);
    source.onended = () => this.#sources.delete(source);
    return source;
  }

  #hush(): void {
    for (const source of this.#sources) source.stop();
    this.#sources.clear();
  }

  stop(): void {
    if (!this.#stays) this.#silence();
    this.#end();
  }

  #silence(): void {
    this.#stays = false;
    if (!this.#song) return;
    rhythm.follow(null);
    this.#song.stop();
    this.#song = null;
  }

  /** Round and round in whole bars, as in the game. `from` is where the first one begins, in seconds. Returns when it began. */
  #loop(music: Mine, from = 0): number {
    const context = wakeAudio();
    const song = this.#sound(music, from, undefined, true);
    this.#sources.delete(song); // it outlives the scenes
    const bar = beats(4) / 1000;
    song.loop = true;
    song.loopStart = from;
    song.loopEnd = from + Math.max(bar, Math.floor((music.buffer.duration - from) / bar + 0.02) * bar);
    rhythm.follow(context, context.currentTime);
    this.#song = song;
    return context.currentTime;
  }

  /** Music under everything that is played, and the table moves to it. null switches it off. */
  async music(music: Mine | null, from = 0): Promise<void> {
    this.#silence();
    this.#end();
    if (!music) return;
    await wakeAudio().resume();
    this.#loop(music, from);
    this.#stays = true;
  }

  /** Ends the scene. The music goes on. */
  #end(): void {
    this.#run++;
    this.#live = null;
    this.#pointer.hidden = true;
    this.#hush();
  }

  /** Just the sound, without a scene. Resolves with what stops it. */
  async listen(what: { original: SoundId } | { mine: Mine; from: number; length: number; music: boolean }): Promise<{ context: AudioContext; source: AudioBufferSourceNode | null }> {
    this.stop();
    const context = wakeAudio();
    await context.resume();
    if ('original' in what) original(what.original);
    return { context, source: 'mine' in what ? this.#sound(what.mine, what.from, what.length, what.music) : null };
  }

  #set(scene: Scene, waiting: Waiting): void {
    const game = this.#game;
    game.clear();
    const send = (m: ServerMessage): void => game.receive(structuredClone(m));
    send({ t: 'room', room: scene.room });
    send({ t: 'sync', table: scene.table, waiting });
  }

  /** The table as it is right before the scene. */
  pose(scene: Scene): void {
    this.stop();
    if (scene.kind === 'game') this.#game.clear();
    else this.#set(scene, NOBODY);
  }

  /** Resolves with false if something else came in between. */
  play(scene: Scene, voice: Voice, only: RowId | null): Promise<boolean> {
    this.stop();
    return this.#act(scene, voice, only);
  }

  /** Your music in a loop, under one scene after another, until something stops it. */
  async score(scenes: readonly Scene[], first: number, music: Mine, only: RowId | null, started: (at: number) => void, next: (scene: number) => void): Promise<void> {
    this.#silence();
    this.#end();
    const run = this.#run;
    await wakeAudio().resume();
    if (run !== this.#run) return;
    started(this.#loop(music));
    let i = first;
    do next(i);
    while (await this.#act(scenes[i]!, 'mine', only) && ((i = (i + 1) % scenes.length), true));
  }

  async #act(scene: Scene, voice: Voice, only: RowId | null): Promise<boolean> {
    this.#end();
    const run = this.#run;
    const off = (): boolean => run !== this.#run;
    await wakeAudio().resume();
    if (off()) return false;
    if (scene.kind === 'game') {
      this.#live = { voice, only };
      await this.#compete(scene, off);
    } else {
      this.#set(scene, scene.kind === 'page' ? this.#asked(scene) : NOBODY);
      await wait(SETTLE);
      if (off()) return false;
      this.#live = { voice, only };
      if (scene.kind === 'page') await this.#press(scene, off);
      else {
        this.#game.receive({ t: 'events', events: structuredClone(scene.events), waiting: NOBODY });
        await wait(scene.events.reduce((sum, e) => sum + durationOf(e), 0));
      }
      if (off()) return false;
      await wait(LINGER);
    }
    if (off()) return false;
    this.#end();
    if (scene.kind === 'game') this.#game.clear();
    return true;
  }

  #asked({ act, waiting }: PageScene): Waiting {
    const left = act === 'clock' ? 5600 + SETTLE : 30_000;
    return { ...waiting, clocks: waiting.clocks.map((c) => ({ ...c, endsIn: left + NETWORK_GRACE, ms: 30_000 })) };
  }

  async #press({ act }: PageScene, off: () => boolean): Promise<void> {
    if (act === 'clock') return wait(5600);
    if (act === 'phrase') {
      this.#game.receive({ t: 'emote', seat: 1, id: 'hehe' });
      return wait(1000);
    }
    const all = [...this.#host.querySelectorAll<HTMLElement>('.console .btn')];
    const barred = (b: HTMLElement): boolean => b.getAttribute('aria-disabled') === 'true';
    const buttons = act === 'hover' ? all.filter((b) => !barred(b)) : all.filter((b) => barred(b) === (act === 'blocked')).slice(0, 1);
    for (const button of buttons) {
      const [to, home] = [button.getBoundingClientRect(), this.#host.getBoundingClientRect()];
      this.#pointer.hidden = false;
      this.#pointer.style.translate = `${to.x - home.x + to.width / 2}px ${to.y - home.y + to.height / 2}px`;
      await wait(420);
      if (off()) return;
      if (act === 'hover') button.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      else button.click();
    }
  }

  /** A minigame runs by the clock, so the page only has to come in at the right time. */
  async #compete(scene: GameScene, off: () => boolean): Promise<void> {
    const { playMs, game } = scene.table.minigame!;
    const { run, turns } = scene;
    this.#set(scene, {
      ...NOBODY,
      clocks: [{ seat: scene.room.you!, kind: 'game', skill: null, endsIn: playMs - scene.elapsed + NETWORK_GRACE, ms: playMs, ...(run && { run }), ...(turns && { turns }) }],
    });
    const { contest } = this.#game.view.value;
    const end = performance.now() + scene.ms;
    if (contest instanceof Race && scene.steered) {
      const pilot = pilotFor(contest.course);
      const stride = BODY[contest.game.game].speed / STEPS_PER_SECOND;
      let pressed = 0;
      while (performance.now() < end && !off()) {
        await new Promise(requestAnimationFrame);
        const mine = contest.racers[scene.room.you!]!.run;
        // A jump has its mark, and a slow frame may have carried the cube past it.
        const late = game === 'chayNo' ? [0, 1, 2, 3] : [0];
        if (performance.now() - pressed < 120 || !late.some((n) => pilot({ ...mine, x: mine.x - n * stride }))) continue;
        contest.press();
        contest.release();
        pressed = performance.now();
      }
    } else await wait(scene.ms);
  }
}
