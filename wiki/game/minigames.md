# Minigames

[Mãi Là Anh Em](skills.md#mãi-là-anh-em) stops the round, and all four play one of these at the same moment. Chance decides
which one. Then the round goes on where it stopped: same turn, same cards.

| Game | How it goes |
|---|---|
| CHẠY NỢ `chayNo` | The cube runs by itself. Press to jump over spikes, onto stacks of chips and below signs |
| LÁCH LUẬT `lachLuat` | The cube flies by itself and falls. Every press is a beat of its wings, to get through the gaps in the columns |

In both, whoever got furthest when time is up is the best.

```mermaid
flowchart LR
  name["Its name and how to play"] --> count["3, 2, 1"] --> play["30 seconds"] --> results["Places and points"] --> round["Back to the cards"]
```

## True for all of them

- Everyone is a cube with their portrait on it. You see the others as faint cubes next to yours, and nobody can get in
  anybody's way.
- First, second and third place are worth 3, 2 and 1 points. Whoever is tied gets what the better place is worth, and the
  next place comes after all of them. So after two winners with 3 points each, the next one gets 1.
- Getting nowhere is worth nothing, whatever the place. Somebody who never pressed anything got nowhere.
- The points count at once, but a match can only be won [when its round is over](rules.md#winning).
- The 3 and the 30 seconds are the same in every room, whatever its waiting time. Everyone starts at the same moment, so a
  device that plays its animations fast has to wait for the others.
- [Bots](bots.md#in-a-minigame) play along. Spectators watch whoever is in front.
- Which keys work, and which do not: [controls](../client/controls-and-screens.md#in-a-minigame).

## Dropping out

- Nobody plays for somebody who is gone, not even a bot. The others play on, and whoever is not back when time is up has 0.
- Whoever comes back goes on from the last flag they passed, without the time they lost. What they had reached still counts.
- Somebody whose line drops while the page stays open keeps playing, because the cube obeys the page. As soon as the line is
  back it counts again, as if nothing had happened.
- A page that sleeps, on a locked phone for instance, does not steer. Its cube goes on from the last flag too.
- When everybody is gone, the match stops as always. The minigame starts over once somebody returns, on the same course.

## The course

- It comes out of one number that the server picks, so everyone has the same one. It gets harder the further it goes, and is
  longer than anyone can get.
- Speed never changes. So nobody can overtake somebody who does not crash, and 255 metres are the most there can be in CHẠY
  NỢ, 195 in LÁCH LUẬT.
- A crash costs 0.6 seconds and the way back to the last flag. Flags stand 21 to 44 metres apart.
- What counts is the furthest point ever reached, in whole metres. A gold line shows where that was.
- It can always be done without a crash. Every obstacle was tried with every jump there is, and in the tests somebody who
  knows the way runs one course after the other.
- It forgives a little: what hurts is smaller than it looks, and a press just before landing counts. In CHẠY NỢ a finger that
  stays down jumps again and again.

## Who moves what

- Your own page moves your cube, so it obeys at once on any connection. Twice a second it tells the server where it is.
- The server cannot tell whether somebody really played that well, only whether it is possible: nobody can be further than
  somebody who never crashes. So a modified browser can claim a perfect run, but no more. Places and points are the server's
  alone.
- Between two reports a page guesses that the others do what the course asks for, and corrects itself gently. Somebody who
  has been silent for 2.5 seconds turns pale and stops.
- What a bot does follows from the course and its seat. So every computer sees the same run, and nothing has to be sent.

## Trying them out

With `npm run dev`, the room leader has one more switch in the lobby, *Thử trò chơi*. It deals them the skill in every round,
for a game at random or always the same one. The published game has no such switch, and its server ignores the message.

## Adding a game

- Its id goes into [MINIGAME_IDS](../../src/engine/minigames/index.ts), and `npm run typecheck` names most of the rest.
- [Course](../../src/engine/minigames/course.ts), [Runner](../../src/engine/minigames/runner.ts) and
  [pilotFor](../../src/engine/minigames/pilot.ts) are for games in which everybody runs their own way. The curtain, the
  countdown, the clock, the ranking and the results in [minigame/](../../src/client/game/minigame/) are for every game.

## Decisions

- **Owner:** one random game for all four, the owner of the skill included. A countdown of 3 seconds, 30 seconds of play, the
  results, and the round goes on exactly where it stopped. 3, 2 and 1 points, and tied players share the higher reward.
- **Owner:** the cube with the portrait, touch and keyboard, and bots who play too.
- **Owner:** somebody who is disconnected scores 0 and never holds up the game.
- **Owner:** the server sends one number for the course, every browser runs its own cube, and the server only checks what is
  possible. Whoever crashes goes back to the last flag, and the furthest distance wins.
- **Owner:** art and names of our own, none from the games that gave the idea.
- **Owner:** 0 metres earn nothing, no bot takes over, the waiting time changes nothing here, and a minigame that everybody
  left starts over.
- **Owner:** 15 points still win, although a minigame gives away about 6. Matches between bots now take 4.3 rounds instead of
  5.2.
- The course has to be hard enough that two perfect runs are rare, because they are a tie.
- Speeds, the length of a jump, what a crash costs and how far flags are apart are details that nobody has asked for.
