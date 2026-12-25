# Sound

- Every effect is made in code from tones and noise, and has a name in [SOUNDS](../../src/client/audio/sfx.ts).
- Something plays it with `sfx.play('name')`: [play](../../src/client/game/stage.ts) for what happens on the table,
  [Btn](../../src/client/ui/parts.tsx) for buttons, [Fuse](../../src/client/ui/hud.tsx) for the last five seconds.
- [REGISTRY.md](../../REGISTRY.md#sounds) lists every sound and when you hear it.
- To make one louder or quieter, change the `gain` numbers in its entry. Some are shared: Xì dách and Ngũ linh both play
  `jackpot`.
- A new skill needs a sound with the skill's own name. The compiler asks for it.
- The two big effects have sounds of their own on top of that: `chains`, `step` and `slash` for Chém Đầu, `sparkle` for Biến Hình.
- Browsers allow no sound before the first tap or key press. A finger counts when it lifts, not when it lands. An iPhone
  also stops the sound when you leave the page, and the next tap brings it back.
- Everyone sets the volume of effects and music for themselves.

## Using an audio file

Not built yet: only music plays from files today. To add it:

1. Put the file in `src/client/assets/sfx/`, the way music has its own folder.
2. Load it once into the audio context that [wakeAudio](../../src/client/audio/sfx.ts) makes, and let the entry in
   [SOUNDS](../../src/client/audio/sfx.ts) play it through the same volume control.
3. Nothing else changes: whoever calls `sfx.play('card')` gets the new sound.

- Trim the silence at the start, or the sound comes after the picture. Players download the file, so keep it small. `.mp3`
  plays everywhere.
- Only use sounds the owner may publish. The game is public.

## Someone goes over 21 (quắc)

It has no sound today, and it is a secret until the battle. The moment to play one is where the battle shows the verdict,
in [#fight](../../src/client/game/stage.ts). Any earlier, and everyone near the speaker knows the hand is dead. See
[rules](../game/rules.md#going-over-21-quắc).

## Music

Files dropped in [music](../../src/client/assets/music/README.md) play one after another, starting at a random one.
Without files there is no music and no slider for it.

## Decisions

- **Owner:** the owner supplies the music. Effects are made in code.
