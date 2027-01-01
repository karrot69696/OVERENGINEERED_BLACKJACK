# Adding a skill

A skill says what it listens for, when it applies, what its owner may choose, and what happens. The engine takes care of
order, questions, uses, and checking the condition again at the last moment.

This one, which is not in the game, saves its owner from going over 21, whatever the reason:

```ts
// src/engine/skills/cuu-net.ts
import { BUST_OVER } from '../cards.ts';
import { cardIds, cardIn, onChange, type Skill } from '../skill.ts';

export const cuuNet: Skill = {
  id: 'cuuNet',
  triggers: [
    onChange((g) => g.value() > BUST_OVER, {
      id: 'cuuNet.save',
      when: (g) => g.value() > BUST_OVER,
      ask: (g) => ({ kind: 'card', cards: cardIds(g.hand()) }),
      run: (g, _change, choice) => g.returnToDeck(cardIn(choice)),
    }),
  ],
};
```

1. Write the file, and add its id to [SKILL_IDS](../../src/engine/table.ts).
2. Run `npm run typecheck` until it is clean. It names every other place: its uses, which sit with every other number in
   [DEFAULT_RULES](../../src/engine/rules.ts), the list of skills, words, colour, sound. Give it
   [a girl](../client/art-and-text.md#the-girls) too, or it gets a drawn shadow, and one without a background for the stripe, or
   that shows the small portrait.
3. Bots play it legally from the start, but not cleverly: they aim it at an enemy, or try to improve their own hand.
   Teach them in [Mind](../../src/engine/bot.ts).
4. Take the picture that [AI players](../server/ai-players.md) get to see of it: `npm run stills -- cuuNet`. A test asks for it. A skill with
   a scene of its own gets its best moment in [MOMENTS](../../tools/stills.ts), otherwise it is the stripe. When a new
   question needs more explaining than its hint, say it in [words.ts](../../src/server/agent/words.ts).
5. Give it a test in `test/skills.test.ts`, a row in [skills.md](../game/skills.md) and a row in
   [REGISTRY.md](../../REGISTRY.md).

A skill used on your own turn has an `active` part instead of a trigger. [hackNao](../../src/engine/skills/hack-nao.ts)
is the example, and also shows how to ask several players halfway.

To ask **yes or no**, offer a single option. It is already selected, so the player confirms or skips.

| A skill can also say | Example |
|---|---|
| that a passive costs a use, so it runs out and can be cancelled (`cost`) | [liDon](../../src/engine/skills/li-don.ts) |
| what cancels somebody else's skill (`counter`) | [batBai](../../src/engine/skills/bat-bai.ts) |
| that its owner hits from the bottom of the deck (`drawsFrom`) | [gatGio](../../src/engine/skills/gat-gio.ts) |
| that the host never gets it (`neverHost`), or that it hides behind others (`disguises`) | [liDon](../../src/engine/skills/li-don.ts) |
| that anything from one player to a few may be chosen (`atLeast`) | [daoLua](../../src/engine/skills/dao-lua.ts) |
| that more uses at once do more (`times`) | [quyNhap](../../src/engine/skills/quy-nhap.ts) |
| that using it costs more than one use, always or for some of its targets (`price`) | [latKeo](../../src/engine/skills/lat-keo.ts), [gatGio](../../src/engine/skills/gat-gio.ts) |
| that nobody can cancel it (`unstoppable`) | [chemDau](../../src/engine/skills/chem-dau.ts) |
| that another skill can do nothing to its owner (`immune`) | [chemDau](../../src/engine/skills/chem-dau.ts) |
| that something happens only the first time in a round, decided halfway (`first`) | [quayXe](../../src/engine/skills/quay-xe.ts) |
| what happens when a reaction is declined, cancelled or no longer possible (`otherwise`) | [beLai](../../src/engine/skills/be-lai.ts) |

It can also listen for two moments that are not events, because nothing changes on the table: `turnNext`, right before a turn, and
`battleNext`, right before two hands are compared in a battle or a duel.

## Trying it out

In a room on the computer the game is made on, the leader can choose which skill they are dealt, under *Thử kỹ năng*. A test
does the same with `gifts` in the rules.

## When it needs something the game cannot do yet

| It needs | Add | `npm run typecheck` then asks for |
|---|---|---|
| Something new to happen or to be shown | An event in [TableEvent](../../src/engine/table.ts) | What it does to the table, who may see it, how long it takes, what it looks like |
| A new power, such as starting a minigame | A method in [Ctx](../../src/engine/skill.ts) that sends an event | The effect itself |
| Another kind of thing to choose | A kind in [ChoiceSpec](../../src/engine/asks.ts) | What is legal, a random choice, how bots choose, the message format, the buttons |
| Another question halfway | A step in [PickAsk](../../src/engine/asks.ts) | The text on its button |

- [askEach](../../src/engine/skill.ts) asks several players at the same time and goes on when all have answered.
- A skill that gives points needs its own [PointReason](../../src/engine/table.ts). `minigame` is one.
- Something that everybody does at once, for some time and without choosing from a list, is a question that no browser may
  answer: [GameAsk](../../src/engine/asks.ts). The engine only learns the result. What went on in between belongs to the
  room, and [is not saved](flow-and-events.md#saving-a-match) with the match.
- [peekDeck](../../src/engine/skill.ts) shows its owner the next cards and waits until they have seen enough. That is a
  question too, with "go on" as its only answer, so bots and time running out need nothing special.
- A reaction can be skipped. A question halfway cannot, unless it is asked with [offer](../../src/engine/skill.ts). When time runs out
  its `fallback` is taken, or else chance decides.
- [Quỷ Nhập](../game/skills.md#quỷ-nhập) can make somebody use any skill. Every question that skill asks its owner goes to
  another player then, who cannot see the cards. So a question whose list of cards says something about them needs a `blind` one
  as well: [choVay](../../src/engine/skills/cho-vay.ts) is the example.
- Nobody is out of a round. Somebody who was dealt a Xì dách has stood, and
  [every skill works on them](../game/skills.md#true-for-all-of-them).
- The one exception is a [Xì bành](../game/rules.md#xì-bành). The engine takes its owner and their cards off every list of choices, and does not
  ask a question with nothing left on it ([#reachable](../../src/engine/match.ts)). A skill has to know two things: `askEach` may
  give back `undefined` instead of an answer, and a skill that changes a hand which is not on its list, above all its owner's, names it in
  `touches`. [ownHand](../../src/engine/skill.ts) is the usual one. A skill that hits others without listing them, like Án Tử, names them in `prey`.
- What [Xoá Sổ](../game/skills.md#xoá-sổ) has erased is off every list in the same place. A skill that takes a whole hand without asking goes through
  `loose`, which is the hand without those cards, and not `hand`. A question about a card that stays as it is and where it is says `inPlace`, like Giao Kèo's.
- If a missing choice would tell a secret to whoever has Quỷ Nhập, offer it in `unsaid`, like Chiếm Hữu.
- Not checked by the compiler, because not everything needs one: a line in the log
  ([describe](../../src/client/game/log.ts)) and a hint above the buttons ([#hint](../../src/client/game/controls.ts)).
