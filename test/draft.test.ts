/** Picking a skill before the cards are dealt. */
import { describe, expect, it } from 'vitest';
import { Match, newMatchState, SKILL_IDS, timeoutAnswer, type DraftAsk, type EventOf, type SkillId } from '../src/engine/index.ts';
import { AWAY_GRACE } from '../src/server/room-core.ts';
import { parseClientMessage } from '../src/protocol/messages.ts';
import { askFor, events, KEY, say } from './helpers.ts';
import { dice, playMatch } from './simulate.ts';
import { World } from './world.ts';

const start = (rules = {}): Match => new Match(newMatchState({ key: KEY, rules }));
const options = (m: Match, seat: number): SkillId[] => (askFor(m, seat) as DraftAsk).options;

describe('picking a skill', () => {
  it('asks all four at once, for one of two, before anybody has a card', () => {
    const m = start();
    expect(m.asks.map((a) => [a.kind, a.seat, a.ms])).toEqual([0, 1, 2, 3].map((seat) => ['draft', seat, 40_000]));
    expect(events(m).map((e) => e.t)).toEqual(['roundStarted']);
    expect(m.table.phase).toBe('draft');
    expect(m.table.seats.every((s) => s.hand.length === 0)).toBe(true);
    const picks = [0, 1, 2, 3].map((seat) => options(m, seat)[seat % 2]!);
    for (const seat of [2, 0, 3]) say(m, seat, { do: 'draft', skill: picks[seat]! });
    expect(events(m)).toEqual([]); // nothing to see before the last one is done
    say(m, 1, { do: 'draft', skill: picks[1]! });
    expect(events(m)[0]).toMatchObject({ t: 'skillsDealt', skills: picks });
    expect(m.table.seats.map((s) => s.skill)).toEqual(picks);
    expect(m.table.phase).not.toBe('draft');
  });

  it('takes nothing that was not offered', () => {
    const m = start();
    const other = SKILL_IDS.find((id) => !options(m, 0).includes(id))!;
    const { id } = askFor(m, 0);
    expect(m.submit(id, { do: 'draft', skill: other })).toBe(false);
    expect(m.submit(id, { do: 'pass' })).toBe(false);
    expect(parseClientMessage(JSON.stringify({ t: 'answer', ask: 1, answer: { do: 'draft', skill: 'nope' } }))).toBeNull();
    const picked = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(timeoutAnswer(askFor(m, 0), dice(i)))));
    expect(picked).toEqual(new Set(options(m, 0).map((skill) => JSON.stringify({ do: 'draft', skill }))));
  });

  it('happens every round, or only once where everyone keeps their skill', () => {
    for (const shuffleSkills of [true, false]) {
      const rounds: number[] = [];
      let kept: string | null = null;
      for (const { match, output } of playMatch(5, { rules: { shuffleSkills } })) {
        for (const { event: e } of output) {
          if (e.t === 'roundStarted' && e.draft) rounds.push(e.round);
          if (e.t !== 'skillsDealt' || shuffleSkills) continue;
          expect(kept ??= JSON.stringify(e.skills)).toBe(JSON.stringify(e.skills));
          expect(e.uses).toEqual(e.skills.map((id) => match.state.rules.uses[id]));
        }
      }
      if (shuffleSkills) expect(rounds.length).toBeGreaterThan(1);
      else expect(rounds).toEqual([1]);
    }
  });

  it('gives Quyết Đấu the skill its owner turned down to hide behind', () => {
    let seen = 0;
    for (let i = 0; i < 90; i++) {
      const m = new Match(newMatchState({ key: [i, ...KEY.slice(1)] }));
      const liar = [0, 1, 2, 3].find((seat) => options(m, seat).includes('liDon'));
      if (liar === undefined) continue;
      seen++;
      const mask = options(m, liar).find((id) => id !== 'liDon')!;
      for (const { seat } of [...m.asks]) say(m, seat, { do: 'draft', skill: seat === liar ? 'liDon' : options(m, seat)[0]! });
      const { views } = m.takeOutput().find((o) => o.event.t === 'skillsDealt')!;
      const [own, other] = [views[liar], views[(liar + 1) % 4]] as EventOf<'skillsDealt'>[];
      expect([own!.skills[liar], own!.disguises[liar]?.skill]).toEqual(['liDon', mask]);
      expect([other!.skills[liar], other!.disguises[liar]]).toEqual([mask, null]);
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('in a room', () => {
  const room = () => {
    const w = new World(4);
    const [an, binh] = [w.join('an'), w.join('binh')];
    w.tell('an', { t: 'options', askTime: 2 });
    w.tell('an', { t: 'start' });
    return { w, an, binh };
  };
  const kind = (c: { waiting: { asks: { kind: string }[] } }): string | undefined => c.waiting.asks[0]?.kind;

  it('everybody sees who is not done yet, and nobody what is on offer', () => {
    const { w, an, binh } = room();
    // The bots are done at once.
    expect(an.waiting.clocks).toMatchObject([0, 1].map((seat) => ({ seat, kind: 'draft', skill: null, ms: 80_000 })));
    const mine = (binh.waiting.asks[0] as DraftAsk).options;
    for (const id of mine) expect(an.raw.slice(-1).join()).not.toContain(id);
    w.answer('binh');
    expect(an.waiting.clocks.map((c) => c.seat)).toEqual([0]);
    for (const id of mine) expect(an.raw.slice(-1).join()).not.toContain(id);
    w.join('binh'); // the page is loaded again
    expect(binh.table!.phase).toBe('draft');
    expect(binh.waiting.asks).toEqual([]);
    w.answer('an');
    expect(an.log).toContain('skillsDealt');
  });

  it('goes on without anyone who takes too long or has gone', () => {
    const { w, an, binh } = room();
    w.answer('an');
    w.wait(an.waiting.clocks[0]!.endsIn);
    expect(an.table!.phase).not.toBe('draft');
    const again = room();
    again.w.answer('an');
    again.w.drop('binh');
    expect(kind(again.binh)).toBe('draft');
    again.w.wait(AWAY_GRACE);
    expect(again.an.table!.phase).not.toBe('draft');
    expect(kind(binh)).not.toBe('draft');
  });
});
