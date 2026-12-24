/**
 * Turns the question the server asked into things to press and things to pick.
 * Picking on the table always takes two steps, choose then confirm, so a slip
 * of the thumb never costs a card.
 */
import type { Answer, Ask, Choice, ChoiceSpec, Mode as TimeMode, Seat, SkillId, Table } from '../../engine/index.ts';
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
  /** Why it cannot be pressed. Shown as a tooltip. */
  blocked?: string;
  press(): void;
}

export interface Panel {
  hint: string;
  buttons: Button[];
  /** Offer the "stop asking me" switch. */
  canMute: boolean;
}

type Mode = 'open' | 'skill' | 'battle';

export class Controls {
  #ask: Ask | null = null;
  #table: Table | null = null;
  #names: (seat: Seat) => string = () => '';
  #mode: Mode = 'open';
  cards: number[] = [];
  seats: Seat[] = [];
  readonly #changed: () => void;
  readonly #answer: (ask: Ask, answer: Answer) => void;

  constructor(changed: () => void, answer: (ask: Ask, answer: Answer) => void) {
    this.#changed = changed;
    this.#answer = answer;
  }

  /** A new question, or none. Keeps a half-made choice if the question is the same one. */
  ask(ask: Ask | null, table: Table | null, names: (seat: Seat) => string): void {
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
    const spec = this.spec;
    if (spec?.kind === 'card' && spec.cards.length === 1) this.cards = [...spec.cards];
    if (spec?.kind === 'seats' && spec.seats.length === spec.count) this.seats = [...spec.seats];
  }

  /** What is being chosen on the table right now, if anything. */
  get spec(): ChoiceSpec | null {
    const ask = this.#ask;
    if (!ask || ask.kind === 'look') return null;
    if (ask.kind !== 'action') return ask.choices;
    if (this.#mode === 'battle') return { kind: 'seats', seats: ask.battle, count: 1 };
    return this.#mode === 'skill' && 'choices' in ask.skill ? ask.skill.choices : null;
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
      if (this.seats.length === spec.count) this.#confirm();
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
        return this.seats.length === spec.count ? { kind: 'seats', seats: this.seats } : null;
      case 'mode':
        return null; // every mode has a button of its own
    }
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

  #send(answer: Answer): void {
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
    if (ask.kind === 'look') {
      const done: Button = { id: 'pass', label: vi.buttons.skip, tone: 'go', key: 'Enter', press: () => this.#send({ do: 'pass' }) };
      return { hint: vi.hints.look, buttons: [done], canMute: false };
    }
    if (ask.kind === 'action' && this.#mode === 'open') return this.#turn(ask);

    const skill = ask.kind === 'action' ? this.#table!.seats[ask.seat]!.skill : ask.skill;
    const buttons = this.#picking(skill);
    if (ask.kind === 'action') buttons.push({ id: 'cancel', label: vi.buttons.cancel, tone: 'quiet', key: 'Escape', press: () => this.#open('open') });
    if (ask.kind === 'react') buttons.push({ id: 'pass', label: vi.buttons.skip, tone: 'quiet', key: 'Escape', press: () => this.#send({ do: 'pass' }) });
    return { hint: this.#hint(ask, skill), buttons, canMute: ask.kind === 'react' };
  }

  #turn(ask: Extract<Ask, { kind: 'action' }>): Panel {
    const seat = this.#table!.seats[ask.seat]!;
    const blocked = 'blocked' in ask.skill ? vi.blocked[ask.skill.blocked] : undefined;
    const buttons: Button[] = [
      {
        id: 'skill', label: vi.skills[seat.skill].name.toUpperCase(), tone: 'skill', key: 's', skill: seat.skill, uses: seat.uses,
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
      const looks: Record<TimeMode, Pick<Button, 'label' | 'tone' | 'key' | 'skill'>> = {
        snapshot: { label: vi.buttons.snapshot, tone: 'go', key: 'l' },
        rewind: { label: vi.skills[skill].confirm, tone: 'skill', key: 'r', skill },
      };
      return spec.modes.map((mode) => ({ id: mode, press: () => this.#choose({ kind: 'mode', mode }), ...looks[mode] }));
    }
    const label =
      this.#mode === 'battle'
        ? this.seats.length > 0 ? vi.buttons.battleWith(this.#names(this.seats[0]!).toUpperCase()) : vi.buttons.battle
        : ask.kind === 'pick' ? vi.buttons[ask.step] : vi.skills[skill].confirm;
    return [
      {
        id: 'confirm', label, tone: this.#mode === 'battle' ? 'battle' : 'go', key: 'Enter',
        ...(!this.#choice && { blocked: this.#mode === 'battle' ? vi.hints.pickFoe : '' }), press: () => this.#confirm(),
      },
    ];
  }

  #hint(ask: Ask, skill: SkillId): string {
    if (this.#mode === 'battle') return vi.hints.pickFoe;
    if (ask.kind === 'pick' && ask.step === 'reveal') return vi.hints.reveal(this.#names(ask.by));
    if (ask.kind === 'pick' && ask.step === 'boost') return vi.hints.boost(this.#gap(ask.choices));
    const about = ask.kind === 'react' ? ask.about : null;
    if (!about) return vi.skills[skill].ask(null);
    const face = this.#find(about.cardId)?.face;
    return vi.skills[skill].ask({
      who: this.#names(about.seat),
      card: face ? RANK_TEXT[face.rank] : null,
      mine: about.seat === ask.seat,
    });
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
