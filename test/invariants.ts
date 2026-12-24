import { expect, it } from 'vitest';
import {
  applyEvent, emptyTable, faceKey, Match, viewOf, type Face, type Table, type TableEvent,
} from '../src/engine/index.ts';
import { playMatch } from './simulate.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

// These run hundreds of thousands of times, where `expect` itself would be most of the cost.
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}
function same(a: unknown, b: unknown): void {
  if (JSON.stringify(a) !== JSON.stringify(b)) expect(a).toEqual(b);
}

/** Every card face mentioned anywhere in an event, with the card it belongs to. */
function facesIn(e: TableEvent): { cardId: number; face: Face }[] {
  const refs =
    e.t === 'cardsSwapped' ? [e.a, e.b] : e.t === 'cardsRevealed' ? e.cards : 'cardId' in e && 'face' in e ? [e] : [];
  return refs.flatMap((r) => (r.face ? [{ cardId: r.cardId, face: r.face }] : []));
}

/** `wild` is the share of decisions made at random instead of by the bot. */
export function checkInvariants(wild: number): void {
  it('keeps every viewer in step with the server using events alone', () => {
    for (const seed of SEEDS) {
      const views: Table[] = Array.from({ length: 5 }, () => emptyTable(4));
      for (const { match, output } of playMatch(seed, { wild })) {
        for (const { views: seen } of output) {
          seen.forEach((e, viewer) => e && applyEvent(views[viewer]!, e));
        }
        views.forEach((view, viewer) => same(view, viewOf(match.state, viewer)));
      }
    }
  });

  it('never tells a viewer about a card they have not been shown', () => {
    for (const seed of SEEDS) {
      // Worked out from the events alone, without trusting the engine's own bookkeeping.
      const shown = Array.from({ length: 5 }, () => new Set<number>());
      const foreseen = Array.from({ length: 5 }, () => new Set<string>());
      for (const { match, output } of playMatch(seed, { wild })) {
        for (const { event: e, views } of output) {
          if (e.t === 'roundStarted') [...shown, ...foreseen].forEach((s) => s.clear());
          if (e.t === 'deckPeeked') for (const f of e.faces!) foreseen[e.viewer]!.add(faceKey(f));
          if (e.t === 'cardDrawn') {
            shown[e.seat]!.add(e.cardId);
            for (const [viewer, faces] of foreseen.entries()) {
              if (e.reason !== 'rewind' && faces.has(faceKey(e.face!))) shown[viewer]!.add(e.cardId);
              faces.delete(faceKey(e.face!));
            }
          }
          if (e.t === 'cardMoved') shown[e.to]!.add(e.cardId);
          if (e.t === 'cardPeeked') shown[e.viewer]!.add(e.cardId);
          if (e.t === 'cardsRevealed') for (const c of e.cards) shown.forEach((s) => s.add(c.cardId));
          if (e.t === 'cardsSwapped') {
            for (const c of [e.a, e.b]) shown[e.a.seat]!.add(c.cardId), shown[e.b.seat]!.add(c.cardId);
          }
          views.forEach((view, viewer) => {
            if (!view) return;
            for (const { cardId } of facesIn(view)) check(shown[viewer]!.has(cardId), 'leaked a card in an event');
            if (view.t === 'deckPeeked' && view.viewer !== viewer) check(view.faces === null, 'leaked the deck');
            if (view.t === 'snapshotTaken' && view.seat !== viewer) check(view.ranks === null, 'leaked a snapshot');
          });
        }
        for (let viewer = 0; viewer < 5; viewer++) {
          for (const [i, seat] of viewOf(match.state, viewer).seats.entries()) {
            for (const c of seat.hand) check(!c.face || shown[viewer]!.has(c.id), 'leaked a card in a table view');
            check(i === viewer || !seat.snapshot?.ranks, 'leaked a snapshot in a table view');
          }
        }
      }
    }
  });

  it('never loses or duplicates a card, and never goes below zero uses', () => {
    for (const seed of SEEDS) {
      for (const { match } of playMatch(seed, { wild })) {
        const all = [...match.state.deck, ...match.table.seats.flatMap((s) => s.hand.map((c) => c.face!))];
        check(new Set(all.map(faceKey)).size === 52, 'a card was lost or duplicated');
        check(match.table.deckCount === match.state.deck.length, 'deck count is off');
        check(match.table.seats.every((s) => s.uses >= 0), 'uses went below zero');
      }
    }
  });

  it('continues identically after being saved and restored', () => {
    for (const seed of SEEDS.slice(0, 15)) {
      const straight = [...playMatch(seed, { wild })].at(-1)!.match;
      const hopping = playMatch(seed, { wild });
      let step = hopping.next();
      let n = 0;
      while (!step.done) {
        const { match } = step.value;
        if (n++ % 7 !== 0) {
          step = hopping.next();
          continue;
        }
        const back = Match.restore(JSON.parse(JSON.stringify(match.save())));
        same(back.state, match.state);
        same(back.asks, match.asks);
        step = (hopping as Generator<typeof step.value, Match, Match>).next(back);
      }
      expect(step.value.state).toEqual(straight.state);
    }
  });
}
