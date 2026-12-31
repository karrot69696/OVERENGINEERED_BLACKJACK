# Small figures

Girls who act on the table. Each has one picture with every frame she needs, a `.webp`, and a `.json` that says where each frame is, how
far it lies from the point she stands on, and how many milliseconds it stays.

| | Skill | Height in her pictures |
|---|---|---|
| `antu` | [Án Tử](../../../../wiki/client/table-and-animation.md#án-tử) | 265 pixels |
| `chimang` | [Chí Mạng](../../../../wiki/client/table-and-animation.md#chí-mạng) | 313 pixels |
| `doatmenh` | [Đoạt Mệnh](../../../../wiki/client/table-and-animation.md#đoạt-mệnh) | 408 pixels |
| `giakimthuat` | [Giả Kim Thuật](../../../../wiki/client/table-and-animation.md#giả-kim-thuật) | 398 pixels |
| `quyetdau` | [Quyết Đấu](../../../../wiki/client/table-and-animation.md#quyết-đấu) | 399 pixels |
| `tientri` | [Tiên Tri](../../../../wiki/client/table-and-animation.md#tiên-tri) | 456 pixels |
| `togiac` | [Tố Giác](../../../../wiki/client/table-and-animation.md#tố-giác) | 411 pixels |
| `vungkyuc` | [Vùng Ký Ức](../../../../wiki/client/table-and-animation.md#vùng-ký-ức) | 455 pixels |

- **Replacing one:** put the new sheets and their `.json` in a folder, and run
  `node tools/pack-figure.mjs <that folder> <antu, chimang, doatmenh, giakimthuat, quyetdau, tientri, togiac or vungkyuc>`. The tool says at the top what it needs. It changes no pixel.
- **Shape:** she faces right and is equally tall in every animation, with the same point on the ground in each. Facing left is the
  same picture, mirrored. The girls of Tiên Tri and Vùng Ký Ức are never mirrored.
- **Size:** the table draws all girls equally tall, about like a portrait, however tall they are in their pictures. When new pictures
  have another height, the one in [figure.ts](../../game/art/figure.ts) has to follow, and a test says so.
- **A series of blows:** the maid's big attack is a list of frames from her other animations. It is called `combo`. The gunslinger's is one
  as well, and each of its frames also says how far she has moved (`go`) and which picture of her gunfire belongs to it (`fire`).
- **Different timing:** the pictures decide how long a strike takes, and `MAID_SPEED` and `GUN_SPEED` say how much faster than that
  the maid and the gunslinger are. When the blade comes down or the third bullet hits at another moment, `swing` in
  [pacing.ts](../../../protocol/pacing.ts) has to follow, and a test says so.
- **A string:** `doatmenh` has eight more pictures that are not her: the string, its head, the loops behind and in front of a card, and
  what is left when it bursts. Where they are held, where her hands are, and the path of the card are in
  [grappler.ts](../../game/grappler.ts). Its times are not in the pictures but in `grapple` and `tie` in
  [pacing.ts](../../../protocol/pacing.ts), and a test compares them with the owner's.
- **Magic:** `giakimthuat` comes without her pigtails. One of them is a picture (`tail`) that is bent anew in every moment. The orb in her
  hand (`orb`) and the one she shoots (`orbfly`) are in her file too. The circles behind her and the explosion are so large that they have
  files of their own, `giakimthuat-circles.webp` and `giakimthuat-explosion.webp`. They are the owner's files as they came. The tool copies
  them and never packs or compresses them. Where everything is held and how it moves is in [chemist.ts](../../game/chemist.ts), her times
  are `blast` in [pacing.ts](../../../protocol/pacing.ts), and a test compares them with the owner's.
- **Fire and handcuffs:** `togiac` has her hair (`hair`) and the rest of her (`body`) as two layers, because the flame in her hand burns between them.
  `grab` is what she does until she has a portrait. The rest of the fight (`strike`) and its fire (`curl`, `spiral`) are in `togiac-strike.webp`. The
  chain, sparks and smoke are drawn by the game. Where everything is held and how a portrait moves is in [police.ts](../../game/police.ts), how it
  breaks is in [wreck.ts](../../game/art/wreck.ts), her times are `cuff`, `arrest` and `acquit` in [pacing.ts](../../../protocol/pacing.ts), and tests
  compare them with the owner's.
- **Films:** `tientri-eye.mp4` and `tientri-zodiac.mp4` cover the whole screen. They are the owner's files as they came, without sound, and their length has to be that
  of `eye` and `zodiac` in [pacing.ts](../../../protocol/pacing.ts). [film.ts](../../game/art/film.ts) plays them.
- **An orb on a cord:** `tientri` comes as single pictures and not as a sheet. Her tassels, the ribbons that the wind takes, and the orb are pictures of their own. The way
  of the orb is in [sway.ts](../../game/art/sway.ts). The cord, the circle of stars and the beams are drawn by the game, see [zodiac.ts](../../game/art/zodiac.ts) and
  [seer.ts](../../game/seer.ts). Her times are `vision` in [pacing.ts](../../../protocol/pacing.ts), and a test compares them with the owner's.
- **Wind and a clock:** `vungkyuc` comes as single pictures too. In each of them her clothes and shorter hair are bent anew in every moment, and her long hair (`hair`)
  is a layer behind her, see [gale.ts](../../game/art/gale.ts). `vungkyuc-clock.webp` has the storm, the face of the clock, its hands, and every wheel in 48
  positions, because turned pixels would not be sharp. Where they sit and how they turn is in [clock.ts](../../game/art/clock.ts). `vungkyuc-film.mp4` is
  the owner's film as it came. It is played without its sound, which is `memoryFilm`. Her times are `turnBack`, `standStill` and `goOn` in
  [pacing.ts](../../../protocol/pacing.ts), and a test compares them with the owner's.
- **Different reach:** how far Án Tử steps and lunges is in [figure.ts](../../game/art/figure.ts). Where the maid's blade meets the card, and
  in which frames her blows land, is in [maid.ts](../../game/maid.ts). The frames in which the gunslinger
  fires and hits are in [gunslinger.ts](../../game/gunslinger.ts).
