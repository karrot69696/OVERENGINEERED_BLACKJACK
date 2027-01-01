import { beforeEach, describe, expect, it } from 'vitest';
import { botAnswer, isRace, type SkillId, type Table, type TableAnswer, type TableEvent } from '../src/engine/index.ts';
import { LATE_MS } from '../src/engine/minigames/grid.ts';
import { CHAT_GAP, CHAT_KEPT, CLOSE, parseClientMessage } from '../src/protocol/messages.ts';
import { NETWORK_GRACE, TURN_LIMIT, TURN_REST } from '../src/protocol/pacing.ts';
import { DEEDS_KEPT, remember, stirs } from '../src/server/agent/hearing.ts';
import { ABANDONED_TTL, AGENT_CHAT_GAP, AGENT_GRACE, AGENT_LINES, AGENT_LOBBY_GRACE, AGENT_TIME, AWAY_GRACE, LOBBY_GRACE, RoomCore, type AgentCall, type Briefing, type RoomPorts, type RoomState } from '../src/server/room-core.ts';
import { aimOf } from '../src/server/agent/moves.ts';
import { briefingText } from '../src/server/agent/words.ts';
import { cardId, events, pickCard, pickMode, pickSeat, rig, say, skill, stand, swap } from './helpers.ts';
import { World, type Agent } from './world.ts';

let w: World;
beforeEach(() => {
  w = new World(8);
});

const admit = (name: string): Agent => {
  const agent = w.admit(name);
  if (typeof agent === 'string') throw new Error(agent);
  return agent;
};

/** Where a bot's answer is on the list the AI has. Cards that change places are on no list. */
function choose({ ask, table, moves }: Briefing): NonNullable<AgentCall['play']> {
  const wish = botAnswer(ask!, table!, w.random);
  if (ask!.kind === 'pick' && wish.do === 'pick' && (wish.choice.kind === 'exchange' || wish.choice.kind === 'swap')) {
    const { choices } = ask!;
    const places = choices.kind === 'exchange' ? [...Array(choices.count).keys()] : [];
    const [mine, others] = choices.kind === 'swap' ? [choices.mine, choices.theirs] : [choices.kind === 'exchange' ? choices.cards : [], places];
    const { give, take } = wish.choice;
    return { ask: ask!.id, answer: { swaps: give.map((card, i) => [mine.indexOf(card), others.indexOf(take[i]!)]), bottom: places.filter(() => w.random() < 0.3) } };
  }
  if ('choice' in wish && wish.choice.kind === 'seats') wish.choice.seats.sort();
  const listed = moves.findIndex((one) => JSON.stringify(one) === JSON.stringify(wish));
  return { ask: ask!.id, answer: listed >= 0 ? listed : moves.findIndex((one) => one.do === 'aim' && one.what === aimOf(wish as TableAnswer)) };
}

/** Everybody plays until the match is over or `until` says stop. AIs call whenever they are not on the line. */
function play(people: string[], agents: Agent[], until: () => boolean = () => false): void {
  for (let i = 0; i < 4000; i++) {
    if (!w.core.state.match || until()) return;
    const agent = agents.find((a) => !a.holding && !a.gone);
    const person = people.find((id) => w.clients.get(id)!.waiting.asks.length > 0);
    const minigame = person && w.clients.get(person)!.table!.minigame;
    if (agent) {
      w.wait(800);
      if (agent.holding) continue;
      w.call(agent, agent.last.ask ? { play: choose(agent.last) } : {});
      if (agent.snag) throw new Error(agent.snag);
    } else if (minigame && isRace(minigame)) {
      w.wait(w.race.to - w.now);
      for (const id of people) if (w.clients.get(id)!.waiting.asks.length > 0) w.report(id, w.random());
    } else if (minigame) w.wait(w.race.to + LATE_MS - w.now);
    else if (person) {
      w.wait(800);
      w.answer(person);
    } else w.wait(1000);
  }
  throw new Error('match never ended');
}

describe('a match with AIs', () => {
  it('goes from the first question to the last, and they see what a person in their seat would', () => {
    const an = w.join('an');
    const agents = [admit('Claude'), admit('Gemini')];
    expect(an.room.seats.map((s) => s.kind)).toEqual(['human', 'ai', 'ai', 'empty']);
    expect(an.room.seats[1]!.ai).toEqual({ model: 'Test', traits: ['salty'], language: 'vi' });
    w.tell('an', { t: 'start' });
    play(['an'], agents, () => {
      if (w.core.state.match) for (const a of agents) if (a.last.ask && !a.holding) expect(a.last.ask.seat).toBe(a.last.you.seat);
      return false;
    });
    expect(an.room.playing).toBe(false);
    for (const agent of agents) {
      const questions = agent.heard.filter((b) => b.ask);
      expect(questions.length).toBeGreaterThan(8);
      expect(agent.heard.some((b) => b.news.some((n) => n.t === 'event' && n.event.t === 'matchEnded'))).toBe(true);
      // Nothing of anybody else's that lies face-down.
      for (const { table, you } of questions) {
        for (const [seat, s] of (table as Table).seats.entries()) {
          if (seat !== you.seat) expect(s.disguise).toBeNull();
        }
      }
    }
    expect(an.room.ranked).toBe(false); // one person and three machines
    expect(w.reports).toEqual([]);
    expect(an.room.results!.filter((r) => r.ai)).toHaveLength(2);
  });

  it('shows them exactly the table the server means for them', () => {
    w.join('an');
    const agent = admit('Claude');
    w.tell('an', { t: 'start' });
    let looked = 0;
    play(['an'], [agent], () => {
      if (!agent.holding && agent.last.ask && w.truthful().asks.some((a) => a.id === agent.last.ask!.id)) {
        expect(agent.last.table).toEqual(w.truth(1));
        looked++;
      }
      return false;
    });
    expect(looked).toBeGreaterThan(8);
  });

  it('counts for the leaderboard only with two people, and saves the AI as no person', () => {
    w.join('an');
    w.join('binh');
    const agent = admit('Claude');
    w.tell('an', { t: 'start' });
    play(['an', 'binh'], [agent]);
    expect(w.clients.get('an')!.room.ranked).toBe(true);
    const saved = w.reports[0]!.players.find((p) => p.name === 'Claude')!;
    expect(saved).toMatchObject({ bot: true, userId: null });
    expect(w.reports[0]!.players.filter((p) => !p.bot)).toHaveLength(2);
  });

  it('plays minigames for them, and shows them the cards they may look at without asking', () => {
    w.join('an');
    const agent = admit('Claude');
    w.tell('an', { t: 'rig', rig: { deal: 'chayNo', gifts: [null, 'beLai'] } });
    w.tell('an', { t: 'start' });
    play(['an'], [agent], () => agent.heard.some((b) => b.news.some((n) => n.t === 'event' && n.event.t === 'minigameEnded')));
    const events = agent.heard.flatMap((b) => b.news.flatMap((n) => (n.t === 'event' ? [n.event] : [])));
    const ended = events.find((e) => e.t === 'minigameEnded')!;
    expect(ended.t === 'minigameEnded' && ended.scores[1]).toBeGreaterThan(0);
    const peek = events.find((e) => e.t === 'deckPeeked')!;
    expect(peek.t === 'deckPeeked' && peek.faces?.every((f) => f !== null)).toBe(true);
    for (const b of agent.heard) expect(['game', 'look']).not.toContain(b.ask?.kind);
  });
});

it.each(['beLai', 'liDon'] as const)('never keeps anyone waiting to look at cards, or the wait would give a disguise away (%s)', (skill) => {
  let looked = 0;
  for (let seed = 1; seed <= 6; seed++) {
    w = new World(seed);
    const an = w.join('an');
    const agent = admit('Claude');
    w.tell('an', { t: 'rig', rig: { deal: 'never', gifts: ['latKeo', skill] } }); // so Quyết Đấu can only be hidden behind Chí Mạng
    w.tell('an', { t: 'start' });
    w.call(agent);
    if (an.table!.host === 1) continue; // a host never gets Quyết Đấu
    const ask = agent.heard.at(-1)?.ask;
    if (ask?.kind === 'draft') w.call(agent, { play: { ask: ask.id, answer: ask.options.indexOf(skill) } });
    w.answer('an');
    looked += an.raw.join('').split('"deckPeeked"').length - 1;
    expect(an.table!.seats[1]!.skill).toBe('beLai');
    expect(an.raw.join('')).not.toContain('"kind":"look"');
  }
  expect(looked).toBeGreaterThan(1);
});

describe('an AI that is slow', () => {
  const asked = () => {
    w.join('an');
    const agent = admit('Claude');
    w.tell('an', { t: 'start' });
    w.call(agent);
    expect(agent.last.ask?.kind).toBe('draft');
    return agent;
  };

  it('always has a while to answer, whatever the room has set', () => {
    w.join('an');
    const agent = admit('Claude');
    w.tell('an', { t: 'options', askTime: 0.5 });
    w.tell('an', { t: 'start' });
    w.call(agent);
    expect(agent.last.endsIn).toBeGreaterThanOrEqual(AGENT_TIME);
    const mine = w.clients.get('an')!.waiting.clocks.find((c) => c.seat === 0)!;
    expect(mine.ms).toBe(20_000);
  });

  it('is played for by a bot when time is up, and hears about it', () => {
    const agent = asked();
    const { id } = agent.last.ask!;
    w.wait(agent.last.endsIn);
    w.call(agent, { play: { ask: id, answer: 0 } });
    expect(agent.snag).toBe('tooLate');
    expect(agent.last.news[0]).toEqual({ t: 'late' });
  });

  it('gets no second try with an answer that is not on the list', () => {
    const agent = asked();
    const { id } = agent.last.ask!;
    for (const answer of [-1, 99, 0.5, { swaps: [[0, 0]] as [number, number][], bottom: [] }]) {
      w.call(agent, { play: { ask: id, answer } });
      expect(agent.snag).toBe('illegal');
      expect(agent.last.ask!.id).toBe(id);
    }
    w.call(agent, { play: { ask: id, answer: 1 } });
    expect(agent.snag).toBeNull();
  });

  it('is gone after a long silence, holds nobody up, and can come back', () => {
    const agent = asked();
    const an = w.clients.get('an')!;
    w.wait(AGENT_GRACE);
    expect(an.room.seats[1]).toMatchObject({ kind: 'ai', online: false });
    expect(an.waiting.clocks.every((c) => c.seat !== 1)).toBe(true);
    w.call(agent);
    expect(agent.gone).toBe(false);
    expect(an.room.seats[1]!.online).toBe(true);
  });

  it('is not gone while it holds the line', () => {
    w.join('an');
    const agent = admit('Claude');
    w.call(agent);
    expect(agent.holding).toBe(true);
    w.wait(3 * AGENT_LOBBY_GRACE);
    expect(w.clients.get('an')!.room.seats[1]!.online).toBe(true);
    agent.holding = false;
    w.wait(AGENT_LOBBY_GRACE + LOBBY_GRACE);
    expect(w.clients.get('an')!.room.seats[1]!.kind).toBe('empty');
    w.call(agent);
    expect(agent.gone).toBe(true);
  });

  it('costs nothing to save while it only waits', () => {
    w.join('an');
    const agent = admit('Claude');
    let saved = 0;
    for (let i = 0; i < 10; i++) {
      if (w.call(agent)) saved++;
      w.now += 5_000;
    }
    expect(saved).toBeLessThanOrEqual(2);
  });
});

describe('who sits where', () => {
  it('no two have the same name, with accents or without', () => {
    w.join('Cờ Lốt');
    expect([admit('Co Lot'), admit('Claude'), admit('claude')].map((a) => a.last.you.name)).toEqual(['Co Lot 2', 'Claude', 'claude 2']);
    expect(w.admit('late')).toBe('full');
  });

  it('people come first, also as leaders', () => {
    const agents = ['A', 'B', 'C', 'D'].map(admit);
    w.call(agents[0]!, { start: true, hold: false });
    expect(agents[0]!.snag).toBeNull(); // nobody else is there
    play([], agents);
    const an = w.join('an');
    expect(an.room).toMatchObject({ you: 3, leader: 3 });
    expect(an.room.seats.map((s) => s.name)).toEqual(['A', 'B', 'C', 'an']);
    w.call(agents[0]!, { start: true });
    expect(agents[0]!.snag).toBe('notLeader');
    expect(w.tell('an', { t: 'start' })).toBe(true);
  });

  it('the leader sends one away, or lets none in', () => {
    const an = w.join('an');
    w.join('binh');
    const agent = admit('Claude');
    expect(w.tell('binh', { t: 'remove', seat: 2 })).toBe(false);
    expect(w.tell('an', { t: 'remove', seat: 1 })).toBe(false); // a person
    expect(w.tell('an', { t: 'remove', seat: 2 })).toBe(true);
    expect(agent.gone).toBe(true);
    expect(an.room.seats[2]!.kind).toBe('empty');
    w.tell('an', { t: 'options', agents: false });
    expect(w.admit('Claude')).toBe('noAgents');
  });

  it('a bot goes on for one that is sent away or leaves in the middle', () => {
    const an = w.join('an');
    const agents = [admit('Claude'), admit('Gemini')];
    w.tell('an', { t: 'start' });
    w.tell('an', { t: 'remove', seat: 1 });
    expect(an.room.seats[1]).toMatchObject({ kind: 'bot', name: 'Claude' });
    w.call(agents[1]!, { leave: true, hold: false });
    expect(an.room.seats[2]!.online).toBe(false);
    play(['an'], []);
    expect(an.room.results).toHaveLength(4);
  });
});

describe('news of a match that is over when an AI gets to read it', () => {
  const read = (agent: Agent): string => briefingText(agent.last, 'link');
  const told = (agent: Agent): TableEvent[] => agent.last.news.flatMap((n) => (n.t === 'event' ? n.event : []));
  /** What somebody's browser was sent, without the pauses of the bots. */
  const shown = (id: string): TableEvent[] =>
    w.clients.get(id)!.raw.map((line) => JSON.parse(line)).flatMap((m) => (m.t === 'events' ? m.events : [])).filter((e: TableEvent) => e.t !== 'thinking');
  /** It stays in touch, but does not hear anything yet. */
  const silent = (agent: Agent, until: () => boolean = () => false) => (): boolean => (w.call(agent, { hold: false }), until());
  const start = (...people: string[]): void => {
    for (const id of people) w.join(id);
    w.tell(people[0]!, { t: 'rig', rig: { deal: 'never' } });
  };

  it('has the names and the seat from back then, whoever sits there now', () => {
    start('an', 'binh');
    w.tell('an', { t: 'start' });
    const agent = admit('Claude');
    w.join('tam'); // watches as well
    let steps = 0;
    play(['an', 'binh'], [], silent(agent, () => ++steps > 12));
    w.tell('an', { t: 'leave' });
    play(['binh'], [], silent(agent));
    const { winner, seats } = w.clients.get('tam')!.table!;
    w.call(agent);
    expect(agent.last.you.seat).not.toBeNull();
    expect(read(agent)).not.toMatch(/\bYOU:|You draw|\(you\)|^- {2}|^ {2}: /m);
    const names = ['an', 'binh', ...w.core.state.results!.filter((r) => r.bot).sort((a, b) => a.seat - b.seat).map((r) => r.name)];
    expect(read(agent)).toContain(`- ${names[winner!]} wins the match.`);
    for (const [seat, { points }] of seats.entries()) expect(read(agent)).toContain(`. ${names[seat]}: ${points} points`);
    expect(read(agent)).toMatch(/^ {2}an: /m);
    expect(told(agent)).toEqual(shown('tam').slice(-told(agent).length)); // not one card more than a person who watches
  });

  it('is told apart from the match that has started since', () => {
    for (const seed of [1, 2, 3, 4, 6, 8]) {
      w = new World(seed);
      start('an', 'binh');
      w.tell('an', { t: 'start' });
      const agent = admit('Claude');
      play(['an', 'binh'], [], silent(agent));
      const bots = w.core.state.results!.filter((r) => r.bot).map((r) => r.name);
      w.tell('an', { t: 'start' });
      w.call(agent);
      expect(agent.last.names[2]).toBe('Claude');
      const [old, now] = read(agent).split(/\n- Ván 1\. .*(?=\n\nTABLE)/) as [string, string];
      expect(old).not.toContain('Claude');
      expect(old).not.toMatch(/\bYOU:|You draw/);
      for (const name of bots) expect(old).toContain(name);
      expect(now).toContain('[2] YOU, Claude');
      expect(old).not.toMatch(/uses a round|`rules`/); // what those skills do is of no use any more
      expect(now).toContain('uses a round');
      expect(agent.last.talk).toBe(false); // what happened in the old one is nothing to talk about in the new one
    }
  });

  it('still knows which of the players it was after it has got up for a person', () => {
    start('an', 'binh', 'chi');
    const agent = admit('Claude');
    w.tell('an', { t: 'start' });
    w.join('tam');
    play(['an', 'binh', 'chi'], [agent]);
    if (!agent.last.news.some((n) => n.t === 'event' && n.event.t === 'matchEnded')) w.call(agent);
    expect(agent.last.you.seat).toBeNull();
    expect(read(agent)).toMatch(/^\d\. Claude \(you\): \d+ points$/m);
    expect(read(agent).match(/\(you\)/g)).toHaveLength(1);
  });

  it('is one sentence if everybody who played has left, and what was said', () => {
    start('an', 'binh');
    w.tell('an', { t: 'start' });
    const agent = admit('Claude');
    let steps = 0;
    play(['an', 'binh'], [], silent(agent, () => ++steps > 12));
    w.tell('an', { t: 'chat', text: 'yes we end' });
    for (const id of ['an', 'binh']) w.tell(id, { t: 'leave' });
    w.call(agent);
    w.wait(ABANDONED_TTL);
    expect(w.core.state.match).toBeNull();
    expect(agent.last.you.seat).toBe(0); // where an has been
    expect(told(agent)).toEqual([]);
    expect(read(agent)).toContain('The match you watched was called off, because nobody who played in it was left.');
    expect(agent.heard.map((_, i) => briefingText(agent.heard[i]!, 'link')).join()).toContain('yes we end');
    w.call(agent);
    expect(agent.holding).toBe(true); // it has heard it once
  });
});

describe('chat', () => {
  it('reaches everyone, and whoever comes later', () => {
    const an = w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'chat', text: '  chào\n cả   nhà  ' });
    expect(binh.chat).toMatchObject([{ id: 1, who: 0, seat: 0, name: 'an', text: 'chào cả nhà' }]);
    expect(an.chat).toEqual(binh.chat);
    w.tell('an', { t: 'chat', text: 'nhanh quá' });
    expect(binh.chat).toHaveLength(1);
    w.now += CHAT_GAP;
    w.tell('an', { t: 'chat', text: 'nhanh quá' });
    expect(w.join('chi').chat).toHaveLength(2);
    for (let i = 0; i < CHAT_KEPT; i++) {
      w.now += CHAT_GAP;
      w.tell('binh', { t: 'chat', text: `câu ${i}` });
    }
    expect(w.join('dung').chat).toHaveLength(CHAT_KEPT);
  });

  it('keeps what is invisible or piled up out of it, and nothing else', () => {
    const said = (text: string) => {
      const m = parseClientMessage(JSON.stringify({ t: 'chat', text }));
      return m?.t === 'chat' ? m.text : null;
    };
    expect(said('Đỡ này! 😂 <b>ế</b>')).toBe('Đỡ này! 😂 <b>ế</b>'); // React shows it as it is
    expect(said('a\u202Eb\u200Bc\u0000d')).toBe('abcd');
    expect(said('z\u0337\u0336\u0335\u0334\u0333')!.length).toBeLessThanOrEqual(3);
    expect(said('ậ'.repeat(200))).toHaveLength(200);
    for (const bad of ['', '   ', '\u200B', 'x'.repeat(201)]) expect(said(bad)).toBeNull();
  });

  it('is saved at once only when it could be lost', () => {
    w.join('an');
    w.join('binh');
    expect(w.tell('an', { t: 'chat', text: 'một' })).toBe(true);
    w.tell('an', { t: 'start' });
    w.now += CHAT_GAP;
    expect(w.tell('an', { t: 'chat', text: 'hai' })).toBe(false); // the next answer takes it along
  });

  it('wakes an AI that is spoken to, and lets it finish otherwise', () => {
    const an = w.join('an');
    w.join('binh');
    const [claude, gemini] = [admit('Cờ Lốt'), admit('Gemini')];
    w.call(claude);
    w.call(gemini);
    w.tell('an', { t: 'chat', text: 'co lot oi, sao im vậy?' });
    expect([claude.holding, gemini.holding]).toEqual([false, true]);
    expect(claude.last.news).toMatchObject([{ t: 'chat', line: { name: 'an' } }]);
    w.call(claude, { say: 'đang tính bài' });
    expect([claude.holding, gemini.holding]).toEqual([true, true]); // AIs do not disturb each other
    expect(an.chat.at(-1)).toMatchObject({ name: 'Cờ Lốt', ai: 'vi', text: 'đang tính bài' });
    w.wait(AGENT_CHAT_GAP);
    w.drop('binh');
    w.wait(LOBBY_GRACE);
    w.tell('an', { t: 'chat', text: 'chán quá' }); // nobody else is there to talk to
    expect(gemini.holding).toBe(false);
    expect(claude.holding).toBe(true); // it has only just said something
    expect(gemini.last.news.map((n) => n.t === 'chat' && n.line.text)).toEqual(['co lot oi, sao im vậy?', 'đang tính bài', 'chán quá']);
  });

  it('wakes one or two AIs with what the only person says, and tells the others whose turn to talk it is', () => {
    w.join('an');
    const agents = ['Opus', 'Gemini', 'Codex'].map(admit) as [Agent, Agent, Agent];
    const [opus, gemini, codex] = agents;
    const hears = (text: string, deeds: number[][] = []): string[] => {
      for (const a of agents) if (!a.holding) w.call(a);
      w.wait(CHAT_GAP);
      w.core.state.deeds = deeds;
      w.tell('an', { t: 'chat', text });
      return agents.filter((a) => !a.holding).map((a) => a.last.you.name);
    };
    w.call(opus, { say: 'chào' });
    w.wait(5_000);
    w.call(gemini, { say: 'hế lô' });
    w.wait(5_000);
    expect(hears('hello')).toEqual(['Codex']); // has never said anything
    expect(codex.last.news.at(-1)).toMatchObject({ t: 'chat', to: ['Codex'] });
    w.call(codex, { say: 'hi' });
    expect(hears('hêh')).toEqual(['Opus']); // the longest silence
    expect(hears('ăn đạn đi', [[0, 2]])).toEqual(['Gemini']); // they have just been fighting
    expect(hears('lại nào', [[0, 2], [3, 0]])).toEqual(['Gemini', 'Codex']);
    expect(hears('lại nào', [[0, 2], [3, 0], [0, 1]])).toHaveLength(2);
    expect(hears('codex ơi', [[0, 2]])).toEqual(['Codex']);
    expect(hears('gemini, opus, codex: im hết')).toHaveLength(2);
    w.join('binh');
    expect(hears('binh ơi')).toEqual([]); // people talk to each other, too
    expect(hears('ác vậy', [[1, 0]])).toEqual(['Opus']);
  });

  it('does not take whoever has a seat after the match for the one who played there', () => {
    for (const seed of [2, 3, 4, 7, 8]) {
      w = new World(seed);
      for (const id of ['an', 'binh']) w.join(id);
      w.tell('an', { t: 'rig', rig: { deal: 'never' } });
      const agent = admit('Claude');
      w.tell('an', { t: 'start' });
      play(['an', 'binh'], [agent]);
      w.core.state.deeds = [[0, 2]]; // the last thing an did was something to Claude
      const wakes = (id: string): boolean => {
        for (let i = 0; i < 3 && !agent.holding; i++) w.call(agent);
        w.wait(CHAT_GAP);
        w.tell(id, { t: 'chat', text: 'chào cả nhà' });
        return agent.last.news.some((n) => n.t === 'chat' && n.line.name === id && n.to?.includes('Claude') === true);
      };
      expect(wakes('binh')).toBe(false);
      expect(wakes('an')).toBe(true);
      w.tell('an', { t: 'leave' });
      expect(w.join('moi').room.you).toBe(0);
      expect(wakes('moi')).toBe(false);
    }
  });

  it('leaves an AI alone that is thinking, unless it is called by its name', () => {
    w.join('an');
    const [opus, gemini] = [admit('Opus'), admit('Gemini')];
    w.call(gemini);
    w.call(opus, { say: 'tới lượt tui hả' });
    opus.holding = false; // off to think
    w.wait(CHAT_GAP);
    w.core.state.deeds = [[0, 1]];
    w.tell('an', { t: 'chat', text: 'nhanh lên' });
    expect(gemini.holding).toBe(false);
    w.call(opus);
    expect(opus.holding).toBe(true);
    opus.holding = false;
    w.wait(CHAT_GAP);
    w.tell('an', { t: 'chat', text: 'opus nhanh lên' });
    w.call(opus);
    expect(opus.last.news.map((n) => n.t === 'chat' && n.to)).toEqual([['Gemini'], ['Opus']]);
  });

  it('remembers who has lately done what to whom, and nothing that is a secret', () => {
    w.join('an');
    const agents = [admit('Opus'), admit('Gemini')];
    w.tell('an', { t: 'start' });
    let most = 0;
    play(['an'], agents, () => {
      most = Math.max(most, w.core.state.deeds.length);
      return false;
    });
    expect(most).toBe(DEEDS_KEPT);
    expect(w.core.state.deeds.slice(0, -1).every((deed) => deed.length > 1)).toBe(true);
    expect(remember([[0, 1]], { t: 'crushPicked', seat: 1, target: 0 })).toEqual([[0, 1]]);
    expect(remember([[0, 1], [2]], { t: 'cardVoided', by: 2, seat: 3, cardId: 5 })).toEqual([[0, 1], [2, 3]]);
    w.tell('an', { t: 'start' });
    expect(w.core.state.deeds.length).toBeLessThan(3);
  });

  it.each<[string, SkillId, (card: number) => TableAnswer[]]>([
    ['erases', 'xoaSo', (card) => [skill('erase'), pickCard(card)]],
    ['turns into an ace', 'bienHinh', (card) => [skill(card)]],
    ['hides in the deck', 'gatGio', (card) => [skill(card), pickMode('top')]],
  ])('gives somebody something to talk about when a skill %s a card of theirs', (_, id, answers) => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: [id, 'traHang', 'hackNao', 'traHang'] });
    events(m);
    for (const answer of answers(cardId(m, 1, '5H'))) say(m, 0, answer);
    const done = events(m);
    expect([0, 1, 2, 3].filter((seat) => stirs(done, seat))).toEqual([1]);
    expect(done.reduce<number[][]>(remember, [])).toContainEqual([0, 1]);
  });

  it('gives nobody something to talk about when they erase a card of their own, after thinking about it', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['xoaSo', 'traHang', 'hackNao', 'traHang'] });
    say(m, 0, skill('erase'));
    events(m); // they have read that much when they choose
    say(m, 0, pickCard(cardId(m, 0, '8S')));
    const done = events(m);
    expect(done.map((e) => e.t)).toContain('cardVoided');
    expect([0, 1, 2, 3].filter((seat) => stirs(done, seat))).toEqual([]);
  });

  it('takes whoever used Quỷ Nhập for the one who did what somebody was made to do', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '2S', skills: ['quyNhap', 'xoaSo', 'hackNao', 'traHang'] });
    say(m, 0, { do: 'skill', choice: { kind: 'seats', seats: [1], times: 2 } });
    say(m, 0, stand);
    events(m);
    say(m, 0, pickMode('hit'));
    const drawn = events(m);
    expect([0, 1, 2, 3].filter((seat) => stirs(drawn, seat))).toEqual([1]);
    expect(drawn.reduce<number[][]>(remember, [])).toContainEqual([0, 1]);
    say(m, 0, pickMode('skill'));
    say(m, 0, pickCard(cardId(m, 2, 'TD')));
    const struck = events(m);
    expect([0, 1, 2, 3].filter((seat) => stirs(struck, seat))).toEqual([1, 2]);
    expect(struck.reduce<number[][]>(remember, [])).toEqual(expect.arrayContaining([[0, 1], [0, 2]]));
  });

  it('takes them for the one who put a contract on a card as well', () => {
    const stuck = { t: 'contractStuck', by: 1, driver: 0, contract: 0, seat: 2, cardId: 5, amount: 3, bonus: 3 } as const;
    expect(remember([], stuck)).toEqual([[0, 2]]);
    expect([0, 1, 2, 3].filter((seat) => stirs([stuck], seat))).toEqual([2]);
    expect(remember([], { ...stuck, driver: undefined })).toEqual([[1, 2]]);
  });

  it('gives a crush something to talk about when cards are swapped with them, and nobody else', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['chiemHuu', 'traHang', 'hackNao', 'traHang'] });
    say(m, 0, pickSeat(1));
    say(m, 0, skill('court'));
    events(m);
    say(m, 0, swap([cardId(m, 0, 'TS')], [cardId(m, 1, '5H')]));
    const done = events(m);
    expect([0, 1, 2, 3].filter((seat) => stirs(done, seat))).toEqual([1]);
    expect(remember([[2, 3]], done.find((e): e is TableEvent => e.t === 'handsTraded')!)).toEqual([[2, 3], [0, 1]]);
  });

  it('has at most two lines of every AI in a turn, however much they want to say', () => {
    const an = w.join('an');
    const agents = [admit('Opus'), admit('Gemini'), admit('Codex')];
    const inTurn = new Map<string, number>();
    const all = { lines: 0, moves: 0, turn: '' };
    w.tell('an', { t: 'start' });
    for (let i = 0; i < 20_000 && w.core.state.match; i++) {
      const { round, turn, phase } = w.truth(0);
      const now = `${round} ${turn} ${phase === 'draft'}`;
      if (now !== all.turn) inTurn.clear();
      all.turn = now;
      w.wait(AGENT_CHAT_GAP); // nothing waits for its time
      const before = an.chat.length;
      const agent = agents.find((a) => !a.holding && a.last.ask);
      const talks = agent?.last.talk;
      if (agent) {
        const play = choose(agent.last);
        w.call(agent, { say: `${i}`, play });
        const allowed = talks === true || (Array.isArray(talks) && talks.includes(play.answer as number));
        expect(an.chat.length - before).toBe(allowed ? 1 : 0); // just what the question had said
        all.moves++;
        if (allowed) inTurn.set(agent.id, (inTurn.get(agent.id) ?? 0) + 1);
        all.lines += an.chat.length - before;
        expect(inTurn.get(agent.id) ?? 0).toBeLessThanOrEqual(AGENT_LINES);
      } else {
        for (const a of agents) if (!a.holding) w.call(a);
        if (w.core.state.match && (w.truth(0).minigame || !w.answer('an'))) w.wait(1000);
      }
    }
    expect(w.core.state.match).toBeNull();
    expect(all.lines).toBeGreaterThan(5);
    expect(all.lines).toBeLessThan(all.moves * 0.75);
  });

  it('keeps a line of an AI that comes too soon until it may be said, but only one', () => {
    const an = w.join('an');
    const agent = admit('Claude');
    const fresh = () => (w.core.state.members[1]!.desk!.talk = undefined); // as if a match had been played since
    const lines = () => an.chat.map((line) => line.text);
    w.call(agent, { say: 'một' });
    expect(w.call(agent, { say: 'hai' })).toBe(true); // written down, because the room may fall asleep
    expect(agent.snag).toBeNull();
    fresh();
    w.call(agent, { say: 'ba' });
    expect(agent.snag).toBe('hushed');
    w.wait(AGENT_CHAT_GAP - 1);
    expect(lines()).toEqual(['một']);
    w.wait(1);
    expect(lines()).toEqual(['một', 'hai']);
    w.call(agent, { say: 'bốn' });
    w.now += AGENT_CHAT_GAP; // the alarm is a little late, and the order stays the same
    w.call(agent, { say: 'năm' });
    expect(lines()).toEqual(['một', 'hai', 'bốn']);
    w.call(agent, { leave: true, hold: false });
    expect(lines()).toEqual(['một', 'hai', 'bốn', 'năm']);
    expect(w.core.nextWake()).toBeNull();
  });
});

describe('feedback', () => {
  it('comes once from everyone who played, and the whole room reads it', () => {
    const an = w.join('an');
    const binh = w.join('binh', true);
    const agent = admit('Claude');
    expect(an.room.asksFeedback).toBe(false);
    expect(w.tell('an', { t: 'feedback', rating: 5, text: '' })).toBe(false);
    w.tell('an', { t: 'start' });
    const viewer = w.join('chi');
    play(['an', 'binh'], [agent]);
    expect([an, binh, viewer].map((c) => c.room.asksFeedback)).toEqual([true, true, false]);
    expect(w.tell('chi', { t: 'feedback', rating: 1, text: 'chán' })).toBe(false);
    expect(w.tell('an', { t: 'feedback', rating: 5, text: 'Nợ Máu mạnh quá' })).toBe(true);
    expect(w.tell('an', { t: 'feedback', rating: 1, text: '' })).toBe(false);
    w.call(agent, { feedback: { rating: 2, text: 'unbalanced' }, hold: false });
    expect(agent.snag).toBeNull();
    w.call(agent, { feedback: { rating: 5, text: '' } });
    expect(agent.snag).toBe('noFeedback');
    expect(viewer.room.feedback).toEqual([{ seat: 0, rating: 5, text: 'Nợ Máu mạnh quá' }, { seat: 2, rating: 2, text: 'unbalanced' }]);
    const [mine, its] = w.feedback;
    expect(mine).toMatchObject({ id: 'match:0', userId: 'an', name: 'an', ai: null, rating: 5, context: { people: 2, ais: 1 } });
    expect(its).toMatchObject({ id: 'match:2', userId: null, name: 'Claude', ai: { traits: ['salty'] } });
    expect(mine!.context.skills).toHaveLength(mine!.context.rounds);
    w.tell('an', { t: 'start' });
    expect(viewer.room).toMatchObject({ feedback: [], asksFeedback: false });
    expect(w.tell('binh', { t: 'feedback', rating: 3, text: '' })).toBe(false);
  });

  it('takes one to five stars and a short text', () => {
    for (const bad of [{ rating: 0, text: '' }, { rating: 6, text: '' }, { rating: 2.5, text: '' }, { rating: 3 }, { rating: 3, text: 'x'.repeat(301) }]) {
      expect(parseClientMessage(JSON.stringify({ t: 'feedback', ...bad }))).toBeNull();
    }
    expect(parseClientMessage('{"t":"feedback","rating":3,"text":" "}')).toEqual({ t: 'feedback', rating: 3, text: '' });
  });
});

describe('a turn that takes too long', () => {
  it('gets three minutes in all, and after that a few seconds for each question', () => {
    const an = w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'rig', rig: { deal: 'never' } });
    w.tell('an', { t: 'start' });
    const mine = () => binh.waiting.asks[0]?.kind === 'action' && binh.waiting.asks[0].stand && binh.waiting.asks[0].hit;
    w.play(['an', 'binh'], mine);
    const waited: number[] = [];
    for (let i = 0; i < 7 && mine(); i++) {
      const clock = binh.waiting.clocks.find((c) => c.seat === 1)!;
      waited.push(clock.ms);
      w.wait(Math.max(0, clock.endsIn - NETWORK_GRACE - 1000)); // a second before time is up
      w.answer('binh', { do: 'hit' });
      while (!mine() && an.waiting.asks.length > 0) w.answer('an', { do: 'pass' });
    }
    expect(waited.length).toBeGreaterThan(4);
    expect(waited.slice(0, 3)).toEqual([60_000, 60_000, 60_000]);
    expect(waited.at(-1)).toBe(TURN_REST);
    const sum = waited.reduce((a, b) => a + b - 1000, 0);
    expect(sum).toBeLessThan(TURN_LIMIT + waited.length * TURN_REST);
  });

  it('starts anew with every turn, and stretches with the waiting time', () => {
    w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'options', askTime: 2 });
    w.tell('an', { t: 'start' });
    w.play(['an', 'binh'], () => binh.waiting.asks[0]?.kind === 'action' && binh.waiting.asks[0].stand);
    expect(binh.waiting.clocks[0]!.ms).toBe(120_000);
    w.core.state.thought = 2 * TURN_LIMIT;
    w.answer('binh', { do: 'stand' });
    expect(w.core.state.thought).toBeLessThan(2 * TURN_LIMIT);
  });
});

it('opens a room that was saved before there were AIs', () => {
  w.join('an');
  const { agents: _, chat: __, said: ___, met: ____, cuts: _____, thought: ______, feedback: _______, last: ________, ...older } = structuredClone(w.core.save());
  for (const m of older.members) delete (m as { who?: number }).who;
  const core = new RoomCore(older as RoomState, { ...({} as RoomPorts), send: () => {} });
  expect(core.state).toMatchObject({ agents: true, chat: [], said: 0, met: 1, members: [{ who: 0 }] });
  expect(core.receive('an', { t: 'chat', text: 'còn sống' }, w.now)).toBe(true);
});

it('knows the reasons it closes a line for', () => {
  expect(CLOSE.left).toBe(4411);
  expect(AWAY_GRACE).toBeLessThan(AGENT_GRACE);
});
