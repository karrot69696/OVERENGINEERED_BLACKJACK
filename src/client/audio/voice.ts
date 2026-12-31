/** Reads the chat out loud, with the voices that a device brings along. Nothing is sent anywhere for it. */
import type { ChatLine } from '../../protocol/messages.ts';
import { settings, VOICES } from '../settings.ts';
import { duckMusic } from './music.ts';

type Spoken = 'vi' | 'en';

export const canSpeak = 'speechSynthesis' in globalThis;
/** Whoever says more than anybody can listen to is cut short: only the newest lines are read. */
const WAITING = 3;
/** Everybody sounds a little different, also when there is only one voice for all of them. */
const PITCHES = [1, 1.35, 0.75, 1.18, 0.88];

let queue: ChatLine[] = [];
let speaking = false;
/** Bumped to forget about whatever was being said. */
let turn = 0;

const voices = (language: Spoken): SpeechSynthesisVoice[] => speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(language) && v.localService);
/** A device without a Vietnamese voice would spell the words out in English. Before the list has loaded, nobody knows. */
export const lacksVietnamese = (): boolean => canSpeak && speechSynthesis.getVoices().length > 0 && voices('vi').length === 0;

/** Vietnamese gives itself away by its accents. People who type without them are Vietnamese, too. */
export function languageOf({ text, ai }: Pick<ChatLine, 'text' | 'ai'>): Spoken {
  if (/đ|\p{M}/iu.test(text.normalize('NFD'))) return 'vi';
  return ai === undefined || ai === 'vi' ? 'vi' : 'en';
}

/** Is this one of the lines that should be read? */
export const isRead = ({ ai }: Pick<ChatLine, 'ai'>, voice = settings.value.voice): boolean => voice === 'all' || (voice === 'ai' && ai !== undefined);

export function speak(line: ChatLine): void {
  if (!canSpeak || document.hidden || !isRead(line)) return;
  queue = [...queue, line].slice(-WAITING);
  next();
}

export function hush(): void {
  if (!canSpeak) return;
  turn++;
  queue = [];
  speaking = false;
  speechSynthesis.cancel();
  duckMusic(false);
}

function next(): void {
  if (speaking) return;
  const line = queue.shift();
  if (!line) return duckMusic(false);
  const language = languageOf(line);
  const choice = voices(language);
  const text = line.text.replace(/\p{Extended_Pictographic}|\u{FE0F}/gu, '').trim();
  if (choice.length === 0 || !text) return next();
  const words = new SpeechSynthesisUtterance(text);
  const voice = choice[line.who % choice.length]!;
  Object.assign(words, { voice, lang: voice.lang, pitch: PITCHES[line.who % PITCHES.length], rate: 1.1 });
  const mine = ++turn;
  const done = (): void => {
    if (mine !== turn) return;
    clearTimeout(stuck);
    speaking = false;
    next();
  };
  // Some browsers forget to say that they have finished.
  const stuck = setTimeout(() => (speechSynthesis.cancel(), done()), 4000 + text.length * 150);
  words.onend = words.onerror = done;
  speaking = true;
  duckMusic(true);
  speechSynthesis.speak(words);
}

if (canSpeak) {
  speechSynthesis.getVoices(); // the first call only makes the browser look for them
  let was = settings.value.voice;
  settings.subscribe(() => {
    if (VOICES.indexOf(settings.value.voice) < VOICES.indexOf(was)) hush();
    was = settings.value.voice;
  });
}
