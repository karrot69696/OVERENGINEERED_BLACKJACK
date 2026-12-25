# The girls on the stripe

The same girls as in [skills](../skills/README.md), without a background. When a skill is used, a stripe crosses the table with its
name and a shout, and she [stands on it](../../../../wiki/client/table-and-animation.md#when-a-skill-is-used). One picture per skill,
named after its id in the code: `liDon.webp`, `batBai.webp`.

- **Replacing one:** `node tools/pack-cutin.mjs <picture> <skill id> [rows]`. It takes a picture with a transparent background, cuts away
  the empty space and lets her fade out where the picture ends at the top. The tool says at the top what it needs.
- **Shape:** wider than tall is fine, and about 750 pixels tall is plenty. She is as tall as there is room above the stripe, so the less
  of her is in the picture, the bigger she looks. For an upright picture, `rows` says where to cut off the rest. The bottom may be cut off straight: the edge of the stripe hides that.
- **A skill without a picture** shows the small portrait instead.
