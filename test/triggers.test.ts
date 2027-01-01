import { afterEach, describe, expect, it } from 'vitest';
import { SKILLS } from '../src/engine/index.ts';
import { onChange, onEvent, type Skill } from '../src/engine/skill.ts';
import { askFor, battle, hit, pass, pickMode, points, rig, say, skill, stand } from './helpers.ts';

/** Shows that a new skill with an awkward condition needs its own file and nothing else. */
const original = SKILLS.traHang;
const install = (skill: Partial<Skill>): void => {
  SKILLS.traHang = { id: 'traHang', triggers: [], ...skill };
};
afterEach(() => {
  SKILLS.traHang = original;
});

const deal: Parameters<typeof rig>[0] = {
  hands: ['2S 3S', 'TH 6H', 'TD 4D', 'TC 9C'],
  next: '2H 3H 4H 5H',
  skills: ['hackNao', 'hackNao', 'traHang', 'hackNao'],
};

describe('conditions that are watched, not announced', () => {
  it('fires once when a condition becomes true, whatever made it true', () => {
    const fired: number[] = [];
    install({
      triggers: [
        // "When someone else holds four or more cards while my total is under 17"
        onChange((g) => g.value() < 17 && g.seats().some((s) => s !== g.me && g.hand(s).length >= 4), {
          id: 'toy.crowded',
          when: (_g, change) => change.now,
          run: (g) => {
            fired.push(g.hand(0).length);
            g.gainUses(1);
          },
        }),
      ],
    });
    const m = rig(deal);
    say(m, 0, hit);
    expect(fired).toEqual([]);
    say(m, 0, hit);
    expect(fired).toEqual([4]);
    say(m, 0, hit); // still true, so nothing new happened
    expect(fired).toEqual([4]);
    expect(m.table.seats[2]!.uses).toBe(4);
  });

  it('drops a reaction whose condition stopped being true while others were deciding', () => {
    install({
      triggers: [
        onEvent('cardDrawn', {
          id: 'toy.first',
          when: (g, e) => e.reason === 'hit' && g.hand(e.seat).length === 3,
          ask: (g, e) => ({ kind: 'card', cards: g.hand(e.seat).map((c) => c.id) }),
          run: (g, _e, choice) => {
            if (choice?.kind === 'card') g.returnToDeck(choice.card);
          },
        }),
      ],
    });
    // Seats 1 and 2 both react to a third card. Once seat 1 removes one, seat 2 has nothing to react to.
    const m = rig({ ...deal, skills: ['hackNao', 'traHang', 'traHang', 'hackNao'] });
    say(m, 0, hit);
    const ask = askFor(m, 1);
    expect(ask.kind).toBe('react');
    say(m, 1, { do: 'pick', choice: { kind: 'card', card: m.table.seats[0]!.hand[0]!.id } });
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'action']]);

    say(m, 0, hit);
    say(m, 1, pass);
    expect(askFor(m, 2).kind).toBe('react'); // seat 1 passed, so it is seat 2's turn to be asked
  });

  it('asks Vùng Ký Ức about a hand that changes after its owner stood, before the next turn starts', () => {
    install({
      triggers: [onEvent('stood', { id: 'toy.push', when: (_g, e) => e.seat === 0, run: (g, e) => g.move(g.hand()[0]!.id, e.seat) })],
    });
    const m = rig({ ...deal, skills: ['quayXe', 'hackNao', 'traHang', 'hackNao'] });
    say(m, 0, skill('snapshot'));
    say(m, 0, stand);
    expect(askFor(m, 0)).toMatchObject({ kind: 'react', skill: 'quayXe', choices: { kind: 'mode', modes: ['snapshot', 'rewind'] } });
  });

  it('hears of every fight before it begins, and whether that is a duel', () => {
    const fights: unknown[] = [];
    install({ triggers: [onEvent('battleNext', { id: 'toy.bell', when: () => true, run: (g, e) => void fights.push([e.a, e.b, e.duel === true, g.table.seats[e.b]!.met]) })] });
    const m = rig({ ...deal, skills: ['hackNao', 'khoMau', 'traHang', 'hackNao'] });
    say(m, 0, stand);
    say(m, 1, skill([0]));
    say(m, 0, pickMode('accept'));
    say(m, 1, pass);
    expect(fights).toEqual([[1, 0, true, false]]);
    for (const seat of [1, 2]) say(m, seat, stand);
    for (const foe of [0, 2]) say(m, 3, battle(foe));
    expect(fights.slice(1)).toEqual([[3, 0, false, true], [3, 2, false, false]]);
  });

  it('stops with an error instead of hanging when two triggers feed each other', () => {
    install({ triggers: [onEvent('usesGained', { id: 'toy.loop', when: () => true, run: (g) => g.gainUses(1) })] });
    const m = rig(deal);
    say(m, 0, stand);
    say(m, 1, stand);
    install({
      triggers: [
        onEvent('stood', { id: 'toy.spark', when: () => true, run: (g) => g.gainUses(1) }),
        onEvent('usesGained', { id: 'toy.loop', when: () => true, run: (g) => g.gainUses(1) }),
      ],
    });
    expect(() => say(m, 2, stand)).toThrow('never settled');
    expect(points(m)).toEqual([0, 0, 0, 0]);
  });
});
