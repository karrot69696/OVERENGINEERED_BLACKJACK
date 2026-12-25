/** Án Tử and Biến Hình play for seconds on every screen. The room has to know how long, and wait for no one. */
import { describe, expect, it } from 'vitest';
import { faceKey, type Match, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { durationOf, EFFECTS, NETWORK_GRACE } from '../src/protocol/pacing.ts';
import figure from '../src/client/assets/figures/antu.json';
import { battle, cards, hand, rig, say, skill, stand } from './helpers.ts';
import { World, type Client } from './world.ts';

const PEOPLE = ['an', 'binh', 'chi', 'dung'];
/** Án Tử's scene, when she passes this many players. */
const lengthFor = (checked: number): number => durationOf({ t: 'scytheSwung', by: 0, checked: Array.from({ length: checked }, (_, i) => i), cuts: [] });

type Hands = [string, string, string, string];

/** Four people at a table where An has raised the scythe and Dung, the host, can begin the battles. */
function beforeTheStrike(hands: Hands, next = '2S 3S 4S', skills: [SkillId, SkillId, SkillId, SkillId] = ['chemDau', 'traHang', 'hackNao', 'traHang'], prepare = (m: Match) => {
  say(m, 0, skill('raise'));
  for (const s of [0, 1, 2]) say(m, s, stand);
}) {
  const w = new World(8);
  const [an, binh, chi, dung] = PEOPLE.map((id) => w.join(id)) as [Client, Client, Client, Client];
  w.tell('an', { t: 'start' });
  const match = rig({ hands, next, skills });
  prepare(match);
  w.deal(match);
  for (const c of [an, binh, chi, dung]) [c.raw, c.log] = [[], []];
  return { w, an, binh, chi, dung };
}
const sent = (c: Client): TableEvent[] => c.raw.flatMap((line) => (JSON.parse(line) as { events?: TableEvent[] }).events ?? []);
const swing = (c: Client) => sent(c).find((e) => e.t === 'scytheSwung') as Extract<TableEvent, { t: 'scytheSwung' }>;
const inStep = ({ w, an, binh, chi, dung }: ReturnType<typeof beforeTheStrike>): void =>
  [an, binh, chi, dung].forEach((c, seat) => expect(c.table).toEqual(w.truth(seat)));

/** What An is asked after the strike: which of the cut off cards to take. */
const ONE_HIT: Hands = ['TS 5S', 'TH 9H', 'TD 8D', 'TC 7C'];

it('is as long as the two effects are meant to be', () => {
  expect(lengthFor(2)).toBeGreaterThanOrEqual(4000);
  expect(lengthFor(3)).toBeLessThanOrEqual(5000);
  expect(lengthFor(3) - lengthFor(2)).toBe(EFFECTS.scythe.perPlayer);
  expect(durationOf({ t: 'fakeAdded', seat: 0, cardId: 1, face: { rank: 1, suit: 'H' } })).toBe(1500);
});

it("brings Án Tử's blade down at the picture in which it lands, and lets her finish before she leaves", () => {
  const time = (pictures: readonly { ms: number }[]): number => pictures.reduce((sum, { ms }) => sum + ms, 0);
  const { swing, fall } = EFFECTS.scythe;
  expect(time(figure.slam.slice(0, 7))).toBe(swing); // the eighth is the one with the big arc
  expect(time(figure.slam)).toBeLessThanOrEqual(swing + fall);
});

describe('Án Tử', () => {
  it.each<[string, Hands, string, number[]]>([
    ['one player', ONE_HIT, '2S', [1]],
    ['two players', ['TS 5S', 'TH 9H', 'KD 9D', 'TC 7C'], '2S 3S', [1, 2]],
    ['the second best, because the best hand is that of her own player', ['TS KS', 'TH 7H', 'TD 8D', 'TC 7C'], '2S', [2]],
  ])('takes everyone the same time and past the same players when it hits %s', (_, hands, next, hit) => {
    const all = beforeTheStrike(hands, next);
    all.w.answer('dung', battle(0));
    for (const c of [all.an, all.binh, all.chi, all.dung]) {
      expect(swing(c).checked).toEqual([1, 2]);
      expect(swing(c).cuts.map((cut) => cut.seat)).toEqual(hit);
      expect(durationOf(swing(c))).toBe(lengthFor(swing(c).checked.length));
    }
    inStep(all);
  });

  it('passes everyone and hits no one when every hand is over 21', () => {
    const all = beforeTheStrike(['TS 6S', 'TH 7H', 'TD 8D', 'TC 7C'], '9S 9H 9D', undefined, (m) => {
      say(m, 0, skill('raise'));
      for (const s of [0, 1, 2]) say(m, s, { do: 'hit' }), say(m, s, stand);
    });
    all.w.answer('dung', battle(0));
    expect(swing(all.an)).toMatchObject({ checked: [1, 2], cuts: [] });
    expect(durationOf(swing(all.an))).toBe(lengthFor(2));
    inStep(all);
  });

  it('passes all three players when the host has raised it, and not the host', () => {
    const all = beforeTheStrike(['TS 5S', 'TH 7H', 'TD 6D', 'TC 9C'], '2S', ['traHang', 'traHang', 'hackNao', 'chemDau'], (m) => {
      for (const s of [0, 1, 2]) say(m, s, stand);
      say(m, 3, skill('raise'));
    });
    all.w.answer('dung', battle(0));
    expect(swing(all.an)).toMatchObject({ by: 3, checked: [0, 1, 2], cuts: [{ seat: 1 }] });
    inStep(all);
  });

  it('gives nobody the new card, or anything from which to guess it, but the player who draws it', () => {
    const all = beforeTheStrike(ONE_HIT);
    const watcher = all.w.join('watcher');
    all.w.answer('dung', battle(1));
    all.w.drop('chi');
    all.w.join('chi'); // gets the whole table once more
    const [fresh] = cards('2S');
    expect(hand(all.w.truthful(), 1)).toBe('9H 2S');
    const mentions = (c: Client): number => c.raw.filter((line) => line.includes(`"rank":${fresh!.rank},"suit":"${fresh!.suit}"`)).length;
    expect([all.an, all.chi, all.dung, watcher].map(mentions)).toEqual([0, 0, 0, 0]);
    expect(mentions(all.binh)).toBeGreaterThan(0);
    expect(sent(all.an).find((e) => e.t === 'cardDrawn')).toMatchObject({ seat: 1, face: null });
  });

  it('starts the clock of the next question when the scene is over, and not sooner', () => {
    const { w, an, binh } = beforeTheStrike(ONE_HIT);
    w.answer('dung', battle(1));
    const [clock] = an.waiting.clocks;
    expect(an.waiting.asks).toMatchObject([{ step: 'claim' }]);
    expect(an.animation).toBeGreaterThanOrEqual(lengthFor(2));
    expect(clock!.endsIn).toBeGreaterThanOrEqual(an.animation + clock!.ms);
    expect(clock!.endsIn).toBeLessThanOrEqual(binh.animation + clock!.ms + NETWORK_GRACE + 1000);
  });

  it('waits for no browser: gone, silent or watching, the match goes on at the same moment', () => {
    /** When the host can go on, counted from the strike. */
    const until = (during: (w: World) => void): number => {
      const { w, dung } = beforeTheStrike(ONE_HIT);
      w.answer('dung', battle(1));
      const from = w.now;
      during(w);
      for (let i = 0; i < 400 && !dung.waiting.asks.some((a) => a.kind === 'action'); i++) w.wait(100);
      return w.now - from;
    };
    const normal = until(() => {});
    expect(normal).toBeLessThan(60_000);
    expect(until((w) => (w.wait(1000), w.drop('binh')))).toBe(normal); // the one who was hit closes the page
    expect(until((w) => (w.wait(2000), w.drop('chi'), w.wait(1000), w.join('chi')))).toBe(normal); // a bystander loads it again
  });

  it('is over for somebody who comes back in the middle of it: the table is the way it left it', () => {
    const all = beforeTheStrike(ONE_HIT);
    all.w.answer('dung', battle(1));
    all.w.wait(2000);
    for (const [seat, id] of PEOPLE.entries()) {
      all.w.drop(id);
      const back = all.w.join(id);
      expect(back.table).toEqual(all.w.truth(seat));
      expect(back.table!.severed!.cards.map((c) => faceKey(c.face!))).toEqual([faceKey(cards('TH')[0]!)]);
      expect(back.table!.scythe).toBeNull();
    }
    expect(all.an.waiting.asks).toMatchObject([{ step: 'claim' }]); // and still theirs to answer
    expect(all.w.answer('an')).toBeTruthy();
    inStep(all);
  });
});

describe('Biến Hình', () => {
  it('adds its moment to the clock, and is on the table of whoever comes back during it', () => {
    const all = beforeTheStrike(ONE_HIT, '2S', ['bienHinh', 'traHang', 'hackNao', 'traHang'], () => {});
    all.w.answer('an', skill([1]));
    expect(all.an.log).toEqual(['skillUsed', 'fakeAdded']);
    expect(all.an.waiting.clocks[0]!.endsIn).toBeGreaterThanOrEqual(1500 + all.an.waiting.clocks[0]!.ms);
    all.w.wait(500);
    all.w.drop('chi');
    expect(all.w.join('chi').table!.seats[1]!.hand[2]).toMatchObject({ fake: true, faceUp: false, face: { rank: 1 } });
    inStep(all);
  });
});
