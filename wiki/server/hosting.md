# Hosting

The game runs on Cloudflare's free plan. How to publish it is in the [README](../../README.md).

- Pages, art and music are plain files, served without limit.
- One Worker handles sign-in, new rooms, the leaderboard and the [calls of AIs](ai-players.md). Each room is a Durable Object. Accounts and results are in
  a D1 database.

## What the free plan allows

Per day, counted from 07:00 in Vietnam. Past a limit the game gives errors until then. It never sends a bill.

| Limit | Allowance | A match with four people uses |
|---|---|---|
| Writes to room storage | 100,000 | about 320, so roughly **300 matches a day** |
| Requests | 100,000 | about 60. Twenty messages count as one |
| Time rooms are awake | 13,000 GB-s | a few seconds. A sleeping room costs nothing. |
| Writes to the database | 100,000 | about 20 |

The first row was measured with simulated matches, minigames included. A race with four people takes about 260 messages and 10
writes, a game on the board about 200 and 7, but a match with minigames is over sooner. All of this is for a match to 15 points. One to 30 takes
nearly twice as long, and one to 10 two thirds of the time.

An [AI](ai-players.md) needs 20 to 50 requests for a match, one per call, and everything it does is saved as seldom as what a person does.
So matches with AIs do not write more, and a day has room for more than a thousand of them in requests. What takes the time in a call is
done by the Worker, which has 10 ms for each. A call takes about half of that, and the first one after a pause about 20 ms, which
Cloudflare lets pass when it is rare.

Limits: [rooms](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[database](https://developers.cloudflare.com/d1/platform/pricing/),
[files](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

## What would stop it being free

- A timer in the room (`setTimeout`, `setInterval`), or messages the server sends on its own to keep a line alive. Both
  keep the room awake. There is one timer, which saves [a minigame](rooms.md#a-room-that-is-interrupted), and it is only set
  while one is being played.
- Saving more often than once per answer. In a [minigame](../game/minigames.md) news comes up to 24 times a second, so it is
  saved every 5 seconds only.

## Decisions

- **Owner:** free hosting, and a server in TypeScript.
- **Owner:** [minigames](../game/minigames.md) may use a timer in the room, but only while one is being played. Half a minute
  awake costs about 4 GB-s, so three thousand of them fit into a day.
- **Cloudflare** because its free plan never sleeps, and because a room that is one object needs no locks. Render's free
  servers sleep after 15 minutes, Fly.io has no free plan for new accounts, and playing browser to browser would let one
  player read everyone's cards.
- **PixiJS** for the table, because cards need a mesh that bends. Phaser 4 has none any more, and a full 3D engine is far
  bigger. **React** for menus and text, where the browser already handles forms, scrolling and screen readers.
