/**
 * Turns the question the server asked into things to press and things to pick.
 * Picking on the table always takes two steps, choose then confirm, so a slip
 * of the thumb never costs a card.
 */
import {
  enough, MINIGAME_IDS, onHand, RANK_TEXT, type Choice, type ChoiceSpec, type DraftAsk, type MinigameId, type Mode as TimeMode, type PickAsk, type Seat, type SkillId, type Table, type TableAnswer, type TableAsk,
} from '../../engine/index.ts';
import { vi } from '../i18n/vi.ts';
import { isTrade, Trade, type Piece, type Swaps } from './trade.ts';

const isMinigame = (mode: string): mode is MinigameId => (MINIGAME_IDS as readonly string[]).includes(mode);

export type Tone = 'skill' | 'hit' | 'stand' | 'battle' | 'go' | 'quiet';

export interface Button {
  id: string;
  label: string;
  tone: Tone;
  key: string;
  skill?: SkillId;
  uses?: number;
  game?: MinigameId;
  /** Giao Kèo: this is about a contract. */
  heart?: true;
  /** One of several to choose from, and the one that is chosen. */
  chosen?: boolean;
  /** Why it cannot be pressed. Shown as a tooltip. */
  blocked?: string;
  press(): void;
}

export interface Panel {
  hint: string;
  buttons: Button[];
  /** Offer the "stop asking me" switch. */
  canMute: boolean;
  /** Everyone is picking a skill, which has a screen of its own. So has choosing a minigame. */
  screen?: 'draft' | 'party';
}

type Mode = 'open' | 'skill' | 'battle' | 'stick';

export class Controls {
  #ask: TableAsk | null = null;
  #table: Table | null = null;
  #names: (seat: Seat) => string = () => '';
  #mode: Mode = 'open';
  cards: number[] = [];
  seats: Seat[] = [];
  #skill: SkillId | null = null;
  /** Tiên Tri and Chiếm Hữu: what has changed places so far. */
  #trade: Trade | null = null;
  /** Khô Máu: whose hand gets the points, and whose hand loses them. */
  #tags: { plus: Seat | null; minus: Seat | null } = { plus: null, minus: null };
  #game: MinigameId | null = null;
  /** Giao Kèo: which of your contracts is going on a card. */
  #contract = 0;
  readonly #changed: () => void;
  readonly #answer: (ask: TableAsk, answer: TableAnswer) => void;

  constructor(changed: () => void, answer: (ask: TableAsk, answer: TableAnswer) => void) {
    this.#changed = changed;
    this.#answer = answer;
  }

  /** A new question, or none. Keeps a half-made choice if the question is the same one. */
  ask(ask: TableAsk | null, table: Table | null, names: (seat: Seat) => string): void {
    this.#table = table;
    this.#names = names;
    if (ask?.id === this.#ask?.id) return;
    this.#ask = ask;
    this.#enter('open');
  }

  #enter(mode: Mode): void {
    this.#mode = mode;
    this.cards = [];
    this.seats = [];
    this.#skill = null;
    const spec = this.spec;
    this.#trade = isTrade(spec) ? new Trade(spec) : null;
    this.#tags = { plus: null, minus: null };
    this.#game = null;
    if (spec?.kind === 'mode' && spec.modes.length === 1) this.#game = spec.modes.find(isMinigame) ?? null;
    if ((spec?.kind === 'card' || spec?.kind === 'contract') && spec.cards.length === 1) this.cards = [...spec.cards];
    if (spec?.kind === 'seats' && spec.seats.length === (spec.atLeast ?? spec.count)) this.seats = [...spec.seats];
  }

  /** What is being chosen on the table right now, if anything. */
  get spec(): ChoiceSpec | null {
    const ask = this.#ask;
    if (!ask || ask.kind === 'look' || ask.kind === 'draft') return null;
    if (ask.kind !== 'action') return ask.choices;
    if (this.#mode === 'battle') return { kind: 'seats', seats: ask.battle, count: 1 };
    if (this.#mode === 'stick') return { kind: 'contract', cards: ask.contracts!.cards, amount: ask.contracts!.amounts[this.#contract]! };
    return this.#mode === 'skill' && 'choices' in ask.skill ? ask.skill.choices : null;
  }

  /** The skill you are choosing something for in your own turn, before anybody else knows. */
  get trying(): SkillId | null {
    return this.#ask?.kind === 'action' && this.#mode === 'skill' ? onHand(this.#table!.seats[this.#ask.seat]!).skill : null;
  }

  /** Xoá Sổ: every card on the table lies open for you while you choose. Not for somebody who chooses for you. */
  get sees(): boolean {
    return this.#ask?.kind === 'pick' && this.#ask.step === 'erase' && this.#ask.puppet === undefined;
  }

  /** Somebody in disguise is being asked. Whatever costs a use is only there for the looks of it. */
  get #fake(): boolean {
    const ask = this.#ask;
    if (ask?.kind === 'action') return onHand(this.#table!.seats[ask.seat]!).worn !== null;
    return ask !== null && 'decoy' in ask && ask.decoy === true;
  }

  /** The card the question is about. */
  get about(): number | null {
    return this.#ask?.kind === 'react' ? (this.#ask.about?.cardId ?? null) : null;
  }

  tapCard(id: number): void {
    const { spec } = this;
    if (this.#trade) return this.#move({ card: id });
    if ((spec?.kind !== 'card' && spec?.kind !== 'target' && spec?.kind !== 'contract') || !spec.cards.includes(id)) return;
    if (this.cards.includes(id)) return this.#confirm();
    [this.cards, this.seats] = [[id], []];
    this.#changed();
  }

  tapSeat(seat: Seat): boolean {
    const ask = this.#ask;
    // As the host, tapping someone is a shortcut to choosing them for a battle.
    if (ask?.kind === 'action' && this.#mode === 'open' && ask.battle.includes(seat)) {
      this.#enter('battle');
      this.seats = [];
    }
    const { spec } = this;
    if (spec?.kind === 'target' && spec.seats.includes(seat)) {
      if (this.seats.includes(seat)) this.#confirm();
      else [this.cards, this.seats] = [[], [seat]];
      this.#changed();
      return true;
    }
    if (spec?.kind !== 'seats' || !spec.seats.includes(seat)) return false;
    if (this.seats.includes(seat)) {
      const exact = (spec.atLeast ?? spec.count) === spec.count;
      if (exact && this.seats.length === spec.count) this.#confirm();
      else this.seats = this.seats.filter((s) => s !== seat);
    } else {
      this.seats = [...this.seats, seat].slice(-spec.count);
    }
    this.#changed();
    return true;
  }

  /** What confirming would answer. A new kind of choice needs a case here, or nobody could ever answer it. */
  get #choice(): Choice | null {
    const { spec } = this;
    if (!spec) return null;
    switch (spec.kind) {
      case 'card':
        return this.cards.length === 1 ? { kind: 'card', card: this.cards[0]! } : null;
      case 'seats':
        return enough(spec, this.seats) ? { kind: 'seats', seats: this.seats } : null;
      case 'target':
        return this.cards.length === 1 ? { kind: 'card', card: this.cards[0]! } : this.seats.length === 1 ? { kind: 'seats', seats: this.seats } : null;
      case 'mode':
      case 'contract':
        return null; // every mode has a button of its own, and so has either sign
      case 'exchange':
      case 'swap':
        return this.#trade!.choice;
      case 'tags':
        return { kind: 'tags', ...this.#tags };
    }
  }

  /** What has changed places so far. null while nothing can. */
  get swaps(): Swaps | null {
    const ask = this.#ask;
    return ask?.kind === 'pick' && this.#trade ? this.#trade.view(ask.by, ask.choices.kind === 'swap' ? ask.target! : null, true) : null;
  }

  /** One of the deck's cards, by its number. */
  tapPeeked(index: number): void {
    this.#move({ index });
  }

  /** A place where no card lies. */
  tapSlot(slot: number): void {
    this.#move({ slot });
  }

  #move(what: Piece | { slot: number }): void {
    if (!this.#trade) return;
    this.#trade.tap(what);
    const { picked } = this.#trade;
    this.cards = picked && 'card' in picked ? [picked.card] : [];
    this.#changed();
  }

  /** Time is up for this question. What has been swapped by then is meant. */
  timeUp(id: number): void {
    if (this.#ask?.id === id && this.#trade) this.#confirm();
  }

  #confirm(): void {
    const choice = this.#choice;
    if (choice) this.#choose(choice);
  }

  #stick(plus: boolean): void {
    const [card] = this.cards;
    if (card === undefined) return;
    if (this.#ask?.kind === 'action') this.#send({ do: 'stick', contract: this.#contract, card, plus });
    else this.#choose({ kind: 'contract', card, plus });
  }

  #choose(choice: Choice): void {
    const ask = this.#ask;
    if (!ask) return;
    if (ask.kind !== 'action') this.#send({ do: 'pick', choice });
    else if (this.#mode === 'battle' && choice.kind === 'seats') this.#send({ do: 'battle', seat: choice.seats[0]! });
    else this.#send({ do: 'skill', choice });
  }

  /** The trade that is being sent off, for whoever goes on showing it. */
  traded: Swaps | null = null;

  #send(answer: TableAnswer): void {
    const ask = this.#ask!;
    const { swaps } = this;
    this.traded = swaps && { ...swaps, picked: null, open: false };
    this.ask(null, this.#table, this.#names);
    this.#answer(ask, answer);
  }

  #open(mode: Mode): void {
    this.#enter(mode);
    this.#changed();
  }

  get panel(): Panel | null {
    const ask = this.#ask;
    if (!ask) return null;
    if (ask.kind === 'draft') return this.#draft(ask);
    if (ask.kind === 'look') {
      const done: Button = { id: 'pass', label: vi.buttons.skip, tone: 'go', key: 'Enter', press: () => this.#send({ do: 'pass' }) };
      return { hint: ask.decoy ? vi.disguise.look : vi.hints.look, buttons: [done], canMute: false };
    }
    if (ask.kind === 'action' && this.#mode === 'open') return this.#turn(ask);

    const skill = ask.kind === 'action' ? onHand(this.#table!.seats[ask.seat]!).skill : ask.skill;
    const buttons = this.#picking(skill);
    if (ask.kind === 'action') buttons.push({ id: 'cancel', label: vi.buttons.cancel, tone: 'quiet', key: 'Escape', press: () => this.#open('open') });
    const enough = this.spec?.kind === 'tags' || this.#trade !== null; // changing nothing is the same as passing
    if (ask.kind === 'react' || (ask.kind === 'pick' && ask.optional && !enough)) buttons.push({ id: 'pass', label: vi.buttons.skip, tone: 'quiet', key: 'Escape', press: () => this.#send({ do: 'pass' }) });
    return { hint: this.#hint(ask, skill), buttons, canMute: ask.kind === 'react' && ask.puppet === undefined, ...(buttons.some((b) => b.game) && { screen: 'party' }) };
  }

  /** Which skill to play with. Choosing it and being sure are two steps here as well. */
  #draft({ options }: DraftAsk): Panel {
    const chosen = this.#skill;
    const done = (): void => void (this.#skill && this.#send({ do: 'draft', skill: this.#skill }));
    const pick = (skill: SkillId): void => {
      if (this.#skill === skill) return done();
      this.#skill = skill;
      this.#changed();
    };
    const buttons = options.map((skill, i): Button => ({
      id: `pick-${skill}`, label: vi.skills[skill].name, tone: 'skill', key: String(i + 1), skill, chosen: skill === chosen, press: () => pick(skill),
    }));
    buttons.push({ id: 'confirm', label: vi.buttons.pick, tone: 'go', key: 'Enter', ...(!chosen && { blocked: vi.hints.draft }), press: done });
    return { hint: vi.hints.draft, buttons, canMute: false, screen: 'draft' };
  }

  #turn(ask: Extract<TableAsk, { kind: 'action' }>): Panel {
    const { skill, uses } = onHand(this.#table!.seats[ask.seat]!);
    const blocked = 'blocked' in ask.skill ? vi.blocked[ask.skill.blocked] : undefined;
    const { amounts = [] } = ask.contracts ?? {};
    const buttons: Button[] = [
      ...amounts.map((n, i): Button => ({ id: `contract-${i}`, label: vi.buttons.contract(n), tone: 'skill', skill: 'hackNao', heart: true, key: String(i + 1), press: () => (this.#contract = i, this.#open('stick')) })),
      {
        id: 'skill', label: vi.skills[skill].name.toUpperCase(), tone: 'skill', key: 's', skill, uses,
        ...(blocked && { blocked }), press: () => this.#open('skill'),
      },
      { id: 'hit', label: vi.buttons.hit, tone: 'hit', key: 'r', ...(!ask.hit && { blocked: this.#table!.seats[ask.seat]!.invincible ? vi.hints.twoAcesFull : this.#table!.deckCount > 0 ? vi.hints.handFull : vi.blocked.noTarget }), press: () => this.#send({ do: 'hit' }) },
    ];
    if (ask.stand) buttons.push({ id: 'stand', label: vi.buttons.stand, tone: 'stand', key: 'd', press: () => this.#send({ do: 'stand' }) });
    if (ask.battle.length > 0) buttons.push({ id: 'battle', label: vi.buttons.battle, tone: 'battle', key: 'd', press: () => this.#open('battle') });
    return { hint: amounts.length > 0 ? vi.hints.contracts(amounts) : ask.stand ? vi.hints.yourTurn : ask.hit ? vi.hints.hostTurn : vi.hints.hostBattles, buttons, canMute: false };
  }

  #picking(skill: SkillId): Button[] {
    const ask = this.#ask!;
    const { spec } = this;
    if (spec?.kind === 'contract') {
      const { amount } = spec;
      const unready = this.cards.length === 1 ? {} : { blocked: '' };
      const plus: Button = { id: 'plus', label: vi.buttons.plus(amount), tone: 'go', key: 'Enter', ...unready, press: () => this.#stick(true) };
      return amount === 0 ? [plus] : [plus, { id: 'minus', label: vi.buttons.minus(amount), tone: 'battle', key: '-', ...unready, press: () => this.#stick(false) }];
    }
    if (spec?.kind === 'mode') {
      const { modes } = vi;
      const games = spec.modes.filter(isMinigame);
      if (games.length > 0) return this.#party(games);
      const own = { label: vi.skills[skill].confirm, tone: 'skill', skill } as const;
      const puppet = 'puppet' in ask && ask.puppet !== undefined ? this.#table!.seats[ask.puppet]! : null;
      const looks: Record<Exclude<TimeMode, MinigameId>, Pick<Button, 'label' | 'tone' | 'key' | 'skill'>> = {
        snapshot: { label: modes.snapshot, tone: 'go', key: 'l' },
        rewind: { ...own, key: 'r' },
        raise: { ...own, key: 'Enter' },
        light: { ...own, key: 'Enter' },
        court: { ...own, key: 'Enter' },
        erase: { ...own, key: 'Enter' },
        accept: { label: modes.accept, tone: 'battle', key: 'Enter' },
        fold: { label: modes.fold, tone: 'quiet', key: 'Escape' },
        hit: { label: modes.hit, tone: 'hit', key: 'r' },
        skill: { label: modes.skill, tone: 'skill', key: 's', ...(puppet && { skill: onHand(puppet).skill }) },
        bust: { label: modes.bust, tone: 'battle', key: '1' },
        alive: { label: modes.alive, tone: 'go', key: '2' },
        liar: { label: modes.liar, tone: 'stand', key: '3' },
        top: { label: modes.top, tone: 'go', key: '1' },
        bottom: { label: modes.bottom, tone: 'stand', key: '2' },
      };
      const buttons: Button[] = spec.modes.filter((mode) => !isMinigame(mode)).map((mode) => ({ id: mode, press: () => this.#choose({ kind: 'mode', mode }), ...looks[mode] }));
      if (this.#fake) buttons.push({ id: 'rewind', press: () => {}, blocked: vi.disguise.blocked, ...looks.rewind });
      return buttons;
    }
    if (this.#trade) {
      const { choice, touched } = this.#trade;
      const label = spec?.kind === 'swap' ? vi.buttons.swapped(choice?.kind === 'swap' ? choice.give.length : 0) : vi.buttons.exchanged(choice !== null);
      return [
        choice ? { id: 'confirm', label, tone: 'hit', key: 'Enter', press: () => this.#confirm() } : { id: 'pass', label, tone: 'quiet', key: 'Enter', press: () => this.#send({ do: 'pass' }) },
        { id: 'undo', label: vi.buttons.undo, tone: 'quiet', key: 'Escape', ...(!touched && { blocked: '' }), press: () => this.#open(this.#mode) },
      ];
    }
    if (spec?.kind === 'tags') {
      const { amount } = spec;
      const put = (which: 'plus' | 'minus', seat: Seat): void => {
        this.#tags = { ...this.#tags, [which]: this.#tags[which] === seat ? null : seat };
        this.#changed();
      };
      const buttons = (['plus', 'minus'] as const).flatMap((which, row) => spec.seats.map((seat, i): Button => ({
        id: `${which}-${seat}`, label: vi.buttons.tag(vi.table.tag(which === 'plus' ? amount : -amount), seat === ask.seat), tone: which === 'plus' ? 'go' : 'battle', key: String(row * 2 + i + 1),
        chosen: this.#tags[which] === seat, press: () => put(which, seat),
      })));
      const count = [this.#tags.plus, this.#tags.minus].filter((s) => s !== null).length;
      return [...buttons, { id: 'confirm', label: vi.buttons.tagsDone(count), tone: count > 0 ? 'hit' : 'quiet', key: 'Enter', press: () => this.#confirm() }];
    }
    if (spec?.kind === 'seats' && spec.times !== undefined && spec.times > 1) {
      return Array.from({ length: spec.times }, (_, i): Button => ({
        id: i === 0 ? 'confirm' : `confirm-${i + 1}`, label: vi.buttons.haunt(i + 1), tone: 'go', key: i === 0 ? 'Enter' : String(i + 1),
        ...(!this.#choice && { blocked: '' }), press: () => this.#choice && this.#choose({ kind: 'seats', seats: this.seats, ...(i > 0 && { times: i + 1 }) }),
      }));
    }
    const label =
      spec?.kind === 'target' ? (this.cards.length > 0 ? vi.buttons.transform : vi.buttons.gift) : this.#mode === 'battle'
        ? this.seats.length > 0 ? vi.buttons.battleWith(this.#names(this.seats[0]!).toUpperCase()) : vi.buttons.battle
        : ask.kind === 'pick' && ask.step !== 'exchange' && ask.step !== 'swap' && ask.step !== 'tags' && ask.step !== 'stick' ? vi.buttons[ask.step] : ask.kind === 'action' && skill === 'latKeo' ? vi.buttons.rob : vi.skills[skill].confirm;
    return [
      {
        id: 'confirm', label, tone: this.#mode === 'battle' ? 'battle' : 'go', key: 'Enter',
        ...(!this.#choice && { blocked: this.#mode === 'battle' ? vi.hints.pickFoe : this.#fake ? vi.disguise.blocked : '' }), press: () => this.#confirm(),
      },
    ];
  }

  /** Which minigame. Like picking a skill: the picture chooses, and the button is for being sure. */
  #party(games: readonly MinigameId[]): Button[] {
    const chosen = this.#game;
    const done = (): void => void (this.#game && this.#choose({ kind: 'mode', mode: this.#game }));
    const pick = (game: MinigameId): void => {
      if (this.#game === game) return done();
      this.#game = game;
      this.#changed();
    };
    return [
      ...games.map((game, i): Button => ({ id: `play-${game}`, label: vi.minigames[game].name, tone: 'skill', key: String(i + 1), game, chosen: game === chosen, press: () => pick(game) })),
      { id: 'confirm', label: vi.buttons.party, tone: 'go', key: 'Enter', ...(!chosen && { blocked: vi.skills.anhEm.ask() }), press: done },
    ];
  }

  #hint(ask: Exclude<TableAsk, DraftAsk>, skill: SkillId): string {
    if (this.#mode === 'battle') return vi.hints.pickFoe;
    if (this.#mode === 'stick' && this.spec?.kind === 'contract') return vi.hints.stick(this.spec.amount);
    if (ask.kind === 'react' && ask.puppet !== undefined) return skill === 'quyNhap' ? vi.hints.possess(this.#names(ask.puppet)) : vi.hints.puppetReact(this.#names(ask.puppet), vi.skills[skill].name);
    if (skill === 'quyNhap' && ask.kind === 'react' && !ask.decoy && ask.choices.kind === 'seats') return vi.hints.talisman(this.#names(ask.choices.seats[0]!));
    if (this.#fake) return ask.kind === 'action' ? vi.disguise.save : vi.disguise.react(vi.skills[skill].name);
    if (ask.kind === 'pick') return this.#step(ask);
    const { about = null, against } = ask.kind === 'react' ? ask : {};
    if (ask.kind === 'react' && skill === 'tienTri') return vi.hints.foresee;
    if (ask.kind === 'react' && skill === 'chiemHuu') return vi.hints.court(this.#names(this.#table!.seats[ask.seat]!.crush!.seat));
    const { spec: wanted } = this;
    if (wanted?.kind === 'target' && wanted.cards.length > 0) return vi.hints.transform;
    if (skill === 'gatGio' && wanted?.kind === 'card' && wanted.cards.some((id) => !this.#table!.seats[ask.seat]!.hand.some((c) => c.id === id))) return vi.hints.stash;
    if (against) return vi.hints.against(this.#names(against.seat), vi.skills[against.skill].name);
    if (!about) {
      const { spec } = this;
      const several = spec?.kind === 'seats' && spec.atLeast !== undefined && spec.count > 1;
      return vi.skills[skill].ask(null) + (several ? ` ${vi.hints.upTo(spec.count)}` : '');
    }
    const face = this.#find(about.cardId)?.face;
    return vi.skills[skill].ask({
      who: this.#names(about.seat),
      card: face ? RANK_TEXT[face.rank] : null,
      mine: about.seat === ask.seat,
    });
  }

  #step({ step, by, seat, choices, skill, target, puppet }: PickAsk): string {
    const who = this.#names(by);
    if (puppet !== undefined) {
      const whom = this.#names(puppet);
      if (step === 'exchange') return vi.hints.exchangeBlind(whom);
      if (step === 'swap') return vi.hints.swapBlind(whom, this.#names(target!));
      if (step === 'puppet') return vi.hints.puppet(whom, vi.skills[skill].name);
      if (choices.kind === 'contract') return vi.hints.stickFor(whom, choices.amount);
      if (choices.kind === 'card') return vi.hints.puppetCard(whom);
    }
    switch (step) {
      case 'puppet':
      case 'stick': // only ever asked for somebody else
        return '';
      case 'swap':
        return vi.hints.swap(this.#names(target!));
      case 'duel':
      case 'stake':
        return vi.hints[step](who);
      case 'guess':
        return vi.hints.guess(this.#names(target!));
      case 'crush':
      case 'claim':
      case 'give':
      case 'toss':
      case 'place':
      case 'rage':
      case 'erase':
        return vi.hints[step];
      case 'exchange':
        return vi.hints.exchange(choices.kind === 'exchange' ? choices.count : 0);
      case 'tags':
        return vi.hints.tags(this.#names(target!));
      case 'reveal':
        return vi.hints.reveal(who);
      case 'borrow':
        return vi.hints.borrow(who);
      case 'pool':
        return vi.hints.pool(by === seat ? null : who, choices.kind === 'card' && this.#table!.seats[seat]!.hand.some((c) => c.pooled && !c.zero && !choices.cards.includes(c.id)));
      case 'lend':
      case 'take':
      case 'drop':
        return vi.hints[step];
    }
  }

  #find(id: number) {
    return this.#table?.seats.flatMap((s) => s.hand).find((c) => c.id === id);
  }
}
