# Rules

Xì Dách, the Vietnamese blackjack, for four players. A match is a series of rounds, and 15 points win it.

## A round

```mermaid
flowchart TD
  deal["Deal two cards each. New host, new skills"] --> bj{"Host dealt 21?"}
  bj -- yes --> nine["Host gets 9"] --> over
  bj -- no --> players["Each player in turn: skill or hit as often as they like, then stand"]
  players --> host["Host: skill, hit or battle, until everyone has been battled once"]
  host --> over["Round over"]
  over --> top{"One leader with 15 or more?"}
  top -- no --> deal
  top -- yes --> win["Match over"]
```

- **Host:** random in round 1, then the next seat every round. The seat after the host starts, and the host goes last.
- **Skills:** everyone gets a different one every round. If the room leader switches that off, everyone keeps the skill
  from round 1.
- **A turn** is any number of skills and hits, then a stand.
- **The host** never stands. They battle every player once, in any order, and may hit or use a skill in between. The
  last battle ends the round.

## Hand value

- J, Q and K count 10. An ace counts 11, 10 or 1, whichever gives the best total that is not over 21. So two aces make 21.
- Boosts from [Hack Não](skills.md#boosts) are added on top.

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

- **Dealt** a Xì dách: the cards turn up, the points come at once, and that player has no turn and no battle this round.
- **Made later**, on anyone's turn and by any means: paid on the spot, cards face-up, but still battled.
- Every new set of cards pays again. The same cards never pay the same player twice in a round.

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
| Choosing a card for a Hack Não | 40 s | A random card |
| Looking at the next three cards with Bẻ Lái | 10 s | The round goes on |

The room leader can make all of them shorter or longer together: half, one and a half, two or three times these. On screen
the setting goes by the length of a turn, from 30 to 180 seconds. See [rooms](../server/rooms.md).

## Decisions

- **Owner:** the host picks one player at a time, and each battle is shown and settled before the next.
- **Owner:** a host dealt a Xì dách gets 9 and the round ends.
- **Owner:** every new Xì dách or Ngũ linh pays, not only the first.
- **Owner:** 60 seconds for a turn and 16 per reaction, twice as long as in the first version, with a setting to change it.
- The same cards never pay twice, so going back in time with Quay Xe cannot farm points.
- Players dealt a Xì dách are paid even when the host has one too.
- The highest score wins, not the first to pass 15.
- All points and times sit together in [DEFAULT_RULES](../../src/engine/match.ts). The rules screen repeats them in
  words, so change [RULES](../../src/client/i18n/rules.ts) as well. A match that is already running
  [keeps its own](../engine/flow-and-events.md#saving-a-match).
