# Hidden cards

What a player may know is decided on the server. A browser is only ever sent what that player may see, so reading its
network traffic gives nothing away.

- The server remembers who has seen each card. Every event is prepared once per viewer, four seats and the spectators,
  and leaves out the cards that viewer has not seen ([redact](../../src/engine/view.ts)).
- You get to know a card by drawing it, being given it, peeking at it, or when it is shown to the table.
- Nobody forgets. A card that turns face-down again keeps a small note for everyone who saw it.
- That goes for a card put back into the deck too: whoever knew it recognises it when somebody draws it. Only when Vùng Ký Ức
  goes back does everyone forget what lies where, because that digs through the whole deck.
- The table sees **that** a card went to the top or bottom of the deck, a hand was saved or the deck was looked at, but not
  **which** cards.
- Card numbers are handed out when a card leaves the deck, so a number says nothing about the card. Cards that were shuffled
  in the middle of the table get new ones, or a browser could follow them.
- What Tiên Tri leaves on the deck is known to that player, and to whoever had seen the card before. The table hears how many cards
  lie there while somebody is choosing, and how many changed places, not which cards or places. It hears nothing of
  the swapping before it is done.
- That a card has Duyên is public. The card it brings is seen by the player who gets it, and everybody else only knows its rank if
  they had seen the one that left.
- When Án Tử cuts a card, everyone sees that one. The message says nothing about the card drawn in its place, except to the
  player who drew it.
- [Bots](../game/bots.md) get what a person in that seat would get. Spectators see face-up cards only.

## A hidden skill

[Quyết Đấu](../game/skills.md#the-disguise) is the one secret that is not a card.

- Everyone but its owner is sent the false skill in place of the real one: in events, in the whole table after coming back,
  and in who is being asked. It reaches nobody else before it is used or the round is over, not even marked as secret.
- The false skill is **the real code of that skill**, run for somebody it tells nothing
  ([#ctx](../../src/engine/match.ts)). So whatever the table can notice, it does by itself. A new passive in one of those
  three skills is copied without any extra work, as long as it only learns things through the context.
- Which two skills somebody can pick from is sent to them alone, and what they took reaches the others only when all four are done.
- Time gives nothing away either. Its owner's question closes after 3 to 5 seconds, and only their own browser is told
  when. The others are sent the clock of a real question.

## Secrets that are neither a card nor a skill

- **A crush** (Chiếm Hữu): everyone hears that somebody has picked, and only that player hears whom, until a swap or a point
  gives it away.
- **What Suy Luận can accuse of** is the same list for everyone in every round, whether or not a Quyết Đấu is at the table.
- **Choosing for somebody else** (Quỷ Nhập) shows backs only. When the list of cards to choose from would say something about
  them, all of them can be chosen, and chance replaces one that will not do. About a skill in disguise the questions are the same as
  about the real one. Only the answer has no effect, which is how it can be found out.

## Decisions

- A new event does not compile until someone decides who may see it: [redact](../../src/engine/view.ts) has no default.
- **Owner:** nothing that reaches another browser may mention Quyết Đấu before it shows itself, not in an event, the log, the
  table or after reconnecting. Tests read every message for its name, and compare each disguise event for event with the
  real skill.
- Going over 21 is a secret until the battle, see [rules](../game/rules.md#going-over-21-quắc). No event, sound or stamp
  may give it away sooner.
- Shuffling uses a cryptographic generator with a new secret key for every match, so nobody can work out the deck from
  the cards they have seen.
