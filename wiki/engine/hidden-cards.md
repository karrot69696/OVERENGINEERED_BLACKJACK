# Hidden cards

What a player may know is decided on the server. A browser is only ever sent what that player may see, so reading its
network traffic gives nothing away.

- The server remembers who has seen each card. Every event is prepared once per viewer, four seats and the spectators,
  and leaves out the cards that viewer has not seen ([redact](../../src/engine/view.ts)).
- You get to know a card by drawing it, being given it, peeking at it, or when it is shown to the table.
- Nobody forgets. A card that turns face-down again keeps a small note for everyone who saw it.
- After Quay Xe goes back, nobody else knows the new cards, even those who had looked into the deck.
- The table sees **that** a card went to the bottom of the deck, a hand was saved or the deck was looked at, but not
  **which** cards.
- Card numbers are handed out when a card leaves the deck, so a number says nothing about the card.
- [Bots](../game/bots.md) get what a person in that seat would get. Spectators see face-up cards only.

## Decisions

- A new event does not compile until someone decides who may see it: [redact](../../src/engine/view.ts) has no default.
- Going over 21 is a secret until the battle, see [rules](../game/rules.md#going-over-21-quắc). No event, sound or stamp
  may give it away sooner.
- Shuffling uses a cryptographic generator with a new secret key for every match, so nobody can work out the deck from
  the cards they have seen.
