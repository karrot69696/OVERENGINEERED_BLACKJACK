# LastDeal

Four-player Xì Dách (Vietnamese blackjack) with skills, played in the browser. TypeScript everywhere, on Cloudflare's free
plan: one Durable Object per room runs the rules, the browser draws what it is told.

## Before you change anything

1. **[REGISTRY.md](REGISTRY.md)** turns the request into the names the code uses. Requests come in Vietnamese, slang and
   old names ("quay xe", "quắc", "the bouncy card"), so look the words up before you search.
2. **[wiki/wikiIndex.md](wiki/wikiIndex.md)** says which page explains the part you are about to touch. Read that page.
   Decisions marked **Owner** were made by the owner: ask before changing them.

## Updating the wiki is part of the change

A heavy change is not finished until the wiki says the same as the code, **in the same commit**. A change is heavy when:

- a player would notice it: rules, points, times, skills, what is shown or heard and when, screens, controls,
- it adds, removes or gives a new meaning to an event, question, message, setting or table in the database,
- it touches how matches are saved, who may see a card, what happens when someone leaves, sign-in or hosting,
- or a decision in the wiki no longer holds.

A fix that makes the code do what the wiki already says needs no change there.

- Behaviour and decisions only, in the present tense. No code retold, no line numbers. Delete what stopped being true.
- When the owner decides something, write it down as a decision marked **Owner**.
- A new skill, event, sound or word people will use gets a row in REGISTRY.md.
- `npm run registry` refreshes the line numbers and checks every link. Run it once your change is complete, not after each edit. The
  tests and every commit run it too. When it reports a problem, fix the row or the page it names.

## Commands

| | |
|---|---|
| `npm run typecheck` | After adding an event, skill or question, it names the places that must handle it. The optional ones are in [new-skill.md](wiki/engine/new-skill.md) |
| `npm test` | Rules, skills, rooms, simulated matches, registry. Seconds. |
| `npm run test:e2e` | After changing the server or the messages |
| `npm run test:browser` | After changing the screen or controls. Needs Chrome. |

The last two start their own server, and Vite allows one per folder. If `npm run dev` is running, do not stop it: copy the
folder without `.wrangler` and `.dev.vars`, run `npm run setup` there, and test in the copy.

## Always

- Never send a browser a card its player may not see, or a skill that is still in disguise.
- Every word the player reads is Vietnamese. New ones go into `src/client/i18n/`.
- Hosting stays free, and the server stays TypeScript.
- Raise `ENGINE_VERSION` when old answers would play out differently.
- `npm run deploy` publishes the game to everyone. Only when the owner asks.
