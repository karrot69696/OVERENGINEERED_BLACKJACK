import {
  botAnswer, isLegal, Match, newMatchState, randomChoice, viewOf, type Ask, type Answer, type Emission, type Rules,
} from '../src/engine/index.ts';

/** A small repeatable generator for test choices. Not for dealing cards. */
export function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Any legal answer at all, to reach corners a sensible player would not. */
export function randomAnswer(ask: Ask, random: () => number): Answer {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  if (ask.kind === 'look') return { do: 'pass' };
  if (ask.kind === 'draft') return { do: 'draft', skill: pick(ask.options) };
  if (ask.kind === 'game') return { do: 'score', score: Math.floor(random() * 4) * 40 }; // often tied, and sometimes 0
  if (ask.kind !== 'action') {
    const picked: Answer = { do: 'pick', choice: randomChoice(ask.choices, random) };
    // Somebody in disguise is asked without having anything to choose.
    const free = ask.kind === 'react' || ask.optional === true;
    return free && (random() < 0.3 || !isLegal(ask, picked)) ? { do: 'pass' } : picked;
  }
  const options: Answer[] = [];
  if (ask.hit) options.push({ do: 'hit' });
  if (ask.stand) options.push({ do: 'stand' });
  for (const seat of ask.battle) options.push({ do: 'battle', seat });
  if ('choices' in ask.skill) {
    const use: Answer = { do: 'skill', choice: randomChoice(ask.skill.choices, random) };
    options.push(use, use);
  }
  const { contracts } = ask;
  if (contracts) options.push({ do: 'stick', contract: Math.floor(random() * contracts.amounts.length), card: pick(contracts.cards), plus: random() < 0.5 });
  return pick(options);
}

export interface Step {
  match: Match;
  output: Emission[];
}

/** Plays a match to the end. `wild` is the share of decisions made at random instead of by the bot. */
export function* playMatch(seed: number, options: { wild?: number; rules?: Partial<Rules>; limit?: number } = {}): Generator<Step, Match> {
  const random = dice(seed);
  const key = Array.from({ length: 8 }, () => Math.floor(random() * 2 ** 32));
  let match = new Match(newMatchState({ key, ...(options.rules && { rules: options.rules }) }));
  yield { match, output: match.takeOutput() };
  for (let i = 0; match.asks.length > 0; i++) {
    if (i > (options.limit ?? 20_000)) throw new Error(`seed ${seed} never finished`);
    const ask = match.asks[Math.floor(random() * match.asks.length)]!;
    const answer =
      random() < (options.wild ?? 0) ? randomAnswer(ask, random) : botAnswer(ask, viewOf(match.state, ask.seat), random);
    if (!match.submit(ask.id, answer)) throw new Error(`illegal ${JSON.stringify(answer)} for ${JSON.stringify(ask)}`);
    const swap = yield { match, output: match.takeOutput() };
    if (swap) match = swap as Match;
  }
  return match;
}
