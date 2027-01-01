/**
 * The computer player. It fills empty seats and stands in for anyone who drops.
 *
 * It is given the same table a person in that seat would see, so it cannot
 * peek: cards it has not seen arrive with `face: null`, and a skill in disguise
 * looks like the false one to it.
 */
import { randomChoice, type ActionAsk, type Answer, type Ask, type Choice, type ChoiceSpec, type PickAsk, type ReactAsk } from './asks.ts';
import { battleValue, bonusHand, BUST_OVER, HALF_LIMIT, handValue, strengthOf, type Played, type Rank } from './cards.ts';
import { finalScores } from './minigames/arena.ts';
import { isRace, type Minigame } from './minigames/index.ts';
import { botMetres } from './minigames/pilot.ts';
import { DEFAULT_RULES, leastOf } from './rules.ts';
import type { Mode, Seat, Table, TableCard, TableSeat } from './table.ts';

type SeatSpec = Extract<ChoiceSpec, { kind: 'seats' }>;

const UNSEEN_CARD = 7; // about what a card you cannot see is worth
const { loan: LOAN } = DEFAULT_RULES;
const card = (id: number): Choice => ({ kind: 'card', card: id });
const pick = (choice: Choice): Answer => ({ do: 'pick', choice });
const use = (choice: Choice): Answer => ({ do: 'skill', choice });
const mode = (it: Mode): Choice => ({ kind: 'mode', mode: it });
const seat = (it: Seat): Choice => ({ kind: 'seats', seats: [it] });
/** What Biến Hình adds. */
const FAKE: Played = { face: { rank: 1, suit: 'H' }, bonus: 0, fake: true };

export function botAnswer(ask: Ask, table: Table, random: () => number): Answer {
  const mind = new Mind(ask.seat, table, random);
  switch (ask.kind) {
    case 'action':
      return mind.act(ask);
    case 'react':
      return mind.react(ask);
    case 'pick':
      return mind.pick(ask);
    case 'look':
      return { do: 'pass' };
    case 'draft': // it has seen no cards yet that would make one better than the other
      return { do: 'draft', skill: ask.options[Math.floor(random() * ask.options.length)]! };
    case 'game':
      return { do: 'score', score: botScore(table.minigame!, ask.seat) };
  }
}

/** How well a bot does in a minigame. On a board that depends on everybody else, and here those are bots as well. */
const botScore = (minigame: Minigame, seat: Seat): number =>
  isRace(minigame) ? botMetres(minigame, seat) : finalScores(minigame, [true, true, true, true], [])[seat]!;

class Mind {
  readonly #me: Seat;
  readonly #table: Table;
  readonly #random: () => number;
  readonly #seat: TableSeat;
  readonly #hand: TableCard[];
  readonly #value: number;
  /** What our hand needs in a battle, or it is worth nothing. */
  readonly #least: number;

  constructor(me: Seat, table: Table, random: () => number) {
    this.#me = me;
    this.#table = table;
    this.#random = random;
    this.#seat = table.seats[me]!;
    this.#hand = this.#seat.hand;
    this.#value = this.#worth(this.#hand.map(known));
    this.#least = bonusHand(this.#hand.map(known)) === 'fiveCards' ? 0 : leastOf(table, me);
  }

  act(ask: ActionAsk): Answer {
    const contract = ask.contracts && this.#stick(ask.contracts);
    if (contract && contract.gain >= 2) return contract.answer;
    const skill = 'choices' in ask.skill ? this.#skill(ask.skill.choices) : null;
    if (skill) return use(skill);
    if (ask.hit && this.#wantsCard()) return { do: 'hit' };
    if (contract) return contract.answer; // it is gone when the turn is over, and this may still bring a point
    if (ask.stand) return { do: 'stand' };
    // Weakest looking first: a long hand has probably bust, unless only half of it counts.
    const cards = (s: Seat): number => {
      const { hand, halved } = this.#table.seats[s]!;
      return halved ? hand.length / 2 : hand.length;
    };
    const seat = ask.battle.toSorted((a, b) => cards(b) - cards(a))[0]!;
    return { do: 'battle', seat };
  }

  react({ choices, about, against, decoy, puppet, skill }: ReactAsk): Answer {
    if (puppet !== undefined && skill === 'quyNhap' && choices.kind === 'mode') return pick(mode(this.#possess(choices.modes, puppet)));
    // Their skill, and their use. Cancelling somebody costs them a card as well.
    if (puppet !== undefined) return this.#random() < 0.8 ? pick(this.#drive(choices)) : { do: 'pass' };
    const drawn = this.#find(about?.cardId);
    let choice: Choice | null;
    if (decoy && choices.kind !== 'mode') choice = null; // a disguise has nothing to offer here
    else if (against && choices.kind === 'card') choice = this.#counter(choices.cards, against.seat);
    else if (choices.kind === 'card' && drawn?.face) choice = this.#swap(choices.cards, known(drawn));
    else if (choices.kind === 'seats' && about) choice = this.#deflect(choices, about.seat);
    else choice = this.#skill(choices); // no card to judge by, so think as on our own turn
    return choice ? pick(choice) : { do: 'pass' };
  }

  pick(ask: PickAsk): Answer {
    const { choices, step } = ask;
    if (step === 'puppet') return pick(this.#drive(choices));
    if (step === 'crush' && choices.kind === 'seats') return pick(seat(this.#any(choices.seats.filter((s) => s !== this.#table.host)) ?? choices.seats[0]!));
    if (step === 'duel' || step === 'stake') {
      // Backing out costs a point, unless there is none to lose. Then there is nothing to be afraid of either.
      // Áp Chế makes sure that most of these are lost.
      const brave = this.#seat.points === 0 || (this.#value <= BUST_OVER && this.#value >= (step === 'duel' ? 19 : 16) && this.#random() < 0.5);
      return pick(mode(brave ? 'accept' : 'fold'));
    }
    if (step === 'guess' && choices.kind === 'mode') return pick(mode(this.#suspect(ask.target!)));
    if (choices.kind === 'exchange') {
      const trade = this.#exchange(choices.cards, ask.faces!);
      return trade ? pick(trade) : { do: 'pass' };
    }
    if (choices.kind === 'swap') {
      const trade = ask.puppet === undefined ? this.#court(choices, ask.target!) : randomChoice(choices, this.#random);
      return trade ? pick(trade) : { do: 'pass' };
    }
    if (choices.kind === 'tags') return pick(this.#tag(choices, ask.target!));
    if (choices.kind === 'contract') {
      const { card, plus } = this.#stick({ amounts: [choices.amount], cards: choices.cards }).answer;
      return pick({ kind: 'contract', card, plus });
    }
    if (step === 'rage' && choices.kind === 'card') {
      const best = choices.cards.reduce((x, y) => (this.#score(this.#without(y)) > this.#score(this.#without(x)) ? y : x));
      return this.#score(this.#without(best)) > this.#score(this.#value) ? pick(card(best)) : { do: 'pass' };
    }
    if (step === 'claim' || step === 'give') {
      const trade = this.#trade();
      return trade && this.#gainsBy(trade) > 0 ? pick(card(step === 'claim' ? trade.taken : trade.given)) : { do: 'pass' };
    }
    if (step === 'erase' && choices.kind === 'card') {
      if (ask.puppet !== undefined) return pick(this.#drive(choices));
      const target = this.#erase(choices.cards);
      return target ? pick(target) : { do: 'pass' };
    }
    if (choices.kind !== 'card') return pick(randomChoice(choices, this.#random)); // a question nobody has taught it yet
    if (ask.puppet !== undefined) return pick(randomChoice(choices, this.#random)); // these are not our cards, and we cannot see them
    const best = (rate: (id: number) => number): Answer => pick(card(choices.cards.reduce((x, y) => (rate(y) > rate(x) ? y : x))));
    const changed = (id: number, by: number): number => {
      const total = this.#worth(this.#hand.map((c) => ({ ...known(c), bonus: c.bonus + (c.id === id ? by : 0) })));
      return this.#score(total) + (this.#find(id)!.faceUp ? 0.5 : 0); // all the same? Then show one they have seen
    };
    switch (step) {
      case 'reveal': {
        // The contract is the gap between two cards: go extreme for our own, stay in the middle for others'.
        const gap = (id: number): number => Math.abs(strength(this.#find(id)!) - UNSEEN_CARD);
        return best((id) => (ask.by === this.#me ? gap(id) : -gap(id)));
      }
      case 'lend':
        return best((id) => changed(id, -LOAN));
      case 'borrow':
        return best((id) => changed(id, LOAN));
      case 'pool':
        // Something else comes back. Keep what goes well with a middling card.
        return best((id) => {
          const total = this.#without(id) + UNSEEN_CARD;
          return total > BUST_OVER ? -total : total;
        });
      case 'take':
        return best((id) => {
          const mine = [...this.#hand, this.#find(id)!].map(known);
          const total = this.#worth(mine);
          return bonusHand(mine) === 'twoAces' ? Infinity : total > BUST_OVER ? -total : total;
        });
      case 'toss':
        return best((id) => this.#score(this.#without(id)));
      case 'drop':
        // Two aces before anything else, then two good cards, or else two that leave room for a third.
        return best((id) => {
          if (bonusHand(this.#hand.filter((c) => c.id !== id).map(known)) === 'twoAces') return 100;
          const left = this.#without(id);
          return left >= 17 ? 40 + left : openness(left);
        });
      default:
        return pick(randomChoice(choices, this.#random));
    }
  }

  // ------------------------------------------------------------ judgement

  /** How good a total of ours is. As long as we can still draw, too few points are no harm. */
  #score(value: number): number {
    return score(value, this.#seat.status === 'stood' ? this.#least : 0);
  }

  #wantsCard(): boolean {
    if (this.#seat.halved) {
      // The host's cards lie open by now, so we know what there is to beat.
      const total = handValue(this.#hand.map(known), HALF_LIMIT);
      return total + 10 <= HALF_LIMIT || this.#value < score(this.#guess(this.#table.host));
    }
    if (this.#value >= BUST_OVER) return false;
    if (this.#hand.length >= 5) return this.#value < this.#least; // too few points are as bad as too many
    if (this.#hand.length === 4) return this.#value <= 18; // Ngũ linh pays 5
    if (this.#value < 17) return true;
    const risk = 1 - (BUST_OVER - this.#value) / 13;
    return this.#random() > risk + 0.12;
  }

  #skill(choices: ChoiceSpec): Choice | null {
    if (choices.kind === 'exchange' || choices.kind === 'swap' || choices.kind === 'tags' || choices.kind === 'contract') return null; // never the first thing a skill asks
    if (choices.kind === 'target') return this.#transform(choices.cards);
    if (choices.kind === 'mode') {
      if (choices.modes.includes('raise')) return mode('raise'); // it never hits the one who raised it
      if (choices.modes.includes('court')) return this.#pines() ? mode('court') : null;
      if (choices.modes.includes('erase')) return this.#erase(this.#table.seats.flatMap((s) => (s.invincible ? [] : s.hand.filter((c) => !c.zero).map((c) => c.id)))) && mode('erase');
      if (choices.modes.includes('light')) return this.#score(this.#value) < 18 ? mode('light') : null;
      if (this.#seat.skill === 'anhEm') return mode(this.#any(choices.modes)!); // points to win, and nothing to lose
      const travel = this.#timeTravel(choices.modes);
      return travel && mode(travel);
    }
    if (choices.kind === 'card' && this.#seat.skill === 'latKeo') return this.#rob(choices.cards);
    if (choices.kind === 'card') {
      const bust = this.#value > BUST_OVER;
      const stiff = this.#value >= 12 && this.#value <= 16 && this.#hand.length < 4;
      if (!bust && !(stiff && this.#random() < 0.5)) return this.#sabotage(choices.cards.filter((id) => !this.#hand.some((c) => c.id === id)));
      const kept = this.#hand.filter((c) => choices.cards.includes(c.id)).map(({ id }) => ({ id, left: this.#without(id) }));
      if (kept.length === 0) return null; // nothing but what Xoá Sổ has erased
      // Bust: keep the best legal total. Stiff hand: throw the card that leaves a 10 or an ace.
      const best = kept.reduce((a, b) =>
        (bust ? this.#score(b.left) > this.#score(a.left) : openness(b.left) > openness(a.left)) ? b : a,
      );
      return card(best.id);
    }
    if (this.#seat.skill === 'choVay') return this.#lend(choices);
    if (this.#seat.skill === 'daoLua') return this.#dig(choices);
    if (this.#seat.skill === 'khoMau') {
      const worthIt = choices.seats.filter((s) => this.#me === this.#table.host || this.#table.seats[s]!.points > 0);
      // A duel is fought on the spot, so first get a hand for it.
      const ready = this.#value >= (this.#me === this.#table.host ? 14 : 17) && this.#value <= BUST_OVER + 2;
      return worthIt.length > 0 && ready ? seat(this.#strongest(worthIt, -1)) : null;
    }
    if (this.#seat.skill === 'suyLuan') return this.#accuse(choices.seats);
    if (this.#seat.skill === 'quyNhap') {
      const haunt = (s: Seat): Choice => ({ kind: 'seats', seats: [s], ...((choices.times ?? 1) > 1 && this.#random() < 0.4 && { times: 2 }) });
      const prey = choices.seats.filter((s) => this.#isEnemy(s));
      if (prey.length > 0 && this.#random() < 0.85) return haunt(this.#strongest(prey));
      return this.#random() < 0.3 ? haunt(this.#any(choices.seats)!) : null;
    }
    // Giao Kèo, one contract at a time: for a hand that is too much or too little, or else against an enemy still to be battled.
    if (this.#seat.contracts.length > 0) return null;
    const targets = choices.seats.filter((s) => this.#isEnemy(s));
    const wanting = this.#value > BUST_OVER || (this.#value < 19 && !this.#wantsCard());
    if (!wanting && (targets.length === 0 || this.#random() < 0.5)) return null;
    const others = targets.length > 0 ? targets : choices.seats.filter((s) => s !== this.#me);
    return this.#aim(this.#strongest(others), choices);
  }

  #any<T>(all: readonly T[]): T | undefined {
    return all[Math.floor(this.#random() * all.length)];
  }

  /** Quỷ Nhập: one more card is the worst for somebody who has enough already. But the contract of a Giao Kèo is ours to put on a card, and can save our own hand. */
  #possess(deeds: readonly Mode[], prey: Seat): Mode {
    if (deeds.includes('skill') && this.#table.seats[prey]!.skill === 'hackNao' && (this.#value > BUST_OVER || this.#random() < 0.3)) return 'skill';
    if (deeds.includes('hit') && (this.#guess(prey) >= 12 || this.#random() < 0.5)) return 'hit';
    return this.#any(deeds)!;
  }

  /** Somebody else's skill, aimed at anyone but us. */
  #drive(choices: ChoiceSpec): Choice {
    const mine = this.#hand.map((c) => c.id);
    if (choices.kind === 'card') return card(this.#any(choices.cards.filter((id) => !mine.includes(id))) ?? choices.cards[0]!);
    if (choices.kind !== 'seats') return randomChoice(choices, this.#random);
    const others = choices.seats.filter((s) => s !== this.#me);
    const wanted = choices.atLeast ?? choices.count;
    return randomChoice({ ...choices, seats: others.length >= wanted ? others : choices.seats, count: Math.min(choices.count, Math.max(wanted, others.length)) }, this.#random);
  }

  /** What we gain when this card is worth something else: a better hand of ours, or a worse one of somebody we have to beat. For anyone else's it is nothing. */
  #gain(id: number, change: (c: TableCard) => TableCard): number {
    const owner = this.#table.seats.findIndex((s) => s.hand.some((c) => c.id === id));
    const changed = this.#table.seats[owner]!.hand.map((c) => (c.id === id ? change(c) : c));
    if (owner === this.#me) return this.#score(this.#worth(changed.map(known))) - this.#score(this.#value);
    if (!this.#isEnemy(owner)) return 0;
    const done = this.#table.seats[owner]!.status === 'stood';
    const least = done ? leastOf(this.#table, owner) : 0;
    const after = this.#guess(owner, changed);
    const lost = score(this.#guess(owner), least) - score(after, least);
    return done || after > BUST_OVER ? lost : lost / 2; // they can still draw
  }

  /** Xoá Sổ: what puts us over 21, or else the card that somebody we have to beat would miss the most. */
  #erase(cards: readonly number[]): Choice | null {
    const mine = cards.filter((id) => this.#hand.some((c) => c.id === id));
    const all = (this.#value > BUST_OVER ? mine : cards).map((id) => ({ id, by: this.#gain(id, (c) => ({ ...c, zero: true })) }));
    const best = all.reduce<{ id: number; by: number } | null>((a, b) => (a && a.by >= b.by ? a : b), null);
    return best && best.by >= 5 ? card(best.id) : null;
  }

  /** Giao Kèo: the card and the sign that help us most. If nothing does, somebody else's card, who may have to pay for it one day. */
  #stick({ amounts, cards }: NonNullable<ActionAsk['contracts']>): { answer: Extract<Answer, { do: 'stick' }>; gain: number } {
    const ways = amounts.flatMap((amount, contract) => cards.flatMap((id) => (amount > 0 ? [true, false] : [true]).map((plus) => {
      const own = this.#hand.some((c) => c.id === id);
      const gain = this.#gain(id, (c) => ({ ...c, bonus: c.bonus + (plus ? amount : -amount) }));
      return { answer: { do: 'stick', contract, card: id, plus } as const, gain, liked: gain - (own ? 0.5 : 0) + this.#random() * 0.4 };
    })));
    return ways.reduce((a, b) => (b.liked > a.liked ? b : a));
  }

  /** Biến Hình: one point more is worth it for somebody who is done. Changing a card costs twice as much, so it has to save the hand. */
  #transform(cards: readonly number[]): Choice | null {
    const gain = (hand: readonly Played[]): number => this.#score(this.#worth(hand)) - this.#score(this.#value);
    const gift = gain([...this.#hand.map(known), FAKE]);
    if (gift >= 3 || (gift > 0 && !this.#wantsCard())) return seat(this.#me);
    const changed = this.#hand.filter((c) => cards.includes(c.id)).map(({ id }) => ({ id, by: this.#score(this.#without(id, FAKE)) - this.#score(this.#value) }));
    const best = changed.reduce<{ id: number; by: number } | null>((a, b) => (a && a.by >= b.by ? a : b), null);
    return best && best.by >= 5 && !this.#wantsCard() ? card(best.id) : null;
  }

  /** Giấu Bài, with somebody else's card: as good as striking it out, if they have a hand we have to beat. */
  #sabotage(cards: readonly number[]): Choice | null {
    const strong = this.#table.seats.flatMap((s, i) => (this.#isEnemy(i) && this.#guess(i) >= 15 && this.#guess(i) <= BUST_OVER ? s.hand.map((c) => c.id) : []));
    const target = this.#any(strong.filter((id) => cards.includes(id)));
    return target === undefined ? null : card(target);
  }

  /** Chiếm Hữu: is there something to gain from looking at the crush's cards? Not before we have had what we can hit ourselves. */
  #pines(): boolean {
    const crush = this.#seat.crush!.seat!;
    const theirs = this.#table.seats[crush]!.hand;
    // Nothing is new about cards we have seen.
    const loose = (hand: readonly TableCard[]): number[] => hand.filter((c) => !c.zero).map((c) => c.id);
    if (theirs.every((c) => c.face)) return this.#court({ kind: 'swap', mine: loose(this.#hand), theirs: loose(theirs) }, crush) !== null;
    return !this.#wantsCard() && (this.#score(this.#value) < 18 || this.#random() < 0.3);
  }

  /** The trade that leaves the best two hands. Ours counts for more, unless nobody is going to look at it any more. */
  #court({ mine, theirs }: Extract<ChoiceSpec, { kind: 'swap' }>, crush: Seat): Choice | null {
    const hand = this.#table.seats[crush]!.hand;
    const settled = this.#me !== this.#table.host && this.#seat.battled;
    const least = leastOf(this.#table, crush);
    const worth = (own: readonly TableCard[], other: readonly TableCard[]): number =>
      (settled ? 0 : score(this.#worth(own.map(known)), this.#least)) + 0.8 * score(battleValue(other.map(known), this.#table.seats[crush]!.halved).value, least);
    let best = { choice: null as Choice | null, worth: worth(this.#hand, hand) };
    for (const give of subsets(mine, 2)) {
      for (const take of subsets(theirs, 2).filter((t) => t.length === give.length && t.length > 0)) {
        const [ours, others] = [this.#hand.filter((c) => !give.includes(c.id)), hand.filter((c) => !take.includes(c.id))];
        const now = worth([...ours, ...hand.filter((c) => take.includes(c.id))], [...others, ...this.#hand.filter((c) => give.includes(c.id))]);
        if (now > best.worth + 0.5) best = { choice: { kind: 'swap', give, take }, worth: now };
      }
    }
    return best.choice;
  }

  /** Suy Luận: a hand of five is mostly over 21, four are not worth the risk, and a short one is not. Knowing the second only helps somebody with a card too many. */
  #accuse(seats: readonly Seat[]): Choice | null {
    const over = seats.filter((s) => this.#guess(s) >= 30 && this.#table.seats[s]!.points > 0);
    if (over.length > 0) return seat(this.#strongest(over));
    return this.#value > BUST_OVER ? seat(this.#strongest(seats, -1)) : null;
  }

  #suspect(target: Seat): Mode {
    return this.#guess(target) > BUST_OVER + 1 ? 'bust' : 'alive';
  }

  /** Tiên Tri: of all the ways to trade, the one that leaves the best hand. The fewer cards the better, when it makes no difference. */
  #exchange(cards: readonly number[], faces: readonly (Played['face'] | null)[]): Choice | null {
    const as = (give: number[], take: number[]): Choice => ({ kind: 'exchange', give, take, top: [...faces.keys()], bottom: [] });
    if (faces.some((f) => f === null)) return as([this.#any(cards)!], [0]); // for somebody else, and unseen
    let best = { choice: null as Choice | null, score: this.#score(this.#value) };
    for (const give of subsets(cards)) {
      const kept = this.#hand.filter((c) => !give.includes(c.id)).map(known);
      for (const take of subsets([...faces.keys()]).filter((t) => t.length === give.length && t.length > 0)) {
        const total = this.#score(this.#worth([...kept, ...take.map((i) => ({ face: faces[i]!, bonus: 0 }))]));
        if (total > best.score + 0.5 * take.length) best = { choice: as(give, take), score: total };
      }
    }
    const { give, take } = best.choice?.kind === 'exchange' ? best.choice : { give: [] as number[], take: [] as number[] };
    const hand = [...this.#hand.filter((c) => !give.includes(c.id)).map(known), ...take.map((i) => ({ face: faces[i]!, bonus: 0 }))];
    // Another card is going to come in this turn, so what would be too much goes out of the way first.
    if (this.#seat.status !== 'acting' || this.#worth(hand) >= 17) return best.choice;
    const row = faces.map((face, i) => (take.includes(i) ? this.#find(give[take.indexOf(i)]!)!.face : face)!);
    const bottom = [...row.keys()].filter((i) => this.#worth([...hand, { face: row[i]!, bonus: 0 }]) > BUST_OVER);
    return bottom.length === 0 ? best.choice : { kind: 'exchange', give, take, top: [...row.keys()].filter((i) => !bottom.includes(i)), bottom };
  }

  /** Khô Máu: whatever wins against what the other hand looks like. */
  #tag({ seats, amount }: Extract<ChoiceSpec, { kind: 'tags' }>, foe: Seat): Choice {
    const [mine, theirs] = [this.#value, this.#guess(foe)];
    const spots = [null, ...seats];
    const need = leastOf(this.#table, foe);
    let best = { plus: null as Seat | null, minus: null as Seat | null, lead: score(mine, this.#least) - score(theirs, need) };
    for (const plus of spots) {
      for (const minus of spots) {
        const on = (seat: Seat): number => (plus === seat ? amount : 0) - (minus === seat ? amount : 0);
        const lead = score(mine + on(this.#me), this.#least) - score(theirs + on(foe), need);
        if (lead > best.lead) best = { plus, minus, lead };
      }
    }
    return { kind: 'tags', plus: best.plus, minus: best.minus };
  }

  /** Đoạt Mệnh: with room for another card, take one from somebody we have to beat. Stealing costs too much to do it for nothing. */
  #rob(cards: readonly number[]): Choice | null {
    if (this.#value > 11 || this.#random() < 0.2) return null;
    const theirs = this.#table.seats.flatMap((s, i) => (this.#isEnemy(i) ? s.hand : [])).filter((c) => cards.includes(c.id));
    const fits = (c: TableCard): number => this.#score(this.#value + Math.min(strength(c), 10));
    return theirs.length === 0 ? null : card(theirs.reduce((x, y) => (fits(y) > fits(x) ? y : x)).id);
  }

  /** Án Tử: the best that we could do with a card that was cut off. */
  #trade(): { taken: number; given: number } | null {
    const pairs = (this.#table.severed?.cards ?? []).flatMap((c) => this.#hand.filter((own) => !own.zero).map((own) => ({ taken: c.id, given: own.id })));
    return pairs.length === 0 ? null : pairs.reduce((a, b) => (this.#gainsBy(b) > this.#gainsBy(a) ? b : a));
  }

  #gainsBy({ taken, given }: { taken: number; given: number }): number {
    return this.#score(this.#without(given, known(this.#find(taken)!))) - this.#score(this.#value);
  }

  /** As many players as asked for: the target, then ourselves if allowed, then anyone. */
  #aim(target: Seat, { seats, count }: SeatSpec): Choice {
    const chosen = [target, ...seats.filter((s) => s === this.#me && s !== target)].slice(0, count);
    const rest = seats.filter((s) => !chosen.includes(s));
    while (chosen.length < count) chosen.push(rest.splice(Math.floor(this.#random() * rest.length), 1)[0]!);
    return { kind: 'seats', seats: chosen };
  }

  /** Nợ Máu: the points we lose can save us, and the points they get can finish them. */
  #lend(choices: SeatSpec): Choice | null {
    const enemies = choices.seats.filter((s) => this.#isEnemy(s));
    const target = this.#strongest(enemies.length > 0 ? enemies : choices.seats);
    const [mine, theirs] = [this.#value, this.#guess(target)];
    const saved = mine > BUST_OVER && mine - LOAN <= BUST_OVER;
    const finished = enemies.length > 0 && theirs <= BUST_OVER && theirs + LOAN > BUST_OVER && mine <= BUST_OVER;
    return saved || finished ? this.#aim(target, choices) : null;
  }

  /** Lừa Đảo: we choose first out of everyone's cards, so only a good hand has nothing to gain. */
  #dig({ seats, count }: SeatSpec): Choice | null {
    if ((this.#value >= 18 && this.#value <= BUST_OVER) || this.#random() < 0.2) return null;
    const left = [...seats];
    const chosen = Array.from({ length: count }, () => left.splice(Math.floor(this.#random() * left.length), 1)[0]!);
    return { kind: 'seats', seats: chosen };
  }

  /** Tố Giác: worth a card if that card was in the way, or if it stops somebody we have to beat. */
  #counter(cards: readonly number[], user: Seat): Choice | null {
    const best = cards.reduce((a, b) => (this.#score(this.#without(b)) > this.#score(this.#without(a)) ? b : a));
    const change = this.#score(this.#without(best)) - this.#score(this.#value);
    // Quyết Đấu has been battled already, and only the host has anything to fear from another one.
    const threat = this.#isEnemy(user) || (this.#me === this.#table.host && this.#table.seats[user]!.skill === 'liDon');
    return change > 0 || (threat && change >= -LOAN && this.#random() < 0.6) ? card(best) : null;
  }

  /** Give one of our cards for the one just drawn, if that leaves a better hand. */
  #swap(cards: readonly number[], drawn: Played): Choice | null {
    const swaps = cards.map((id) => ({ id, score: this.#score(this.#without(id, drawn)) }));
    const best = swaps.reduce((a, b) => (b.score > a.score ? b : a));
    return best.score > this.#score(this.#value) ? card(best.id) : null;
  }

  #timeTravel(modes: readonly Mode[]): 'snapshot' | 'rewind' | null {
    const saved = this.#seat.snapshot?.ranks && [...this.#seat.snapshot.ranks];
    // An erased card stays, and takes the place of one like it.
    for (const c of this.#hand) if (saved && c.zero && !c.fake && saved.includes(c.face!.rank)) saved.splice(saved.indexOf(c.face!.rank), 1);
    const savedScore = saved ? this.#score(rankValue(saved)) : 0;
    if (modes.includes('rewind') && savedScore > this.#score(this.#value)) return 'rewind';
    // An open hand is there for everyone to take from, until it lies face-down again.
    if (modes.includes('rewind') && this.#seat.status !== 'acting' && this.#hand.every((c) => c.faceUp)) return 'rewind';
    if (modes.includes('snapshot') && this.#score(this.#value) > savedScore) return 'snapshot';
    return null;
  }

  #deflect(choices: SeatSpec, holder: Seat): Choice | null {
    const enemies = choices.seats.filter((s) => this.#isEnemy(s));
    const likelyToBust = this.#strongest(enemies.length > 0 ? enemies : choices.seats);
    const send = this.#aim(likelyToBust, choices);
    if (holder === this.#me) return this.#value > BUST_OVER ? send : null;
    const settled = this.#table.seats[likelyToBust]!.status === 'stood';
    return enemies.length > 0 && settled && this.#guess(likelyToBust) >= 14 ? send : null;
  }

  /** Players only ever fight the host. The host fights everyone not battled yet. */
  #isEnemy(seat: Seat): boolean {
    const { host, seats } = this.#table;
    if (seat === this.#me) return false;
    if (this.#me !== host) return seat === host && !seats[this.#me]!.battled;
    return !seats[seat]!.battled;
  }

  /** Or the weakest, with `way` at -1. */
  #strongest(seats: readonly Seat[], way: 1 | -1 = 1): Seat {
    return seats.toSorted((a, b) => way * (this.#guess(b) - this.#guess(a)))[0]!;
  }

  /** What another hand is probably worth. Someone who stood most likely has 17 or more. */
  #guess(seat: Seat, hand: readonly TableCard[] = this.#table.seats[seat]!.hand): number {
    const { status, halved } = this.#table.seats[seat]!;
    const seen = hand.filter((c) => c.face);
    const unseen = hand.filter((c) => !c.face);
    const all = battleValue(seen.map(known), halved).total + unseen.reduce((n, c) => n + strength(c), 0);
    const total = halved ? Math.floor(all / 2) : all;
    const plain = unseen.every((c) => c.bonus === 0 && !c.zero);
    return status === 'stood' && unseen.length > 0 && plain ? Math.max(total, 17) : total;
  }

  /** What a hand of ours would count for. */
  #worth(cards: readonly Played[]): number {
    return battleValue(cards, this.#seat.halved).value;
  }

  #find(id: number | undefined): TableCard | undefined {
    const { seats, pool, severed } = this.#table;
    return [...seats.flatMap((s) => s.hand), ...(pool?.cards ?? []), ...(severed?.cards ?? [])].find((c) => c.id === id);
  }

  #without(id: number, instead?: Played): number {
    const rest = this.#hand.filter((c) => c.id !== id).map(known);
    return this.#worth(instead ? [...rest, instead] : rest);
  }
}

/** Every way to choose some of these, up to `most`. The order of the ones chosen stays as it is. */
const subsets = <T>(all: readonly T[], most = 3): T[][] => all.reduce<T[][]>((sets, x) => [...sets, ...sets.filter((s) => s.length < most).map((s) => [...s, x])], [[]]);
const known = (c: TableCard): Played => {
  if (!c.face) throw new Error('the bot tried to read a card it has not seen');
  return { ...c, face: c.face };
};
const strength = (c: TableCard): number => (c.face ? strengthOf(known(c)) : c.zero ? 0 : Math.max(0, UNSEEN_CARD + c.bonus));
/** A bust hand is worth nothing, and neither is one with fewer points than it needs. */
const score = (value: number, least = 0): number => (value > BUST_OVER || value < least ? 0 : value);
/** How good a total is to draw to: 10 and 11 are one card from 21, a small total is safe. */
const openness = (value: number): number => (value === 11 || value === 10 ? 20 : 12 - value);
const rankValue = (ranks: readonly Rank[]): number =>
  handValue(ranks.map((rank) => ({ face: { rank, suit: 'S' as const }, bonus: 0 })));
