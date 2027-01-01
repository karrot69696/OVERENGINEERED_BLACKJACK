# Rules

Xì Dách, the Vietnamese blackjack, for four players. A match is a series of rounds in which everyone is the host equally often, and 15
points win it, or [as many as the room wants](#winning).

## A round

```mermaid
flowchart TD
  pick["New host. Everyone picks one of two skills"] --> deal["Deal two cards each"] --> bj{"Host dealt a Xì dách or Xì bành?"}
  bj -- yes --> nine["Host gets 6 or 7"] --> over
  bj -- no --> players["Each player in turn: skill or hit as often as they like, then stand"]
  players --> host["Host: skill, hit or battle, until everyone has been battled"]
  host --> over["Round over"]
  over --> lap{"Has everyone been the host equally often?"}
  lap -- no --> pick
  lap -- yes --> top{"Does anybody have enough points?"}
  top -- no --> pick
  top -- "yes, and one leads" --> win["Match over"]
  top -- "yes, but there is a tie" --> extra["Single rounds until one leads"] --> win
```

- **Host:** random in round 1, then the next seat every round. The seat after the host starts, and the host goes last.
- **Skills:** everyone [picks a different one](#picking-a-skill) every round. If the room leader switches that off, everyone keeps
  the one they picked in round 1, and [Quyết Đấu](skills.md#quyết-đấu) is not on offer.
- **A turn** is any number of skills and hits, then a stand. Whoever was [dealt a Xì dách](#points) or has a [Xì bành](#xì-bành) has none.
- **Eleven cards** in a hand are the limit for hitting, for the host and a [possessed](skills.md#quỷ-nhập) player too. A fake ace
  does not count. Skills can still add cards, and whoever gets rid of one can hit again.
- **The host** never stands. They battle every player once, in any order, and may hit or use a skill in between. That includes
  whoever was dealt a Xì dách. The last battle ends the round. Only Quyết Đấu makes the host battle somebody a second time.

## Picking a skill

- Before the cards are dealt, everyone is offered two skills and has 40 seconds to pick one. All four pick at the same time, and
  the cards are dealt as soon as the last one is done.
- Nobody else is offered your two. The others see only that you are still picking, and what all four took appears at the same
  moment.
- The host is never offered [Quyết Đấu](skills.md#quyết-đấu). Whoever is offered it can always choose between that and one of the
  skills [it hides behind](skills.md#the-disguise).
- Where everyone keeps their skill, this happens in round 1 only.

## Hand value

- J, Q and K count 10. An ace counts 11, 10 or 1, whichever gives the best total that is not over 21. So two aces make 21, and [more than that](#xì-bành).
- Points that a skill [added to a card or took from it](skills.md#boosts-and-loans) count as well.
- No card counts less than 0, however much was taken from it. One that [Xoá Sổ](skills.md#xoá-sổ) erased is worth 0. A [fake ace](skills.md#biến-hình) is worth what an ace is.
- The +3 and −3 of [Áp Chế](skills.md#khô-máu) are added to the total itself, after everything else, and only in that battle or duel.
- In the second battle of a Quyết Đấu only half of the hand counts, rounded down, and an ace is worth whatever gives the
  best half. So 42 and 43 are 21, and 44 is over. Everything else goes by the whole hand, Xì dách and Ngũ linh too: five cards that make 36
  are worth 18 in that battle, and are no Ngũ linh.

## Battles

- Both hands turn face-up and the higher total wins. A hand over 21 counts as nothing, and so does one that is [non](#too-few-points-non). Two of
  those tie, whichever of the two they are.
- Right before the cards turn up, some skills get a last chance: first [Áp Chế](skills.md#khô-máu), then
  [Tiên Tri](skills.md#tiên-tri), [Cuồng Nộ](skills.md#quyết-đấu) and [Chiếm Hữu](skills.md#chiếm-hữu). The same goes for a
  [duel](skills.md#khô-máu), but for Cuồng Nộ.
- The host's cards stay face-up. Cards the host draws after that are hidden until the next battle.

## Points

| What | Points |
|---|---|
| Winning a battle | 2 |
| A tie | 1 for both |
| Xì dách: 21 with exactly two cards | 3 |
| [Xì bành](#xì-bành): exactly two aces. It is no Xì dách as well | 5 |
| Ngũ linh: exactly five cards, 21 or less | 5 |
| A host who is dealt a Xì dách | 6, and the round ends there |
| A host who is dealt a Xì bành | 7, and the round ends there |
| The best three in a [minigame](minigames.md#true-for-all-of-them) | 3, 2 and 1 |
| Giving that party with [Vũ Hội](skills.md#vũ-hội) | 1 |
| Your [crush](skills.md#chiếm-hữu) beats the host or ties | The same as they get |
| A battle the host plays for double with [Khô Máu](skills.md#khô-máu) | 4, or 2 for both |

Some points go from one player to another, and never more than that player has:

| What | Points |
|---|---|
| Losing a [duel](skills.md#khô-máu) | 2 |
| Backing out of a Khô Máu | 1 |
| Being over 21 when [Suy Luận](skills.md#suy-luận) says so | 1 |
| Having been the last to hold a card with a [contract](skills.md#giao-kèo) of Giao Kèo when it goes back into the deck | 1 for each contract |

One point can be lost to nobody: when your crush loses to the host, you lose 1, if you have any.

- **Dealt** a Xì dách: the cards turn up, the points come at once, and that player has no turn. The host battles them like
  everybody else, and until then [every skill can touch them](skills.md#true-for-all-of-them).
- **Made later**, on anyone's turn and by any means: paid on the spot, cards face-up, but still battled. That includes one
  made by choosing two of [Tố Giác](skills.md#tố-giác)'s three cards. A host gets 3 for it like everyone else, and the round
  goes on.
- Only real cards make the two: a hand is judged as if a [fake ace](skills.md#biến-hình) in it were not there. A card that [Xoá Sổ](skills.md#xoá-sổ)
  erased is one for a Ngũ linh, and never for a Xì dách or a Xì bành. One that is worth 0 because points were taken from it is a card like any other.
- Every new set of cards can pay again. The same cards never pay the same player twice in a round, however their points
  change.
- **With the help of a skill**, one hand a round pays each player, whether it is a Xì dách, a Xì bành or a Ngũ linh: the first they get. What you
  were dealt or hit yourself pays every time and uses up nothing.
  - Cards you hit count as helped if a skill, your own or somebody else's, has changed your hand since your turn began. So
    Giả Kim Thuật and then a hit is help. Losing a card on somebody else's turn and hitting an ace in yours is not.
  - Two cards chosen out of [Tố Giác](skills.md#tố-giác)'s three, and the new hand of a [Quyết Đấu](skills.md#quyết-đấu),
    are help as well.
  - When such a hand does not pay any more, only its owner is told. The cards stay face-down. If they lie open already, everybody is.
- **The log names the reason for all points that somebody gets**, in the same line or in the one before. So a hand that pays is called out
  every time, also when its cards have been lying open.

- **A Ngũ linh can still lose** to a hand with more points. Whoever holds one and has not been battled yet reads that above their cards, and an
  AI with every look at the table. Not if a fake ace has put the hand over 21.

## Xì bành

Exactly two aces, both of them real. What skills added to them does not matter, but an ace that Xoá Sổ erased is none.

- **Its owner is vô địch until the round ends.** Nobody can choose them or one of their cards, and nothing changes their hand, not
  even their own skill. They are missing where a skill lists whom it can hit. Talismans fall off them.
- **It beats every other hand** in a battle, for the usual points, and only ties with another Xì bành. So it is never non, never
  halved, and no tag of Áp Chế is handed out around it.
- **Dealt to a player:** the cards turn up, 5 points, and no turn, as with a dealt Xì dách. The host still battles them.
- **Dealt to the host:** 7 points, and the round ends.
- **Made later:** the cards turn up and the turn is over at once, also for somebody whose turn is still to come. It pays 5 and counts
  for the one hand a round that [a skill had a part in](#points). If that has been paid already there are no points, and they are vô địch
  all the same.
- **Made later by the host:** 5 and not 7. They cannot hit any more, but go on battling, and their skill still works on others.
- **[Vũ Hội](skills.md#vũ-hội)** has them in it, because the whole table plays.

What the skills do that reach somebody in another way is [in their list](skills.md#xì-bành-and-the-skills).

## Going over 21 (quắc)

- It does not end the turn. You can still hit, up to eleven cards, or use a skill to save yourself.
- It is a secret, so there is no event for it. The player sees their own total turn red. The table finds out in the
  battle, or once all of that player's cards are face-up. A sound or effect for everyone at any earlier moment would give
  the hand away.
- Two skills are meant to let it out: [Suy Luận](skills.md#suy-luận) with a guess, and [Quỷ Nhập](skills.md#quỷ-nhập), whose
  extra use tells the table that somebody is not over 21 after a hit.

## Too few points (non)

- A player with fewer than 16 points is **non**, and a host with fewer than 15. In a battle or a duel that hand counts as nothing.
- What counts is the number that is compared: after the hand was halved, and with the tags of [Áp Chế](skills.md#khô-máu). So in the second battle of a
  Quyết Đấu a hand needs 32, and a tag of −3 makes 18 non.
- A Ngũ linh is never non, however little it adds up to. It wins against a hand that counts as nothing, and still loses to a
  better one. Once a skill has taken one of its five cards away, or [turned it into an ace](skills.md#biến-hình), it is a hand
  like any other.
- It only matters when hands are compared. Nobody has to hit, [Suy Luận](skills.md#suy-luận) does not call it quắc, and
  [Án Tử](skills.md#án-tử) can strike such a hand if it is the best there is.
- Everyone sees it on their own total, written as "(non)" on grey. The others find out when the cards are face-up.

## Winning

- Checked when a round is over and everyone has been the host equally often, so after round 4, 8, 12 and so on. The highest
  score wins if it has reached the limit. If nobody has, everyone is the host once more.
- **The limit** is 15 points. The room leader can choose any number from 10 to 30, [between matches](../server/rooms.md).
- **A tie at the top** at that moment means single rounds, until someone leads alone.
- **Enough points too early:** from then on the end of each round says how many are still to come, and the very last one is
  announced. Nobody has won yet: points can still be lost, and others can overtake.

## Time to answer

| Question | Time | If it runs out |
|---|---|---|
| [Picking a skill](#picking-a-skill) | 40 s | One of the two, by chance |
| Your turn | 60 s | Stand. A host battles the next player in line. |
| A chance to react | 16 s | Pass |
| What a [possessed](skills.md#quỷ-nhập) player does first | 5 s | That talisman falls off |
| Whether a possessed player's skill reacts | 16 s | It does not, and one talisman falls off |
| Picking a crush, what to say with Suy Luận, a card to drop for it | 16 s | One by chance |
| A duel with [Khô Máu](skills.md#khô-máu) | 16 s | Back out. A battle for double goes ahead |
| Taking a card that [Án Tử](skills.md#án-tử) cut off | 40 s | Take none |
| Swapping cards with [Tiên Tri](skills.md#tiên-tri) or [a crush](skills.md#chiếm-hữu) | 16 s | What you have swapped by then counts. If you are gone, nothing is swapped |
| Where somebody else's card goes with [Giấu Bài](skills.md#giấu-bài) | 16 s | On top of the deck |
| Where the tags of [Áp Chế](skills.md#khô-máu) go | 16 s | Nowhere |
| Dropping a card with [Cuồng Nộ](skills.md#quyết-đấu) | 16 s | None is dropped |
| Choosing a card for a Giao Kèo or a loan | 40 s | A random card, out of those allowed |
| Where the contract of a [possessed](skills.md#giao-kèo) player goes | 40 s | Nowhere, and it is gone |
| Choosing a card to erase with [Xoá Sổ](skills.md#xoá-sổ) | 16 s | None is erased |
| Taking a card out of Lừa Đảo's pool | 40 s | The one that makes your best hand |
| Dropping one of Tố Giác's three cards | 16 s | You keep the two that are worth most |
| Looking at the next three cards with Chí Mạng | 10 s | The round goes on |
| Putting a card into Lừa Đảo's pool | 6 s | Your highest card out of those allowed, an ace being 11 |
| A false question to [somebody in disguise](skills.md#the-disguise) | 3 to 5 s, by chance | Pass. The others see the time of a real one |
| A [minigame](minigames.md) | 3 s to get ready, 30 s to play | What you have reached by then counts |

A whole turn has three minutes. Somebody who has thought for that long, over all their questions in it, gets 5 seconds for each
further one, as many as they still want. An [AI](../server/ai-players.md) has at least 25 seconds for every question.

The room leader can make all of them shorter or longer together: half, one and a half, two or three times these. Only false
questions and minigames stay as they are. On screen the setting goes by the length of a turn, from 30 to 180 seconds. See
[rooms](../server/rooms.md).

## Decisions

- **Owner:** no hitting with eleven cards. More never fit into 21 (four aces, four twos, three threes), and without a limit one
  player could empty the deck, block everyone after them and, with Vùng Ký Ức, take it all back. Every hit also costs
  [messages and a write](../server/hosting.md#what-the-free-plan-allows).
- **Owner:** the host picks one player at a time, and each battle is shown and settled before the next.
- **Owner:** a host dealt a Xì dách gets 6 and the round ends. It was 9, which was too much for luck alone.
- **Owner:** a player dealt a Xì dách is battled, and nobody is safe from a skill because of a Xì dách or Ngũ linh. Only a Xì bành makes
  safe. One rule for all skills. The cards lie open, so such a hand pays at once and is then the best place to shop for good cards.
- **Owner:** a Xì bành pays 5 and never the 3 of a Xì dách on top, 7 and the end of the round for a host who is dealt it, and only 5 for a
  host who makes it later. Its owner cannot be touched by any skill, their own included, and beats everything but another one.
- A Xì bành turns up even if it pays nothing, because everybody has to know why they cannot choose its owner. In the statistics
  it counts as a Xì dách.
- **Owner:** a match only ends when everyone has been the host equally often. A tie at the top is then played off in single
  rounds.
- **Owner:** the limit can be chosen in the room, from 10 to 30.
- **Owner:** too few points are judged like too many. 16 for a player and 15 for the host, as in the game people know, and never for a Ngũ linh. So
  standing on a small hand and hoping for the host to go over 21 is worth no more than a tie.
- **Owner:** every new Xì dách or Ngũ linh that was dealt or hit pays, not only the first. With the help of a skill only one pays per
  player and round, whatever it is, because a host with Giả Kim Thuật could collect a whole match of bonuses in one round. It used to be
  one of each. The first one is the one that pays, and not the best one.
- **Owner:** 60 seconds for a turn and 16 per reaction, twice as long as in the first version, with a setting to change it.
- **Owner:** three minutes for a whole turn, because every hit starts a new 60 seconds, and one player could hold up the table for eleven
  of them.
- **Owner:** the times of the five newer skills, and what happens when they run out. The waiting time also stretches Lừa Đảo
  's 6 seconds, to anything from 3 to 18, but never the 3 to 5 seconds of a false question.
- **Owner:** a note reminds whoever holds a Ngũ linh that it can still lose.
- **Owner:** the same cards never pay twice, so neither going back in time nor changing a card's points can farm a bonus.
- **Owner:** a Xì dách made by choosing out of three cards pays the normal 3, for a host too, and does not spare anyone the
  battle.
- **Owner:** the points and times of the eight newest skills, where they were given: the same as your crush gets, −1 when they
  lose, 2 for a duel, 1 for backing out and 1 for Suy Luận, and 5 seconds to decide for a possessed player.
- **Owner:** two skills to pick from, for the host too, every round, 40 seconds.
- Players dealt a Xì dách are paid even when the host has one too.
- The highest score wins, not the first to reach the limit. Reaching it is enough, nobody has to pass it.
- The limit is part of the rules a match started with, so a new one counts from the next match.
- **Owner:** all points, uses and times sit together in [DEFAULT_RULES](../../src/engine/rules.ts). The rules screen and the
  skill texts take their numbers from there. A match that is already running
  [keeps its own](../engine/flow-and-events.md#saving-a-match).
