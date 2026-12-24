# Art and text

## Pictures

- **Portraits:** files dropped in [portraits](../../src/client/assets/portraits/README.md) replace the drawn stand-ins.
  Files named `bot-1` to `bot-6` belong to the bots.
- **Cards, icons and stand-ins** are drawn in code, in [art/](../../src/client/game/art/). An icon is a small grid of
  letters, one per colour.
- **Colours** all come from one list, [C](../../src/client/game/art/palette.ts). Every skill has its own colour, used on
  its icon, stripe, button and beam.
- **Fonts:** *LastDeal Pixel* for the table and headings, *VT323* for longer text. LastDeal Pixel is Jersey 10 with the
  Vietnamese letters added by [build-font.py](../../tools/build-font.py). It has letters, digits, punctuation and
  ♠ ♥ ♦ ♣ ★ → ← only. An emoji or any other symbol shows up in an ordinary, smooth font.

## Words

- Every word the player reads is in [vi.ts](../../src/client/i18n/vi.ts), with two exceptions. The long rules screen is in
  [rules.ts](../../src/client/i18n/rules.ts), and takes its numbers from the [rules](../game/rules.md) themselves, as the
  skill texts do. What the [tutorial](tutorial.md)'s coach says is in [lesson.ts](../../src/client/i18n/lesson.ts), where
  words in capitals are shown in gold.
- For Xì dách, Ngũ linh, going over 21 and a new host, the shout is picked at random from a list of jokes.
- Names of skills and their descriptions: `vi.skills`. Log lines: `vi.log`. Words on the table: `vi.table`. Minigames:
  `vi.minigames` for what is different in each, `vi.minigame` for the rest.

## Decisions

- **Owner:** the owner supplies the portraits.
- **Owner:** the title is LastDeal, with a Vietnamese line below it.
- Drawing in code keeps everything the same size of pixel and free of copyright questions.
