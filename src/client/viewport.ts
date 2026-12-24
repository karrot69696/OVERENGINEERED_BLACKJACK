import type { Bounds } from './game/layout.ts';
import { Store } from './store.ts';

/** The screen in art pixels, shared by the canvas and the page on top of it. */
export const viewport = new Store<Bounds & { unit: number }>({ w: 640, h: 360, left: 0, right: 0, unit: 1 });
