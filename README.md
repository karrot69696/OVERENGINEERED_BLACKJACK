# LastDeal

**Xì Dách Dị Năng.** Four-player blackjack where everyone picks a superpower and the dealer rotates. Runs in the browser,
in Vietnamese, on computers and phones held sideways.

It is a TypeScript rebuild of the C++ game that used to live here, which is still in the history as
[v1.0.0](https://github.com/karrot69696/OVERENGINEERED_BLACKJACK/tree/v1.0.0).

**Changing something?** [REGISTRY.md](REGISTRY.md) turns everyday words into names to search for, and the
[wiki](wiki/wikiIndex.md) says how everything behaves and why.

## Play it on your computer

Needs [Node.js](https://nodejs.org) 22.19 or newer.

```sh
npm install
npm run setup     # once: a local database, a secret for sign-in, and the git hook
npm run dev       # then open http://localhost:5173
```

Bots fill empty seats, so you can play alone. Phones and other computers on the same wifi can join: open the "Network"
address it prints there, or send them the link from the room. Google sign-in only works on `localhost`, so they play as
guests.

If a phone cannot open it: it has to be on the same wifi, and guest networks often keep devices apart. A browser that asks
for access to the local network needs a yes. The firewall of this computer has to let Node accept connections.

If every page stays empty after `vite.config.ts` changed, for instance after a `git pull`, press `r` and Enter where
`npm run dev` is running. Vite sometimes mixes up old and new files then.

## Add your art and music

Drop files into these folders. Nothing else to change.

- `src/client/assets/portraits/` for the portraits players and bots pick from ([details](src/client/assets/portraits/README.md))
- `src/client/assets/music/` for background music ([details](src/client/assets/music/README.md))

## Let an AI play

Every copy of the game is also an MCP server, at `/mcp`. In the lobby, **MỜI AI** has the address and a sentence to send to the AI. For
Claude Code and the game on your computer:

```sh
claude mcp add --transport http last-deal http://localhost:5173/mcp
```

Then tell it which room, for example "join room ABCDE on last-deal, be salty and speak Vietnamese". Apps that run in the cloud, like
claude.ai and ChatGPT, can only reach the published game. More in [AI players](wiki/server/ai-players.md).

## Put it online for free

Needs a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```sh
npx wrangler login
npm run deploy
node -p "require('crypto').randomBytes(32).toString('hex')" | npx wrangler secret put SESSION_SECRET
```

- The first deploy creates the database and asks before adding its tables: answer yes. If you have never used Workers, it
  also asks you to pick a name for your `workers.dev` address.
- The last line is needed once. It protects sign-in, and the game shows an error until it is set. Changing it later signs
  everyone out.
- The game is then at `https://lastdeal.<your-name>.workers.dev`. To publish changes, run `npm run deploy` again.
- Later deploys find the database again by its name. `wrangler.jsonc` needs no id.

The free plan covers roughly 400 full matches a day. See [what the free plan allows](wiki/server/hosting.md#what-the-free-plan-allows).

`npm run feedback` shows what players have said about the game on the results screen.

### Google sign-in (optional)

Without it everyone plays as a guest: no statistics or leaderboard, and the Google button is hidden.

1. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), create a project, then a client of type
   **Web application**.
2. Add these **Authorized redirect URIs**, with your own address in the first:
   - `https://lastdeal.<your-name>.workers.dev/api/auth/google/callback`
   - `http://localhost:5173/api/auth/google/callback`
3. On the **Branding** page, enter your address as the home page, and the same address with `/privacy` and `/terms` for the
   two policies. Leave the logo empty, because Google reviews those.
4. On the **Audience** page, press **Publish app**. Until then only test users you list can sign in.
5. Give the game the id and secret:
   ```sh
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```
   To use it locally as well, put both in `.dev.vars` and restart `npm run dev`.

The game asks Google only for a name and an account number, never an email address. Google blocks sign-in inside the
browsers built into Zalo, Messenger and similar apps, so people there play as guests or open the link in a normal browser.

## Tests

| Command | What it checks | Time |
|---|---|---|
| `npm run typecheck` | Types, including "did every new event and skill get handled everywhere?" | seconds |
| `npm test` | Rules, skills, rooms, and hundreds of simulated matches: no leaked cards, none lost, identical after a restart | 20 s |
| `npm run test:e2e` | The real server: sign-in, sockets, a full match, a race and both boards, two scripted AIs in a match, the database | 50 s |
| `npm run test:browser` | Real Chrome windows, some of them phones as on a wifi: four people in a match, one person against bots, one in the tutorial, two in each minigame. Needs Google Chrome, and a computer that is not busy with anything else. | 3 to 4 min |

The last two start their own server, and Vite allows only one per folder. So run them one at a time, and not next to
`npm run dev`.

The browser test can also play single stories: `npm run test:browser -- cuopNgoi tutorial`. They are called `match`, `bots`,
`tutorial`, and like the minigames.

`npm run stills` takes new pictures of the cutscenes for AIs to look at, after one of them has changed. It needs Chrome, too.

`npm test` also checks that the registry and the wiki still match the code.

## Later

Wrangler and Cloudflare's Vite plugin are kept on their current major versions. The next ones replace `wrangler.jsonc`
with a new format, and `npx cf migrate` converts it when you want to move.

## Credits

- Game design, rules, skills and the spirit of the announcer's lines come from
  [the C++ game](https://github.com/karrot69696/OVERENGINEERED_BLACKJACK/tree/v1.0.0). The code and art are new. All of
  it is under the [MIT licence](LICENSE), Copyright (c) 2026 karrot, except the font:
- Font: *LastDeal Pixel*, made for this game from [Jersey 10](https://fonts.google.com/specimen/Jersey+10) with the
  Vietnamese letters added. It uses the SIL Open Font License.

All licence texts are in `public/licenses/`.
