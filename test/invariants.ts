import { expect, it } from 'vitest';
import {
  applyEvent, bonusHand, emptyTable, faceKey, Match, viewOf, type Emission, type Face, type PointReason, type Seat, type Table, type TableEvent,
} from '../src/engine/index.ts';
import { describe as lineOf } from '../src/client/game/log.ts';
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
        break;
      case 'handsTraded':
        for (const c of e.cards) {
          shown[c.seat]!.add(c.cardId);
          // The two of them can follow what they have seen before.
          for (const viewer of [e.by, e.with]) if (shown[viewer]!.has(c.was!)) shown[viewer]!.add(c.cardId);
        }
        break;
      case 'handPeeked':
      case 'tablePeeked':
        for (const c of e.cards) shown[e.viewer]!.add(c.cardId);
        break;
      case 'duelStarted':
        for (const c of e.cards) shown[e.by]!.add(c.cardId), shown[e.foe]!.add(c.cardId);
        break;
      case 'fakeAdded':
      case 'cardTransformed':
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

/** Whoever has a Xì bành keeps it as it is, and nobody can choose them or their cards. `kept` is what they had before. Returns how many are new. */
export function checkInvincible(match: Match, kept: Map<Seat, string>): number {
  let fresh = 0;
  const { seats, pool } = match.table;
  for (const [seat, s] of seats.entries()) {
    const hand = JSON.stringify(s.hand);
    const real = s.hand.filter((c) => !c.fake);
    // Two aces that a skill has made count before anybody else may react. Only the card that was just hit can still be taken away first.
    const early = !s.invincible && bonusHand(real.map((c) => ({ ...c, face: c.face! }))) === 'twoAces';
    for (const ask of early ? match.asks : []) {
      if (ask.kind !== 'react' || ask.against !== undefined) continue;
      const { seats = [], cards = [] } = ask.choices as { seats?: Seat[]; cards?: number[] };
      const reached = seats.includes(seat) || real.some((c) => cards.includes(c.id));
      check(real.some((c) => c.id === ask.about?.cardId) || (ask.about != null && !reached), `somebody can still break a Xì bành: ${JSON.stringify(ask)}`);
    }
    if (!kept.has(seat) && s.invincible) fresh++, kept.set(seat, hand);
    if (!kept.has(seat)) continue;
    check(s.invincible && kept.get(seat) === hand, 'a Xì bành has changed');
    check(real.length === 2 && real.every((c) => c.face!.rank === 1 && !c.zero && c.faceUp) && s.talisman === null, 'that is no Xì bành');
    for (const ask of match.asks) {
      const spec = ask.kind === 'action' ? ('choices' in ask.skill ? ask.skill.choices : null) : ask.kind === 'react' || ask.kind === 'pick' ? ask.choices : null;
      const chosen = spec && { seats: 'seats' in spec ? spec.seats : [], cards: spec.kind === 'swap' ? [...spec.mine, ...spec.theirs] : 'cards' in spec ? spec.cards : [] };
      check(!chosen?.seats.includes(seat) && !s.hand.some((c) => chosen?.cards.includes(c.id)), `somebody can choose a Xì bành: ${JSON.stringify(ask)}`);
      check(ask.kind !== 'action' || ask.seat !== seat || (seat === match.table.host && !ask.hit), 'somebody with a Xì bành has a turn');
    }
    check(!pool?.cards.some((c) => s.hand.some((own) => own.id === c.id)), 'a card of it lies in the middle');
  }
  return fresh;
}

/** What Xoá Sổ has erased stays where it is and as it is, and nobody can choose it for anything but to show it. `kept`: what it looked like, by its id. */
export function checkErased(match: Match, output: readonly Emission[], kept: Map<number, string>): number {
  const { seats, pool, severed } = match.table;
  let fresh = 0;
  for (const { event: e } of output) if (e.t === 'roundStarted') kept.clear();
  const now = new Map(seats.flatMap((s, seat) => s.hand.filter((c) => c.zero).map(({ id, face, bonus, zero, fake, fate, deals }) => [id, JSON.stringify({ seat, face, bonus, zero, fake, fate, deals })] as const)));
  for (const [id, was] of kept) check(now.get(id) === was, `an erased card has changed: ${was} is ${now.get(id)}`);
  for (const [id, is] of now) if (!kept.has(id)) fresh++, kept.set(id, is);
  check(![...(pool?.cards ?? []), ...(severed?.cards ?? [])].some((c) => c.zero), 'an erased card lies in the middle');
  for (const ask of match.asks) {
    if (ask.kind === 'pick' && ask.step === 'reveal') continue;
    const specs = ask.kind === 'action' ? ['choices' in ask.skill ? ask.skill.choices : null, ask.contracts ?? null] : ask.kind === 'react' || ask.kind === 'pick' ? [ask.choices] : [];
    const cards = specs.flatMap((spec) => (!spec ? [] : 'mine' in spec ? [...spec.mine, ...spec.theirs] : 'cards' in spec ? spec.cards : []));
    check(!cards.some((id) => now.has(id)), `somebody can choose an erased card: ${JSON.stringify(ask)}`);
  }
  return fresh;
}

/** What the log has to say before somebody gets points for this, or along with it. */
const REASONS: Record<PointReason, RegExp> = {
  battle: / : /, tie: / : /, twoAces: /có xì bành/, hostTwoAces: /có xì bành/, blackjack: /có xì dách/, hostBlackjack: /có xì dách/, fiveCards: /có ngũ linh/, minigame: /^(TRỐN NỢ|LÁCH LUẬT|CƯỚP ĐẤT|CƯỚP NGÔI): /, party: /chủ tiệc/, crush: /nhờ crush/,
};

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
            if (view.t === 'deckTraded' && view.seat !== viewer) check(view.top.every((f) => f === null), 'leaked what lies on the deck');
            if (view.t === 'crushPicked' && view.seat !== viewer) check(view.target === null, 'leaked a crush');
            if (view.t === 'duelResolved' && view.by !== viewer && view.foe !== viewer) check(view.byValue === null && view.foeValue === null && view.young.length === 0, 'leaked what a duel was about');
            if (view.t === 'handsTraded' && view.by !== viewer && view.with !== viewer) check(view.cards.every((c) => c.was === null || c.was === c.cardId), 'leaked which cards have changed hands');
            if (view.t === 'handPeeked' || view.t === 'tablePeeked') check(view.viewer === viewer, 'told others that somebody was shown a hand');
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

  it('pays one good hand a round that a skill had a part in, and tells only its owner about the next', () => {
    let refused = 0;
    for (const seed of SEEDS) {
      const helped = new Set<Seat>();
      const paid = new Set<Seat>();
      const table = emptyTable(4);
      for (const { output } of playMatch(seed, { wild })) {
        for (const { event: e, views } of output) {
          applyEvent(table, e);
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
            case 'contractStuck':
            case 'poolTaken':
            case 'cardVoided':
            case 'fakeAdded':
            case 'cardTransformed':
            case 'fakeBroken':
            case 'severedTaken':
              helped.add(e.seat);
              break;
            case 'handsTraded':
              helped.add(e.by).add(e.with);
              break;
            case 'cardMoved':
              helped.add(e.from).add(e.to);
              break;
            case 'deckTraded':
              if (e.count > 0) helped.add(e.seat);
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
              if (!['twoAces', 'blackjack', 'fiveCards'].includes(e.reason) || !helped.has(e.seat)) break;
              check(!paid.has(e.seat), 'paid for two tricks');
              paid.add(e.seat);
              break;
            }
            case 'bonusRefused': {
              refused++;
              check(helped.has(e.seat) && paid.has(e.seat), 'refused a hand that should pay');
              const open = table.seats[e.seat]!.hand.every((c) => c.faceUp);
              views.forEach((v, viewer) => check((v !== null) === (open || viewer === e.seat), 'told the wrong people about a refused hand'));
            }
          }
        }
      }
    }
    if (wild > 0) expect(refused).toBeGreaterThan(0); // or this would prove nothing
  });

  it('never gives anybody points without a line in the log that says what for', () => {
    const seen = new Set<PointReason>();
    for (const seed of SEEDS) {
      /** The last line for each viewer that is not itself about points. */
      const before = Array<string>(5).fill('');
      for (const { output } of playMatch(seed, { wild })) {
        for (const { views } of output) {
          views.forEach((e, viewer) => {
            const line = e && lineOf(e, (seat) => `P${seat}`)?.text;
            if (!line) return;
            if (e.t !== 'pointsGained') return void (before[viewer] = line);
            const why = `${before[viewer]} | ${line}`;
            check(REASONS[e.reason].test(why) && why.includes(`P${e.seat}`), `nobody knows what these points are for: ${why}`);
            seen.add(e.reason);
          });
        }
      }
    }
    expect([...seen].sort()).toEqual(Object.keys(REASONS).sort()); // or this would prove nothing
  });

  it('names whoever made somebody do something, every time and only then', () => {
    let [forced, stuck] = [0, 0];
    // By chance a forced Giao Kèo is rare.
    const both = { gifts: ['quyNhap', 'hackNao', null, null] } as const;
    for (const { seed, rules } of [...SEEDS.map((seed) => ({ seed, rules: {} })), ...SEEDS.slice(0, 20).map((seed) => ({ seed, rules: both }))]) {
      /** Who was made to sign a contract that is not on a card yet, and who decides that. */
      const signing = new Map<Seat, Seat>();
      /** Whose next deed is not their own, and who chose it. */
      const puppets = new Map<Seat, Seat>();
      for (const { match, output } of playMatch(seed, { wild, rules })) {
        for (const { event: e, views } of output) {
          if (e.t === 'possessed' && e.deed) puppets.set(e.seat, e.by);
          if (e.t === 'skillUsed' && e.skill === 'hackNao' && e.by !== undefined) signing.set(e.seat, e.by);
          if (e.t === 'skillCancelled' || e.t === 'contractLost') signing.delete(e.seat);
          if (e.t === 'contractStuck') {
            check(e.driver === signing.get(e.by), `the contract of ${e.by} was put there by ${e.driver}, and not by ${signing.get(e.by)}`);
            check(lineOf(e, (seat) => `P${seat}`)!.text.startsWith(e.driver === undefined ? `P${e.by} dán` : `P${e.driver} ép P${e.by} dán`), 'that is not who it was');
            if (signing.delete(e.by)) stuck++;
          }
          if (e.t !== 'skillFizzled' && e.t !== 'skillUsed' && !(e.t === 'cardDrawn' && e.reason === 'hit')) continue;
          check(e.by === puppets.get(e.seat), `by ${e.by}, and not ${puppets.get(e.seat)}`);
          for (const view of views) {
            const line = view && lineOf(view, (seat) => `P${seat}`)?.text;
            if (line && /^P\d (ép|dùng|rút)/.test(line)) check(line.startsWith(e.by === undefined ? `P${e.seat} ` : `P${e.by} ép P${e.seat} `), `that is not who it was: ${line}`);
            else check(e.t === 'skillUsed' && e.mode === 'snapshot' && e.by === undefined, 'a deed without a line');
          }
          if (puppets.delete(e.seat)) forced++;
        }
        check(signing.size === 0 || !match.asks.some((ask) => ask.kind === 'action'), 'the round went on with a contract that was somebody else\'s to decide about');
      }
    }
    expect([forced > SEEDS.length / 2, stuck > 0]).toEqual([true, true]); // or this would prove nothing
  });

  it('lets nothing near a Xì bành until the round is over', () => {
    let seen = 0;
    for (const seed of SEEDS) {
      const kept = new Map<Seat, string>();
      for (const { match, output } of playMatch(seed, { wild })) {
        if (output.some((o) => o.event.t === 'roundStarted')) kept.clear();
        seen += checkInvincible(match, kept);
      }
    }
    expect(seen).toBeGreaterThan(5); // or this would prove nothing
  });

  it('leaves an erased card alone until the round is over', () => {
    let seen = 0;
    for (const seed of SEEDS) {
      const kept = new Map<number, string>();
      for (const { match, output } of playMatch(seed, { wild })) seen += checkErased(match, output, kept);
    }
    expect(seen).toBeGreaterThan(20); // or this would prove nothing
  });

  it('pays for a contract once its card is in the deck, and lets nobody keep one after their turn', () => {
    let paid = 0;
    for (const seed of SEEDS) {
      const table = emptyTable(4);
      const cut = new Map<number, Seat>();
      let owed: string[] = [];
      for (const { match, output } of playMatch(seed, { wild })) {
        for (const { event: e } of output) {
          if (e.t === 'scytheSwung') for (const c of e.cuts) cut.set(c.cardId, c.seat);
          const left = e.t === 'cardReturned' || e.t === 'fakeBroken' ? [{ from: e.seat, deals: table.seats[e.seat]!.hand.find((c) => c.id === e.cardId)?.deals }]
            : e.t === 'severedBuried' ? table.severed!.cards.map((c) => ({ from: cut.get(c.id)!, deals: c.deals })) : [];
          // Whoever has nothing cannot pay.
          for (const { from, deals = [] } of left) for (const to of deals) if (to !== from && table.seats[from]!.points > 0) owed.push(`${from} ${to}`);
          if (e.t === 'pointsMoved' && e.reason === 'contract') {
            check(owed.includes(`${e.from} ${e.to}`), 'paid for a contract that nobody owed');
            owed.splice(owed.indexOf(`${e.from} ${e.to}`), 1);
            paid++;
          }
          applyEvent(table, e);
          if (e.t === 'roundStarted') owed = [];
          check(table.seats.every((s, i) => s.contracts.length === 0 || i === table.turn), 'somebody kept a contract');
        }
        if (match.asks.some((ask) => ask.kind === 'action')) {
          check(owed.every((debt) => table.seats[Number(debt[0])]!.points === 0), 'somebody got away without paying');
          owed = [];
        }
      }
    }
    expect(paid).toBeGreaterThan(5); // or this would prove nothing
  });

  it('never loses or duplicates a card, and never goes below zero uses', () => {
    for (const seed of SEEDS) {
      /** Aces out of nowhere, and how many of them used to be a card of the deck. */
      const fakes = new Set<number>();
      let transformed = 0;
      for (const { match, output } of playMatch(seed, { wild })) {
        for (const { event: e } of output) {
          if (e.t === 'roundStarted') transformed = 0;
          if (e.t === 'cardTransformed' && !fakes.has(e.cardId)) transformed++;
          if (e.t === 'fakeAdded' || e.t === 'cardTransformed') fakes.add(e.cardId);
          if (e.t === 'poolDealt') for (const c of e.cards) if (c.fake) fakes.add(c.cardId);
        }
        const { seats, pool, severed } = match.table;
        const out = [...seats.flatMap((s) => s.hand), ...(pool?.cards ?? []), ...(severed?.cards ?? [])];
        const all = [...match.state.deck, ...out.filter((c) => !c.fake).map((c) => c.face!)];
        check(all.length === 52 - transformed && new Set(all.map(faceKey)).size === all.length, 'a card was lost or duplicated');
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
