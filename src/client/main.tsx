import { createRoot } from 'react-dom/client';
import type { Seat } from '../engine/index.ts';
import { App } from './app.tsx';
import { startMusic } from './audio/music.ts';
import { sfx, wakeAudio } from './audio/sfx.ts';
import { Game } from './game/game.ts';
import { Stage } from './game/stage.ts';
import { loadSession, session } from './net/api.ts';
import { Store } from './store.ts';
import './ui/ui.css';
import { viewport } from './viewport.ts';

/** The hero whose skill is being read. */
const inspected = new Store<Seat | null>(null);

// Card art is drawn with the pixel font, so it has to be there first.
await Promise.all(['16px "LastDeal Pixel"', '16px VT323'].map((font) => document.fonts.load(font, 'Ắ')));

let game!: Game;
const stage = await Stage.create(document.getElementById('table')!, {
  onCard: (id) => game.tapCard(id),
  onSeat: (seat) => {
    if (!game.tapSeat(seat) && !game.plain) inspected.set(seat);
  },
});
game = new Game(stage);

function fit(): void {
  const probe = getComputedStyle(document.documentElement);
  const inset = (side: 'left' | 'right'): number => Number.parseFloat(probe.getPropertyValue(`--notch-${side}`)) || 0;
  const ratio = window.devicePixelRatio || 1;
  stage.resize(window.innerWidth, window.innerHeight, ratio, { left: inset('left'), right: inset('right') });
  viewport.set({ ...stage.bounds, unit: stage.scale / ratio });
}
fit();
window.addEventListener('resize', fit);

const firstTouch = (): void => {
  wakeAudio();
  startMusic();
};
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, firstTouch);

if (import.meta.env.DEV) Object.assign(window, { lastdeal: { game, stage, sfx } });

createRoot(document.getElementById('root')!).render(<App game={game} stage={stage} inspected={inspected} />);
await loadSession().catch(() => session.set({ ...session.value, ready: true }));
