# Skills

The old names are in [REGISTRY.md](../../REGISTRY.md#skills), for whoever still uses them.

| Skill | In the original | Uses per round | When | What it does |
|---|---|---|---|---|
| Giả Kim Thuật `traHang` | Deliverance | 3 | Your turn | Puts one of your cards at the bottom of the deck |
| Giao Kèo `hackNao` | Neural Gambit | 2 | Your turn | Two players each show a card. The difference is a contract, which goes on any card for more points or for fewer |
| Đoạt Mệnh `latKeo` | Fatal Deal | 3 | Someone else hits, or your turn | Swaps one of your cards for the card they drew, or steals one for two uses |
| Vùng Ký Ức `quayXe` | ChronoSphere | 3 | Your turn, or when asked | Saves your hand, or goes back to the saved one |
| Chí Mạng `beLai` | Destiny Deflect | 3 | Anyone hits, even you | Sends the drawn card to another player |
| Giấu Bài `gatGio` | | 3 | Your turn | Puts one of your cards on top of the deck, or for two uses somebody else's on either end of it |
| Nợ Máu `choVay` | | 3 | Your turn | Moves 3 points from one of your cards to someone else's |
| Lừa Đảo `daoLua` | | 3 | Your turn | Everyone invited puts a card in the middle, and you choose first |
| Tố Giác `batBai` | | 3 | Someone else pays for a skill | Cancels it, for one of your cards |
| Quyết Đấu `liDon` | | 1 | You lose to the host or tie, by itself | A new hand, a new turn and a second battle |
| Vũ Hội `anhEm` | | 1 | Your turn | Everyone plays a minigame of your choice. You get a point, and so do the best three |
| Chiếm Hữu `chiemHuu` | | 2 | Your turn, or right before your crush's first battle | A secret crush, whose cards you see and swap with yours, and whose points you share |
| Quỷ Nhập `quyNhap` | | 3 | Your turn, or right before someone else's | Decides once for another player, or twice for two uses |
| Xoá Sổ `xoaSo` | | 1 | Your turn | Sees every card on the table and erases one: it is worth 0 and stays where it is |
| Biến Hình `bienHinh` | | 2 | Your turn | Adds a fake ace to any hand, or for two uses turns any card into one |
| Khô Máu `khoMau` | | 1 | Your turn | A duel for 2 points on the spot, or a battle for double as the host, with +3 and -3 to hand out |
| Án Tử `chemDau` | | 1 | Your turn | The best hand among the others loses its best card before the first battle. Nobody can cancel it |
| Suy Luận `suyLuan` | | 3 | Your turn | Guess what somebody is hiding |
| Tiên Tri `tienTri` | | 2 | Your turn, or right before your battle | Swaps cards of yours for some of the next three of the deck, and sorts the rest |

## True for all of them

- Uses are refilled every round.
- Đoạt Mệnh and Chí Mạng react to a **hit** only, not to dealing or to cards a skill takes from the deck.
- Players are asked one at a time, in seat order from whoever's turn it is. Free effects come before questions.
- The reason for a reaction is checked again before it happens. If an earlier reaction removed it, the question is
  skipped and costs nothing.
- Whatever costs a use can be cancelled by [Tố Giác](#tố-giác) between paying and the effect, all but [Án Tử](#án-tử). Whatever
  is free cannot.
- Where a skill has a dearer way to use it, for two uses, that is only offered while you have two left.
- Only one Xì dách, Xì bành or Ngũ linh a round that a skill had a part in [pays](rules.md#points) a player, whichever comes first.
- A card that changes hands lands face-down, but whoever had seen it still knows it. Only a swap with a [crush](#chiếm-hữu)
  makes the others forget.
- Points that go from one player to another are never more than the first one has. Nobody drops below 0.
- **A Xì dách or Ngũ linh protects nobody**, dealt or made. Its points are paid and stay, but the cards lie open for everyone to
  choose from, and every skill works on that player like on anybody else. The hand that is battled in the end can be over 21 or
  [non](rules.md#too-few-points-non).
- **A Xì bành protects from everything.** See below.

### Xì bành and the skills

Whoever has a [Xì bành](rules.md#xì-bành) is on no list, and neither are their cards. A skill that has nobody else left cannot be used, and a
reaction that has nothing else left is not asked about. Lừa Đảo invites fewer. What else could reach them:

| Skill | What happens |
|---|---|
| Án Tử | Passes them by and hits the best of the others, or nobody if there is no other |
| Quỷ Nhập | Talismans on them fall off at that moment, and none can be put on |
| Chí Mạng | Cannot send a card to them |
| Đoạt Mệnh | Their cards cannot be stolen. Their own sees what others draw, and cannot swap for it |
| Chiếm Hữu | Cannot pick them as a crush, and if there is nobody else there is none this round. A crush who gets one later cannot be swapped with, and nor can the owner of the skill. Points for the crush go on. Quỷ Nhập is still offered the skill of its owner as long as the crush is secret, or that would tell who it is. Using it swaps nothing |
| Lừa Đảo | They are not invited. Somebody who gets one out of the pool keeps it |
| Khô Máu | They cannot be challenged, and the host cannot play them for double. A double they have said yes to before stays one. Áp Chế is left out as soon as one of the two has one |
| Suy Luận | Cannot accuse them. Its own owner drops no card for a right guess |
| Quyết Đấu | Two aces in the second battle are not halved and win it. A tie of two Xì bành is no reason to come back |
| Cuồng Nộ, Tiên Tri, Vùng Ký Ức | Their owner is not asked, because their hand cannot change |
| Tố Giác | Has no card to pay with, so it is not asked. Others can still cancel what a host with one does to the table |
| Vũ Hội | They play like everybody else |

## Giả Kim Thuật

- One free extra use when your turn starts, two as the host, who has five in all. A player who is dealt a Xì dách has no turn, so gets none.
- The table sees that a card went back, not what it was. A small girl [blasts it there](../client/table-and-animation.md#giả-kim-thuật).
- Hitting again right after it counts as [the help of a skill](rules.md#points), so it cannot collect one bonus after another.

## Giao Kèo

- Choose any two players, yourself included. Both pick a card at the same time, the whole table sees both, and the difference between them is a
  **contract** that you hold. Nothing happens to the two cards, and those that were hidden turn face-down again. Everyone remembers them: a small
  note stays on the card.
- For the difference an ace is 1 and J, Q, K are 11, 12, 13, plus or minus what skills have done to the card before. So contracts can snowball.
- **Until your turn ends** you can put the contract on any card on the table, yours or somebody else's, and choose whether it adds its points or
  takes them away. That is free and cannot be cancelled. You can hit, or sign another one, and decide later. You can hold two at once and use
  them in any order.
- Whatever you still hold when your turn is over is gone. A host has it until the last battle.
- It goes on no card of a Xì bành and on none that [Xoá Sổ](#xoá-sổ) erased. An erased card can still be shown for a contract, and counts as 0 there.
- **When that card goes back into the deck in the same round, whoever held it last pays you 1 point**, for each contract on it. It does not
  matter who had it when the contract was signed, or what took it away. A fake ace that breaks instead counts as well, and for a card that Án Tử
  cut off and nobody claimed, whoever lost it pays. You pay yourself nothing, and somebody without points pays nothing. The end of a round is no
  such return.
- A difference of 0 is a contract too. It changes no points, but the card can still cost its holder one.
- **If [Quỷ Nhập](#quỷ-nhập) made somebody use it, whoever did that puts the contract on a card as well**, right after the two cards were shown. They can
  also leave it. Then it is gone, and so it is when their time runs out. The player who was made to sign never decides about it, but is the one who gets
  paid for it. With two talismans each contract is decided before the next talisman.

### Boosts and loans

- Points added to a card or taken from it belong to that card **on the table**. They are public and written on it even when
  it lies face-down, and stay on it when it is swapped, deflected or goes through a pool. So do the contracts that are on it.
- There is no upper limit, but **no card counts less than 0**. What was taken beyond that still stands on the card, and comes off first
  when points are added again.
- The deck holds printed cards only. A card that goes back into it loses them, so nobody can ever draw an altered card, not
  even with Vùng Ký Ức. The same goes for contracts and [Duyên](#duyên). A [fake ace](#biến-hình) does not go into the deck at all.

## Đoạt Mệnh

- For free, you see every card another player hits, even with no uses left.
- **In your own turn** you can steal a card for **two** uses. You choose it from any other hand, mostly by its back, and give
  nothing for it. Players who have been battled keep their cards.
- As long as you have a use left and a card to give, every card that another player hits [is tied up in the middle](../client/table-and-animation.md#đoạt-mệnh)
  of the table before you are asked about it, for everyone to see. It already belongs to whoever drew it.
- If Chí Mạng sent the card elsewhere first, you can still swap for it with whoever holds it now. If it was sent to you,
  you are not asked.

## Vùng Ký Ức

- **Saving** is free and unlimited, and only the latest save counts. The table sees that you have one, not what is in it.
- **Going back** costs one use. Your whole hand goes to the bottom of the deck, then each saved rank is taken from the bottom
  up, so your own cards come back first where they match. Suits may differ, and added points are gone. They come face-down and
  in a new order, so nobody can tell which is which.
- Going back is not offered when it would change nothing, or when your hand and the deck no longer hold the ranks. Turning open
  cards face-down is a change.
- You are asked when another player's turn starts (to save), and when your total changes outside your own turn, whatever
  changed it. On your own turn you use the button.
- **With a Xì dách or Ngũ linh that lies open** you are asked to go back at the start of anybody's turn, the host's too, as soon
  as that hand is saved. So you save it in one turn and hide it in the next. It does not pay again.
- For free, the first time in a round that you go back outside your own turn, you gain a use. Not if Tố Giác cancelled it.

## Chí Mạng

- For free, you see the top three cards of the deck just before the first turn. They stay up until you press BỎ QUA or
  [the time](rules.md#time-to-answer) is over, and the round waits for you. The others only see that you are looking.
- You recognise those cards when someone draws them.
- The card can go to anyone except you and whoever holds it, also to players who already stood.
- As long as you have a use left, every card that is hit [stops in the middle](../client/table-and-animation.md#chí-mạng) of the table
  before you are asked about it, for everyone to see. It already belongs to whoever drew it.

## Giấu Bài

- **For one use** one of your cards goes on top of the deck.
- **For two uses** you take a card out of any other hand, mostly by its back, and say whether it goes on top of the deck or to
  the bottom. Only then do you see what it was. Players who have been battled keep their cards.
- The table sees that a card went there, not which. Whoever had seen that card before knows, of course.
- You know the cards you have put there. Those on top
  [stay next to the deck](../client/table-and-animation.md#reading-the-table) for you, and you recognise each of them when
  somebody draws it. You lose sight of the order on top when somebody else uses Tiên Tri, because nobody hears what they put where.
- For free, everything **you hit** comes from the bottom of the deck, so you never slip on your own card. A card that Giả Kim Thuật
   or Tố Giác just put there is the next one you get.
- Being dealt cards is not hitting: those come from the top for everyone.

## Nợ Máu

- Choose one other player. You each pick a card at the same time and the whole table sees both, as in a Giao Kèo. Your card
  loses 3 points, theirs gains 3, and both turn back.
- Here an ace of yours is worth 1 and J, Q, K are 10. No card may drop below 1, so you can only lend from a card worth 4 or
  more. If you have none, the button is blocked.
- Never the same player twice in a row within a round. A loan that was cancelled does not count.
- Losing points can take you back below 21, and theirs can take them over it.
- It can turn a hand into a Xì dách or Ngũ linh, which pays [like any other made with a skill](rules.md#points). It can never
  make the same cards pay again.

## Lừa Đảo

- Invite as many other players as you have uses before paying: three, then two, then one. Fewer is fine too.
- You and everyone invited put in one card, face-down and at the same time, with only 6 seconds for it.
- You look at all of them and take one, which turns up for the whole table and stays that way. The rest is shuffled and dealt
  back, one to each invited player. So every hand keeps its size.
- **Nobody who is invited can put in the same card twice in a row.** The one they got back last time is marked for them, and
  they have to choose another one. If it is their only card, they may put it in again. You can always put in what you like.
- Nobody can follow a card through the shuffle, not even with a modified browser. Only a card with added or missing points
  gives itself away, because those stay visible. With a single guest there is nothing to shuffle.

## Tố Giác

- When another player pays a use, you are asked whether to give up a use and a card of your own. Your card goes to the
  bottom of the deck. Their skill has no effect, and their use is gone all the same.
- You need a card in hand. What costs nothing, like saving a hand or a free look, cannot be cancelled. Neither can
  [Án Tử](#án-tử), so you are not asked about her.
- Everyone sees that you are being asked: a girl [takes the portrait](../client/table-and-animation.md#tố-giác) of whoever used the skill, and it stays
  broken for a while if you cancel it. That is only for show.
- For free, you are dealt a third card at the start of a round, before the first turn, and drop one of the three to the bottom
  of the deck. If your first two are already 21, you are paid for them and get no third.

## Quyết Đấu

- It works by itself when you **lose** to the host or **tie**, also over 21. Not after a win.
- The points of the first battle stay as they are, so after a tie you both keep yours. Your old hand goes to the bottom of the
  deck, and you get two new cards and a whole new turn. Then the host goes on, and has to battle you once more before the round
  can end.
- In that battle [only half of your hand counts](rules.md#hand-value), and everyone sees both numbers. Below 32 in all it is
  [non](rules.md#too-few-points-non). Xì dách and Ngũ linh are still paid by the whole hand.
- **Cuồng Nộ**, for free, at the start of every battle of yours with the host: you show who you are, and may put one of your
  cards at the bottom of the deck. That happens before any card turns up, and in the second battle as well.
- A [duel](#khô-máu) is none of her business. You stay in disguise, there is no Cuồng Nộ, and losing it does not bring you back.
- Tố Giác can cancel the second battle, and then the use is lost for nothing. It cannot cancel Cuồng Nộ.
- The host never has it. In a room where everyone keeps their skill nobody has it, because everyone hosts in turn.

### The disguise

- It is always offered [together with](rules.md#picking-a-skill) Đoạt Mệnh, Chí Mạng or Vùng Ký Ức, and hides behind the one its
  owner turned down. Nobody else was offered that one, so nobody can know that it is false. Everybody else sees that skill, with
  its girl, its uses and its text.
- **On the table** the false skill behaves like the real one: the same pauses, the same looks at a drawn card or the deck, the
  same lines in the log, and the same bar when its owner is being asked.
- **Its owner** gets nothing out of it. They see backs instead of cards, their buttons are dead, and the question closes by
  itself after 3 to 5 seconds, or sooner if they pass.
- One thing does work: with a false Vùng Ký Ức they can save a hand, because saving is free and everyone sees it. Somebody who
  never saves would give themselves away. They can never go back to it.
- It comes off when the first battle of its owner with the host starts, or right after the round if there was none. A duel
  leaves it on.
- What a browser is told about it: [hidden cards](../engine/hidden-cards.md#a-hidden-skill).

## Vũ Hội

- You choose one of the [minigames](minigames.md) from four pictures. Then the round stops, and all four play it. You cannot leave
  anybody out. After it your
  turn goes on with the same cards, and as the host you still have the same battles ahead.
- You get 1 point for the party, however you do. First, second and third get 3, 2 and 1 points on top. [The rest about winning, ties and dropping out](minigames.md#true-for-all-of-them)
  is the same for every game.
- Tố Giác can cancel it before it starts. Then nobody plays, nobody gets a point, and the use is gone.
- Where everyone keeps their skill, somebody has it for the whole match or nobody does. If somebody has, there can be a
  minigame in every round.

## Chiếm Hữu

- Once everyone has two cards you pick another player as your crush, but not the host. As the host you can pick anybody. The
  table sees that you have picked, not whom.
- **For a use** you see the whole hand of your crush and swap as many cards with it as you like, one for one. Your crush is not
  asked. You can do that on your turn, or when you are asked right before the first time in the round that your crush has to
  show their cards, in a battle or a [duel](#khô-máu).
- Not once the crush has been battled. Nobody takes cards from somebody who is done, and as the host you could stock up there for free.
- The two of you know all the cards that have moved. The others only see that you have swapped. Every face-down card of both
  hands is a new one to them, so they cannot tell which ones have moved, and what they knew about them is gone. What skills have
  left on a card stays visible, and so does a fake ace. An open card that moves lands face-down.
- **For free**, when your crush beats the host or ties, you get as many points as they do. When your crush loses to the host,
  you lose 1. As the host that goes for your own battle with them.
- If the crush comes back with a [Quyết Đấu](#quyết-đấu), both battles count. In a battle [for double](#khô-máu) you get double
  as well, but never lose more than 1. Backing out of one is neither a win nor a loss.
- Bonuses, duels and minigames of your crush bring you nothing.
- The first look, point won or point lost tells everyone who your crush is.

## Quỷ Nhập

- Paste one or two talismans on anyone in your own turn, or on whoever comes next when you are asked right before their turn.
  Each costs a use. Everyone sees them, and nobody who wears one can get more. Somebody who has had their turn can only get
  any if their skill could still react to something.
- One talisman decides one thing, whichever comes first:
  - **Their turn starts.** You have 5 seconds to choose what they do first: hit, or use their skill. Everything about the skill is
    your choice. It is offered only if they could use it right now.
  - **Their skill could react, for a use.** You are asked instead of them, and choose everything about it.
- They pay, and you see their cards only as backs. What the skill shows its owner is shown to them, not to you.
- What their skill does for free stays theirs, like saving a hand or a look at a card.
- Then that talisman falls off, also when you pass or do not choose in time. The second one works right after the first, so at
  the start of a turn you decide the first two things they do.
- **For free**, when you make somebody hit and they are not over 21 after it, you get a use back. Only the first hit you force
  in a turn counts. So everybody hears that they are not over 21.
- Standing and battling are never offered, and neither is Khô Máu to a host, because that is a battle.
- Tố Giác is not asked about your own skills while its owner wears your talisman. Nobody would cancel themselves, but a talisman
  is used up.
- **The log names who it was**, in one line with what they made them do: "Opus ép Fable dùng Biến Hình lên Minh", or "ép Fable rút 1 lá". Everybody
  has seen who pasted the talisman, so that is no secret. About a [disguise](#the-disguise) the line is the same, and that nothing comes of it
  is all there is to see.
- It cannot be put on the owner of [Án Tử](#án-tử), and her scythe passes the owner of Quỷ Nhập by.

## Xoá Sổ

- You see every card on the table, and then choose one to erase, your own or somebody else's. You can also erase none. The look has been paid
  for by then, and the same goes for running out of time.
- **You know what you have seen** until the round ends, by the notes on the cards. Only a card that moves out of sight is lost to you. The others
  see that you look, and which card you erase, but not what it is.
- The erased card is worth 0 until the round is over, whatever is on it, and everyone sees the cross on it. Hidden, it stays hidden. **Nothing changes
  it any more and nothing takes it out of that hand.** It is on no list of cards to choose from. If a hand has no other card left, a skill
  that needs one cannot be used.
- It still is a card for a Ngũ linh. A Xì dách cannot be made with one.
- **A skill that takes the whole hand leaves it out:**

| Skill | What happens |
|---|---|
| Vùng Ký Ức | The rest goes back. If a card like the erased one was saved, the erased one takes its place: after 5 6 K with the king erased, going back gives 5 6 and the same king, which is still worth 0. Otherwise it stays as an extra card. That it was erased is no reason to go back |
| Quyết Đấu | It stays, next to the two new cards |
| Chiếm Hữu, Tiên Tri | It lies beside the cards that can be swapped |
| Án Tử | She takes the best card of the others. A hand with nothing else is left out |

- Duyên, points and contracts that were on it stay on it, and do nothing any more.

## Biến Hình

- **For one use** a fake ace for any hand, your own and those of players who stood included. Everyone sees whose it is, and that
  it is an ace.
- **For two uses** any card on the table, yours or somebody else's, turns into one. It is an ace then, whatever it was, and the
  old card is gone for this round. Points added or taken, contracts and Duyên are gone from it, nobody is paid, and nothing comes for
  the Duyên. What [Xoá Sổ](#xoá-sổ) has erased cannot be turned.
- It counts like any ace: 11, 10 or 1, whichever is best. So a hand of 21 whose own ace counts as 11 can take it as well.
- **For a Xì dách or a Ngũ linh it is not there at all.** The real cards are judged by themselves, and the fake ace only counts for the total
  of the hand. An ace, a ten and a fake ace are still a Xì dách, which does not pay a second time. Two real cards that make 21 only with its
  help are none. Five real cards that make 21 are a Ngũ linh, also when the fake ace puts the hand at 22, but in a battle it is over then.
  Turning one of five cards into an ace ends a Ngũ linh. Turning one card too many into an ace can leave a hand that pays, such as an ace and a ten.
- It can be swapped, sent on, stolen or given up like any card. Where another card would go into the deck, it breaks into stars.
- Vùng Ký Ức does not save it: going back gives real cards only.

## Khô Máu

- **On your turn** you challenge a player who is not the host and has finished their turn. Whoever was dealt a Xì dách has. They
  accept, or pay you 1 point to get out of it. Saying nothing is paying.
- An accepted duel is fought on the spot, with the hands as they are. Whoever wins takes 2 points from the other. A tie moves
  nothing, and no bonus is paid for a hand. Your turn goes on after it, and both of you still have your battle with the host
  ahead.
- The two of you see each other's cards and remember them. The others only see who has won, not the cards or totals.
- **As the host** you pay the use to battle somebody for double: 4 points for the winner, or 2 each in a tie. Bonuses for hands
  stay as they are. They can pay you 1 point instead, and then that battle counts as done. Saying nothing is accepting.
- Backing out is neither a loss nor a win, so nothing that waits for one happens.
- Tố Giác stops the duel. For a host it stops the battle too, and the turn goes on.

- **Áp Chế**, for free, right before two hands are compared: you have a tag of +3 and one of -3, and may put each of them on
  your hand or on theirs. One, both or none, and both on the same hand if you like. Everyone sees them.
- You have it in an accepted duel, in your own battle with the host, and as the host in a battle for double that was accepted.
  Not as the host in an ordinary battle.
- A tag of −3 can make a hand [non](rules.md#too-few-points-non).
- A tag is on the hand and not on a card. Whatever happens to the cards after that, it counts for the total at the very end, after
  a hand has been halved. A 21 with +3 is over 21, even with an ace in it.
- Tags count for this one comparison only, and never for a Xì dách or a Ngũ linh.
- Somebody who does not answer in time puts no tag.

## Án Tử

- You announce it, and she waits beside you with her scythe until the host's first battle. After that battle it is too late.
- Nobody can cancel her. [Tố Giác](#tố-giác) is not even asked.
- Right before it the best hand that is not over 21 is found among the others, and all who share it are hit. She never hits you,
  however good your hand is, and never the host. The owner of [Quỷ Nhập](#quỷ-nhập) is dead already and is left out.
- Each of them loses their highest card, where an ace is 11 and points added to a card count. Everyone sees it. They
  draw another one for it that only they see, and it can put them over 21. Nobody can react to that draw.
- After that you may swap one of your cards for one that was cut off, even when you are over 21. Your card goes to the bottom of the
  deck.
- What nobody takes goes to the bottom of the deck. A fake ace that was cut off can be taken too, or it breaks.
- How it looks: [the table](../client/table-and-animation.md#án-tử).

## Suy Luận

- Say about another player who has not been battled yet that they are over 21 (**quắc**), that they are not (**chưa quắc**,
  which a [non](rules.md#too-few-points-non) hand is, too), or that they are really a **Quyết Đấu**. Everyone hears what you say
  and whether it is right.
- Right, whatever it was: you see all of their cards, and nobody else does.
- Right about over 21: you take 1 point from them. Right about not over 21: you put one of your cards at the bottom of the
  deck. Right about Quyết Đấu: they are unmasked, their use is gone, and so is Cuồng Nộ.
- Where somebody has [Quỷ Nhập](#quỷ-nhập), a Quyết Đấu can give itself away for free: made to use a false skill, it cannot do
  what the real one could. So in such a round being right about it unmasks them, but they keep their use, and you put a card
  at the bottom of the deck instead.
- Wrong: all of your own cards turn up for good, and the table says so: LỘ HẾT BÀI!
- You can accuse everyone once a round. Somebody whose Xì dách or Ngũ linh lies open is an easy guess, and a right one, until
  the host has battled them.
- The three choices are the same whether or not a Quyết Đấu is about, so the menu tells you nothing.

## Tiên Tri

- In your own turn, or when you are asked right before your battle or your duel, before any card turns up. The host has only
  the button, which works right up to choosing whom to battle.
- You see the top three cards of the deck, and may swap up to three cards of your hand for as many of those.
- What does not end up in your hand goes back into the deck, on top or at the bottom, in any order you like. At first all three
  lie on top, and nothing at the bottom. You can sort them without swapping anything.
- The cards you take count as hits, so others can react to them, and as [made with a skill](rules.md#points).
- The use is paid for looking. Taking nothing is fine, and so is not answering in time. Everyone sees that somebody looked, how
  many cards changed places, and how many went to the bottom. While they choose, everyone sees as many backs
  [on the table](../client/table-and-animation.md#tiên-tri).

### Duyên

- The last card you take each time has Duyên, a red thread that everyone sees on either side of the card. Older ones keep theirs,
  so you can collect them.
- When a card with Duyên leaves a hand, whoever lost it gets another card of the same rank: the one that lies closest to the top
  of the deck, face-down, without Duyên. If the deck has none, nothing happens.
- It works for whoever holds the card, whatever takes it away: Đoạt Mệnh, Chí Mạng, Chiếm Hữu, Lừa Đảo or Án Tử. It stays on the
  card in its new hand.
- Nobody can react to the card that comes, but it counts for the total and for a Ngũ linh.
- With Lừa Đảo it comes before the pool is dealt back, so somebody who gives a card with Duyên ends up with one card more.
- **Thanh tẩy:** a card that goes back into the deck is cleansed. It loses Duyên and every other mark, and nothing comes for it, but [contracts](#giao-kèo) are paid.
  Giả Kim Thuật, Giấu Bài, Vùng Ký Ức, Tố Giác and Cuồng Nộ do that. A card that Biến Hình turns into an ace loses them, too.

## When skills meet

One hit, with everything in play:

1. The card is drawn, and Đoạt Mệnh's owner sees it.
2. Chí Mạng and Đoạt Mệnh are asked, in seat order from the player who drew. Each stops the card right before its owner is asked, and the card
   may move twice.
3. New Xì dách, Xì bành and Ngũ linh hands are paid.
4. Totals are compared with before the hit. Vùng Ký Ức's owner is asked at most once, however often the card moved.

A Xì bành does not wait until everybody has been asked. Once a skill has made one, the next skill comes too late, also right before a battle. Only the
card that was just hit, or taken with Tiên Tri, can still be swapped or sent away first.

Whenever one of them pays a use, Tố Giác is asked before anything happens. The card it gives up can be what changes a total.

## Decisions

- **Owner:** Giả Kim Thuật gains 1 use at the start of a turn, and a host never has more than five in a round. With six they could throw away whatever the
  others did to their hand and still collect a bonus.
- **Owner:** Giao Kèo shows both cards to the whole table, then they turn back. The difference is a contract, which goes on any card in the
  same turn, for more points or for fewer. The last holder pays 1 point when the card goes back into the deck within the round.
- **Owner:** two contracts can be held at once, compared, and used in any order before the turn ends.
- **Owner:** whoever forces a Giao Kèo with Quỷ Nhập also chooses the card and the sign for its contract, during the same use of the skill.
- **Owner:** taking points away stops at 0 for a card. The sticker still shows the whole number.
- **Owner:** Xoá Sổ sees every card on the table before it chooses. What it has erased cannot leave that hand by any means, skills that change a whole
  hand leave it out, and nothing can change its 0.
- **Owner:** whoever used Xoá Sổ keeps knowing all those cards until the round ends, unless they move out of sight.
- **Owner:** going back with Vùng Ký Ức does not undo Xoá Sổ, and brings no second card for one that was erased.
- **Owner:** reactions are asked one by one in seat order, with a switch to skip them until the next turn.
- **Owner:** Chí Mạng's owner gets time to look at the three cards, and a button to go on sooner.
- **Owner:** the names of all nineteen, in plain words.
- **Owner:** everything written above about Giấu Bài, Nợ Máu, Lừa Đảo, Tố Giác and Quyết Đấu, except what is listed
  below as a detail.
- **Owner:** no Quyết Đấu where everyone keeps their skill. Vũ Hội may be there.
- **Owner:** what Vũ Hội does. The decisions about its games are with the [minigames](minigames.md#decisions).
- **Owner:** a false Vùng Ký Ức can save, and the save does nothing.
- **Owner:** everything written above about the eight from Chiếm Hữu to Tiên Tri, except what is listed below as a detail.
- **Owner:** the host cannot be a crush. An owner who hosts can pick anyone.
- **Owner:** you swap as freely with your crush as Tiên Tri does with the deck, and nobody else sees what has moved. You share
  their points, and pay 1 when they lose. With a Quyết Đấu both battles count, but the swap only comes before the first battle
  or duel.
- **Owner:** Tiên Tri has a second row of cards for the bottom of the deck, which is empty at first. She sees the top three, and
  sorts what she does not keep.
- **Owner:** Tiên Tri trades with the deck, and what Duyên does. Going back into the deck is the only way out of it, and is called
  thanh tẩy, because other skills may need it.
- **Owner:** Áp Chế is on the total and cannot be shaken off by changing cards. It works against whoever accepted a duel or a
  battle for double, and against the host. Backing out still costs 1 point.
- **Owner:** a duel is fought at once, against somebody who has finished their turn. Only the two of them see the hands, and the
  rest sees who has won.
- **Owner:** Quyết Đấu comes back after a tie too, and Cuồng Nộ shows it at the start of its first battle. A duel does not
  unmask it.
- **Owner:** whoever has Vũ Hội picks the game from pictures, and always gets a point.
- **Owner:** Vùng Ký Ức gains a use once a round for going back outside its turn.
- **Owner:** Quỷ Nhập has three uses, no secret one, cannot force a battle, and answers for a skill that reacts. One talisman is
  one decision, whichever comes first. Two can be pasted at once, and the second works right after the first.
- **Owner:** the log does not make a forced skill or hit look like a choice of the player who was forced.
- **Owner:** the use that Quỷ Nhập gets back for a forced hit comes once in a turn at most. It may tell the whole table that
  somebody is not over 21.
- **Owner:** Án Tử never hits whoever used her, and cannot be cancelled.
- **Owner:** in Lừa Đảo the card that is marked and cannot be put in is the one somebody got back last time. Not for the owner
  of the skill.
- **Owner:** Giấu Bài takes somebody else's card by its back and for two uses. Top or bottom is chosen blind as well, and its
  owner sees the card after that.
- **Owner:** fake aces are taken out before a hand is judged for a Xì dách, Xì bành or Ngũ linh, and put back for its total.
- **Owner:** a card that Biến Hình has changed is always an ace. That goes over everything that was on it before.
- **Owner:** Quỷ Nhập, Xoá Sổ and Biến Hình hit somebody who was dealt a Xì dách as well, by the
  [one rule for all skills](rules.md#decisions).
- **Owner:** no skill reaches a Xì bành. That is decided in one place and not by each skill.
- **Owner:** Vùng Ký Ức can turn her own open Xì dách or Ngũ linh face-down again.
- **Owner:** Án Tử and Quỷ Nhập cannot touch each other, and a line of small print under both says why.
- **Owner:** stealing with Đoạt Mệnh costs two uses, and nothing can be stolen from somebody who has been battled.
- **Owner:** Suy Luận can accuse whoever has not been battled, also with open cards. A right guess shows it the whole hand, and
  a wrong one shows its own hand to everybody.
- **Owner:** Quỷ Nhập may make a false Vùng Ký Ức use its skill, although that makes its owner look suspicious. Where the two and
  Suy Luận meet, a Quyết Đấu that is found out keeps its use, and the guess is worth a card.
- The false skill is the one that was turned down. Chosen by chance, it could be one that somebody else had turned down, and they
  would know.
- Chí Mạng also works on your own draw.
- Đoạt Mệnh's free look works without uses.
- Vùng Ký Ức saves ranks only. It does not ask when nothing would change.
- Details of Giao Kèo and Xoá Sổ: erasing is a free choice after the look, contracts that are not used are gone with the turn, the signer pays nothing
  to themselves, a contract worth 0 still counts, and one that was forced is paid to whoever had to sign it.
- Details that nobody has asked for yet: a cancelled loan does not count as the last one, players who have been battled can be
  asked for a card, the card taken from a pool stays face-up, and after a second battle the host is free to choose who is next.
- Details of the eight newest: the crush is picked after dealing, whoever decides for a possessed player sees nothing of their
  cards, backing out with no points to pay is free, somebody who does not answer a host's Khô Máu is battled, and a tie for the
  highest card is broken by chance.
- Details of the balance pass: the card that Duyên brings is the topmost of its rank and cannot be reacted to, tags are placed
  before Tiên Tri and Cuồng Nộ get their chance, a Quyết Đấu that Suy Luận found out has no Cuồng Nộ either, and passing for
  somebody else uses the talisman up.
