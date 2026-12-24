# Hosting

The game runs on Cloudflare's free plan. How to publish it is in the [README](../../README.md).

- Pages, art and music are plain files, served without limit.
- One Worker handles sign-in, new rooms and the leaderboard. Each room is a Durable Object. Accounts and results are in
  a D1 database.

## What the free plan allows

Per day, counted from 07:00 in Vietnam. Past a limit the game gives errors until then. It never sends a bill.

| Limit | Allowance | A match with four people uses |
|---|---|---|
| Writes to room storage | 100,000 | about 250, so roughly **400 matches a day** |
| Requests | 100,000 | about 25 |
| Time rooms are awake | 13,000 GB-s | a few seconds. A sleeping room costs nothing. |
| Writes to the database | 100,000 | about 20 |

The first row was measured with simulated matches. Limits: [rooms](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[database](https://developers.cloudflare.com/d1/platform/pricing/),
[files](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

## What would stop it being free

- A timer in the room (`setTimeout`, `setInterval`), or messages the server sends on its own to keep a line alive. Both
  keep the room awake.
- Saving more often than once per answer.

## Decisions

- **Owner:** free hosting, and a server in TypeScript.
- **Cloudflare** because its free plan never sleeps, and because a room that is one object needs no locks. Render's free
  servers sleep after 15 minutes, Fly.io has no free plan for new accounts, and playing browser to browser would let one
  player read everyone's cards.
- **PixiJS** for the table, because cards need a mesh that bends. Phaser 4 has none any more, and a full 3D engine is far
  bigger. **React** for menus and text, where the browser already handles forms, scrolling and screen readers.
