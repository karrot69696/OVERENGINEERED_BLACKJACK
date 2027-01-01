# Hidden cards

What a player may know is decided on the server. A browser is only ever sent what that player may see, so reading its
network traffic gives nothing away.

- The server remembers who has seen each card. Every event is prepared once per viewer, four seats and the spectators,
  and leaves out the cards that viewer has not seen ([redact](../../src/engine/view.ts)).
- You get to know a card by drawing it, being given it, peeking at it, or when it is shown to the table. A right guess of Suy
  Luận, a look at a crush's cards and a duel show a whole hand, and only to the players concerned. Xoá Sổ shows its owner every card on the table.
- Nobody forgets. A card that turns face-down again keeps a small note for everyone who saw it. Only Chiếm Hữu's swap takes
  those away, see below.
- That goes for a card put back into the deck too: whoever knew it recognises it when somebody draws it. Only when Vùng Ký Ức
  goes back does everyone forget what lies where, because that digs through the whole deck. The cards it brings come in a new
  order, or an open hand that is turned face-down like that would still be known.
- The table sees **that** a card went to the top or bottom of the deck, a hand was saved or the deck was looked at, but not
  **which** cards.
- Card numbers are handed out when a card leaves the deck, so a number says nothing about the card. Cards that were shuffled
  in the middle of the table get new ones, or a browser could follow them.
- After a swap between two hands (Chiếm Hữu) every face-down card in both of them has a new number, also those that did not
  move. The two players know all that has moved. The others hear that two hands have swapped, and neither how many cards nor
  which. Open cards that stay, fake aces and cards that Xoá Sổ erased keep their number, because everybody would know them again.
- In a [duel](../game/skills.md#khô-máu) the cards and totals go to the two players only. Everybody else, spectators included,
  hears who has won.
- What Tiên Tri leaves on the deck is known to that player, and to whoever had seen the card before. The table hears how many
  cards lie there while somebody is choosing, then how many changed places and how many went to the bottom, not which cards they
  are or in what order. It hears nothing of the swapping before it is done.
- Only whoever used Xoá Sổ is told that they have seen the table, and with Quỷ Nhập that is the owner of the skill. Whoever decides for them chooses by the backs.
- Contracts are public: who holds one, for how many points, and which card it is on.
- Somebody else's card that Giấu Bài puts into the deck is chosen blind. Only when it is certain where it goes is its face sent,
  to that player alone.
- Which of your cards came back from Lừa Đảo is sent to you alone. Everybody could tell when it happened, but a mark that stays
  on the card would show where it goes in a swap with a crush.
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

- **A crush** (Chiếm Hữu): everyone hears that somebody has picked, and only that player hears whom, until a look at their cards
  or a point, won or lost, gives it away.
- **What Suy Luận can accuse of** is the same list for everyone in every round, whether or not a Quyết Đấu is at the table.
- **Choosing for somebody else** (Quỷ Nhập) shows backs only. When the list of cards to choose from would say something about
  them, all of them can be chosen, and chance replaces one that will not do. About a skill in disguise the questions are the same as
  about the real one. Only the answer has no effect, which is how it can be found out. The same goes for
  a crush that nobody can swap with, because of a Xì bành or because they have no cards: whoever decides for its owner is offered the skill all the same.

## Decisions

- A new event does not compile until someone decides who may see it: [redact](../../src/engine/view.ts) has no default.
- **Owner:** nothing that reaches another browser may mention Quyết Đấu before it shows itself, not in an event, the log, the
  table or after reconnecting. Tests read every message for its name, and compare each disguise event for event with the
  real skill.
- Going over 21 is a secret until the battle, see [rules](../game/rules.md#going-over-21-quắc). No event, sound or stamp may
  give it away sooner. **Owner:** the use that Quỷ Nhập gets back is the exception. Everybody sees it, and with it that somebody
  is not over 21.
- Shuffling uses a cryptographic generator with a new secret key for every match, so nobody can work out the deck from
  the cards they have seen.
