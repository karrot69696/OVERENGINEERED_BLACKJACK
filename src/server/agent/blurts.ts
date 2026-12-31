/** AIs like to think aloud, and that gives their hand away. */
import { battleValue, RANK_TEXT, type TableCard } from '../../engine/index.ts';

/** What else there is to count: points of the match, cards, gold, time, chances. */
const COUNTED = String.raw`(?!\p{N}|\s*(?:điểm|points?|pts|lá|cards?|vàng|gold|giây|phút|%))`;

/** Whether somebody says what this hand adds up to, or names everything in it. They may mean something else by it, and nobody could tell. */
export function blurts(text: string, hand: readonly TableCard[], halved: boolean): boolean {
  const cards = hand.flatMap((c) => (c.face ? [{ ...c, face: c.face }] : []));
  if (cards.length === 0) return false;
  const { total, value } = battleValue(cards, halved);
  const adds = [total, value].some((n) => new RegExp(String.raw`(?<!\p{N})${n}${COUNTED}`, 'iu').test(text));
  const ranks = [...new Set(cards.map((c) => RANK_TEXT[c.face.rank]))];
  const names = ranks.every((rank) => new RegExp(String.raw`(?<![\p{L}\p{N}])${rank}(?![\p{L}\p{N}])`, 'u').test(text));
  return adds || (ranks.length > 1 && names);
}
