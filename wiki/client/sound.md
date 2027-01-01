# Sound

- Every effect has a name in [SOUNDS](../../src/client/audio/sfx.ts), and there it is [made in code](#the-sounds-made-in-code). If the owner has
  recorded it, [the recording](#the-owners-recordings) plays instead.
- Something plays it with `sfx.play('name')`: [play](../../src/client/game/stage.ts) for what happens on the table,
  [Btn](../../src/client/ui/parts.tsx) for buttons, [Fuse](../../src/client/ui/hud.tsx) for the last five seconds.
- [REGISTRY.md](../../REGISTRY.md#sounds) lists every sound and when you hear it.
- To make one louder or quieter, change its `volume` in `sounds.json` if it is a recording, or else its number in `EVEN`. Some are shared: Xì dách, Xì bành and Ngũ linh all play
  `jackpot`.
- A new skill needs a sound with the skill's own name. The compiler asks for it.
- The two big effects have sounds of their own on top of that: `chains`, `step` and `slash` for Án Tử, `sparkle` for Biến Hình.
- Browsers allow no sound before the first tap or key press. A finger counts when it lifts, not when it lands. An iPhone
  also stops the sound when you leave the page, and the next tap brings it back.
- **Tố Giác's girl** has nine that nobody made in code, because the owner makes them: `cuffThrow`, `cuffSnap` and `cuffPull` when she fetches a portrait,
  `giveBack` when she returns it, and `tiger`, `slam`, `firePillar`, `wreckFlies` and `wreckLands` when she wrecks it. Until there is a recording of one,
  another sound plays for it ([standIn](../../src/client/audio/sfx.ts)), with the recording of that one if there is any.
- **Tiên Tri's girl** has twelve of the same kind. The owner made three of them: `seerEye`, `seerZodiac` and `seerTheme`, which runs from the eye to the
  zodiac and leads to the moment in which the circle bursts open. `seerSwing`, `seerWhirl`, `seerGather`, `seerBurst`, `seerBeams`, `seerImpact`, `seerLight`,
  `seerShimmer` and `seerFold` still borrow another sound, played softer so that the theme stays on top. Whoever skips her film does not hear the rest of it.
- **Vùng Ký Ức's girl** has seven. The owner made `memoryFilm`, which is the sound of her film, `clockTick` and `clockRewind`. `memorySpark`, `memoryFlash`, `clockStop`
  and `clockOpen` borrow another sound, as the owner chose them. `clockRewind` always ends in the moment the clock stops. When the cards need less time than it
  lasts, its beginning is left out. The same tick is heard three times when the clock appears, higher and softer while its hands race, and once more, lower, when it stops.
- Everyone sets the volume of effects and music for themselves.

## The sound lab

`npm run sounds` makes `sound-lab.html`, one file that opens with a double click and needs no server. It is for the owner and
never part of the published game.

- It plays every sound in the scene it belongs to, on the game's own table, once with the sound made in code and once with the owner's
  audio, the way the game plays it.
- The scenes are moments of real matches, recorded when the file is made. After a change to the table or to a sound, make it again.
- Audio dropped in loses its silences at once. Dragging over the waveform selects a span to keep or to cut.
- **Soundtrack** is a row of its own. The music loops under every scene of every effect, one after another, with the owner's effects over it, until it is
  stopped. Only silence at its two ends is cut, because the pauses inside belong to it.
- "Save as example" gives the sound made in code as `.wav`, and its notes as `.mid` at the tempo of the soundtrack. "Save all examples" gives
  every one of them.
- **OST** plays the game's soundtrack under any effect, and the scenes keep its beat, until it is pressed again.
- **Corrected** appears where a recording has a corrected copy: `sound-lab-fixes` holds a `.flac` for each, and `fixes.json` says what was done and how long the
  recording was. It only shows for that recording, and the page has to be made again after a change there. "Use the corrected one" puts it in the place of the
  recording, which the browser keeps, so that "Back to my recording" works.
- The audio stays in that browser. "Save my sounds" gives a zip: a `.wav` for each sound, under its name in
  [SOUNDS](../../src/client/audio/sfx.ts), and `sounds.json` with its volume, whether it climbs in pitch, and whether it has notes.
- `npm run sounds:serve` offers the page to every computer on the same network. Every sound dropped or edited there then lands in
  `sound-lab-sounds` on the computer that serves it, trimmed, with the same names and the same `sounds.json` as in the zip.
  Removing one there removes it here. Anybody on the network can do that, so it only runs while it is needed. It knows a sound that is new in the game
  without being started again.
- A new sound needs a scene in [record.ts](../../tools/sound-lab/record.ts) and a place in the list of
  [main.tsx](../../tools/sound-lab/main.tsx).

## The owner's recordings

- They are in `src/client/assets/sfx`, each under the name of its sound. `sounds.json` beside them says how loud
  each one is and whether it climbs in pitch.
- `npm run sounds:pack` takes everything from `sound-lab-sounds`, makes it small, and puts it there. All of them come out equally
  loud, see [loudness](#loudness). A sound that is not in that folder
  stays as it is. It needs ffmpeg.
- They load after the first tap. Until one is there, or if it cannot be loaded, the sound made in code plays instead.
- A recording sounds the same every time, unless it was told to climb. Two of them are more than one sound:
  - `count` is a melody, and every card counted in a battle plays its next note. The first 8 cards get the 8 notes that rise. From the
    ninth on, the last 8 notes, which go back and forth between two, repeat. Two cards are counted to a beat, and four when a hand has more
    than 7. A new recording with other notes needs other numbers at
    [noteOfCount](../../src/client/audio/melody.ts).
  - `step` is Án Tử's whole walk in one go, irregular steps included. It starts when she sets out, begins again if her way is longer,
    and ends when she reaches the last player.
- Trim the silence at the start, or the sound comes after the picture.
- Only use sounds the owner may publish. The game is public.

## The key

Everything with notes in it is in **F minor**, the key of the soundtrack, with A at 440 Hz. The rules come from the soundtrack's own notes: how
much of the time a note that is not playing would be a semitone from one that is.

| Notes | Rubs in | Use |
|---|---|---|
| C, A#, F, D# | 13 to 17% of the time | May ring as long as they like. Chords are made of these: F C, F A# C, A# D# F |
| G, G# | 37 and 41% | Half a beat at most |
| C# | 59% | Half a beat at most, and only on the way to or from C |
| A, B, D, E, F# | 67 to 95% | Never. The soundtrack has A, D and E in a few bars of its own, and an effect cannot know which bar is playing |

- **The theme** of the soundtrack is G# G D# G# D#, which lasts 1, ½, 1½, ½ and 1 beats, and its answer C C# C, 1, ½ and 1. Effects quote it twice as fast. The quick run
  G G# G D# is from there too, in quarter beats.
- **Good news** ends high on C or F, **bad news** low on F, and what is still **open** on A# or D#.
- **Below 130 Hz:** one note at a time, F, C or D#. A sub bass that slides down is free, and so are percussion and noise. Other slides end on a note
  of the key, early enough to hear it.
- **A sound that climbs** goes up F, G#, A#, C, D#. A recording that climbs is recorded on G#. From any other note it leaves the key.
- **In code** a note that is not in the key does not compile (`Note` in [synth.ts](../../src/client/audio/synth.ts)), and a test checks how long
  the others ring.
- "Has notes" in the sound lab marks a recording that has to follow this. `npm run sounds:pack` lists those, and somebody has to check
  them: it cannot hear the key itself.

## The grid

At 194 beats a minute a beat is 309 ms, half a beat 155, a quarter 77, and a bar 1237.

- **Notes** begin on a quarter of a beat, counted from the moment the sound hits. Fast glitter and rattling may use eighths.
- **Buttons, blows and everything that answers a finger** hit within 10 ms.
- **Skills** hit at once or on the first or second beat. Their event is over after four.
- **Echoes** come after half a beat.

## The sounds made in code

They are plucked electronic synths, like the ones in the soundtrack ([synth.ts](../../src/client/audio/synth.ts)): `pluck` is two saws side by side
through a filter that snaps shut, `glass` a small electronic bell, `growl` a rough bass, `sub` the belly of a blow, `hiss` everything without a note.
They share one echo. The lab saves each of them as audio and as a `.mid` file with its notes, for the owner to play on their own instruments.

## Loudness

- **Recordings:** `npm run sounds:pack` compresses each one gently, brings its loudest 0.4 seconds to -20 LUFS, and limits its peaks to about
  -3 dB. The lab plays them the way they were dropped in, so there they still differ. A `volume` other than 1 comes on top of that.
- **Made in code:** `EVEN` in [sfx.ts](../../src/client/audio/sfx.ts) brings them to the same loudness. The very short ones stay a little
  quieter, and pointing at a button much quieter, because that happens all the time.
- **Everything together** goes through one last limiter, `master`, so many sounds at once do not crackle.

## Someone goes over 21 (quắc)

It has no sound today, and it is a secret until the battle. The moment to play one is where the battle shows the verdict,
in [#fight](../../src/client/game/stage.ts). Any earlier, and everyone near the speaker knows the hand is dead. See
[rules](../game/rules.md#going-over-21-quắc).

## Music

The soundtrack is the owner's. Files in [music](../../src/client/assets/music/README.md) play one after another, starting at a random one.
One file alone goes round without a gap, in whole bars.
Without files there is no music and no slider for it.

A soundtrack from [the sound lab](#the-sound-lab) gets there with `npm run sounds:pack`, as `soundtrack.mp3`. It is brought to -20 LUFS
as a whole and not compressed. With everyone's settings untouched it then plays about 3 dB under the effects.

## Reading the chat out loud

- Off at first. It can read what AIs say, or what everybody says, never your own lines. The switch is in the chat and in the settings.
- The voices are those of the device, and only the ones that work without the internet, so no line is sent anywhere for it.
- Everyone has a pitch of their own. The music gets quieter while somebody is read.
- Vietnamese is recognised by its accents. What people type without any is read as Vietnamese too.
- A device without a Vietnamese voice skips Vietnamese lines, and says so.
- When the table talks faster than anybody can listen, only the newest three lines are read.

## The beat

Everything on the table happens on the beat of the soundtrack, which has **194 beats a minute** ([BPM](../../src/protocol/pacing.ts)). It is
no game of rhythm: nobody has to press anything in time, and nobody is better off for it.

- **Every event** lasts a whole number of beats or half beats. The first one after a decision waits for the next beat, 0.3 seconds at most,
  and the others follow in time. Your own press is answered at once, with its click.
- **The great moments** come with a new bar: the crowning of a host, Quyết Đấu's mask, XÌ DÁCH, XÌ BÀNH, NGŨ LINH and Án Tử's blade. That can take
  up to a second more, and the server allows for it. Án Tử waits whether she is going to hit anybody or not.
- **The girls** move as they were drawn. They only begin a moment later, so that the blow, the shot or the bursting string is on the beat, see
  [leadOf](../../src/protocol/pacing.ts).
- **The table moves too:** a soft light behind it on every second beat, and portraits and cards nod. Not for somebody who wants less motion.
- **A recording that does not hit at once** is held back by up to a twentieth of a second, so that it hits on a quarter of a beat. `npm run sounds:pack`
  measures when it hits. Sounds of buttons, fights and minigames wait for nothing.
- **Fast animations** keep the beat, but nothing waits for a bar. A browser that has to catch up lets go of the beat until it is there.
- **Without music**, or with its volume at 0, nothing waits and nothing nods.
- **Everybody hears their own music**, so two players next to each other are not in time with each other.
- Minigames have a clock of their own and do not follow the beat.
- Music and effects go through the same audio clock ([rhythm](../../src/client/audio/rhythm.ts)), so a slow earphone delays both alike.
- Another track needs the same tempo. Where its first bar begins is `first` in `music.json`, in seconds.

## Decisions

- **Owner:** the table moves to the beat of the soundtrack.

- **Owner:** the owner supplies the music, and the audio for the effects as well. An effect they have not supplied yet stays the one
  made in code.
- **Owner:** the owner makes the sounds of Tố Giác's girl, one for each moment.
- **Owner:** everything with notes is in the key and in the tempo of the soundtrack, see [the key](#the-key) and [the grid](#the-grid). A sub bass that slides down and
  percussion are free.
- **Owner:** sounds made in code are plucked electronic synths, and not chirps from an old console.
- **Owner:** all effects are equally loud, and none may hurt, crackle or stand out.
