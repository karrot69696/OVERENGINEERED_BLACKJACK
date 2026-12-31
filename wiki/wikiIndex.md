# LastDeal wiki

Start here, then follow one link. This page says where to look. The pages say how things behave and why.

Is the request in everyday words, like "fix quay xe" or "the bouncy card sound"? Look the words up in
[REGISTRY.md](../REGISTRY.md) first. It gives the names the code uses, the exact lines, and the page that covers them.

```mermaid
flowchart LR
  subgraph browser [Browser]
    ui["Buttons, menus, text (React)"]
    game["Event queue"]
    stage["Table and cards (PixiJS)"]
    game --> stage
    game --> ui
  end
  subgraph cloudflare [Cloudflare, free plan]
    worker["Worker: sign-in, new rooms, leaderboard"]
    room["Room: one per code, runs the engine and the bots"]
    db[("Database: accounts, finished matches")]
    room --> db
    worker --> db
  end
  ai["AI apps"] -- "MCP" --> worker
  worker -- "holds the line for an AI" --> room
  browser <-- "WebSocket: choices up, events down" --> room
  browser -- "HTTPS" --> worker
```

## game/ — what players experience

| To find out | Read |
|---|---|
| How a round goes, what scores, who wins, how long you get to answer | [rules.md](game/rules.md) |
| What each skill does, its limits, and what happens when skills meet | [skills.md](game/skills.md) |
| The minigames of Vũ Hội: how to play, who wins, dropping out, cheating, trying them out | [minigames.md](game/minigames.md) |
| What bots do and what they can see | [bots.md](game/bots.md) |

## engine/ — how the rules run

| To find out | Read |
|---|---|
| How a round is played as code, what an event is, when skills get to react, how a match is saved | [flow-and-events.md](engine/flow-and-events.md) |
| Who may know which card or hidden skill, and how that is kept | [hidden-cards.md](engine/hidden-cards.md) |
| How to add a skill, an effect, an event or a new kind of question | [new-skill.md](engine/new-skill.md) |

## protocol/ — what browser and server share

| To find out | Read |
|---|---|
| What is sent, when a clock starts, how long animations take, what happens on a bad connection | [messages-and-time.md](protocol/messages-and-time.md) |

## server/ — rooms, accounts, hosting

| To find out | Read |
|---|---|
| Seats, leader, spectators, dropping out, coming back, when a room closes | [rooms.md](server/rooms.md) |
| Guests, Google sign-in, statistics, leaderboard, feedback, results that fail to save | [accounts-and-results.md](server/accounts-and-results.md) |
| AI players: inviting one, what it sees and may do, personalities, what happens when it is slow | [ai-players.md](server/ai-players.md) |
| Why Cloudflare, what the free plan allows, what would break it | [hosting.md](server/hosting.md) |

## client/ — what is on screen and what you hear

| To find out | Read |
|---|---|
| Table layout, how events become animation, how cards move | [table-and-animation.md](client/table-and-animation.md) |
| Buttons, picking cards and players, keys, screens, chat, settings | [controls-and-screens.md](client/controls-and-screens.md) |
| What the tutorial teaches, and how it plays the same way every time | [tutorial.md](client/tutorial.md) |
| Sound effects, using an audio file, music, reading the chat out loud | [sound.md](client/sound.md) |
| Portraits, the girls of the skills, card faces, icons, colours, fonts, Vietnamese text | [art-and-text.md](client/art-and-text.md) |

## project/

| To find out | Read |
|---|---|
| What is finished, what was never tried, what only the owner can supply, where the game came from | [status.md](project/status.md) |
| How to run, test and publish it | [README](../README.md) |

## Writing here

- Only **behaviour** and **decisions**, in the present tense, with a diagram where it helps. The code explains itself.
- A decision marked **Owner** was made by the owner: ask before changing it. When the owner decides something new, write it
  down with that mark. The others can change, with a reason.
- One page owns a fact, and other pages link to it.
- Name code by linking the file: `[isLegal](../../src/engine/asks.ts)`. Line numbers live only in REGISTRY.md.
- When something stops being true, delete it. Do not add a correction below it.
- A new page needs a row above. `npm run registry` checks that, and every link.
