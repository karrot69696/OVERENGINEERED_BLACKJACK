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
- A page in the background draws nothing, but the match goes on. When its player comes back, what they missed is skipped and
  the table appears as it is now.
- The table is drawn in "art pixels", at least 640 × 360 of them, scaled up in crisp steps.
- The next player sits on your right, as in Sanguosha. Spectators see the table from seat 1.

## Reading the table

| You see | It means |
|---|---|
| ĐANG CÓ LƯỢT, floating slowly over someone and pointing at them | It is their turn. A chance to react is not a turn. |
| A bar under a name, burning from green to red | They are being asked something, and this is their time. A bot's bar is only for show: it answers at once. |
| A twisted gold frame with a crown and rubies | The host |
| The number on a player card | Their points. The closer to 15, the harder it glows and beats and the more sparks it throws. From 15 on it is red. |
| +3 or −3 in the lower left corner of a card | Points a skill added or took. That corner is never covered by the next card. A card that gained shimmers as well. |
| A red cross and a 0 on a card | [Xoá Sổ](../game/skills.md#xoá-sổ) struck it out |
| A card in pink and gold, or a violet back with a star | A [fake ace](../game/skills.md#biến-hình) |
| A strip of yellow paper on a forehead | A talisman: somebody else decides what this player does first |
| A heart beside a portrait | A crush. Only its owner sees it until it is out in the open |
| Crossed swords beside two portraits | They have a duel to settle after the last battle |
| A scythe stuck in the middle of the table | Somebody loses a card before the host's first battle |
| 27 → 13, or TÍNH NỬA over hidden cards | Only half of this hand counts, see [Quyết Đấu](../game/skills.md#quyết-đấu) |

- **A new round** begins with its host. Their portrait comes to the middle, grows, is crowned, gets a joke, and goes back to
  its seat in the gold frame. Then everyone picks, and all four
  turn into the girl of their skill in the same flash, with its name beside them.
- **Chí Mạng's three cards** are held up in the middle for their owner, over a darkened table, until they press BỎ QUA. After
  that the ranks stay as small numbers next to the deck, with a question mark for a card that went on top since.
- **Lừa Đảo's cards** lie face-down in the middle of the table. Whoever chooses sees them large, open and with names. The one
  they take is held up for everyone, and the rest is mixed as a pile before it is dealt back.
- **Tiên Tri's two cards** are held up the same way. Above each it says whether it goes on top or to the bottom, and the one on the
  left comes first. Tapping a card sends it to the other place.
- **Quyết Đấu** shows itself the way a host is crowned: the portrait steps forward with the false skill, somebody smells a
  rat, and it turns into the real one. Buttons, totals and panels stay out of the way until it is over.
- **Where a card comes from** can be seen: a hit from the bottom slides out from under the deck, and a card put on top lands on
  it instead of burning up.

## Chém Đầu

- Before the host's first battle the table goes dark, chains rattle at the edges, and her portrait slides in. She steps out of it as
  a small figure with a scythe on her shoulder and butterflies behind her, walks past everyone who could be hit, in seat order,
  and stops at each for the same time.
- Every card of the player she stands at is lit alike. Your own skill panel makes room for her while she is there.
- Nobody can tell who is hit until she has passed them all. Then a scythe appears above everyone who is, and all of them swing
  at once. Everything stands still for a moment, the table shakes, and the cards fly to the middle, face-up.
- Until the blades come down the cut cards stay in their hands on screen, and totals do not move, although the browser knows
  better.
- If her own player is hit she turns around and does it herself. If nobody is, she shrugs and leaves.
- She takes 4.8 seconds for two players as for four. The cards that replace the cut ones are dealt after that, face-down,
  and only then does her player get to choose one of the cut ones. A chain pulls it to their hand.

## Biến Hình

- Her portrait pops up, the wand swings, and a ribbon of stars finds its way to the hand. The ace spins in the air, bursts into
  stars and lands. It takes a second and a half.
- The ace looks like none of the 52: pink, violet and gold, with a star, bows on the corners, a slow shimmer and a light behind it.
  Its back has a star as well and glows less, because everyone may know that it is there.
- When it would have to go into the deck, it breaks into stars.

## Less motion

For somebody whose device asks for less motion, these two fade instead of flying about: a picture that comes and goes, a red
line around the cards that are cut, and an ace that simply appears. It takes the same time, so nobody waits longer or shorter.
The screen does not shake for them unless they switch that on.

## During a minigame

- A curtain of diamonds falls over the table and lifts again over the game. After the results it does the same the other way
  round. Behind it the table is not even drawn, so a slow phone has everything it can do for the game.
- Everyone has the colour of their place at your table: you are gold, and from your right on blue, pink and green. In a race your
  own cube is in front and in full colour, and the others are faint. For spectators nobody is.
- On the board nobody is faint, because everybody matters. Your own cube is the one with the arrow.
- Every plot carries the suit of its owner too, for whoever cannot tell the colours apart, and jumps when it changes hands. Taking
  several in a row from others is a SANG TÊN!
- The crown flies from head to head. Rays turn around its new wearer as long as nobody can take it, and flicker before they go
  out. Whoever has been robbed sways, with stars around their head. The wearer does not stop dead before a rest but slows down,
  and ducks to get going again.
- What happens to you there is said in big letters: LÊN NGÔI! when you take the crown from the floor, SOÁN NGÔI! from somebody
  else, and MẤT NGÔI! when it is gone. They stay on the board, and look for a spot where they hide neither cube.
- A cube follows the server's idea of time and never the drawing. A device that draws fewer pictures sees the same run.
- The results go from the last to the first. Everyone stands on as many chips as they got points, and the winner is ANH CẢ.
- Nothing is drawn after the games that gave the idea. The course is a casino at night: spades, chips and signs, and for flying
  the columns of a courthouse. One board is a plan of building plots, spread out on the green cloth of the table. The other is
  the floor of a palace, with the star of a Đông Sơn drum in it.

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
| The player cards: gold frame, beads, stamps, name, uses, time bar | [SeatView](../../src/client/game/seatView.ts) |
| The points and their glow | [ScoreChip](../../src/client/game/scoreChip.ts) |
| ĐANG CÓ LƯỢT | [TurnTag](../../src/client/game/turnTag.ts) |
| The host's entrance | [#enthrone](../../src/client/game/stage.ts) |
| Chí Mạng's three cards | [#holdUp](../../src/client/game/stage.ts) |
| Lừa Đảo's pool | [#chooseFromPool](../../src/client/game/stage.ts), [#shuffle](../../src/client/game/stage.ts), [poolSpots](../../src/client/game/layout.ts) |
| Points moving from card to card | [#lend](../../src/client/game/stage.ts) |
| Quyết Đấu showing itself | [#unmask](../../src/client/game/stage.ts) |
| How long each part of the two big effects takes | [EFFECTS](../../src/protocol/pacing.ts) |
| Chém Đầu's walk, chains, blades and butterflies | [Reaper](../../src/client/game/reaper.ts), [#execute](../../src/client/game/stage.ts) |
| Biến Hình's cast, the look of the ace | [#conjure](../../src/client/game/stage.ts), [starFace](../../src/client/game/art/cards.ts), [#glitter](../../src/client/game/cardView.ts) |
| Pictures of a scythe, a chain, a wand, a talisman, and Chém Đầu's small figure | [props.ts](../../src/client/game/art/props.ts) |
| A minigame: curtain, title, countdown | [Show](../../src/client/game/minigame/show.ts) |
| The course as it is drawn, the camera, sparks | [Track](../../src/client/game/minigame/track.ts) |
| The board as it is drawn, the arrow, streaks | [Field](../../src/client/game/minigame/field.ts) |
| Their pictures: spades, chips, columns, city, clouds, plots | [art.ts](../../src/client/game/minigame/art.ts) |
| The cubes: how they turn, squash, flap and fall | [Cube](../../src/client/game/minigame/cube.ts) |
| Its clock and ranking, its results | [board.ts](../../src/client/game/minigame/board.ts), [Podium](../../src/client/game/minigame/podium.ts) |
| Where things are placed | [layout.ts](../../src/client/game/layout.ts) |
| The swirling background and its colours | [MOODS](../../src/client/game/background.ts) |

## Decisions

- **Owner:** the background takes its swirl from Balatro. The table is laid out like Sanguosha, with player cards that
  show skill, points and name.
- Every other diamond of the background is dark, as in the pictures of the girls.
- **Owner:** 8-bit pixel art, bouncy, and cards that move as if they were 3D.
- **Owner:** everyone's time bar is visible, the points glow harder the higher they get, the host comes to the middle of the
  table and has a gilded frame, and a floating tag points at whoever's turn it is.
- **Owner:** altered cards keep their number while face-down, Quyết Đấu shows itself with a big banner, and a halved hand
  always shows both numbers.
- **Owner:** what Chém Đầu and Biến Hình look like, as written above, with at most two bright flashes a second.
- Only she leaves her frame, because a framed picture that slides along does not look like somebody walking. The figure is drawn in
  code after her picture, and faces the player she stands at.
