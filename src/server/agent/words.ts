/**
 * What an AI reads: the table, what has happened, and its question with every answer numbered.
 *
 * The frame is English, because every model understands it. The game's own words are the ones people see, from the same texts, so an AI talks about
 * "Nợ Máu" and "quắc" like everybody else at the table.
 */
import { battleValue, bonusHand, BUST_OVER, DEFAULT_RULES, flawOf, leastOf, onHand, RANK_TEXT, SKILL_IDS, SKILLS, type BonusHand, type Choice, type Face, type MinigameId, type Mode, type Seat, type SkillId, type Table, type TableCard, type TableEvent, type TableSeat, type Unpaid } from '../../engine/index.ts';
import { Controls } from '../../client/game/controls.ts';
import { describe, noteOn } from '../../client/game/log.ts';
import { RULES } from '../../client/i18n/rules.ts';
import { vi, type SkillText } from '../../client/i18n/vi.ts';
import { NETWORK_GRACE } from '../../protocol/pacing.ts';
import { AGENT_LINES, type Briefing, type News, type Snag } from '../room-core.ts';
import { aimOf, isGame, type Aim, type Move, type Topic } from './moves.ts';
import { reminderOf } from './persona.ts';

type Question = NonNullable<Briefing['ask']>;
type Names = (seat: Seat) => string;

const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' } as const;
const faceText = (face: Face | null): string => (face ? RANK_TEXT[face.rank] + SUIT[face.suit] : '?');

/** With what skills have done to it, and whether the others know it. */
function cardText({ face, bonus, zero, fake, fate, deals, faceUp, pooled }: TableCard, mine: boolean): string {
  const marks = [bonus !== 0 && vi.table.tag(bonus), zero && 'erased: counts 0, and stays as it is', fake && 'fake ace', fate && 'Duyên', deals && (deals.length > 1 ? `${deals.length} contracts` : 'contract'), pooled && mine && 'cannot go into the next Lừa Đảo', mine && faceUp && 'face-up'].filter(Boolean);
  return faceText(face) + (marks.length > 0 ? `(${marks.join(', ')})` : '');
}

export const skillText = (id: SkillId): string => {
  const { name, use, passive }: SkillText = vi.skills[id];
  // People find this out from a joke in small print.
  const harmless = SKILL_IDS.filter((other) => SKILLS[other].immune?.includes(id)).map((other) => ` It does nothing to whoever has ${vi.skills[other].name}.`);
  return `${name} (${DEFAULT_RULES.uses[id]} uses a round): ${use.replaceAll('\n', ' ')}${passive ? ` Nội tại: ${passive}` : ''}${harmless.join('')}`;
};

/** Those two may well be on the table together long after their texts were read. */
const harmlessIn = (skills: readonly SkillId[]): string[] =>
  skills.flatMap((id, i) => skills.slice(i + 1).flatMap((other) => (SKILLS[other].immune?.includes(id) ? [`  ${vi.skills[id].name} and ${vi.skills[other].name} are both here: neither can do anything to whoever has the other one.`] : [])));

/** Every text is read once in a match. After that the name is enough. */
const skillOnce = (id: SkillId, fresh: readonly Topic[]): string => (fresh.includes(id) ? skillText(id) : vi.skills[id].name);
const AGAIN = '(`rules` explains a skill again.)';

/** Somebody may only have a rough idea of what a skill is called. */
export function findSkill(wanted: string): SkillId | undefined {
  const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replace(/[^a-z]/g, '');
  return SKILL_IDS.find((id) => [id, vi.skills[id].name].some((name) => plain(name) === plain(wanted)));
}

export const rulesText = (): string => RULES.map(({ title, lines }) => `## ${title}\n${lines.map((l) => `- ${l}`).join('\n')}`).join('\n\n');

// ----------------------------------------------------------------- the table

function totalOf(table: Table, seat: Seat, hand: readonly TableCard[]): string {
  const known = hand.flatMap((c) => (c.face ? [{ ...c, face: c.face }] : []));
  if (known.length < hand.length) return 'hidden from you';
  const { halved } = table.seats[seat]!;
  const { total, value } = battleValue(known, halved);
  const least = leastOf(table, seat);
  const flaw = flawOf(known, value, least);
  return `${total}${halved ? `, of which half counts: ${value}` : ''}${flaw ? (flaw === 'bust' ? ` (over ${BUST_OVER}, quắc)` : ` (below ${least}, non)`) : ''}`;
}

/** Half of five cards looks like a Ngũ linh, and is none. */
function wholeText({ hand, halved }: TableSeat): string {
  const known = hand.flatMap((c) => (c.face && !c.fake ? [{ ...c, face: c.face }] : []));
  if (!halved || known.length !== 5 || known.length < hand.length) return '';
  const { total } = battleValue(known, false);
  return total > BUST_OVER ? `. No Ngũ linh: that goes by the whole ${total}, not by half of it` : '';
}

const HAND: Record<BonusHand, string> = { twoAces: 'Xì bành', blackjack: 'Xì dách', fiveCards: 'Ngũ linh' };

/** Nobody has to find out from a score that did not move. */
const unpaidText = ({ hand, why }: Unpaid, owner: string): string => {
  if (why === 'star') return `. This is no ${HAND[hand]} and pays nothing: fake aces are left out when a hand is judged for that`;
  if (why === 'again') return `. This ${HAND[hand]} has been paid: the same cards pay only once in a round`;
  return `. This ${HAND[hand]} pays nothing: a skill had a part in it, and ${owner} had ${DEFAULT_RULES.helpedBonuses} bonus that way already, which is all there is in a round${hand === 'twoAces' ? '. It is vô địch all the same' : ''}`;
};

function seatText(table: Table, seat: Seat, you: Seat | null, names: readonly string[], kind: string, unpaid: Unpaid | null): string {
  const s = table.seats[seat]!;
  const { status, battled, disguise, talisman, snapshot, crush } = s;
  const mine = seat === you;
  const name = names[seat] ?? '';
  const facts = [
    `match score ${s.points}`, // "6 points" was taken for a hand of 6
    seat === table.host && 'HOST (nhà cái)',
    table.turn === seat && status !== 'stood' && 'has the turn', // until the next turn starts, it is still theirs
    status === 'stood' && 'stood',
    battled && 'already battled',
    s.invincible && 'VÔ ĐỊCH (invincible)',
    talisman !== null && `has ${talisman.count === 1 ? 'a talisman' : `${talisman.count} talismans`} (Quỷ Nhập) on`,
    crush && `has a crush on ${crush.seat === you ? 'you' : names[crush.seat]} (Chiếm Hữu)${crush.shown ? '' : ', which nobody else knows'}`,
    s.contracts.length > 0 && `holds ${s.contracts.length > 1 ? 'contracts' : 'a contract'} (Giao Kèo) for ${s.contracts.join(' and ')}, not on a card yet`,
    snapshot && (snapshot.ranks ? `saved hand: ${snapshot.ranks.map((r) => RANK_TEXT[r]).join(' ')}` : 'has saved a hand'),
  ].filter(Boolean);
  const skill = table.round === 0 || table.phase === 'draft' ? '' : `; skill ${vi.skills[s.skill].name}, ${s.uses} uses left${disguise ? ` (the others believe it is ${vi.skills[disguise.skill].name})` : ''}`;
  const note = noteOn(s);
  const hand = s.hand.length === 0 ? 'no cards yet' : `cards: ${s.hand.map((c) => cardText(c, mine)).join(' ')} = ${s.invincible ? 'Xì bành, which beats any total' : totalOf(table, seat, s.hand) + wholeText(s)}${unpaid ? unpaidText(unpaid, mine ? 'you have' : `${name} has`) : ''}${note ? `. ${note}` : ''}`;
  return `[${seat}] ${mine ? `YOU, ${name}` : `${name} (${kind})`}: ${facts.join(', ')}${skill}; ${hand}`;
}

export function tableText({ table, room, you, names, ahead, unpaid }: Briefing): string {
  if (!table) return '';
  const kinds = { human: 'person', ai: 'AI', bot: 'bot', empty: 'bot' } as const;
  const lines = table.seats.flatMap((_, seat) => [
    seatText(table, seat, you.seat, names, kinds[room.seats[seat]?.kind ?? 'bot'], unpaid[seat] ?? null),
    ...(seat === you.seat && ahead.length > 0 ? [`    You know these cards on top of the deck, the next one first: ${ahead.map(faceText).join(' ')}`] : []),
  ]);
  const middle = [
    table.pool && `In the middle: ${table.pool.cards.map((c) => cardText(c, false)).join(' ')}`,
    table.severed && `Cut off by Án Tử: ${table.severed.cards.map((c) => cardText(c, false)).join(' ')}`,
    table.scythe !== null && `Án Tử of ${names[table.scythe]} strikes before the host's first battle.`,
  ].filter(Boolean);
  return [`TABLE, round ${table.round}, a match score of ${room.winPoints} wins once everybody has been the host equally often, ${table.deckCount} cards in the deck. "?" is a card you cannot see.`, ...lines, ...middle].join('\n');
}

// ------------------------------------------------------------------- answers

const GLOSS: Partial<Record<Mode, string>> = {
  erase: 'look at every card on the table, and then choose the one to erase',
  court: 'look at the hand of your crush, and swap cards with it if you like', top: 'on top of the deck', bottom: 'to the bottom of the deck',
  snapshot: 'save your hand for later', rewind: 'go back to the saved hand, in new cards that lie face-down, also when yours are open now', accept: 'accept', fold: `back out, which costs ${DEFAULT_RULES.foldPoints} point`,
  hit: 'they have to draw a card first', skill: 'they have to use their skill first, the way you say', bust: 'accuse them of being over 21', alive: 'say they are not over 21', liar: 'say they secretly have Quyết Đấu',
};

/** People choose from four pictures. */
const GAMES: Record<MinigameId, string> = {
  chayNo: 'a race, everyone on their own: jump over the obstacles, whoever gets furthest wins',
  lachLuat: 'a race, everyone on their own: fly through the gaps, whoever gets furthest wins',
  sotDat: 'all on one board: every plot you cross is yours, also if it was somebody else\'s, and the most plots win',
  cuopNgoi: 'all on one board: wearing the crown earns gold, touching its wearer steals it, and the most gold wins',
};

const whom = (seat: Seat, you: Seat, names: Names): string => (seat === you ? 'yourself' : names(seat));

function choiceText(choice: Choice, table: Table, you: Seat, names: Names, fresh: readonly Topic[]): string {
  switch (choice.kind) {
    case 'card': {
      const owner = table.seats.findIndex((s) => s.hand.some((c) => c.id === choice.card));
      const card = owner >= 0 ? table.seats[owner]!.hand.find((c) => c.id === choice.card) : [...(table.pool?.cards ?? []), ...(table.severed?.cards ?? [])].find((c) => c.id === choice.card);
      const place = owner < 0 ? ' from the middle' : ` ${owner === you ? 'of yours' : `of ${names(owner)}`}, card ${table.seats[owner]!.hand.findIndex((c) => c.id === choice.card) + 1}`;
      return (card ? cardText(card, false) : '?') + place;
    }
    case 'seats':
      return choice.seats.map((seat) => whom(seat, you, names)).join(' and ') + (choice.times ? `, ${choice.times} talismans for ${choice.times} uses` : '');
    case 'mode': {
      const { mode } = choice;
      if (isGame(mode)) return vi.minigames[mode].name + (fresh.includes(mode) ? `, ${GAMES[mode]}` : '');
      return GLOSS[mode] ?? 'use it';
    }
    case 'tags': {
      const { pressure } = DEFAULT_RULES;
      const parts = [choice.plus !== null && `+${pressure} on ${whom(choice.plus, you, names)}`, choice.minus !== null && `-${pressure} on ${whom(choice.minus, you, names)}`].filter(Boolean);
      return parts.join(' and ') || 'no tags at all';
    }
    case 'contract': // says what it is worth as well, see `signText`
    case 'exchange':
    case 'swap':
      return '';
  }
}

/** A contract of Giao Kèo on a card, and what that would make of the hand. */
function signText(points: number, { card: cardId, plus }: { card: number; plus: boolean }, table: Table, you: Seat, names: Names): string {
  const amount = plus ? points : -points;
  const card = table.seats.flatMap((s) => s.hand).find((c) => c.id === cardId)!;
  return `${amount > 0 ? '+' : ''}${amount} on ${choiceText({ kind: 'card', card: cardId }, table, you, names, [])}${afterText(table, cardId, { bonus: card.bonus + amount }, you, names)}`;
}

/** The dearer way to use a skill, and what is different about it. With Quỷ Nhập it is somebody else who pays. */
function dearText(choice: Choice, seat: Seat, table: Table, driven = false): string {
  if (choice.kind !== 'card') return '';
  const { skill, hand } = table.seats[seat]!;
  const { stash, transformation } = DEFAULT_RULES;
  const uses = (n: number): string => (driven ? `for ${n} of their uses` : `for ${n} uses`);
  if (skill === 'bienHinh') return `: it turns into an ace, ${uses(transformation)}`;
  if (skill !== 'gatGio') return '';
  return hand.some((c) => c.id === choice.card) ? (driven ? `: onto the deck, ${uses(1)}` : '') : `: into the deck, ${uses(stash)}`;
}

/** Skills that get rid of one card for every use, and nothing else. */
const DISCARDS: readonly SkillId[] = ['traHang', 'gatGio'];

/** Whether this is about a card of your own that goes away, so that what is left is known. */
function dropsCard(ask: Question, table: Table): boolean {
  switch (ask.kind) {
    case 'draft':
      return false;
    case 'action':
      return DISCARDS.includes(onHand(table.seats[ask.seat]!).skill);
    case 'react':
      return ask.skill === 'batBai' && ask.puppet === undefined;
    case 'pick':
      return ['drop', 'toss', 'rage'].includes(ask.step) && ask.puppet === undefined;
  }
}

/** The adding up is done for them. Which card is best is still theirs to find out. */
function leftText(choice: Choice, ask: Question, table: Table): string {
  if (choice.kind !== 'card' || !dropsCard(ask, table)) return '';
  const { hand } = table.seats[ask.seat]!;
  const rest = hand.filter((c) => c.id !== choice.card);
  if (rest.length === hand.length) return ''; // somebody else's
  if (rest.length === 0) return ', leaves no cards';
  const known = rest.flatMap((c) => (c.face ? [{ ...c, face: c.face }] : []));
  return `, leaves ${known.length === rest.length && bonusHand(known) === 'twoAces' ? 'a Xì bành' : totalOf(table, ask.seat, rest)}`;
}

/** What a hand adds up to once one of its cards has changed, if all of it can be seen. */
function afterText(table: Table, cardId: number, change: Partial<TableCard>, you: Seat, names: Names): string {
  const owner = table.seats.findIndex((s) => s.hand.some((c) => c.id === cardId));
  const hand = table.seats[owner]!.hand.map((c) => (c.id === cardId ? { ...c, ...change } : c));
  return hand.some((c) => !c.face) ? '' : `, leaves ${owner === you ? 'you' : names(owner)} with ${totalOf(table, owner, hand)}`;
}

/** Drawing is free and getting rid of cards is not, which is easy to overlook until there are too many. */
function limitText(ask: Question, table: Table): string {
  if (ask.kind !== 'action' || !ask.hit || !('choices' in ask.skill) || !dropsCard(ask, table)) return '';
  const { hand, uses } = table.seats[ask.seat]!;
  const least = hand.length - uses;
  if (least < 1) return ''; // even after another card, a single one could be left, and that is never too much
  return `(You can still get rid of ${uses} of your ${hand.length} cards, so you keep at least ${least}, or at least ${least + 1} if you draw again.)`;
}

function movesText({ ask, moves, fresh, talk }: Briefing, table: Table, names: Names): string[] {
  const loud = (i: number): string => (talk !== true && talk !== false && talk.includes(i) ? ` ${TALKS}` : '');
  const aims = moves.flatMap((move) => (move.do === 'aim' ? [move.what] : []));
  /** What a list of cards is for. */
  const deed = (aim: Aim): string => {
    if (aim === 'skill') return `use ${vi.skills[onHand(table.seats[ask!.seat]!).skill].name}`;
    const { contracts } = table.seats[ask!.seat]!;
    return `put your contract for ${contracts[aim]}${contracts.length > 1 ? `, the ${aim === 0 ? 'first' : 'second'} one,` : ''}`;
  };
  return moves.flatMap((move, i) => {
    if (move.do === 'aim') {
      const open = moves.some((other) => aimOf(other) === move.what);
      return [`${i + 1}. ${deed(move.what)} on a card: ${open ? 'the cards are listed below' : 'then you get the list of cards to choose from'}${loud(i)}`];
    }
    const aim = aimOf(move);
    if (aim === null || !aims.includes(aim)) return [`${i + 1}. ${moveText(move, ask!, table, names, fresh)}${loud(i)}`];
    const first = moves.findIndex((other) => aimOf(other) === aim) === i;
    const text = move.do === 'skill' ? choiceText(move.choice, table, ask!.seat, names, fresh) + dearText(move.choice, ask!.seat, table) + leftText(move.choice, ask!, table) : moveText(move, ask!, table, names, fresh);
    return [...(first ? [`Or ${deed(aim)} on one of these:`] : []), `${i + 1}. ${text}${loud(i)}`];
  });
}

function moveText(answer: Exclude<Move, { do: 'aim' }>, ask: Question, table: Table, names: Names, fresh: readonly Topic[]): string {
  switch (answer.do) {
    case 'draft':
      return skillOnce(answer.skill, fresh);
    case 'hit':
      return 'RÚT: draw a card';
    case 'stand':
      return 'DẰN: stand, which ends your turn';
    case 'battle':
      return `XÉT BÀI: battle ${names(answer.seat)}`;
    case 'pass':
      return ask.kind === 'react' ? 'BỎ QUA: do nothing' : ask.kind === 'pick' && ask.step === 'stick' ? 'none: then the contract is gone' : 'none';
    case 'mute':
      return 'BỎ QUA for the whole turn: do nothing now, and you are not asked again until the next turn starts';
    case 'skill':
      return `use ${vi.skills[onHand(table.seats[ask.seat]!).skill].name}: ${choiceText(answer.choice, table, ask.seat, names, fresh)}${dearText(answer.choice, ask.seat, table)}${leftText(answer.choice, ask, table)}`;
    case 'stick':
      return signText(table.seats[ask.seat]!.contracts[answer.contract]!, answer, table, ask.seat, names);
    case 'pick':
      if (answer.choice.kind === 'contract' && ask.kind === 'pick' && ask.choices.kind === 'contract') return signText(ask.choices.amount, answer.choice, table, ask.seat, names);
      return (
        choiceText(answer.choice, table, ask.seat, names, fresh) +
        (ask.kind === 'pick' && ask.step === 'erase' && answer.choice.kind === 'card' ? afterText(table, answer.choice.card, { zero: true }, ask.seat, names) : '') +
        (ask.kind === 'pick' && ask.step === 'puppet' ? dearText(answer.choice, ask.puppet!, table, true) : '') +
        leftText(answer.choice, ask, table)
      );
  }
}

/** Whoever has a Xì bành is on no list of targets, and that could look like a mistake. A host can still battle them. */
function missingText(ask: Question, table: Table, names: Names): string {
  const choices = ask.kind === 'action' ? ('choices' in ask.skill ? ask.skill.choices : null) : ask.kind === 'draft' ? null : ask.choices;
  const actor = ('puppet' in ask ? ask.puppet : undefined) ?? ask.seat;
  const others = table.seats.flatMap(({ hand }, seat) => (seat === actor ? [] : hand.map((c) => c.id)));
  const skill = ask.kind === 'action' ? onHand(table.seats[ask.seat]!).skill : 'skill' in ask ? ask.skill : null;
  const active = ask.kind === 'action' || (ask.kind === 'pick' && ask.step === 'puppet');
  const far = active && skill === 'gatGio' && table.seats[actor]!.uses >= DEFAULT_RULES.stash; // it may have nothing but its own cards left
  const settled = ask.kind === 'react' && skill === 'quyNhap'; // it is about a certain player already
  const aims = choices && !settled && (choices.kind === 'seats' || choices.kind === 'target' || choices.kind === 'contract' || (choices.kind === 'card' && (far || choices.cards.some((id) => others.includes(id)))));
  const safe = table.seats.flatMap((s, seat) => (s.invincible ? [whom(seat, ask.seat, names)] : []));
  return aims && skill && safe.length > 0 ? `(${vi.skills[skill].name} cannot choose ${safe.join(' or ')}: vô địch with a Xì bành. No skill can aim at it or change those cards until the round ends.)` : '';
}

/** Stands at a move with which it may say something, if it may not with all of them. */
const TALKS = '[can talk]';

/** Right above the moves, because at the end of it all nobody reads it. */
function nextText({ ask, talk }: Briefing): string {
  const may = talk === true ? 'You can talk: add `say` if you want to.' : talk ? `You can talk with the moves that say ${TALKS}: add \`say\` if you want to.` : 'No talking this time.';
  return `NEXT: play(question: ${ask!.id}, move: a number from this list). ${may}`;
}

function questionText(briefing: Briefing): string {
  const { ask, table, endsIn, names, you, moves, fresh, remind } = briefing;
  if (!ask || !table) return '';
  const name: Names = (seat) => names[seat] ?? '';
  const controls = new Controls(() => {}, () => {});
  controls.ask(ask, table, name);
  const { hint } = controls.panel!;
  const seconds = Math.max(1, Math.round((endsIn - NETWORK_GRACE) / 1000));
  const free = ask.kind === 'react' && ask.choices.kind === 'mode' && ask.choices.modes.every((mode) => mode === 'snapshot');
  const about = ask.kind === 'react' && ask.puppet === undefined ? ` Your ${vi.skills[ask.skill].name} can react, which ${free ? 'is free' : 'costs a use'}.` : '';
  const lines = movesText(briefing, table, name);
  if (moves.some((move) => move.do === 'draft' && !fresh.includes(move.skill))) lines.push(AGAIN);
  if (ask.kind === 'pick' && ask.choices.kind === 'exchange') {
    const { cards } = ask.choices;
    const hand = cards.map((id, i) => `[${i + 1}] ${cardText(table.seats.flatMap((s) => s.hand).find((c) => c.id === id)!, false)}`);
    lines.push(`Or swap: hand ${hand.join(' ')} with the deck, next card first: ${(ask.faces ?? []).map((f, i) => `[${i + 1}] ${faceText(f)}`).join(' ')}`);
    lines.push('For that leave out `move` and send `swaps` as [hand, deck] pairs, for example [[1, 3], [2, 1]]. The last card you take gets Duyên. Your card then lies in the place of the one you took.');
    lines.push('With or without that, `bottom` sends places of the deck row to the bottom of the deck, for example [3, 1]: the last one you name becomes the very last card. The others stay on top.');
  }
  if (ask.kind === 'pick' && ask.choices.kind === 'swap') {
    const all = table.seats.flatMap((s) => s.hand);
    const list = (ids: readonly number[]): string => ids.map((id, i) => `[${i + 1}] ${cardText(all.find((c) => c.id === id)!, false)}`).join(' ');
    lines.push(`Or swap: ${ask.puppet === undefined ? 'your hand' : `the hand of ${name(ask.puppet)}`} ${list(ask.choices.mine)} with the hand of ${name(ask.target!)} ${list(ask.choices.theirs)}`);
    lines.push('For that leave out `move` and send `swaps` as [first hand, second hand] pairs, for example [[1, 3], [2, 1]].');
  }
  lines.push(...[limitText(ask, table)].filter(Boolean));
  if (fresh.some((topic) => topic in GAMES)) lines.push('(Everybody plays it at the same time. A bot plays it for you.)');
  const { loan } = DEFAULT_RULES;
  if (ask.kind === 'pick' && ask.step === 'borrow') lines.push(`Everybody sees the card you choose. It gets +${loan}, so your total can go up by ${loan}, also over ${BUST_OVER}.`);
  if (ask.kind === 'pick' && ask.step === 'lend') lines.push(`Everybody sees the card you choose. It loses ${loan}, and theirs gets +${loan}.`);
  if (ask.kind === 'pick' && ask.step === 'reveal') lines.push('Everybody sees the card you choose, and it does not change. The difference between the two cards becomes the contract: A counts 1, J Q K count 11 12 13, and what skills have added or taken counts as well.');
  if (ask.kind === 'action' && ask.contracts) lines.push(`(A contract goes on any card, for more points or for fewer. That is free. It is gone if you still hold it when your turn ends. Whoever holds the card when it goes back into the deck pays you ${DEFAULT_RULES.dues} point. No card counts below 0.)`);
  if (ask.kind === 'pick' && ask.step === 'stick') lines.push(`(You decide this for ${name(ask.puppet!)}, and it is the only chance. Whoever holds the card when it goes back into the deck pays ${name(ask.puppet!)} ${DEFAULT_RULES.dues} point, and not you. No card counts below 0.)`);
  lines.push(...[missingText(ask, table, name)].filter(Boolean));
  if (ask.kind === 'action' && 'blocked' in ask.skill) lines.push(`(Your ${vi.skills[onHand(table.seats[ask.seat]!).skill].name} cannot be used now: ${vi.blocked[ask.skill.blocked]})`);
  return [
    `QUESTION ${ask.id}, ${seconds} seconds left. "${hint}"${about}`,
    nextText(briefing),
    ...lines,
    ...(remind ? [reminderOf(you.card)] : []),
  ].join('\n');
}

// ---------------------------------------------------------------------- news

type Fought = Extract<TableEvent, { t: 'battleResolved' | 'duelResolved' }>;

/**
 * "an 16 vs binh 27 (quắc, over 21), an wins". The number is what counts in the end, and what stands behind it is how it came about: with "17 (-3)" it would be
 * easy to take the 3 off once more.
 */
function foughtText(e: Fought, sides: readonly { seat: Seat; value: number; half?: number | null; least?: number }[], name: Names): string {
  const hands = sides.map(({ seat, value, half = null, least }) => {
    const tags = (e.tags ?? []).filter((tag) => tag.seat === seat).map(({ amount }) => (amount > 0 ? `+${amount}` : `${amount}`));
    const notes = [
      half !== null && `half of ${half}`,
      tags.length > 0 && `after Áp Chế ${tags.join(' and ')}`,
      value > BUST_OVER && `quắc, over ${BUST_OVER}`,
      e.young.includes(seat) && `non, ${least ? `below ${least}` : 'too few points'}`,
    ].filter(Boolean);
    if (e.invincible?.includes(seat)) return `${name(seat)} with a Xì bành`;
    return `${name(seat)} ${value}${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`;
  });
  return `${hands.join(' vs ')}, ${e.winner === null ? 'a tie' : `${name(e.winner)} wins`}`;
}

/** Things only this player gets to know are missing from the log that everyone reads. */
function eventText(news: Extract<News, { t: 'event' }>, name: Names, you: Seat | null, fresh: readonly Topic[]): string | null {
  const { event: e, then } = news;
  switch (e.t) {
    case 'deckPeeked':
      if (e.viewer === you && e.faces) return `You see the next cards of the deck, the next one first: ${e.faces.map(faceText).join(' ')}`;
      break;
    case 'cardPeeked':
      return e.face ? `You see a card of ${name(e.seat)}: ${faceText(e.face)}` : null;
    case 'handPeeked':
      return `You see the hand of ${name(e.seat)}: ${e.cards.map((c) => faceText(c.face)).join(' ')}`;
    case 'tablePeeked':
      return `You see every card on the table. ${[...new Set(e.cards.map((c) => c.seat))].map((seat) => `${name(seat)}: ${e.cards.filter((c) => c.seat === seat).map((c) => faceText(c.face)).join(' ')}`).join('; ')}`;
    case 'cardDrawn':
      if (e.seat === you && e.reason !== 'deal') return `${e.by === undefined ? 'You draw' : `${name(e.by)} makes you draw (Quỷ Nhập):`} ${faceText(e.face)}`;
      break;
    case 'cardsRevealed':
      if (e.reason === 'skill' || e.reason === 'expose') return `Face-up now: ${e.cards.map((c) => `${faceText(c.face)} of ${name(c.seat)}`).join(', ')}`;
      break;
    case 'skillsDealt':
      return [
        'The skills of this round are known:',
        ...e.skills.map((id, seat) => `  ${seat === you ? 'YOU' : name(seat)}: ${skillOnce(id, then ? [] : fresh)}`),
        ...(then ? [] : harmlessIn(e.skills)),
        ...(then || e.skills.every((id) => fresh.includes(id)) ? [] : [`  ${AGAIN}`]),
      ].join('\n');
    case 'battleResolved': {
      const { least } = DEFAULT_RULES;
      return `Battle: ${foughtText(e, [{ seat: e.host, value: e.hostValue, least: least.host }, { seat: e.foe, value: e.foeValue, half: e.halfOf, least: least.player }], name)}`;
    }
    case 'duelResolved':
      if (e.byValue === null || e.foeValue === null) break; // the two keep that to themselves
      return `Duel (Khô Máu): ${foughtText(e, [{ seat: e.by, value: e.byValue }, { seat: e.foe, value: e.foeValue }], name)}`;
    case 'matchEnded':
      return `${name(e.winner)} wins the match.`;
  }
  return describe(e, name)?.text ?? null;
}

export function newsText({ news, names, you, fresh }: Briefing): string {
  const lines = news.flatMap((n) => {
    if (n.t === 'calledOff') return ['The match you watched was called off, because nobody who played in it was left.'];
    if (n.t === 'late') return ['You took too long, so a bot has answered for you.'];
    if (n.t === 'muted') return [SNAGS.muted];
    if (n.t === 'blurted') return ['WARNING: you have just said your own total or your own cards out loud, and now everybody can use them against you. Keep them to yourself from now on: bluff, or talk about the hands of others. If you meant something else, never mind.'];
    if (n.t === 'chat') return [`${n.line.name} (${n.line.ai ? 'AI' : 'person'}) says: ${JSON.stringify(n.line.text)}${n.to ? ` (${n.to.map((one) => (one === you.name ? 'you' : one)).join(' and ')} should answer this)` : ''}`];
    const { seat, names: seated } = n.then ?? { seat: you.seat, names };
    const text = eventText(n, (at) => seated[at] ?? '', seat, fresh);
    return text ? [text] : [];
  });
  return lines.length > 0 ? `SINCE YOU LAST LOOKED\n${lines.map((l) => `- ${l}`).join('\n')}` : '';
}

const SNAGS: Record<Snag, string> = {
  tooLate: 'That question is over, so your move did not count. Look at what is being asked now.',
  illegal: 'That is not one of the answers on the list. Look again.',
  hushed: 'Your line was not sent: the one before it is still waiting for its turn. The room only lets you say something every few seconds.',
  muted: `Your line was not sent. You can talk while you use your skill or stand, after a battle of yours, after somebody else's skill has done something to you, and when a person talks to you. That is at most ${AGENT_LINES} lines in a turn, and one answer to each person on top.`,
  noFeedback: 'No feedback is wanted from you right now: only after a match you played, once, and before the next one starts.',
  notLeader: 'You cannot start the match. The room leader does that, and it has to be over.',
};
export const snagText = (snag: Snag | null): string => (snag ? `NOTE: ${SNAGS[snag]}` : '');

export const awaitedText = (names: string[]): string => (names.length > 0 ? `The table is waiting for ${names.join(' and ')}.` : '');

// ----------------------------------------------------------- the whole thing

function lobbyText({ room, news, you }: Briefing, link: string): string {
  const { results, seats, leader } = room;
  const over = news.findLast((n) => n.t === 'event' && n.event.t === 'matchEnded');
  const mine = over?.t === 'event' && over.then ? over.then.seat : you.seat; // somebody else may have that seat by now
  const score = over && results ? ['THE MATCH IS OVER', ...results.map((r, i) => `${i + 1}. ${r.name}${r.seat === mine ? ' (you)' : ''}: ${r.points} points`)] : [];
  const here = seats.flatMap((s) => (s.kind === 'empty' || s.kind === 'bot' ? [] : [`${s.name} (${s.kind === 'ai' ? 'AI' : 'person'})`]));
  return [
    ...score,
    room.asksFeedback ? 'Tell the people who make the game what you think of it, with `feedback`: 1 to 5 stars and a sentence or two about the game itself.' : '',
    `ROOM ${room.code}, no match is going on. Here: ${here.join(', ') || 'nobody'}. Bots take the empty seats. People can join at ${link}`,
    you.seat === null ? 'You have no seat right now and watch. You get one as soon as there is one.' : '',
    leader === you.seat && leader !== null ? 'NEXT: start when everybody is here, or wait. You lead this room.' : `NEXT: wait. ${seats[leader ?? 0]?.name || 'The leader'} starts the match.`,
  ].filter(Boolean).join('\n');
}

export function briefingText(briefing: Briefing, link: string): string {
  const { room, ask, you, awaited, remind, talk } = briefing;
  const parts = [newsText(briefing)];
  if (!room.playing) parts.push(lobbyText(briefing, link));
  else {
    parts.push(tableText(briefing), questionText(briefing));
    if (!ask) {
      const idle = you.seat === null ? 'You are watching this match and get a free seat after it.' : 'Nothing to decide for you right now.';
      parts.push([`NEXT: wait. ${idle}`, awaitedText(awaited), talk === true && 'You can talk: answer with `say` first if you like.', remind && reminderOf(you.card)].filter(Boolean).join(' '));
    }
  }
  return parts.filter(Boolean).join('\n\n');
}
