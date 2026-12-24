/**
 * Browsers start sound and video only in answer to a tap, and differ in what counts: a mouse button when it goes down,
 * a finger when it lifts. So this listens to all of them, and what was refused is simply tried again at the next one.
 */
const TAPS = ['pointerdown', 'touchend', 'click', 'keydown'] as const;

export function onTap(run: () => void): () => void {
  for (const type of TAPS) window.addEventListener(type, run, true);
  return () => {
    for (const type of TAPS) window.removeEventListener(type, run, true);
  };
}
