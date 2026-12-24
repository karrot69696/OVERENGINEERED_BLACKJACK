# Table and animation

```mermaid
flowchart LR
  server["Events from the server"] --> queue["Queue, played one at a time"]
  queue --> show["show: where everything belongs now"]
  queue --> play["play: the drama for this event"]
  show --> springs["Springs carry it there"]
  play --> effects["Shouts, sparks, shake, sound"]
```

- [Game](../../src/client/game/game.ts) keeps the browser's copy of the table and plays the queue.
  [Stage](../../src/client/game/stage.ts) draws the table with PixiJS. Buttons and text on top are React, in `ui/`.
- [show](../../src/client/game/stage.ts) says where every card and portrait belongs. [play](../../src/client/game/stage.ts)
  adds the effects of one event. Because of that split, an interrupted animation never leaves a card in the wrong place.
- Nearly all movement is a [Spring](../../src/client/game/spring.ts), which is what makes things bounce.
  [juice](../../src/client/game/slab.ts) is the small wobble that says "this one".
- Every card and portrait is a [Slab](../../src/client/game/slab.ts): flat pixel art on a mesh that tilts, flips and bends in
  real perspective, catches light and throws a shadow. Boosted cards shimmer. Cards going back to the deck burn up.
- The table is drawn in "art pixels", at least 640 × 360 of them, scaled up in crisp steps.
- The next player sits on your right, as in Sanguosha. Spectators see the table from seat 1.

## Numbers and words come after the picture

A number that changes too early gives away what the animation is about to show. So your total waits until your cards have
landed, however slow the device. A log line appears when its event is over, and nobody is stamped QUẮC while a battle plays.

## Where to change a look

| To change | Go to |
|---|---|
| How much things bounce | [juice](../../src/client/game/slab.ts), [Spring](../../src/client/game/spring.ts) |
| How long something takes | [durationOf](../../src/protocol/pacing.ts). The server waits for it too, see [time](../protocol/messages-and-time.md#time) |
| Shouts, sparks, beams, confetti, screen shake | [play](../../src/client/game/stage.ts), [Fx](../../src/client/game/fx.ts) |
| The stripe with the hero when a skill is used | [#cutIn](../../src/client/game/stage.ts) |
| A battle | [#battleSigns](../../src/client/game/stage.ts), [#fight](../../src/client/game/stage.ts) |
| The player cards: beads, stamps, name, crest | [SeatView](../../src/client/game/seatView.ts) |
| Where things are placed | [layout.ts](../../src/client/game/layout.ts) |
| The swirling background and its colours | [MOODS](../../src/client/game/background.ts) |

## Decisions

- **Owner:** the background takes its swirl from Balatro. The table is laid out like Sanguosha, with player cards that
  show skill, points and name.
- **Owner:** 8-bit pixel art, bouncy, and cards that move as if they were 3D.
