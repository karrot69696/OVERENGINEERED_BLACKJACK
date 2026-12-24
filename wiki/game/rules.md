# Rules

Xì Dách, the Vietnamese blackjack, for four players. A match is a series of rounds, and 15 points win it.

## A round

```mermaid
flowchart TD
  deal["Deal two cards each. New host, new skills"] --> bj{"Host dealt 21?"}
  bj -- yes --> nine["Host gets 9"] --> over
  bj -- no --> players["Each player in turn: skill or hit as often as they like, then stand"]
  players --> host["Host: skill, hit or battle, until everyone has been battled"]
  host --> over["Round over"]
  over --> top{"One leader with 15 or more?"}
  top -- no --> deal
  top -- yes --> win["Match over"]
```

- **Host:** random in round 1, then the next seat every round. The seat after the host starts, and the host goes last.
- **Skills:** everyone gets a different one every round. If the room leader switches that off, everyone keeps the skill
  from round 1, and [Vua Lì Đòn](skills.md#vua-lì-đòn) is not among them.
- **A turn** is any number of skills and hits, then a stand.
- **The host** never stands. They battle every player once, in any order, and may hit or use a skill in between. The
  last battle ends the round. Only Vua Lì Đòn makes the host battle somebody a second time.

## Hand value

- J, Q and K count 10. An ace counts 11, 10 or 1, whichever gives the best total that is not over 21. So two aces make 21.
- Points that a skill [added to a card or took from it](skills.md#boosts-and-loans) count as well.
- In the second battle of a Vua Lì Đòn only half of the hand counts, rounded down, and an ace is worth whatever gives the
  best half. So 42 and 43 are 21, and 44 is over. Everything else goes by the whole hand.

## Battles

- Both hands turn face-up and the higher total wins. A hand over 21 counts as nothing, so two of them tie.
- The host's cards stay face-up. Cards the host draws after that are hidden until the next battle.

## Points

| What | Points |
|---|---|
| Winning a battle | 2 |
| A tie | 1 for both |
| Xì dách: 21 with exactly two cards | 3 |
| Ngũ linh: exactly five cards, 21 or less | 5 |
| A host who is dealt a Xì dách | 9, and the round ends there |
| The best three in a [minigame](minigames.md#true-for-all-of-them) | 3, 2 and 1 |

- **Dealt** a Xì dách: the cards turn up, the points come at once, and that player has no turn and no battle this round.
- **Made later**, on anyone's turn and by any means: paid on the spot, cards face-up, but still battled. That includes one
  made by choosing two of [Bắt Bài](skills.md#bắt-bài)'s three cards. A host gets 3 for it like everyone else, and the round
  goes on.
- Every new set of cards can pay again. The same cards never pay the same player twice in a round, however their points
  change.
- **With the help of a skill**, Xì dách pays a player once a round, and so does Ngũ linh. What you were dealt or hit yourself
  pays every time and uses up nothing.
  - Cards you hit count as helped if a skill, your own or somebody else's, has changed your hand since your turn began. So
    Trả Hàng and then a hit is help. Losing a card on somebody else's turn and hitting an ace in yours is not.
  - Two cards chosen out of [Bắt Bài](skills.md#bắt-bài)'s three, and the new hand of a [Vua Lì Đòn](skills.md#vua-lì-đòn),
    are help as well.
  - When such a hand does not pay any more, only its owner is told. The cards stay face-down.

## Going over 21 (quắc)

- It does not end the turn. You can still hit, or use a skill to save yourself.
- It is a secret, so there is no event for it. The player sees their own total turn red. The table finds out in the
  battle, or once all of that player's cards are face-up. A sound or effect for everyone at any earlier moment would give
  the hand away.

## Winning

Checked only when a round is over. The highest score wins if it is 15 or more. A tie at the top means another round,
until someone leads alone.

## Time to answer

| Question | Time | If it runs out |
|---|---|---|
| Your turn | 60 s | Stand. A host battles the next player in line. |
| A chance to react | 16 s | Pass |
| Choosing a card for a Hack Não or a loan | 40 s | A random card, out of those allowed |
| Taking a card out of Đào Lửa's pool | 40 s | The one that makes your best hand |
| Dropping one of Bắt Bài's three cards | 16 s | You keep the two that are worth most |
| Looking at the next three cards with Bẻ Lái | 10 s | The round goes on |
| Putting a card into Đào Lửa's pool | 6 s | Your highest card, an ace being 11 |
| A false question to [somebody in disguise](skills.md#the-disguise) | 3 to 5 s, by chance | Pass. The others see the time of a real one |
| A [minigame](minigames.md) | 3 s to get ready, 30 s to play | What you have reached by then counts |

The room leader can make all of them shorter or longer together: half, one and a half, two or three times these. Only false
questions and minigames stay as they are. On screen the setting goes by the length of a turn, from 30 to 180 seconds. See
[rooms](../server/rooms.md).

## Decisions

- **Owner:** the host picks one player at a time, and each battle is shown and settled before the next.
- **Owner:** a host dealt a Xì dách gets 9 and the round ends.
- **Owner:** every new Xì dách or Ngũ linh that was dealt or hit pays, not only the first. With the help of a skill each of the
  two pays once per player, because a host with Trả Hàng could collect a whole match of bonuses in one round: 41 % of the time,
  when playing for nothing else. Now that is 3 %.
- The limit counts per round, like the uses of a skill, and separately for Xì dách and Ngũ linh.
- **Owner:** 60 seconds for a turn and 16 per reaction, twice as long as in the first version, with a setting to change it.
- **Owner:** the times of the five newer skills, and what happens when they run out. The waiting time also stretches Đào
  Lửa's 6 seconds, to anything from 3 to 18, but never the 3 to 5 seconds of a false question.
- **Owner:** the same cards never pay twice, so neither going back in time nor changing a card's points can farm a bonus.
- **Owner:** a Xì dách made by choosing out of three cards pays the normal 3, for a host too, and does not spare anyone the
  battle.
- Players dealt a Xì dách are paid even when the host has one too.
- The highest score wins, not the first to pass 15.
- **Owner:** all points, uses and times sit together in [DEFAULT_RULES](../../src/engine/rules.ts). The rules screen and the
  skill texts take their numbers from there. A match that is already running
  [keeps its own](../engine/flow-and-events.md#saving-a-match).
