# Small figures

A girl who walks around on the table. Only [Án Tử](../../../../wiki/client/table-and-animation.md#án-tử) has one: `antu.webp` holds
every picture of her standing, walking and striking, and `antu.json` says where each one is, how far it lies from the point she
stands on, and how many milliseconds it stays.

- **Replacing her:** put the new sheets and their `.json` in a folder, and run
  `node tools/pack-figure.mjs <that folder> antu`. The tool says at the top what it needs.
- **Shape:** she faces right, about 264 pixels tall in every animation, with the same point on the ground in each. The table draws
  her about as tall as a portrait.
- **Different timing or reach:** the pictures decide how long a strike takes. When the blade comes down at another moment, `swing` in
  [pacing.ts](../../../protocol/pacing.ts) has to follow, and a test says so. How far she steps, reaches and lunges is in
  [figure.ts](../../game/art/figure.ts).
