import { wakeAudio } from './audio/sfx.ts';
import { onTap } from './tap.ts';

/** Waiting for others is no reason for the phone to lock itself. Returns how to stop. */
export const keepAwake = (): (() => void) => (isSecureContext ? holdLock() : playNothing());

function holdLock(): () => void {
  let lock: WakeLockSentinel | undefined;
  const ask = async (): Promise<void> => {
    if (!document.hidden) lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
  };
  void ask();
  document.addEventListener('visibilitychange', ask); // the lock is dropped whenever the page is hidden
  return () => {
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}

/**
 * Browsers give that lock to https pages only, and `npm run dev` on your wifi is not one. But a phone does not lock
 * while a video plays, so this plays an empty one. An iPhone wants it to have sound as well, so there it gets silence.
 */
function playNothing(): () => void {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const pen = canvas.getContext('2d');
  const film = canvas.captureStream?.(1) as MediaStream | undefined;
  if (!pen || !film) return () => {};
  const draw = (): void => pen.fillRect(0, 0, 16, 16);
  draw();
  const drawing = setInterval(draw, 1000); // the first picture often comes before the video is ready for it

  const { audioSession } = navigator as { audioSession?: { type: string } }; // only iPhones, iPads and Macs have one
  if (audioSession) {
    audioSession.type = 'ambient'; // or the silence would stop the music you are listening to
    film.addTrack(wakeAudio().createMediaStreamDestination().stream.getAudioTracks()[0]!);
  }

  const video = document.createElement('video');
  video.playsInline = true;
  video.srcObject = film;
  const play = (): void => void video.play().catch(() => {});
  play();
  const forget = onTap(play);
  document.addEventListener('visibilitychange', play);
  return () => {
    forget();
    document.removeEventListener('visibilitychange', play);
    clearInterval(drawing);
    video.pause();
  };
}
