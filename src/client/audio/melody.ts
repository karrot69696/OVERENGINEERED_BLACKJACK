import { beats } from '../../protocol/pacing.ts';

/** `count` is a melody of 16 notes, one for each card: the first 8 rise, and from there on the last 8 go round. In seconds. */
export const COUNT_NOTE = 0.158;
/** Up to this many cards are counted two to a beat, and more of them four to a beat. */
const CALMLY = 7;
export const countPace = (cards: number): number => beats(cards > CALMLY ? 0.25 : 0.5) / 1000;
const [RISING, NOTES] = [8, 16];
export const noteOfCount = (n: number): number => (n < RISING ? n : RISING + ((n - RISING) % (NOTES - RISING)));
