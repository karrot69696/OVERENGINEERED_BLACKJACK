# Bots

- They fill empty seats when a match starts, and take over for people who [drop out](../server/rooms.md), except in the middle
  of [a minigame](minigames.md#dropping-out).
- A bot is given the table exactly as a person in that seat would see it, so it cannot cheat. Cards it has not seen count
  as 7, and a hidden hand that stood counts as at least 17. A skill in disguise fools it like everyone else.
- They answer at once. The short pause on screen is only shown, see [time](../protocol/messages-and-time.md).
- Six names, [a face by chance](../client/art-and-text.md#pictures), one way of playing.

## How they play

- **Enemies:** for a player, only the host. For the host, everyone not battled yet. Skills are never aimed at anyone else
  on purpose.
- **Hitting:** always below 17, and up to 18 with four cards, for Ngũ linh. From 17 it is a gamble that gets rarer as the
  risk grows. With five cards they stop, because that is a Ngũ linh, and with six they go on as long as the hand is
  [non](rules.md#too-few-points-non).
- **Non:** once they have stood, a hand with too few points is worth as little to them as one over 21, so they give a card away for one that lifts it to 16.
- **As the host:** the player with the most cards is battled first, because a long hand has most likely gone over 21.
- **Skills:** they use one when it improves their own hand or hurts an enemy, with some chance involved.
- **Giấu Bài** throws away what is in the way, like Giả Kim Thuật. With nothing in the way it takes a card from a strong enemy,
  and top or bottom is left to chance. **Nợ Máu** saves a hand that is just over 21, or pushes an enemy over. **Lừa Đảo** is for
  any hand below 18 or over 21, with as many guests as possible. **Tố Giác** is used when the card it costs was in the way, or
  now and then to stop an enemy.
- **Giao Kèo** is for a hand that is over 21 or too weak to stand with, and now and then against an enemy. A bot signs one contract at a time and puts
  it where it helps most, by what it can see. If it helps nowhere, it goes on somebody else's card before the turn ends, because that may still bring a point. The contract of
  somebody it has possessed goes where it helps the bot.
- **Vũ Hội** is used at the first chance: there are points to win and nothing to lose. Which game it is, is left to chance.
- **Quỷ Nhập** goes on an enemy who has not played yet, now and then with two talismans, and makes them hit if they seem to have
  enough already. A Giao Kèo is the exception: they force that when their own hand is over 21, and now and then otherwise. When it can answer for somebody's skill it mostly does, aiming at anyone but itself. **Xoá Sổ** saves a hand
  that is over 21, or takes the card that a strong enemy would miss the most. **Biến Hình** is only for its own hand, and turns a card into an ace only when that
  saves it. **Khô Máu** challenges with 17 or more, because a duel is fought at once. As the host a hand that is not hopeless
  will do, because the tags do the rest. Accepting one needs a very good hand. **Án Tử** is used at the first chance, because it
  cannot hit them.
- **Chiếm Hữu:** the crush is left to chance. Once a bot does not want to hit any more, it looks at the crush's cards if its own
  hand could be better, and swaps one or two so that both hands are as good as they can be. Its own counts for a little more. It does not pay to see the
  same cards twice.
- **Vùng Ký Ức** goes back for a better hand, or to turn an open Xì dách or Ngũ linh face-down before somebody takes from it.
- **Tiên Tri** is used below 18. Of all the ways to swap they take the one that leaves the best hand, and swap nothing when none
  is better. If they are still going to hit, cards that would be too much go to the bottom. They do not collect Duyên on purpose.
- **Đoạt Mệnh** steals only with room for another card, from an enemy. **Áp Chế** goes where it wins against what the other hand looks
  like, and **Cuồng Nộ** drops a card only when that helps.
- **Suy Luận** goes by the number of cards: five hidden ones are probably over 21. Four are not worth the risk, because a wrong
  guess opens the whole hand. Bots never accuse
  anybody of being a Quyết Đấu.
- **Picking a skill** is left to chance, because they have not seen any cards yet.
- **After a Quyết Đấu** they draw until the half of their hand beats the host's cards, which lie open by then.
- **In disguise** they let every false question go at once, as bots do with real ones. With a false Vùng Ký Ức they save hands
  like a bot with a real one.

## In a minigame

- **In a race** a bot knows the way through the course, but its hand is unsteady, and now and then it misses an obstacle
  altogether. Some have a better day than others. After a crash it tries something slightly different, so it never gets stuck.
- Half of them get beyond 162 metres in TRỐN NỢ and 106 in LÁCH LUẬT, and one in ten beyond 197 and 145. A perfect run would
  be 255 and 195.
- **On the board** it thinks only now and then, hesitates at the edge, and does not always take the best way. It sees the others
  late: as they were almost a second ago in CƯỚP ĐẤT, and half a second ago in CƯỚP NGÔI.
- In CƯỚP ĐẤT it plans four plots ahead and likes to steal. Four bots end up with 33 of the 135 plots each on average, and one in
  ten with more than 42.
- In CƯỚP NGÔI it goes to where it is going to meet the wearer, and once it has the crown on, to where it has the most room. Four
  bots rob each other 9 times in a game, and one in fourteen ends up with nothing.
- Imagined people were played against three of them. In both games a casual one gets about as many points as a bot, and a good
  one clearly more.

## Decisions

- **Owner:** bots fill empty seats and replace people who disconnect.
- A bot also answers for an [AI player](../server/ai-players.md) that takes too long, and plays minigames for it. The two are not the same:
  a bot is a few rules in the game, an AI is somebody's Claude or ChatGPT.
- **Owner:** bots play and answer to every skill, and never read a hidden one.
- Bots choose by the **kind** of choice (a card, players, save or go back) unless they were taught about that skill or step.
  So they can use a new skill at once, but with the judgement meant for an old one until
  [Mind](../../src/engine/bot.ts) is taught better.
- A bot on the board never thinks in a steady rhythm. If it did, it could only turn on every second plot, and would leave the
  ones in between to whoever notices.
- A bot can never block a room. If its answer is not legal, the same happens as when time runs out.
