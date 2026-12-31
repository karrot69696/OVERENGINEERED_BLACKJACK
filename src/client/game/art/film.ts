/** The two short films of Tiên Tri's girl. They have no sound here, that is played like any other. */
import { Texture, VideoSource } from 'pixi.js';
import eyeUrl from '../../assets/figures/tientri-eye.mp4?url';
import zodiacUrl from '../../assets/figures/tientri-zodiac.mp4?url';

/** Further away from the clock of the table than this, in seconds, and it jumps. Anything less nobody can see, and every jump shows. */
const DRIFT = 0.12;
/** A device that does not want to play it gets it picture by picture. */
const PICTURE = 1 / 30;

export class Film {
  readonly #url: string;
  #loading: Promise<void> | undefined;
  #video: HTMLVideoElement | null = null;
  #texture: Texture | null = null;
  #rolling = false;
  #refused = false;

  constructor(url: string) {
    this.#url = url;
  }

  /** Four megabytes for the two of them, so they are only fetched once somebody at the table has her skill, and all of it before the first picture is needed. */
  load(): Promise<void> {
    return (this.#loading ??= (async () => {
      const file = await fetch(this.#url);
      if (!file.ok) throw new Error(`${this.#url}: ${file.status}`);
      const video = document.createElement('video');
      [video.muted, video.playsInline, video.preload] = [true, true, 'auto'];
      const ready = new Promise((resolve, reject) => {
        video.addEventListener('loadeddata', resolve, { once: true });
        video.addEventListener('error', reject, { once: true });
      });
      video.src = URL.createObjectURL(await file.blob());
      video.load();
      // Some phones unpack nothing before it has been played once.
      await video.play().then(() => video.pause(), () => {});
      await ready;
      video.currentTime = 0;
      const source = new VideoSource({
        resource: video, width: video.videoWidth, height: video.videoHeight, scaleMode: 'linear', alphaMode: 'no-premultiply-alpha', autoLoad: false, autoPlay: false, autoUpdate: false,
      });
      [this.#video, this.#texture] = [video, new Texture({ source })];
    })().catch(() => {
      this.#loading = undefined; // the next one to need it tries again
    }));
  }

  /** null until it could be shown at once. */
  get texture(): Texture | null {
    return this.#texture;
  }

  /** Call for every picture of the table while it can be seen. `at`: in seconds from its beginning. After its end the last picture stays. */
  roll(at: number, rate: number): void {
    const video = this.#video;
    if (!video) return;
    const goal = Math.min(at, video.duration - 0.01);
    const off = Math.abs(video.currentTime - goal);
    if (!this.#rolling) {
      [this.#rolling, this.#refused] = [true, false];
      if (off > PICTURE) video.currentTime = goal;
      video.playbackRate = Math.min(4, Math.max(0.25, rate));
      video.play().catch(() => (this.#refused = true));
    } else if (!video.seeking && !video.ended && off > (this.#refused ? PICTURE : DRIFT)) video.currentTime = goal;
    this.#texture!.source.update();
  }

  /** Nobody can see it any more. It goes back to its beginning, for the next time. */
  stop(): void {
    if (!this.#rolling) return;
    this.#rolling = false;
    this.#video!.pause();
    this.#video!.currentTime = 0;
  }
}

/** An eye that looks at you, and the signs of the zodiac. */
export const EYE = new Film(eyeUrl);
export const ZODIAC = new Film(zodiacUrl);
