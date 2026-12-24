/** A minigame that is being played, as this page sees it. Nothing in here draws. The canvas looks at it for every frame. */
import type { Minigame } from '../../../engine/index.ts';
import type { Clock } from '../../../protocol/messages.ts';

/** What the server knows about somebody who is playing. */
export type Known = Pick<Clock, 'run' | 'turns'>;

export abstract class Contest<Game extends Minigame = Minigame> {
  readonly game: Game;
  /** When time is up, on this page's own clock. null until the server has said it. */
  ends: number | null = null;

  constructor(game: Game) {
    this.game = game;
  }

  /** The server says when it ends, and what it knows so far, seat by seat. It may say so more than once. */
  start(ends: number, known: readonly (Known | undefined)[], now: number): void {
    const fresh = this.ends === null;
    if (this.elapsed(now) < 0) this.ends = ends; // until it is on, everybody may still be gone and have to start over
    this.learn(known, fresh);
  }

  /** `fresh` is a page that knows nothing yet, not even about you. */
  protected abstract learn(known: readonly (Known | undefined)[], fresh: boolean): void;

  /** Is this still the one the server is talking about? After everybody was gone it starts over, at another time. */
  is(game: Minigame, ends: number): boolean {
    return this.game.game === game.game && this.game.seed === game.seed && (this.ends === null || Math.abs(this.ends - ends) < 1000);
  }

  /** Milliseconds since the start, and less than 0 before it. */
  elapsed(now: number): number {
    return this.ends === null ? -Infinity : now - this.ends + this.game.playMs;
  }

  /** Brings everyone up to now. */
  abstract update(now: number): void;

  /** How well everyone is doing, seat by seat. */
  abstract get scores(): number[];

  /** Who does not seem to be there. */
  abstract get lost(): readonly boolean[];

  /** You could be playing, and have not touched anything yet. */
  abstract get idle(): boolean;
}
