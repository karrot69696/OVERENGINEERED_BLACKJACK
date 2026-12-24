# Minigames

[Mãi Là Anh Em](skills.md#mãi-là-anh-em) stops the round, and all four play one of these at the same moment. Chance decides
which one. Then the round goes on where it stopped: same turn, same cards.

| Game | How it goes | The best one |
|---|---|---|
| CHẠY NỢ `chayNo` | The cube runs by itself. Press to jump over spikes, onto stacks of chips and below signs | got furthest |
| LÁCH LUẬT `lachLuat` | The cube flies by itself and falls. Every press is a beat of its wings, to get through the gaps in the columns | got furthest |
| SỐT ĐẤT `sotDat` | Cubes slide over a plan of building plots. Every plot you cross is yours, also when it was somebody else's | has the most plots |

The first two are **races**: everyone runs the same course, on their own. The third is played on **one board**, where one can
take something from another.

```mermaid
flowchart LR
  name["Its name and how to play"] --> count["3, 2, 1"] --> play["30 seconds"] --> results["Places and points"] --> round["Back to the cards"]
```

## True for all of them

- Everyone is a cube with their portrait on it, and cubes never get in each other's way.
- First, second and third place are worth 3, 2 and 1 points. Whoever is tied gets what the better place is worth, and the
  next place comes after all of them. So after two winners with 3 points each, the next one gets 1.
- A score of 0 is worth nothing, whatever the place. Somebody who never touched the controls has 0.
- The points count at once, but a match can only be won [when its round is over](rules.md#winning).
- The 3 and the 30 seconds are the same in every room, whatever its waiting time. Everyone starts at the same moment, so a
  device that plays its animations fast has to wait for the others.
- [Bots](bots.md#in-a-minigame) play along. Spectators watch, in a race whoever is in front.
- Which keys work, and which do not: [controls](../client/controls-and-screens.md#in-a-minigame).

## Dropping out

- Nobody plays for somebody who is gone, not even a bot. The others play on, and whoever is not back when time is up has 0.
- **In a race**, whoever comes back goes on from the last flag they passed, without the time they lost. What they had reached
  still counts. Somebody whose line drops while the page stays open keeps playing, because the cube obeys the page, and as
  soon as the line is back it counts again. A page that sleeps, on a locked phone for instance, does not steer. Its cube goes
  on from the last flag too.
- **On the board**, a cube that nobody steers slides straight on to the edge and stays there. Its plots stay its own until
  somebody crosses them. Nobody can turn while their line is down.
- When everybody is gone, the match stops as always. The minigame starts over once somebody returns, on the same course or on
  an empty board.

## The course of a race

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

## The board

- 15 by 9 plots, the same way up for everyone. Each starts in a corner of their own.
- Time goes in beats, six in a second. In every beat every cube moves by one plot, always straight on until it is told to turn.
- Whoever arrives on a plot has it. When several arrive on it in the same beat, it stays as it was.
- The edge stops a cube until its player chooses another way. Nobody can turn into the edge.
- A turn happens in the next beat. Two more can wait behind it, so a quick "up, left" turns around into the next lane.
- The first way can be chosen during the countdown, and changed until just before the start.

## Who moves what

**In a race** your own page moves your cube, so it obeys at once on any connection. Twice a second it tells the server where
the cube is.

- The server cannot tell whether somebody really played that well, only whether it is possible: nobody can be further than
  somebody who never crashes. So a modified browser can claim a perfect run, but no more. Places and points are the server's
  alone.
- Between two reports a page guesses that the others do what the course asks for, and corrects itself gently. Somebody who
  has been silent for 2.5 seconds turns pale and stops.
- What a bot does follows from the course and its seat. So every computer sees the same run, and nothing has to be sent.

**On the board** the server moves everyone. A page only says "in this beat I turn left".

- The board follows from everybody's turns and from nothing else. So the server sends the turns only, and every page works out
  the same board with the same code, [Arena](../../src/engine/minigames/arena.ts). Who has how many plots in the end is what
  the server worked out itself. A modified browser can steer like a bot, but it cannot be faster or anywhere else.
- Your own turns happen on your page at once. The server lets a turn count for the beat it was made in, as long as it hears of
  it within 4 beats, two thirds of a second. A later one counts from the first beat that is still open, and your cube slides
  over to where it belongs.
- On your page the others go straight on until the news of a turn arrives, and then slide over. That is why a plot turns into
  their colour only when they are nearly on it, and into yours sooner.
- What a bot does follows from the board as it was 5 beats before. No turn can come late enough to change that, so bots never
  take back a move, and nothing has to be sent about them.

## Trying them out

With `npm run dev`, the room leader has one more switch in the lobby, *Thử trò chơi*. It deals them the skill in every round,
for a game at random or always the same one. They have the first turn of the match, and nobody gets Bắt Bài, which could cancel
it. The published game has no such switch, and its server ignores the message.

## Adding a game

- Its id goes into [RACE_IDS](../../src/engine/minigames/index.ts) or [ARENA_IDS](../../src/engine/minigames/index.ts), and
  `npm run typecheck` names most of the rest.
- [Course](../../src/engine/minigames/course.ts), [Runner](../../src/engine/minigames/runner.ts) and
  [pilotFor](../../src/engine/minigames/pilot.ts) are for races. [Arena](../../src/engine/minigames/arena.ts),
  [grid.ts](../../src/engine/minigames/grid.ts) and [rivalTurn](../../src/engine/minigames/rival.ts) are for the board.
- On the page, a [Contest](../../src/client/game/minigame/contest.ts) knows how the game stands and a
  [Scene](../../src/client/game/minigame/show.ts) draws it. The curtain, the countdown, the clock, the ranking and the results
  are there for every game.

## Decisions

- **Owner:** one random game for all four, the owner of the skill included. A countdown of 3 seconds, 30 seconds of play, the
  results, and the round goes on exactly where it stopped. 3, 2 and 1 points, and tied players share the higher reward.
- **Owner:** the cube with the portrait, touch and keyboard, and bots who play too.
- **Owner:** somebody who is disconnected scores 0 and never holds up the game.
- **Owner:** in a race the server sends one number for the course, every browser runs its own cube, and the server only checks
  what is possible. Whoever crashes goes back to the last flag, and the furthest distance wins.
- **Owner:** on the board you own the tiles you move over, you can take those of others, and most tiles at the end win. The
  server moves everyone.
- **Owner:** art and names of our own, none from the games that gave the idea.
- **Owner:** a score of 0 earns nothing, no bot takes over, the waiting time changes nothing here, and a minigame that everybody
  left starts over.
- **Owner:** 15 points still win, although a minigame gives away about 6. Matches between bots now take 4.3 rounds instead of
  5.2.
- The course has to be hard enough that two perfect runs are rare, because they are a tie.
- The server does not send the board six times a second, although it might: turns are far fewer, and nobody has to wait for an
  answer to see their own cube obey.
- Speeds, the length of a jump, what a crash costs, how far flags are apart, the size of the board, cubes that slide through each
  other, and what happens when two arrive in the same beat are details that nobody has asked for.
