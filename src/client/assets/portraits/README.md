# Portraits

What people wear in the menu, the lobby and the results. During a match everyone is [the girl of their skill](../skills/README.md).
Players and bots pick from the same list: the pictures here, and the girls of eleven skills.

- **Adding one:** put a `.webp` here and its name in [PORTRAIT_IDS](../../../protocol/portraits.ts), which the server reads too.
  The name takes small letters, digits and `-`.
- **Shape:** 4 wide by 5 tall, with the head and shoulders filling it. 448 × 560 is what the
  game keeps of it. It is shown in full detail, so a smaller one looks soft.
- **Removing or renaming one:** whoever had picked it gets another one from the list.
