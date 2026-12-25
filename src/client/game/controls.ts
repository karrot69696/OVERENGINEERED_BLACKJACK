/**
 * Turns the question the server asked into things to press and things to pick.
 * Picking on the table always takes two steps, choose then confirm, so a slip
 * of the thumb never costs a card.
 */
import {
  enough, onHand, type Choice, type ChoiceSpec, type DraftAsk, type Mode as TimeMode, type PickAsk, type Seat, type SkillId, type Table, type TableAnswer, type TableAsk,
} from '../../engine/index.ts';
import { vi } from '../i18n/vi.ts';
import { RANK_TEXT } from './art/cards.ts';

export type Tone = 'skill' | 'hit' | 'stand' | 'battle' | 'go' | 'quiet';

export interface Button {
  id: string;
  label: string;
  tone: Tone;
  key: string;
  skill?: SkillId;
  uses?: number;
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
  /** Everyone is picking a skill, which has a screen of its own. */
  draft?: true;
}

type Mode = 'open' | 'skill' | 'battle';

export class Controls {
  #ask: TableAsk | null = null;
  #table: Table | null = null;
  #names: (seat: Seat) => string = () => '';
  #mode: Mode = 'open';
  cards: number[] = [];
  seats: Seat[] = [];
  #skill: SkillId | null = null;
  /** Tiên Tri: the cards in the order they would come, and those that go under the deck. */
  #order: number[] = [];
  #low = new Set<number>();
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
    this.#low.clear();
    this.#order = spec?.kind === 'sort' ? [...Array(spec.count).keys()] : [];
    if (spec?.kind === 'card' && spec.cards.length === 1) this.cards = [...spec.cards];
    if (spec?.kind === 'seats' && spec.seats.length === (spec.atLeast ?? spec.count)) this.seats = [...spec.seats];
  }

  /** What is being chosen on the table right now, if anything. */
  get spec(): ChoiceSpec | null {
    const ask = this.#ask;
    if (!ask || ask.kind === 'look' || ask.kind === 'draft') return null;
    if (ask.kind !== 'action') return ask.choices;
    if (this.#mode === 'battle') return { kind: 'seats', seats: ask.battle, count: 1 };
    return this.#mode === 'skill' && 'choices' in ask.skill ? ask.skill.choices : null;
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
    if (spec?.kind !== 'card' || !spec.cards.includes(id)) return;
    if (this.cards.includes(id)) return this.#confirm();
    this.cards = [id];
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
      case 'mode':
        return null; // every mode has a button of its own
      case 'sort':
        return { kind: 'sort', ...this.sorting! };
    }
  }

  get sorting(): { top: number[]; bottom: number[] } | null {
    if (this.spec?.kind !== 'sort') return null;
    return { top: this.#order.filter((i) => !this.#low.has(i)), bottom: this.#order.filter((i) => this.#low.has(i)) };
  }

  /** From the top to the bottom, or back. */
  place(index: number): void {
    if (this.spec?.kind !== 'sort') return;
    if (!this.#low.delete(index)) this.#low.add(index);
    this.#changed();
  }

  #confirm(): void {
    const choice = this.#choice;
    if (choice) this.#choose(choice);
  }

  #choose(choice: Choice): void {
    const ask = this.#ask;
    if (!ask) return;
    if (ask.kind !== 'action') this.#send({ do: 'pick', choice });
    else if (this.#mode === 'battle' && choice.kind === 'seats') this.#send({ do: 'battle', seat: choice.seats[0]! });
    else this.#send({ do: 'skill', choice });
  }

  #send(answer: TableAnswer): void {
    const ask = this.#ask!;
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
    if (ask.kind === 'react' || (ask.kind === 'pick' && ask.optional)) buttons.push({ id: 'pass', label: vi.buttons.skip, tone: 'quiet', key: 'Escape', press: () => this.#send({ do: 'pass' }) });
    return { hint: this.#hint(ask, skill), buttons, canMute: ask.kind === 'react' && ask.puppet === undefined };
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
    return { hint: vi.hints.draft, buttons, canMute: false, draft: true };
  }

  #turn(ask: Extract<TableAsk, { kind: 'action' }>): Panel {
    const { skill, uses } = onHand(this.#table!.seats[ask.seat]!);
    const blocked = 'blocked' in ask.skill ? vi.blocked[ask.skill.blocked] : undefined;
    const buttons: Button[] = [
      {
        id: 'skill', label: vi.skills[skill].name.toUpperCase(), tone: 'skill', key: 's', skill, uses,
        ...(blocked && { blocked }), press: () => this.#open('skill'),
      },
      { id: 'hit', label: vi.buttons.hit, tone: 'hit', key: 'r', ...(!ask.hit && { blocked: vi.blocked.noTarget }), press: () => this.#send({ do: 'hit' }) },
    ];
    if (ask.stand) buttons.push({ id: 'stand', label: vi.buttons.stand, tone: 'stand', key: 'd', press: () => this.#send({ do: 'stand' }) });
    if (ask.battle.length > 0) buttons.push({ id: 'battle', label: vi.buttons.battle, tone: 'battle', key: 'd', press: () => this.#open('battle') });
    return { hint: ask.stand ? vi.hints.yourTurn : vi.hints.hostTurn, buttons, canMute: false };
  }

  #picking(skill: SkillId): Button[] {
    const ask = this.#ask!;
    const { spec } = this;
    if (spec?.kind === 'mode') {
      const { modes } = vi;
      const own = { label: vi.skills[skill].confirm, tone: 'skill', skill } as const;
      const puppet = 'puppet' in ask && ask.puppet !== undefined ? this.#table!.seats[ask.puppet]! : null;
      const looks: Record<TimeMode, Pick<Button, 'label' | 'tone' | 'key' | 'skill'>> = {
        snapshot: { label: modes.snapshot, tone: 'go', key: 'l' },
        rewind: { ...own, key: 'r' },
        raise: { ...own, key: 'Enter' },
        light: { ...own, key: 'Enter' },
        accept: { label: modes.accept, tone: 'battle', key: 'Enter' },
        fold: { label: modes.fold, tone: 'quiet', key: 'Escape' },
        hit: { label: modes.hit, tone: 'hit', key: 'r' },
        skill: { label: modes.skill, tone: 'skill', key: 's', ...(puppet && { skill: onHand(puppet).skill }) },
        battle: { label: modes.battle, tone: 'battle', key: 'd' },
        bust: { label: modes.bust, tone: 'battle', key: '1' },
        alive: { label: modes.alive, tone: 'go', key: '2' },
        liar: { label: modes.liar, tone: 'stand', key: '3' },
      };
      const buttons: Button[] = spec.modes.map((mode) => ({ id: mode, press: () => this.#choose({ kind: 'mode', mode }), ...looks[mode] }));
      if (this.#fake) buttons.push({ id: 'rewind', press: () => {}, blocked: vi.disguise.blocked, ...looks.rewind });
      return buttons;
    }
    if (spec?.kind === 'sort') {
      const { top, bottom } = this.sorting!;
      const all = this.#order.toSorted((a, b) => a - b);
      const faces = (ask.kind === 'pick' && ask.faces) || [];
      const buttons = all.map((i): Button => ({ id: `place-${i}`, label: vi.buttons.place(faces[i] ? RANK_TEXT[faces[i].rank] : String(i + 1), this.#low.has(i)), tone: this.#low.has(i) ? 'battle' : 'go', key: String(i + 1), press: () => this.place(i) }));
      if (top.length > 1 || bottom.length > 1) buttons.push({ id: 'turn', label: vi.buttons.turnAround, tone: 'quiet', key: 't', press: () => (this.#order.reverse(), this.#changed()) });
      buttons.push({ id: 'confirm', label: vi.buttons.sort(bottom.length), tone: 'hit', key: 'Enter', press: () => this.#confirm() });
      return buttons;
    }
    const label =
      this.#mode === 'battle'
        ? this.seats.length > 0 ? vi.buttons.battleWith(this.#names(this.seats[0]!).toUpperCase()) : vi.buttons.battle
        : ask.kind === 'pick' && ask.step !== 'sort' ? vi.buttons[ask.step] : vi.skills[skill].confirm;
    return [
      {
        id: 'confirm', label, tone: this.#mode === 'battle' ? 'battle' : 'go', key: 'Enter',
        ...(!this.#choice && { blocked: this.#mode === 'battle' ? vi.hints.pickFoe : this.#fake ? vi.disguise.blocked : '' }), press: () => this.#confirm(),
      },
    ];
  }

  #hint(ask: Exclude<TableAsk, DraftAsk>, skill: SkillId): string {
    if (this.#mode === 'battle') return vi.hints.pickFoe;
    if (ask.kind === 'react' && ask.puppet !== undefined) return vi.hints.possess(this.#names(ask.puppet));
    if (skill === 'quyNhap' && ask.kind === 'react' && !ask.decoy && ask.choices.kind === 'seats') return vi.hints.talisman(this.#names(ask.choices.seats[0]!));
    if (skill === 'quyNhap' && this.#table!.seats[ask.seat]!.skill === skill && this.#fake) return vi.hints.noTalisman;
    if (this.#fake) return ask.kind === 'action' ? vi.disguise.save : vi.disguise.react(vi.skills[skill].name);
    if (ask.kind === 'pick') return this.#step(ask);
    const { about = null, against } = ask.kind === 'react' ? ask : {};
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
      if (step === 'sort') return vi.hints.sortBlind(whom);
      if (step === 'puppet') return skill === 'quyNhap' ? vi.hints.puppetFoe(whom) : vi.hints.puppet(whom, vi.skills[skill].name);
      if (choices.kind === 'card') return vi.hints.puppetCard(whom);
    }
    switch (step) {
      case 'puppet':
        return '';
      case 'trade':
        return vi.hints.trade(by === seat ? null : who);
      case 'duel':
      case 'stake':
        return vi.hints[step](who);
      case 'guess':
        return vi.hints.guess(this.#names(target!));
      case 'crush':
      case 'claim':
      case 'give':
      case 'toss':
      case 'expose':
      case 'sort':
        return vi.hints[step];
      case 'reveal':
        return vi.hints.reveal(who);
      case 'boost':
        return vi.hints.boost(this.#gap(choices));
      case 'borrow':
        return vi.hints.borrow(who);
      case 'pool':
        return vi.hints.pool(by === seat ? null : who);
      case 'lend':
      case 'take':
      case 'drop':
        return vi.hints[step];
    }
  }

  #find(id: number) {
    return this.#table?.seats.flatMap((s) => s.hand).find((c) => c.id === id);
  }

  /** The two revealed cards differ by this much, boosts included. */
  #gap(choices: ChoiceSpec): number {
    if (choices.kind !== 'card') return 0;
    const [a, b] = choices.cards.map((id) => this.#find(id)).map((c) => (c?.face?.rank ?? 0) + (c?.bonus ?? 0));
    return Math.abs((a ?? 0) - (b ?? 0));
  }
}
