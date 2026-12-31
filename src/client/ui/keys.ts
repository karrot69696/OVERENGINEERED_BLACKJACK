import { useEffect } from 'react';
import type { Dir } from '../../engine/minigames/grid.ts';
import type { Contest } from '../game/minigame/contest.ts';
import { Race } from '../game/minigame/race.ts';
import { Scramble } from '../game/minigame/scramble.ts';

/** Somebody is writing, so the keys are letters. */
const isWriting = ({ target }: KeyboardEvent): boolean => target instanceof HTMLInputElement && target.type !== 'checkbox' && target.type !== 'range';

/** Runs `press` for every key, unless a dialog is open. It returns whether the key meant something. */
export function useKeys(press: (key: string) => boolean): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isWriting(e) || document.querySelector('.scrim')) return;
      if (press(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);
}

/** In a minigame the whole screen is there to steer with, and a few keys are. */
export function useSteering(contest: Contest | null): void {
  useEffect(() => {
    if (contest instanceof Race) return pressing(contest);
    if (contest instanceof Scramble) return turning(contest);
  }, [contest]);
}

/** Returns what takes the listeners away again. */
function listen(to: { [Type in keyof WindowEventMap]?: (e: WindowEventMap[Type]) => void }): () => void {
  const all = Object.entries(to) as [string, EventListener][];
  for (const [type, run] of all) window.addEventListener(type, run);
  return () => {
    for (const [type, run] of all) window.removeEventListener(type, run);
  };
}

const PRESS = new Set(['Space', 'ArrowUp']);

/** A race needs one thing only, so everything is the same button. */
function pressing(race: Race): () => void {
  const down = new Set<string | number>();
  const press = (what: string | number): void => {
    down.add(what);
    race.press();
  };
  const lift = (what: string | number): void => {
    if (down.delete(what) && down.size === 0) race.release();
  };
  return listen({
    keydown: (e) => {
      if (!PRESS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); // or the page scrolls, or a button is pressed again
      if (!e.repeat) press(e.code);
    },
    keyup: (e) => lift(e.code),
    pointerdown: (e) => void (e.button === 0 && press(e.pointerId)), // the other buttons open menus, and then nobody hears them go up
    pointerup: (e) => lift(e.pointerId),
    pointercancel: (e) => lift(e.pointerId),
    blur: () => (down.clear(), race.release()), // nobody tells a page about keys that go up elsewhere
  });
}

const WAYS: Partial<Record<string, Dir>> = {
  ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', KeyW: 'up', KeyD: 'right', KeyS: 'down', KeyA: 'left',
};
/** So far a finger has to move until it means something, in CSS pixels. */
const SWIPE = 18;

/** On a board every swipe is a turn, also when the finger never leaves the glass in between. */
function turning(scramble: Scramble): () => void {
  /** Where each finger last meant something. */
  const fingers = new Map<number, { x: number; y: number }>();
  const lift = (e: PointerEvent): void => void fingers.delete(e.pointerId);
  return listen({
    keydown: (e) => {
      const dir = WAYS[e.code];
      if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) scramble.turn(dir);
    },
    pointerdown: (e) => void (e.button === 0 && fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })),
    pointermove: (e) => {
      const from = fingers.get(e.pointerId);
      if (!from) return;
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      scramble.turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    },
    pointerup: lift,
    pointercancel: lift,
  });
}
