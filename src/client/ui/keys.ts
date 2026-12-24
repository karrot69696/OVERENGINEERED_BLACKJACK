import { useEffect } from 'react';
import type { Race } from '../game/minigame/race.ts';

/** Runs `press` for every key, unless a dialog is open. It returns whether the key meant something. */
export function useKeys(press: (key: string) => boolean): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.scrim')) return;
      if (press(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);
}

const STEER = new Set(['Space', 'ArrowUp']);

/** In a race the whole screen is one button, and so are the space bar and the up arrow. */
export function useSteering(race: Race | null): void {
  useEffect(() => {
    if (!race) return;
    const down = new Set<string | number>();
    const press = (what: string | number): void => {
      down.add(what);
      race.press();
    };
    const lift = (what: string | number): void => {
      if (down.delete(what) && down.size === 0) race.release();
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!STEER.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); // or the page scrolls, or a button is pressed again
      if (!e.repeat) press(e.code);
    };
    const onKeyUp = (e: KeyboardEvent): void => lift(e.code);
    const onDown = (e: PointerEvent): void => void (e.button === 0 && press(e.pointerId)); // the other buttons open menus, and then nobody hears them go up
    const onUp = (e: PointerEvent): void => lift(e.pointerId);
    const onBlur = (): void => (down.clear(), race.release()); // nobody tells a page about keys that go up elsewhere
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [race]);
}
