import { createRoot } from 'react-dom/client';
import type { Seat } from '../engine/index.ts';
import { App } from './app.tsx';
import { startMusic } from './audio/music.ts';
import { sfx, wakeAudio } from './audio/sfx.ts';
import { Game } from './game/game.ts';
import { Stage } from './game/stage.ts';
import { loadSession, session } from './net/api.ts';
import { Store } from './store.ts';
import { onTap } from './tap.ts';
import './ui/ui.css';
import { viewport } from './viewport.ts';

/** The hero whose skill is being read. */
const inspected = new Store<Seat | null>(null);

// Card art is drawn with the pixel font, so it has to be there first.
await document.fonts.load('16px "LastDeal Pixel"', 'Ắ');

let game!: Game;
const stage = await Stage.create(document.getElementById('table')!, {
  onCard: (id) => game.tapCard(id),
  onPeeked: (index) => game.tapPeeked(index),
  onSlot: (slot) => game.tapSlot(slot),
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

onTap(() => {
  wakeAudio();
  startMusic();
});

// A phone that locks its screen loses every connection, and Vite then loads the page again. The room gets its own line
// back, so on a phone that waits until nobody is playing. On this computer it happens at once, as usual.
if (!isSecureContext) {
  import.meta.hot?.on('vite:ws:disconnect', () => new Promise<void>((reload) => {
    const look = (): void => {
      if (!game.view.value.room && !game.view.value.table) reload();
    };
    look();
    game.view.subscribe(look);
  }));
}

if (import.meta.env.DEV) Object.assign(window, { lastdeal: { game, stage, sfx } });

createRoot(document.getElementById('root')!).render(<App game={game} stage={stage} inspected={inspected} />);
await loadSession().catch(() => session.set({ ...session.value, ready: true }));
