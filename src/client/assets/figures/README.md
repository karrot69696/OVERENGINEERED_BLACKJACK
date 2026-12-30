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

- **Replacing one:** put the new sheets and their `.json` in a folder, and run
  `node tools/pack-figure.mjs <that folder> <antu, chimang, doatmenh, giakimthuat or quyetdau>`. The tool says at the top what it needs. It changes no pixel.
- **Shape:** she faces right and is equally tall in every animation, with the same point on the ground in each. Facing left is the
  same picture, mirrored.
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
- **Different reach:** how far Án Tử steps and lunges is in [figure.ts](../../game/art/figure.ts). Where the maid's blade meets the card, and
  in which frames her blows land, is in [maid.ts](../../game/maid.ts). The frames in which the gunslinger
  fires and hits are in [gunslinger.ts](../../game/gunslinger.ts).
