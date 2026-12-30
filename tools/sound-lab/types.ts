import type { Table, TableEvent } from '../../src/engine/index.ts';
import type { Runner } from '../../src/engine/minigames/runner.ts';
import type { Turn } from '../../src/engine/minigames/grid.ts';
import type { SoundId } from '../../src/client/audio/sfx.ts';
import type { RoomView, Waiting } from '../../src/protocol/messages.ts';

interface Base {
  label: string;
  room: RoomView;
  table: Table;
}
/** A moment of a match: the table before it, and what happens. */
export interface TableScene extends Base {
  kind: 'table';
  events: TableEvent[];
}
/** Something on the page itself: a button, a clock, a phrase. */
export interface PageScene extends Base {
  kind: 'page';
  act: 'hover' | 'click' | 'blocked' | 'clock' | 'phrase';
  waiting: Waiting;
}
/** A stretch of a minigame, from `elapsed` on, for `ms`. */
export interface GameScene extends Base {
  kind: 'game';
  elapsed: number;
  ms: number;
  run?: Runner;
  turns?: Turn[];
  /** Somebody steers the cube, or it runs into the next thing. */
  steered: boolean;
}
export type Scene = TableScene | PageScene | GameScene;
/** What has a row in the lab: every effect, and the music. */
export type RowId = SoundId | 'soundtrack';
export type Scenes = Record<string, Scene[]>;
/** A corrected copy of one of the owner's recordings. */
export interface Fix {
  what: string;
  /** How long the recording was that it was made from. Any other one does not need it. */
  seconds: number;
  volume?: number;
  url: string;
}
export type Fixes = Partial<Record<RowId, Fix>>;
