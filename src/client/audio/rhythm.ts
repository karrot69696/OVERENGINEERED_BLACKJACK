/**
 * Where the music is right now, in beats. Everything that wants to happen on the beat asks here.
 *
 * It follows the clock that the effects are played by too. However long a speaker or an earphone takes, music and effects are
 * late by the same time, and so they stay together.
 */
import { BEAT } from '../../protocol/pacing.ts';

/** This close to a beat, in milliseconds, is on it. */
const CLOSE = 12;
/** Further off than this, and the clock has been standing still. */
const LOST = 60;

let music: { context: BaseAudioContext; first: number } | null = null;
/** When the first beat was, by the clock of the page. */
let origin = 0;

function find(): boolean {
  if (music?.context.state !== 'running') return false;
  // The clock of the audio moves in small jumps, so it is never ahead, and the earliest guess is the best one.
  const guess = performance.now() - (music.context.currentTime - music.first) * 1000;
  origin = guess < origin || guess - origin > LOST ? guess : origin + (guess - origin) * 0.01;
  return true;
}

/** The first moment from `at` on that is `offset` before a multiple of `every` beats. All of it but `every` in milliseconds. */
export function nextBeat(at: number, every: number, offset: number, first: number): number {
  const step = every * BEAT;
  return first + Math.ceil((at + offset - first - CLOSE) / step) * step - offset;
}

export const rhythm = {
  /** `first` is when the first beat of a bar is or was heard, by the clock of `context`. null: the music is off. */
  follow(context: BaseAudioContext | null, first = 0): void {
    music = context && { context, first };
    origin = Infinity;
  },
  /** Beats since the music began. null while there is none to be heard. */
  beat(): number | null {
    return find() ? (performance.now() - origin) / BEAT : null;
  },
  /** Like `nextBeat`. Without music everything happens at once. */
  next(at: number, every: number, offset = 0): number {
    return find() ? nextBeat(at, every, offset, origin) : at;
  },
};
