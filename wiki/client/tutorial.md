# Tutorial

HƯỚNG DẪN CHƠI in the menu opens it, and `/huong-dan` links straight to it. It needs no name, no room and no server. A
coach above the buttons says what happens and which one to press.

| | What the player does | What they learn |
|---|---|---|
| **Round 1**, the bot is host | 9, hit 15, hit 21, stand. The host hits, goes over 21 and battles them | Hand value, hit, non, stand, quắc, the host, battles, +2 |
| **Round 2**, the player is host | Chí Mạng sends them a 9 and they are over 21. Giả Kim Thuật gives it back. They hit and go over again, give back both small cards, and draw an ace next to their king | Skills, going over 21 is not the end, Xì dách, +3 |
| **Last panel** | | The match ends when everyone has been the host equally often and somebody has 15 points, and the highest score wins |

## How it works

- It is the real game: the same rules, table and buttons as a match. [Lesson](../../src/client/game/lesson.ts) takes the
  place of the server, stacks the deck and plays the bot.
- Only the move being taught is allowed, so the story always ends the same way. When the player may choose, as with the two
  small cards, both choices lead to the same place.
- There is no clock. The coach waits until everything has been shown, and the player reads at their own speed.
- Skills are hidden in round 1, so there is less to look at.
- The coach's words are in [LESSON](../../src/client/i18n/lesson.ts). The numbers in them are those of the stacked cards:
  change both together. `test/screen.test.ts` plays the whole tutorial and compares them.

A change to the rules can break the story, and then that test fails too.

## Decisions

- **Owner:** two players, these two rounds in this order, and one last panel about how to win.
- Giả Kim Thuật is used three times and not two, because a Xì dách has exactly two cards.
- The second round stops at the Xì dách, before the host's battle. Battles were taught in the first.
