# Flow and events

The rules are one function you can read from top to bottom, in [Match](../../src/engine/match.ts). When a player must
decide something it stops and hands out a question. When the answer comes it goes on. People, bots and time running out
all answer the same way, so there are no phases to keep in step and no "waiting for…" flags.

```mermaid
flowchart LR
  flow["The round, as one function"] -- question --> who{"Who answers?"}
  who -- person --> submit["Only a legal answer counts"]
  who -- bot --> submit
  who -- "time is up" --> submit
  submit --> flow
  flow -- event --> apply["The table changes"]
  apply --> skills{"Does a skill react?"}
  skills -- "yes: more events, maybe a question" --> apply
  skills -- no --> flow
```

## Events

- Everything that happens is an event, from [TableEvent](../../src/engine/table.ts), and nothing else changes the table.
- The server and every browser run the same [applyEvent](../../src/engine/table.ts). A browser that has played every
  event is up to date, and is never sent a second copy.

## When skills react

After every action, the engine repeats this until nothing is left to do ([#settle](../../src/engine/match.ts)):

1. Take the next event and run the skills listening for it, in seat order from whoever's turn it is. What happens by itself
   goes before questions.
2. Pay any new Xì dách, Xì bành or Ngũ linh. A Xì bành that a skill has made does not wait for this step: it is paid as soon as
   that skill is done, before the next one that listens, and from then on nobody can touch it. Only a card that was just hit, or
   taken with Tiên Tri, can still be taken away first.
3. Compare every watched value with the last time, and run the skills whose value is different now.

So a card that is drawn, swapped and deflected in one go is **one** change to each hand, not three.

| A skill can listen for | Meaning | Example |
|---|---|---|
| [onEvent](../../src/engine/skill.ts) | Something happened | Đoạt Mệnh: someone hit |
| [onChange](../../src/engine/skill.ts) | Something is different now, whatever caused it | Vùng Ký Ức: my total changed |
| [Signal](../../src/engine/skill.ts), with `onEvent` | A moment that changes nothing on the table, so no browser hears of it | Quỷ Nhập: somebody's turn is about to start. Tiên Tri: my battle is |

- The condition is checked before the question **and** again before the effect. If something else changed it in between,
  the reaction is dropped and costs nothing.
- Paying for a skill and its effect are two steps, wherever it is used. In between, a skill with a
  [counter](../../src/engine/skill.ts) may cancel it: Tố Giác. An [unstoppable](../../src/engine/skill.ts) one goes straight on:
  Án Tử.
- Somebody in disguise listens twice, for the real skill and for the false one, whose code runs without telling them
  anything. See [a hidden skill](hidden-cards.md#a-hidden-skill).
- Whoever pays for a skill is not always the one who chooses: with [Quỷ Nhập](../game/skills.md#quỷ-nhập) the questions of a skill go
  to somebody else, and everything else about it stays with its owner. The question whether it reacts at all goes there too, if that
  costs a use.
- [Duyên](../game/skills.md#duyên) is not a skill that listens. It belongs to the card, and the engine follows it wherever a card leaves
  a hand ([#fatesIn](../../src/engine/match.ts)), so it works whoever holds the card and whatever took it. A new way to lose a card has
  to be added there.
- A [contract](../game/skills.md#giao-kèo) works the same way: who is paid stands on the card, and every way into the deck notes what is owed
  ([#owes](../../src/engine/match.ts)). It is paid once whatever took the card there is done. Putting one on a card is an answer to the question what to do
  in a turn, like hitting, and no use of a skill. Only if Quỷ Nhập forced the Giao Kèo is it a question halfway through that skill, for whoever did the forcing.
- Two skills that keep setting each other off stop the match with an error after 500 steps, instead of hanging it.

## Saving a match

- A room can be put to sleep at any moment. It keeps the start of the round and every answer since, and plays those back
  when it wakes. Chance comes from the saved state too, so the result is identical.
- What happens inside a [minigame](../game/minigames.md) is not an answer, only the score at its end is. So changing a course
  or how a cube moves never needs a new version. It changes what bots score, but their scores are kept as answers. A new
  minigame does not need one either, because which one is played is an answer as well.
- [ENGINE_VERSION](../../src/engine/match.ts) must go up when a change would make old answers play out differently.
  Rounds in progress are then dealt again, and points are kept. Forget it, and matches running while you publish break.
- A match keeps the points and times it started with, so new values count from the next match. A rule that did not exist
  yet gets its default.

## Decisions

- **One function instead of a state machine.** The original asked "are we there yet?" every frame, and every skill with a
  question needed its own waiting steps, spread over several files.
- **Skills watch values instead of causes.** The original checked "did this hand change?" in four places, and every new
  effect had to remember to do it too. Here a skill says what it watches, and no other code knows it exists.
