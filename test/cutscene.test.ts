/** Án Tử, Chí Mạng and Biến Hình play for seconds on every screen. The room has to know how long, and wait for no one. */
import { describe, expect, it } from 'vitest';
import { faceKey, type Match, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { BAR_WAIT, BEAT, beats, durationOf, EFFECTS, GUN_SPEED, MAID_SPEED, NETWORK_GRACE, LATE, leadOf, playTime } from '../src/protocol/pacing.ts';
import { ANTU, CHEMIST, CIRCLES, EXPLOSION, GRAPPLER, GUN, KEEPER, MAID, OFFICER, SEER, STRIKE } from '../src/client/game/art/figure.ts';
import { CARD } from '../src/client/game/art/cards.ts';
import { BLAST, curve, flown } from '../src/client/game/chemist.ts';
import { GRAB, progress } from '../src/client/game/grappler.ts';
import { turned } from '../src/client/game/art/clock.ts';
import { racing, TURN } from '../src/client/game/keeper.ts';
import { courtSpots, cuffSpot, deckSpot, maidSpot, mySpots, rowSpots, seatSpot, seerSpot, theirSpots, tieSpot, visionSpots, type Bounds, type Place } from '../src/client/game/layout.ts';
import { ARREST, CUFFS } from '../src/client/game/police.ts';
import { VISION } from '../src/client/game/seer.ts';
import figure from '../src/client/assets/figures/antu.json';
import maid from '../src/client/assets/figures/chimang.json';
import gunslinger from '../src/client/assets/figures/quyetdau.json';
import { battle, cards, hand, hit, pass, pickSeat, rig, say, skill, stand, swap } from './helpers.ts';
import { World, type Client } from './world.ts';

const PEOPLE = ['an', 'binh', 'chi', 'dung'];
/** Án Tử's scene, when she passes this many players. */
const lengthFor = (checked: number): number => durationOf({ t: 'scytheSwung', by: 0, checked: Array.from({ length: checked }, (_, i) => i), cuts: [] });

/** On a half beat, or so close that nobody can hear the difference. */
const onBeat = (ms: number): void => expect(Math.abs(ms / (BEAT / 2) - Math.round(ms / (BEAT / 2))) * (BEAT / 2)).toBeLessThanOrEqual(5);
/** Long enough for all of it but the last few milliseconds, and not much longer. */
const fits = (e: TableEvent, ms: number): void => {
  const rest = playTime(e) - leadOf(e) - ms;
  expect(rest).toBeGreaterThan(-BEAT / 10);
  expect(rest).toBeLessThan(BEAT / 2);
};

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
  // The server also allows for the bar she may have to wait for.
  expect(lengthFor(2) - BAR_WAIT).toBeGreaterThanOrEqual(4000);
  expect(lengthFor(3) - BAR_WAIT).toBeLessThanOrEqual(5000);
  expect(lengthFor(3) - lengthFor(2)).toBeCloseTo(EFFECTS.scythe.perPlayer);
  expect(durationOf({ t: 'fakeAdded', seat: 0, cardId: 1, face: { rank: 1, suit: 'H' } })).toBeCloseTo(beats(5));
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
  const thrown: TableEvent = { t: 'cardMoved', from: 0, to: 1, cardId: 1, face: null };
  onBeat(leadOf(thrown) + swing + stops);
  fits(thrown, swing + stops + freeze + toss + leave);
  // Every hit waits for these two, so they are short.
  expect(durationOf({ t: 'cardParried', seat: 0, cardId: 1 }) + durationOf({ t: 'cardReleased', seat: 0, cardId: 1 })).toBeCloseTo(beats(2));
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
  onBeat(leadOf({ t: 'handShot', seat: 0 }) + arrive + swing + stops);
  fits({ t: 'handShot', seat: 0 }, arrive + swing + stops + freeze + leave);
  expect(durationOf({ t: 'handShot', seat: 0 })).toBeLessThanOrEqual(1600);
  expect(durationOf({ t: 'cardReturned', seat: 0, cardId: 1, to: 'bottom', reason: 'rematch' })).toBe(0);
  // For a card that her player gets rid of it is the same up to the first hit.
  const { shot } = EFFECTS;
  expect(combo.slice(0, fired[0]! + 2).reduce((sum, { ms }) => sum + ms, 0) / GUN_SPEED).toBe(shot.swing);
  expect(shot.arrive).toBe(arrive);
  onBeat(leadOf({ t: 'cardShot', seat: 0, cardId: 1 }) + shot.arrive + shot.swing);
  fits({ t: 'cardShot', seat: 0, cardId: 1 }, shot.arrive + shot.swing + shot.freeze + shot.leave);
  expect(durationOf({ t: 'cardReturned', seat: 0, cardId: 1, to: 'bottom', reason: 'rage' })).toBe(0);
});

it('draws all girls equally tall on every screen', () => {
  for (const pixel of [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6]) {
    const tall = (cast: typeof ANTU | typeof MAID | typeof GUN | typeof GRAPPLER | typeof CHEMIST): number => -cast.pictures.idle[0]!.top * cast.size(pixel);
    expect(tall(MAID) / tall(ANTU)).toBeCloseTo(1, 1);
    expect(tall(GUN) / tall(ANTU)).toBeCloseTo(1, 1);
    expect(tall(GRAPPLER) / tall(ANTU)).toBeCloseTo(1, 1);
    expect(tall(CHEMIST) / tall(ANTU)).toBeCloseTo(1, 1);
    expect((-OFFICER.pictures.body[0]!.top * OFFICER.size(pixel)) / tall(ANTU)).toBeCloseTo(1, 1);
    expect((-SEER.pictures.idle[0]!.top * SEER.size(pixel)) / tall(ANTU)).toBeCloseTo(1, 1);
    expect((-KEEPER.pictures.idle[0]!.top * KEEPER.size(pixel)) / tall(ANTU)).toBeCloseTo(1, 1);
  }
});

describe('Tố Giác', () => {
  const cuffed: TableEvent = { t: 'seatCuffed', seat: 0, by: 1 };
  const freed: TableEvent = { t: 'seatFreed', seat: 0, by: 1 };
  const cancelled: TableEvent = { t: 'skillCancelled', seat: 0, skill: 'hackNao', by: 1 };

  it('throws, pulls, hits and burns exactly when the owner timed it', () => {
    const { arrive } = EFFECTS.cuff;
    const wanted = { throws: 210, clamps: 360, yanks: 470, holds: 770 };
    for (const [beat, ms] of Object.entries(wanted)) expect(CUFFS[beat as keyof typeof wanted] * 1000 - arrive, beat).toBeCloseTo(ms);
    const later = { hits: 1380, erupts: 1940, returns: 2290, lands: 2650, over: 3070 };
    for (const [beat, ms] of Object.entries(later)) expect(ARREST[beat as keyof typeof later] * 1000 - leadOf(cancelled) + 770, beat).toBeCloseTo(ms);
    onBeat(CUFFS.clamps * 1000);
    onBeat(ARREST.hits * 1000);
    fits(cuffed, CUFFS.holds * 1000);
    fits(cancelled, ARREST.over * 1000 - leadOf(cancelled));
    // Every skill waits for these two while somebody has Tố Giác.
    expect(durationOf(cuffed) + durationOf(freed)).toBeCloseTo(beats(4));
  });

  it('has a picture ready for every one of those moments', () => {
    const time = (pictures: readonly { ms: number }[], from: number, to: number): number => pictures.slice(from, to).reduce((sum, { ms }) => sum + ms, 0);
    const { cuff, arrest } = EFFECTS;
    const { grab } = OFFICER.pictures;
    expect([time(grab, 0, 2), time(grab, 2, 4), time(grab, 4, 5), time(grab, 5, 6), time(grab, 6, 7)]).toEqual([cuff.windup, cuff.cast, cuff.clamp, cuff.yank, cuff.got]);
    const { strike } = STRIKE.pictures;
    expect([time(strike, 0, 2), time(strike, 2, 3), time(strike, 3, 8), time(strike, 8, 9), time(strike, 9, 11), time(strike, 11, 16)])
      .toEqual([arrest.raise, arrest.swing, arrest.tiger, arrest.leap, arrest.slam, arrest.pillar]);
    expect(time(strike, 16, 21)).toBeLessThanOrEqual(arrest.back + arrest.settle);
  });

  it('stands on every screen with the portrait before her, above the question and out of the way of a card in the middle', () => {
    for (const [w, h] of [[640, 360], [667, 375], [723, 334], [853, 480], [640, 480]] as const) {
      const b: Bounds = { w, h, left: 0, right: 0 };
      // From her back to the far edge of the portrait. Both as wide as they are at the usual size.
      const room = (place: Place, held: 'left' | 'right' | null): [number, number] => {
        const { x, y, way } = cuffSpot(place, held, b);
        expect(y).toBeLessThanOrEqual(h - 164);
        const [from, to] = way > 0 ? [x - 24, x + 76] : [x - 76, x + 24];
        expect(from).toBeGreaterThan(80); // the portraits on either side
        expect(to).toBeLessThan(w - 80);
        return [from, to];
      };
      for (const place of ['me', 'right', 'top', 'left'] as const) {
        // She throws at where it is.
        const { x, way } = cuffSpot(place, null, b);
        expect(Math.sign(seatSpot(place, b).x - x)).toBe(way);
        room(place, null);
        expect(room(place, 'left')[1]).toBeLessThan(maidSpot(b).x - 20);
      }
      for (const place of ['me', 'right', 'top'] as const) expect(room(place, 'right')[0]).toBeGreaterThan(tieSpot(1, b).card.x + 14);
      for (const place of ['me', 'top', 'left'] as const) expect(room(place, 'left')[1]).toBeLessThan(tieSpot(-1, b).card.x - 14);
    }
  });
});

describe('Tiên Tri', () => {
  const peeked: TableEvent = { t: 'deckPeeked', viewer: 0, faces: null, laid: 3 };

  it('looks into the future exactly when the owner timed it, and is hit on the beat', () => {
    expect(VISION).toMatchObject({ eye: 0, bursts: 1424, beams: 2174, hits: 2314, stars: 2454, shown: 3637 });
    onBeat(leadOf(peeked) + VISION.hits);
    // The question comes when the last of the white is about to go.
    expect(durationOf(peeked) - leadOf(peeked)).toBeGreaterThanOrEqual(3787);
    expect(durationOf(peeked)).toBeCloseTo(beats(12.5));
  });

  it('takes no longer than before to look at a single card', () => {
    expect(durationOf({ t: 'deckPeeked', viewer: 0, faces: null })).toBeCloseTo(beats(3));
  });

  it('fills the screen with white no more than twice a second', () => {
    expect(VISION.shown - VISION.hits).toBeGreaterThan(500);
  });

  it('stands beside the cards on every screen, clear of the players on both sides and of the own hand', () => {
    for (const [w, h] of [[640, 360], [667, 375], [723, 334], [853, 480], [640, 480], [844, 390]] as const) {
      const b: Bounds = { w, h, left: 0, right: 0 };
      const { x, y } = seerSpot(b);
      const spots = visionSpots(3, b);
      const half = (CARD.big.w / 2) * spots[0]!.scale!;
      expect(spots[2]!.x + half, `${w}x${h}`).toBeLessThan(x - 24);
      expect(spots[0]!.x - half).toBeGreaterThan(seatSpot('left', b).x + 24);
      expect(x + 24).toBeLessThan(seatSpot('right', b).x - 24);
      expect(y).toBeLessThanOrEqual(h - 100);
      expect(y).toBeGreaterThan(190); // her circle is as far above her feet
    }
  });

  it('has room for two rows of cards on every screen, one below the other and clear of everybody', () => {
    const { w: wide, h: high } = CARD.big;
    for (const [w, h] of [[640, 360], [667, 375], [723, 334], [853, 480], [640, 480], [844, 390]] as const) {
      const b: Bounds = { w, h, left: 0, right: 0 };
      const [top, bottom] = [rowSpots('top', 3, b), rowSpots('bottom', 3, b)];
      expect(top[0]!.y - high / 2, `${w}x${h}`).toBeGreaterThanOrEqual(0);
      expect(bottom[0]!.y - top[0]!.y).toBeGreaterThan(high);
      expect(bottom[0]!.y + high / 2).toBeLessThan(mySpots(2, b)[0]!.y - high / 2);
      for (const row of [top, bottom]) {
        expect(row[1]!.x - row[0]!.x).toBeGreaterThan(wide);
        expect(row[0]!.x - wide / 2).toBeGreaterThan(seatSpot('left', b).x + 24);
        expect(row[2]!.x + wide / 2).toBeLessThan(seerSpot(b).x - 24);
      }
    }
  });
});

describe('Chiếm Hữu', () => {
  it('holds up the hand of the crush between the players on both sides, however many cards they have', () => {
    const { w: wide, h: high } = CARD.big;
    for (const [w, h] of [[640, 360], [667, 375], [723, 334], [853, 480], [640, 480], [844, 390]] as const) {
      const b: Bounds = { w, h, left: 0, right: 0 };
      for (let count = 1; count <= 11; count++) {
        const spots = courtSpots(count, b);
        expect(spots).toHaveLength(count);
        expect(spots[0]!.x - wide / 2, `${w}x${h}, ${count} cards`).toBeGreaterThan(seatSpot('left', b).x + 24);
        expect(spots.at(-1)!.x + wide / 2).toBeLessThan(seatSpot('right', b).x - 24);
        expect(spots[0]!.y - high / 2).toBeGreaterThanOrEqual(0);
        expect(spots[0]!.y + high / 2).toBeLessThan(mySpots(2, b)[0]!.y - high / 2);
      }
    }
  });

  it('shows two hands that have traded to whoever comes back meanwhile, and nobody else learns which cards have moved', () => {
    const all = beforeTheStrike(ONE_HIT, '2S', ['chiemHuu', 'traHang', 'hackNao', 'traHang'], (m) => say(m, 0, pickSeat(1)));
    const ids = (): number[][] => [0, 1].map((seat) => all.w.truth(seat).seats[seat]!.hand.map((c) => c.id));
    const [mine, theirs] = ids() as [number[], number[]];
    all.w.answer('an', skill('court'));
    expect(all.an.log).toEqual(['skillUsed', 'crushShown', 'handPeeked']);
    expect(all.chi.log).toEqual(['skillUsed', 'crushShown']);
    all.w.answer('an', swap([mine[0]!], [theirs[1]!]));
    for (const c of [all.an, all.binh, all.chi, all.dung]) expect(c.log.at(-1)).toBe('handsTraded');
    expect(ids().flat().filter((id) => [...mine, ...theirs].includes(id))).toEqual([]);
    const told = (c: Client) => sent(c).flatMap((e) => (e.t === 'handsTraded' ? e.cards.map((card) => card.was) : []));
    expect(told(all.an)).toEqual([theirs[1], mine[1], theirs[0], mine[0]]);
    expect(told(all.binh)).toEqual(told(all.an));
    expect([told(all.chi), told(all.dung)]).toEqual([[null, null, null, null], [null, null, null, null]]);
    all.w.wait(500);
    for (const [seat, id] of PEOPLE.entries()) {
      all.w.drop(id);
      const { table } = all.w.join(id);
      expect(table).toEqual(all.w.truth(seat));
      const faces = table!.seats.slice(0, 2).flatMap((s) => s.hand.map((c) => c.face !== null));
      expect(faces).toEqual(seat === 0 ? [true, true, true, true] : seat === 1 ? [true, false, true, true] : [false, false, false, false]);
    }
  });
});

describe('Vùng Ký Ức', () => {
  const turnedBack: TableEvent = { t: 'timeTurned', seat: 0 };
  const returned: TableEvent = { t: 'cardReturned', seat: 0, cardId: 1, to: 'bottom', reason: 'rewind' };

  it('turns back time exactly when the owner timed it, and the cards leave, the clock stops and the table returns on the beat', () => {
    expect(TURN).toEqual({ glows: 100, flashes: 420, film: 520, scene: 3593, away: 3793 });
    onBeat(leadOf(turnedBack) + TURN.away);
    fits(turnedBack, TURN.away);
    onBeat(playTime(returned));
    onBeat(EFFECTS.standStill.gone);
    onBeat(durationOf({ t: 'timeStopped', seat: 0 }));
    onBeat(EFFECTS.goOn.landed);
  });

  it('runs its clock back, never forwards and never with a jump, and stops it on the hour however many cards there are', () => {
    const ticks = TURN.away - TURN.scene;
    for (let n = 1; n <= 5; n++) {
      const stops = ticks + n * playTime(returned) + EFFECTS.standStill.gone;
      const hand = Array.from({ length: Math.ceil(stops) + 50 }, (_, ms) => turned(ms, ticks, stops));
      expect([hand[0], hand.at(-1)]).toEqual([0, -5]);
      const steps = hand.slice(1).map((at, i) => hand[i]! - at);
      expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-9);
      expect(Math.max(...steps)).toBeLessThan(0.03); // turns in a millisecond
      const heard = racing(TURN.scene + stops);
      expect(heard.length).toBeGreaterThan(3);
      expect(Math.min(...heard.slice(1).map((at, i) => at - heard[i]!))).toBeGreaterThan(80);
      expect(heard.at(-1)!).toBeLessThan(TURN.scene + stops - 60);
    }
  });

  it('fills the screen with white no more than twice a second', () => {
    expect(TURN.scene - TURN.film).toBeGreaterThan(500);
  });
});

describe('Đoạt Mệnh', () => {
  const stolen: TableEvent = { t: 'cardMoved', from: 1, to: 0, cardId: 1, face: null, stolen: true };
  const swapped: TableEvent = { t: 'cardsSwapped', a: { seat: 0, cardId: 1, face: null }, b: { seat: 1, cardId: 2, face: null } };

  it('throws, pulls and lets go exactly when the owner timed it, once she is in place', () => {
    const { arrive } = EFFECTS.grapple;
    const after = (seconds: number): number => Math.round(seconds * 1000) - arrive;
    const wanted = { caught: 277, pulls: 492, breaks: 700, eases: 815, lands: 1185, over: 1385 };
    for (const [beat, ms] of Object.entries(wanted)) expect(Math.abs(after(GRAB[beat as keyof typeof wanted]) - ms), beat).toBeLessThanOrEqual(1);
    // Only the wait before it and the rest after it are there for the music.
    onBeat(leadOf(stolen) + GRAB.breaks * 1000);
    fits(stolen, GRAB.over * 1000);
    onBeat(leadOf(swapped) + (GRAB.breaks - GRAB.tight) * 1000); // on her string already
    fits(swapped, (GRAB.over - GRAB.tight) * 1000);
  });

  it('stops a card as quickly as the maid, and whoever comes second gets the time to get there', () => {
    const stop = { seat: 0, cardId: 1 };
    const [tied, parried, released] = [{ t: 'cardTied', ...stop }, { t: 'cardParried', ...stop }, { t: 'cardReleased', ...stop }] as const satisfies TableEvent[];
    expect(durationOf(tied) + durationOf(released)).toBeCloseTo(beats(2)); // every hit waits for these two
    expect(durationOf(tied)).toBe(durationOf(parried));
    for (const e of [tied, parried]) {
      onBeat(leadOf({ ...e, late: true }) + LATE);
      expect(durationOf({ ...e, late: true })).toBeCloseTo(durationOf(e) + leadOf({ ...e, late: true }) + LATE);
    }
    expect(LATE).toBe(Math.round(GRAB.caught * 1000));
    expect(LATE).toBeLessThan(durationOf({ t: 'cardDrawn', seat: 0, cardId: 1, face: null, reason: 'hit', from: 'top' })); // she can be there before the card
  });

  it('is asked once the card is tied up, and holds it for whoever comes back meanwhile, who learns nothing new about it', () => {
    const w = new World(8);
    const [an, binh, chi, dung] = PEOPLE.map((id) => w.join(id)) as [Client, Client, Client, Client];
    const all = { w, an, binh, chi, dung };
    w.tell('an', { t: 'start' });
    w.deal(rig({ hands: ONE_HIT, next: '2S 3S 4S', skills: ['traHang', 'latKeo', 'hackNao', 'traHang'] }));
    for (const c of [an, binh, chi, dung]) [c.raw, c.log] = [[], []];
    w.answer('an', hit);
    expect([binh.log, chi.log]).toEqual([['cardDrawn', 'cardPeeked', 'cardTied'], ['cardDrawn', 'cardTied']]);
    const [clock] = binh.waiting.clocks;
    expect(clock!.endsIn).toBeGreaterThanOrEqual(binh.animation + clock!.ms);
    inStep(all);
    w.wait(3000);
    for (const [seat, id] of PEOPLE.entries()) {
      w.drop(id);
      const { table } = w.join(id);
      expect(table).toEqual(w.truth(seat));
      const card = table!.seats[0]!.hand[2]!;
      expect(table!.tied).toEqual({ by: 1, cardId: card.id });
      expect(card.face !== null).toBe(seat < 2); // whoever drew it, and Binh, who always gets to look
    }
    w.wait(60_000); // nobody answers
    for (const c of [an, binh, chi, dung]) expect(c.table!.tied).toBeNull();
    inStep(all);
  });

  it('carries the card from one hand to the other without ever stopping, going back or jumping', () => {
    const steps = Array.from({ length: 200 }, (_, i) => progress((i / 199) * (GRAB.lands - GRAB.pulls)));
    expect([steps[0], steps.at(-1)]).toEqual([0, 1]);
    const moves = steps.slice(1).map((at, i) => at - steps[i]!);
    expect(Math.min(...moves)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...moves.slice(1).map((move, i) => Math.abs(move - moves[i]!)))).toBeLessThan(0.001);
  });
});

describe('Giả Kim Thuật', () => {
  const returned: TableEvent = { t: 'cardReturned', seat: 0, cardId: 1, to: 'bottom', reason: 'blast' };
  const broken: TableEvent = { t: 'fakeBroken', seat: 0, cardId: 1, blast: true };

  it('hits, turns and lands on a beat, and does not keep anybody waiting for the first one', () => {
    expect(Object.fromEntries(Object.entries(BLAST).map(([beat, s]) => [beat, Math.round(s * 1000)]))).toEqual({ rises: 210, shoots: 1120, hits: 1230, idles: 1750, turns: 1539, lands: 1849 });
    for (const e of [returned, broken]) {
      expect(leadOf(e)).toBeLessThan(20);
      for (const moment of [BLAST.hits, BLAST.turns, BLAST.lands]) onBeat(leadOf(e) + moment * 1000);
    }
    fits(returned, BLAST.lands * 1000 + EFFECTS.blast.land);
    expect(durationOf(returned)).toBeGreaterThan(durationOf({ ...returned, reason: 'skill' })); // Giấu Bài and the others need nobody
  });

  it('has a picture for every moment of the circles and of the explosion', () => {
    expect([CIRCLES.pictures.circles.length, EXPLOSION.pictures.explosion.length]).toEqual([48, 18]);
    const [circles, explosion] = [CIRCLES.until('circles'), EXPLOSION.until('explosion')];
    expect(circles).toBeGreaterThan(BLAST.hits + 0.2); // they have faded by then
    for (const e of [returned, broken]) expect((BLAST.hits + explosion) * 1000).toBeLessThan(playTime(e) - leadOf(e) + 2 * 48); // the last two are only traces
  });

  it('sends the card off fast, lets it hang in the middle, and drops it into the deck fast again', () => {
    const path = Array.from({ length: 101 }, (_, i) => flown(i / 100));
    expect([path[0], path[50], path[100]]).toEqual([0, 0.5, 1]);
    const speed = path.slice(1).map((at, i) => at - path[i]!);
    expect(Math.min(...speed)).toBeGreaterThan(0); // it never stops or goes back
    speed.slice(1).forEach((v, i) => (i < 49 ? expect(v).toBeLessThan(speed[i]!) : i > 49 && expect(v).toBeGreaterThan(speed[i]!)));
    expect(speed[0]).toBeGreaterThan(5 * speed[49]!);
  });

  it('bends that way for every seat, and keeps the card on the screen', () => {
    for (const [w, h] of [[960, 540], [667, 375], [640, 360], [844, 390], [1024, 768], [1200, 500]] as const) {
      for (const inset of [0, 40]) {
        const b = { w, h, left: inset, right: inset };
        const deck = deckSpot(b);
        for (const place of ['me', 'right', 'top', 'left'] as const) for (const count of [2, 3, 4, 5]) {
          for (const spot of place === 'me' ? mySpots(count, b) : theirSpots(place, count, false, b)) {
            const way = curve(spot, deck);
            const straight = Math.hypot(deck.x - spot.x, deck.y - spot.y);
            const [start, apex, end] = [way(0), way(0.5), way(1)];
            expect([start.x, start.y, end.x, end.y]).toEqual([spot.x, spot.y, deck.x, deck.y].map((n) => expect.closeTo(n)));
            const off = Math.abs((deck.x - spot.x) * (apex.y - spot.y) - (deck.y - spot.y) * (apex.x - spot.x)) / straight;
            expect.soft(off / straight, `${place} ${w}x${h}, ${count} cards`).toBeGreaterThan(0.07);
            for (let s = 0; s <= 1; s += 0.05) {
              const { x, y } = way(s);
              expect(y).toBeGreaterThanOrEqual(Math.min(spot.y, CARD.small.h / 2));
              expect(y).toBeLessThan(h - CARD.small.h / 2);
              expect(x).toBeLessThanOrEqual(w - CARD.small.w / 2);
            }
          }
        }
      }
    }
  });

  it('asks the next question when the card has landed, and shows her to whoever comes back meanwhile', () => {
    const w = new World(8);
    PEOPLE.forEach((id) => w.join(id));
    w.tell('an', { t: 'start' });
    w.deal(rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2S', skills: ['traHang', 'hackNao', 'hackNao', 'hackNao'] }));
    const an = w.clients.get('an')!;
    [an.raw, an.log, an.animation] = [[], [], 0];
    w.answer('an', skill(an.table!.seats[0]!.hand[0]!.id));
    expect(an.log).toEqual(['skillUsed', 'cardReturned']);
    expect(an.animation).toBeGreaterThan(durationOf(returned));
    const [clock] = an.waiting.clocks;
    expect(clock!.endsIn).toBeGreaterThanOrEqual(an.animation + clock!.ms);
    w.wait(1500);
    for (const [seat, id] of PEOPLE.entries()) {
      w.drop(id);
      const { table } = w.join(id);
      expect(table).toEqual(w.truth(seat));
      expect(table!.chemist).toBe(0);
    }
  });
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

  it('takes as long to change a card of somebody, and everybody can see from then on what it is', () => {
    const all = beforeTheStrike(ONE_HIT, '2S', ['bienHinh', 'traHang', 'hackNao', 'traHang'], () => {});
    const { id } = all.w.truth(1).seats[1]!.hand[0]!;
    all.w.answer('an', skill(id));
    expect(all.an.log).toEqual(['skillUsed', 'cardTransformed']);
    const [changed, added] = [{ t: 'cardTransformed', seat: 1, cardId: id, face: { rank: 1, suit: 'H' } }, { t: 'fakeAdded', seat: 1, cardId: id, face: { rank: 1, suit: 'H' } }] as const satisfies TableEvent[];
    expect(durationOf(changed)).toBe(durationOf(added));
    expect(all.an.waiting.clocks[0]!.endsIn).toBeGreaterThanOrEqual(durationOf(changed) + all.an.waiting.clocks[0]!.ms);
    all.w.drop('chi');
    expect(all.w.join('chi').table!.seats[1]!.hand).toMatchObject([{ id, fake: true, faceUp: false, face: { rank: 1 } }, { face: null }]);
    inStep(all);
  });
});
