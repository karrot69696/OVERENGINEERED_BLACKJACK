import { expect, it } from 'vitest';
import {
  applyEvent, emptyTable, faceKey, Match, viewOf, type Face, type Seat, type Table, type TableEvent,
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
  if (e.t === 'severedBuried') return [];
  const refs = e.t === 'cardsSwapped' ? [e.a, e.b] : e.t === 'scytheSwung' ? e.cuts : 'cards' in e ? e.cards : 'cardId' in e && 'face' in e ? [e] : [];
  return refs.flatMap((r) => (r.face ? [{ cardId: r.cardId, face: r.face }] : []));
}

/** Who has been shown what, worked out from the events alone, without trusting the engine's own bookkeeping. */
class Witness {
  readonly shown = Array.from({ length: 5 }, () => new Set<number>());
  /** Cards in the deck whose place a viewer knows. */
  readonly #foreseen = Array.from({ length: 5 }, () => new Set<string>());
  readonly #faces = new Map<number, string>();
  #pool: number[] = [];

  see(e: TableEvent): void {
    const { shown } = this;
    const all = (cardId: number): void => shown.forEach((s) => s.add(cardId));
    for (const { cardId, face } of facesIn(e)) this.#faces.set(cardId, faceKey(face));
    switch (e.t) {
      case 'roundStarted':
        for (const s of [...shown, ...this.#foreseen]) s.clear();
        break;
      case 'deckPeeked':
        for (const f of e.faces!) if (f) this.#foreseen[e.viewer]!.add(faceKey(f));
        break;
      case 'cardReturned':
        shown.forEach((s, viewer) => s.has(e.cardId) && this.#foreseen[viewer]!.add(this.#faces.get(e.cardId)!));
        break;
      case 'cardDrawn': {
        shown[e.seat]!.add(e.cardId);
        const key = faceKey(e.face!);
        for (const [viewer, faces] of this.#foreseen.entries()) {
          if (e.reason === 'rewind') faces.clear();
          if (faces.delete(key)) shown[viewer]!.add(e.cardId);
        }
        break;
      }
      case 'cardMoved':
        shown[e.to]!.add(e.cardId);
        break;
      case 'cardPeeked':
        if (e.face) shown[e.viewer]!.add(e.cardId);
        break;
      case 'cardsRevealed':
        for (const c of e.cards) all(c.cardId);
        break;
      case 'cardsSwapped':
        for (const c of [e.a, e.b]) shown[e.a.seat]!.add(c.cardId), shown[e.b.seat]!.add(c.cardId);
        if (e.open !== undefined) all(e.open);
        break;
      case 'fakeAdded':
        all(e.cardId);
        break;
      case 'scytheSwung':
        for (const c of e.cuts) all(c.cardId);
        break;
      case 'severedBuried':
        for (const c of e.cards) if (!c.fake) this.#foreseen.forEach((faces) => faces.add(this.#faces.get(c.cardId)!));
        break;
      case 'cardsPooled':
        this.#pool = e.cards.map((c) => c.cardId);
        for (const id of this.#pool) shown[e.by]!.add(id);
        break;
      case 'poolTaken':
        this.#pool = this.#pool.filter((id) => id !== e.cardId);
        all(e.cardId);
        break;
      case 'poolDealt':
        for (const c of e.cards) c.fake ? all(c.cardId) : shown[c.seat]!.add(c.cardId); // there is only one that looks like that
        // Where one card is left there is nothing to mix it up with.
        if (e.cards.length === 1) shown.forEach((s) => s.has(this.#pool[0]!) && s.add(e.cards[0]!.cardId));
        break;
    }
  }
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
      const witness = new Witness();
      const { shown } = witness;
      for (const { match, output } of playMatch(seed, { wild })) {
        for (const { event: e, views } of output) {
          witness.see(e);
          views.forEach((view, viewer) => {
            if (!view) return;
            for (const { cardId } of facesIn(view)) check(shown[viewer]!.has(cardId), 'leaked a card in an event');
            if (view.t === 'deckPeeked' && view.viewer !== viewer) check(view.faces === null, 'leaked the deck');
            if (view.t === 'deckSorted' && view.seat !== viewer) check(view.top === null, 'leaked what lies on the deck');
            if (view.t === 'crushPicked' && view.seat !== viewer) check(view.target === null, 'leaked a crush');
            if (view.t === 'usesHidden') check(view.seat === viewer, 'leaked a use that nobody knows of');
            if (view.t === 'snapshotTaken' && view.seat !== viewer) check(view.ranks === null, 'leaked a snapshot');
          });
        }
        for (let viewer = 0; viewer < 5; viewer++) {
          const { seats, pool, severed } = viewOf(match.state, viewer);
          for (const c of [...(pool?.cards ?? []), ...(severed?.cards ?? [])]) check(!c.face || shown[viewer]!.has(c.id), 'leaked a card in the middle');
          for (const [i, seat] of seats.entries()) {
            for (const c of seat.hand) check(!c.face || shown[viewer]!.has(c.id), 'leaked a card in a table view');
            check(i === viewer || !seat.snapshot?.ranks, 'leaked a snapshot in a table view');
            check(i === viewer || !seat.crush || seat.crush.shown, 'leaked a crush in a table view');
            const { uses, hidden, disguise } = match.table.seats[i]!;
            check(i === viewer || disguise !== null || (seat.hidden === 0 && seat.uses === uses - hidden), 'leaked a use that nobody knows of');
          }
        }
      }
    }
  });

  it('never tells anyone else about a skill in disguise, until it is used or the round is over', () => {
    let hidden = 0;
    for (const seed of SEEDS) {
      let liar: { seat: Seat; as: string } | null = null;
      const silent = (viewer: number, what: unknown): void => {
        if (liar && viewer !== liar.seat) check(!JSON.stringify(what).includes('liDon'), 'leaked a skill in disguise');
      };
      let host = -1;
      for (const { match, output } of playMatch(seed, { wild })) {
        for (const { event: e, views } of output) {
          if (e.t === 'roundStarted') host = e.host;
          if (e.t === 'skillsDealt') {
            const seat = e.skills.indexOf('liDon');
            liar = seat < 0 ? null : { seat, as: e.disguises[seat]!.skill };
            if (liar) {
              hidden++;
              const { as } = liar;
              check(seat !== host, 'the host cannot be Quyết Đấu');
              check(!e.skills.includes(as as never), 'the disguise belongs to somebody else');
              views.forEach((v, viewer) => {
                if (v?.t !== 'skillsDealt' || viewer === seat) return;
                check(v.skills[seat] === as && v.uses[seat] === match.state.rules.uses[as as 'quayXe'], 'the disguise does not look real');
                check(v.disguises.every((d) => d === null), 'the disguise shows');
              });
            }
          }
          if (e.t === 'unmasked') liar = null;
          views.forEach((v, viewer) => silent(viewer, v));
        }
        if (liar) for (let viewer = 0; viewer < 5; viewer++) silent(viewer, viewOf(match.state, viewer));
      }
    }
    expect(hidden).toBeGreaterThan(SEEDS.length / 2); // or this would prove nothing
  });

  it('pays a good hand that a skill had a part in once a round, and tells only its owner about the next', () => {
    let refused = 0;
    for (const seed of SEEDS) {
      const helped = new Set<Seat>();
      const paid = new Set<string>();
      for (const { output } of playMatch(seed, { wild })) {
        for (const { event: e, views } of output) {
          switch (e.t) {
            case 'roundStarted':
              helped.clear();
              paid.clear();
              break;
            case 'turnStarted':
              helped.delete(e.seat);
              break;
            case 'cardDrawn':
              if (e.reason !== 'deal' && e.reason !== 'hit') helped.add(e.seat);
              break;
            case 'cardReturned':
            case 'cardBoosted':
            case 'poolTaken':
            case 'cardVoided':
            case 'fakeAdded':
            case 'fakeBroken':
            case 'severedTaken':
              helped.add(e.seat);
              break;
            case 'cardMoved':
              helped.add(e.from).add(e.to);
              break;
            case 'deckSorted':
              if (e.bottom > 0) helped.add(e.seat);
              break;
            case 'scytheSwung':
              for (const { seat } of e.cuts) helped.add(seat);
              break;
            case 'cardsSwapped':
              helped.add(e.a.seat).add(e.b.seat);
              break;
            case 'pointsLent':
              helped.add(e.from.seat).add(e.to.seat);
              break;
            case 'cardsPooled':
            case 'poolDealt':
              for (const { seat } of e.cards) helped.add(seat);
              break;
            case 'pointsGained': {
              const key = `${e.seat} ${e.reason}`;
              if (!['blackjack', 'fiveCards'].includes(e.reason) || !helped.has(e.seat)) break;
              check(!paid.has(key), 'paid for the same trick twice');
              paid.add(key);
              break;
            }
            case 'bonusRefused':
              refused++;
              check(helped.has(e.seat) && paid.has(`${e.seat} ${e.hand}`), 'refused a hand that should pay');
              views.forEach((v, viewer) => check((v === null) === (viewer !== e.seat), 'told the wrong people about a refused hand'));
          }
        }
      }
    }
    if (wild > 0) expect(refused).toBeGreaterThan(0); // or this would prove nothing
  });

  it('never loses or duplicates a card, and never goes below zero uses', () => {
    for (const seed of SEEDS) {
      for (const { match } of playMatch(seed, { wild })) {
        const { seats, pool, severed } = match.table;
        const out = [...seats.flatMap((s) => s.hand), ...(pool?.cards ?? []), ...(severed?.cards ?? [])];
        const all = [...match.state.deck, ...out.filter((c) => !c.fake).map((c) => c.face!)];
        check(all.length === 52 && new Set(all.map(faceKey)).size === 52, 'a card was lost or duplicated');
        check(match.table.seats.every((s) => s.points >= 0), 'points went below zero');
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
