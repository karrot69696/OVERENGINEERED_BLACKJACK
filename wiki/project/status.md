# Status

## Done

The whole game: rooms by link, four players or bots, every skill of the original and six more, two
[minigames](../game/minigames.md), a tutorial, sound, statistics, and a phone layout.

## Never tried for real

- Being online. It has never been published, so everything Cloudflare does only in the cloud is untested.
- Signing in with a real Google key.
- A real phone. Both kinds were imitated on a Mac, over its wifi address: Android in Chrome, the iPhone in Safari's
  engine.
- Firefox, and Windows.

## Waiting for the owner

| What | Until then |
|---|---|
| A Cloudflare account and a yes to publishing | The game runs on one computer and its wifi |
| A Google key | Everyone is a guest, without statistics |
| Portraits | Drawn stand-ins |
| Music | Silence between the effects |

## Not built

- Playing audio files as sound effects, see [sound](../client/sound.md#using-an-audio-file).
- Two more minigames. **Owner:** they come one after the other, each when the one before is approved. In both the server moves
  everyone, and may keep a timer for as long as the game lasts, which it does nowhere else.
  - *SỐT ĐẤT*: cubes slide from tile to tile. Every tile you cross is yours, also when it was somebody else's. Most tiles at the
    end win.
  - *CƯỚP NGÔI*: one crown lies in the arena, and wearing it earns points over time. Whoever touches the one who wears it stuns
    them for a moment and takes it. After that nobody can take it back for a short while. The crown makes you a bit slower.

## Where the game came from

It is a rebuild of a C++ game that lived in this repository before. That game is still in the history, with its own
[last version](https://github.com/karrot69696/OVERENGINEERED_BLACKJACK/tree/v1.0.0) and
[download](https://github.com/karrot69696/OVERENGINEERED_BLACKJACK/releases/tag/v1.0.0). The rules and its five skills
are the same, under [new names](../game/skills.md). The other six skills are new. No code or art was carried over.
