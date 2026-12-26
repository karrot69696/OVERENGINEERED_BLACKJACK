# Small figures

Girls who act on the table. Each has one picture with every frame she needs, a `.webp`, and a `.json` that says where each frame is, how
far it lies from the point she stands on, and how many milliseconds it stays.

| | Skill | Height in her pictures |
|---|---|---|
| `antu` | [Án Tử](../../../../wiki/client/table-and-animation.md#án-tử) | 265 pixels |
| `chimang` | [Chí Mạng](../../../../wiki/client/table-and-animation.md#chí-mạng) | 313 pixels |
| `quyetdau` | [Quyết Đấu](../../../../wiki/client/table-and-animation.md#quyết-đấu) | 399 pixels |

- **Replacing one:** put the new sheets and their `.json` in a folder, and run
  `node tools/pack-figure.mjs <that folder> <antu, chimang or quyetdau>`. The tool says at the top what it needs. It changes no pixel.
- **Shape:** she faces right and is equally tall in every animation, with the same point on the ground in each. Facing left is the
  same picture, mirrored.
- **Size:** the table draws all girls equally tall, about like a portrait, however tall they are in their pictures. When new pictures
  have another height, the one in [figure.ts](../../game/art/figure.ts) has to follow, and a test says so.
- **A series of blows:** the maid's big attack is a list of frames from her other animations. It is called `combo`. The gunslinger's is one
  as well, and each of its frames also says how far she has moved (`go`) and which picture of her gunfire belongs to it (`fire`).
- **Different timing:** the pictures decide how long a strike takes, and `MAID_SPEED` and `GUN_SPEED` say how much faster than that
  the maid and the gunslinger are. When the blade comes down or the third bullet hits at another moment, `swing` in
  [pacing.ts](../../../protocol/pacing.ts) has to follow, and a test says so.
- **Different reach:** how far Án Tử steps and lunges is in [figure.ts](../../game/art/figure.ts). Where the maid's blade meets the card, and
  in which frames her blows land, is in [maid.ts](../../game/maid.ts). The frames in which the gunslinger
  fires and hits are in [gunslinger.ts](../../game/gunslinger.ts).
