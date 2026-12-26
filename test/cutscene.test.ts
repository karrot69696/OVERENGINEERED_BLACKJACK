/** Án Tử, Chí Mạng and Biến Hình play for seconds on every screen. The room has to know how long, and wait for no one. */
import { describe, expect, it } from 'vitest';
import { faceKey, type Match, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { durationOf, EFFECTS, GUN_SPEED, MAID_SPEED, NETWORK_GRACE } from '../src/protocol/pacing.ts';
import { ANTU, GUN, MAID } from '../src/client/game/art/figure.ts';
import figure from '../src/client/assets/figures/antu.json';
import maid from '../src/client/assets/figures/chimang.json';
import gunslinger from '../src/client/assets/figures/quyetdau.json';
import { battle, cards, hand, hit, pass, pickSeat, rig, say, skill, stand } from './helpers.ts';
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

it("lands the last blow of Chí Mạng's maid when the table expects it, and lets her finish", () => {
  const time = (pictures: readonly { ms: number }[]): number => pictures.reduce((sum, { ms }) => sum + ms, 0) / MAID_SPEED;
  const { swing, stops, freeze, toss, leave } = EFFECTS.combo;
  expect(time(maid.combo.slice(0, 20))).toBe(swing); // the next one is the one with the big arc
  expect(maid.combo[20]).toMatchObject({ x: maid.slam[7]!.x, y: maid.slam[7]!.y });
  expect(time(maid.combo)).toBeLessThanOrEqual(swing + toss);
  expect(durationOf({ t: 'cardMoved', from: 0, to: 1, cardId: 1, face: null })).toBe(swing + stops + freeze + toss + leave);
  // Every hit waits for these two, so they are short.
  expect(durationOf({ t: 'cardParried', seat: 0, cardId: 1 }) + durationOf({ t: 'cardReleased', seat: 0, cardId: 1 })).toBeLessThanOrEqual(600);
});

it("hits a lost hand with the third shot of Quyết Đấu's gunslinger when the table expects it", () => {
  const { arrive, swing, stops, freeze, leave } = EFFECTS.volley;
  const { combo, fire } = gunslinger;
  // Three times she fires, and the bullet is there two pictures later.
  const fired = combo.flatMap((p, i) => (p.fire?.[0] === 0 ? [i] : []));
  expect(fired).toEqual([19, 26, 38]);
  expect(fire).toHaveLength(7);
  expect(combo.slice(0, fired[2]! + 2).reduce((sum, { ms }) => sum + ms, 0) / GUN_SPEED).toBe(swing);
  expect([combo[0]!.go, combo.at(-1)!.go]).toEqual([0, 0]); // she lands where she began
  // The old cards have been seen to go, so putting them back takes no time any more.
  expect(durationOf({ t: 'handShot', seat: 0 })).toBe(arrive + swing + stops + freeze + leave);
  expect(durationOf({ t: 'handShot', seat: 0 })).toBeLessThanOrEqual(1600);
  expect(durationOf({ t: 'cardReturned', seat: 0, cardId: 1, to: 'bottom', reason: 'rematch' })).toBe(0);
  // For a card that her player gets rid of it is the same up to the first hit.
  const { shot } = EFFECTS;
  expect(combo.slice(0, fired[0]! + 2).reduce((sum, { ms }) => sum + ms, 0) / GUN_SPEED).toBe(shot.swing);
  expect(shot.arrive).toBe(arrive);
  expect(durationOf({ t: 'cardShot', seat: 0, cardId: 1 })).toBe(shot.arrive + shot.swing + shot.freeze + shot.leave);
  expect(durationOf({ t: 'cardReturned', seat: 0, cardId: 1, to: 'bottom', reason: 'rage' })).toBe(0);
});

it('draws all girls equally tall on every screen', () => {
  for (const pixel of [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6]) {
    const tall = (cast: typeof ANTU | typeof MAID | typeof GUN): number => -cast.pictures.idle[0]!.top * cast.size(pixel);
    expect(tall(MAID) / tall(ANTU)).toBeCloseTo(1, 1);
    expect(tall(GUN) / tall(ANTU)).toBeCloseTo(1, 1);
  }
});

describe('Chí Mạng', () => {
  /** An has just hit, and Binh can send the card on. */
  const stopped = () => {
    const w = new World(8);
    const [an, binh, chi, dung] = PEOPLE.map((id) => w.join(id)) as [Client, Client, Client, Client];
    w.tell('an', { t: 'start' });
    w.deal(rig({ hands: ONE_HIT, next: '2S 3S 4S', skills: ['traHang', 'beLai', 'hackNao', 'traHang'] }));
    for (const c of [an, binh, chi, dung]) [c.raw, c.log] = [[], []];
    w.answer('an', hit);
    return { w, an, binh, chi, dung };
  };

  it('is asked once the card has been stopped, and not sooner', () => {
    const all = stopped();
    expect(all.binh.log).toEqual(['cardDrawn', 'cardParried']);
    const [clock] = all.binh.waiting.clocks;
    expect(clock!.endsIn).toBeGreaterThanOrEqual(all.binh.animation + clock!.ms);
    inStep(all);
  });

  it('still holds the card for whoever comes back meanwhile, who learns nothing new about it', () => {
    const all = stopped();
    all.w.wait(3000);
    for (const [seat, id] of PEOPLE.entries()) {
      all.w.drop(id);
      const { table } = all.w.join(id);
      expect(table).toEqual(all.w.truth(seat));
      const card = table!.seats[0]!.hand[2]!;
      expect(table!.parry).toEqual({ by: 1, cardId: card.id });
      expect(card.face !== null).toBe(seat < 2); // whoever drew it, and Binh, who has seen the top of the deck
    }
    all.w.answer('binh', pickSeat(3));
    for (const c of [all.an, all.binh, all.chi, all.dung]) expect(c.table!.parry).toBeNull();
    inStep(all);
  });

  it('lets it go by itself when nobody answers', () => {
    const all = stopped();
    all.w.wait(60_000);
    expect(all.chi.log.slice(0, 3)).toEqual(['cardDrawn', 'cardParried', 'cardReleased']);
    inStep(all);
  });

  it('takes the same time off nobody: what follows waits until the card has landed', () => {
    const all = stopped();
    all.w.answer('binh', pickSeat(2));
    const [clock] = all.an.waiting.clocks;
    expect(all.an.log.slice(-2)).toEqual(['skillUsed', 'cardMoved']);
    expect(clock!.endsIn).toBeGreaterThanOrEqual(clock!.ms + durationOf({ t: 'cardMoved', from: 0, to: 2, cardId: 1, face: null }));
    all.w.answer('an', pass);
    inStep(all);
  });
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
