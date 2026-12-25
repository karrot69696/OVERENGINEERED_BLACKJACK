# Art and text

## Pictures

- **Portraits:** 19 girls to choose from, 11 of them under the name of a skill and 8 [in a folder of their own](../../src/client/assets/portraits/README.md).
  Those 8 are the girls of the newest skills in a smaller size. A new skill does not add a portrait. When a
  match starts, every bot gets one by chance that nobody else at the table has.
- **The girls:** every skill has a picture in [skills](../../src/client/assets/skills/README.md), and there is more
  [below](#the-girls).
- **Cards and icons** are drawn in code, in [art/](../../src/client/game/art/). An icon is a small grid of
  letters, one per colour.
- **Colours** all come from one list, [C](../../src/client/game/art/palette.ts). Every skill has its own colour, used on
  its name, stripe, button and beam. It is taken from the picture of its girl.
- **Font:** *LastDeal Pixel*, bold, for everything. It is Jersey 10 with the Vietnamese letters added by [build-font.py](../../tools/build-font.py). It has letters, digits, punctuation and
  ♠ ♥ ♦ ♣ ★ → ← only. An emoji or any other symbol shows up in an ordinary, smooth font.

## The girls

- During a match everyone wears the girl of their skill instead of the portrait they chose, on the cubes of a minigame too. Your
  own portrait is back while you [pick a skill](../game/rules.md#picking-a-skill), and in the menu, the lobby and the results.
- While you pick, and wherever a skill is explained, you see her picture as it is. At the table she is a small pixelated portrait,
  and on buttons only her face. [FACES](../../src/client/game/art/heroes.ts) says where in the picture that is.
- Somebody [in disguise](../game/skills.md#the-disguise) wears the girl of the false skill for everyone else, and turns into the
  real one when they are found out.

- One girl also exists as a small figure, drawn in code: [Chém Đầu's](table-and-animation.md#chém-đầu), for her walk over the table.

## Words

- Every word the player reads is in [vi.ts](../../src/client/i18n/vi.ts), with two exceptions. The long rules screen is in
  [rules.ts](../../src/client/i18n/rules.ts), and takes its numbers from the [rules](../game/rules.md) themselves, as the
  skill texts do. What the [tutorial](tutorial.md)'s coach says is in [lesson.ts](../../src/client/i18n/lesson.ts), where
  words in capitals are shown in gold.
- For Xì dách, Ngũ linh, going over 21 and a new host, the shout is picked at random from a list of jokes.
- Names of skills and their descriptions: `vi.skills`. Log lines: `vi.log`. Words on the table: `vi.table`. Minigames:
  `vi.minigames` for what is different in each, `vi.minigame` for the rest.

## Decisions

- **Owner:** the owner supplies the portraits, and supplied the girls. They are in the public repository as they are.
- **Owner:** one font, the bold one. No slim font for longer text.
- **Owner:** players and bots pick from the same pictures. Nobody has a drawn face any more.
- **Owner:** the girls replace the drawn icons of the skills, and the look is dark and gothic. There is no switch back to the old
  one.
- **Owner:** the title is LastDeal, with a Vietnamese line below it.
- Drawing in code keeps everything the same size of pixel and free of copyright questions.
