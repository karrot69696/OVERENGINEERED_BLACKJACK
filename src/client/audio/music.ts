/** Plays whatever is in `src/client/assets/music`, one track after another. No files, no music. */
import { settings } from '../settings.ts';

const tracks = Object.values(
  import.meta.glob<string>('../assets/music/*.{mp3,ogg,m4a,wav,opus}', { eager: true, query: '?url', import: 'default' }),
);
export const hasMusic = tracks.length > 0;

let player: HTMLAudioElement | null = null;
let current = Math.floor(Math.random() * Math.max(1, tracks.length));

export function startMusic(): void {
  if (!hasMusic || player) return;
  player = new Audio(tracks[current]);
  player.loop = tracks.length === 1;
  player.addEventListener('ended', () => {
    current = (current + 1) % tracks.length;
    player!.src = tracks[current]!;
    void player!.play();
  });
  const apply = (): void => {
    player!.volume = settings.value.music;
    if (settings.value.music === 0 || document.hidden) player!.pause();
    else void player!.play().catch(() => {}); // refused until the first tap, then this runs again
  };
  settings.subscribe(apply);
  document.addEventListener('visibilitychange', apply);
  apply();
}
