# Table and animation

```mermaid
flowchart LR
  server["Events from the server"] --> queue["Queue, played one at a time"]
  queue --> show["show: where everything belongs now"]
  queue --> play["play: the drama for this event"]
  show --> springs["Springs carry it there"]
  play --> effects["Shouts, sparks, shake, sound"]
```

- [Game](../../src/client/game/game.ts) keeps the browser's copy of the table and plays the queue.
  [Stage](../../src/client/game/stage.ts) draws the table with PixiJS. Buttons and text on top are React, in `ui/`.
- [show](../../src/client/game/stage.ts) says where every card and portrait belongs. [play](../../src/client/game/stage.ts)
  adds the effects of one event. Because of that split, an interrupted animation never leaves a card in the wrong place.
- Nearly all movement is a [Spring](../../src/client/game/spring.ts), which is what makes things bounce.
  [juice](../../src/client/game/slab.ts) is the small wobble that says "this one".
- Every card and portrait is a [Slab](../../src/client/game/slab.ts): flat pixel art on a mesh that tilts, flips and bends in
  real perspective, catches light and throws a shadow. Boosted cards shimmer. Cards going back to the deck burn up.
- A portrait is a slab with a window: the pixel frame around it stays sharp, and the painting behind the window stays smooth.
- The stripes of an old television can be laid over everything in the settings. They are off unless somebody wants them, because they
  run across the girls too.
- A page in the background draws nothing, but the match goes on. When its player comes back, what they missed is skipped and
  the table appears as it is now.
- The table is drawn in "art pixels", at least 640 × 360 of them, scaled up in crisp steps.
- The next player sits on your right, as in Sanguosha. Spectators see the table from seat 1.

## Reading the table

| You see | It means |
|---|---|
| ĐANG CÓ LƯỢT, floating slowly over someone and pointing at them | It is their turn. A chance to react is not a turn. |
| A bar under a name, burning from green to red | They are being asked something, and this is their time. A bot's bar is only for show: it answers at once. |
| A twisted gold frame with a crown and rubies | The host |
| A golden line above your own cards | What to know about the hand you hold: a [Ngũ linh can still lose](../game/rules.md#points), a [Xì bành](../game/rules.md#xì-bành) cannot. It is gone once the hand has been battled |
| The number on a player card | Their points. The closer to [what wins](../game/rules.md#winning), the harder it glows and beats and the more sparks it throws. From there on it is red. The beads on the card count up to the same number. |
| +3 or −3 in the lower left corner of a card, and a rainbow over it | Points a skill added or took |
| A pink heart sticker with a face on a card | A [contract](../game/skills.md#giao-kèo). Whoever holds the card when it goes back into the deck pays for each heart |
| A pink heart with a number beside a portrait | A contract they have yet to put on a card, and how many points it is for |
| A red cross and a 0 on a card | [Xoá Sổ](../game/skills.md#xoá-sổ) erased it: it is worth 0 and stays in this hand |
| A card in pink and gold, or a violet back with a star | A [fake ace](../game/skills.md#biến-hình) |
| A strip or two of yellow paper on a forehead | Talismans: for each of them somebody else decides one thing that this player does |
| A heart beside a portrait | A crush. Only its owner sees it until it is out in the open |
| A gold XÌ DÁCH over a portrait | Their cards lie open and are a Xì dách that has yet to be battled. If a skill spoils it, QUẮC or NON may take its place |
| VÔ ĐỊCH on a portrait, and a gold XÌ BÀNH over the cards | A [Xì bành](../game/rules.md#xì-bành): no skill reaches them until the round ends. It stays after their battle |
| VỪA NHẬN on one of your own cards | It came back from [Lừa Đảo](../game/skills.md#lừa-đảo) last time, and you cannot put it in again. Only you see this |
| A small girl with a scythe next to somebody | They used [Án Tử](../game/skills.md#án-tử): somebody loses a card before the host's first battle |
| A small maid with a blade in the middle, and a card floating before her | [Chí Mạng](../game/skills.md#chí-mạng) has stopped the card that was just drawn, and somebody is deciding where it goes. It is not in a hand yet, and no total counts it |
| A red thread tied around a card, on its front or its back | [Duyên](../game/skills.md#duyên): whoever loses it gets another one of its rank |
| A big +3 or −3 over a portrait, or next to a total in a battle | A tag of [Áp Chế](../game/skills.md#khô-máu) on the whole hand |
| A small girl with a pistol next to somebody | They have [Quyết Đấu](../game/skills.md#quyết-đấu), and a battle ahead: they are deciding about Cuồng Nộ, or she has brought them back for a second one |
| A small girl with white hair, and a card on her string in the middle | Somebody has just hit it, and whoever has [Đoạt Mệnh](../game/skills.md#đoạt-mệnh) is deciding whether to swap for it |
| A small girl with white pigtails and a violet flame in her hand | Whoever's turn it is has used [Giả Kim Thuật](../game/skills.md#giả-kim-thuật) in it |
| A small girl in a police cap, and somebody's portrait beside her instead of in its seat | They have paid for a skill, and whoever has [Tố Giác](../game/skills.md#tố-giác) is deciding whether to cancel it |
| A small girl with a glowing orb on a cord, in front of the player on the right | Whoever's turn it is has used [Tiên Tri](../game/skills.md#tiên-tri) in it. With a circle of stars over her head and cards beside her, they are choosing right now |
| A small girl with long blue hair in the same place | Somebody has gone back with [Vùng Ký Ức](../game/skills.md#vùng-ký-ức) in this turn. A storm and a huge clock behind the whole table: they are doing it right now |
| A grey, cracked portrait that smokes | [Tố Giác](../game/skills.md#tố-giác) has cancelled a skill of theirs. It costs them nothing more, and it is gone when they use a skill again or when the turn is over |
| 27 → 13, or GIẢM NỬA SỐ NÚT over hidden cards | Only half of this hand counts, see [Quyết Đấu](../game/skills.md#quyết-đấu) |

- **Marks on a card** can all be there at once, and the next card covers most of it. So each has its own place on the left side, which is never covered: from
  the top the rank, or the note of what it was, then the hearts, the knot of Duyên and the points. The cross and its 0 lie under them in the middle, with a
  part of both still to be seen, and the rainbow under everything.
- **A new round** begins with its host. Their portrait comes to the middle, grows, is crowned, gets a joke, and goes back to
  its seat in the gold frame. Then everyone picks, and all four
  turn into the girl of their skill in the same flash, with its name beside them.
- **Chí Mạng's three cards** are held up in the middle for their owner, over a darkened table, until they press BỎ QUA. After
  that the ranks stay as small numbers next to the deck, with a question mark for a card that went on top since. Whoever puts a
  card there with Giấu Bài, or has seen it before, has the same numbers for as long as it lies there.
- **Lừa Đảo's cards** lie face-down in the middle of the table. Whoever chooses sees them large, open and with names. The one
  they take is held up for everyone, and the rest is mixed as a pile before it is dealt back.
- **Tiên Tri's three cards** lie beside [her girl](#tiên-tri), and the own hand is lit as well. For whoever swaps them they are
  in the upper of two rows, ĐỈNH CHỒNG BÀI, and dashed frames below are for ĐÁY CHỒNG BÀI. A card that is swapped flies to the
  place of the other one, the total changes when both have landed, and the one that will have Duyên wears the thread already.
  Everybody else sees one row of backs there until the choice is made, and nothing of the swapping. How many cards went to the
  bottom is said afterwards.
- **The crush's hand** (Chiếm Hữu) is held up in the middle for whoever swaps cards with it, over a darkened table, with BÀI
  CỦA, the name and the total. The others see nothing of that. Afterwards a pink beam joins the two portraits and says ĐỔI BÀI
  VỚI CRUSH!, and for everybody else the two hands cross the table and change places, whichever cards have really moved.
- **A contract** (Giao Kèo): the two cards flash pink, HỢP ĐỒNG says for how many points, and a heart flies to the portrait of whoever holds it. From there it flies
  to the card it is for, is slapped on, and only then do the points and the total change. When it is paid, a heart flies from one player to the other.
  While somebody else decides about it with Quỷ Nhập, the heart hangs beside the one who signed. If they leave it, it sails away.
- **Seeing the whole table** (Xoá Sổ): all cards turn over for whoever used it, one after another, and lie open until the choice is made. The others only see
  that somebody is choosing.
- **A lost crush:** −1 flies off the portrait in red, with CRUSH ƠI LÀ CRUSH!
- **A duel** ([Khô Máu](../game/skills.md#khô-máu)) looks like a battle. Only the two players see the faces and the totals count
  up. For everybody else the cards stay face-down, and ĂN!, THUA or HÒA is all they get to read.
- **The end of a round** says how many are left once somebody has enough points, in gold: ĐỦ ĐIỂM RỒI! CÒN 2 VÁN NỮA!, and
  before the last one CÒN 1 VÁN CUỐI!
- **Duyên at work:** a red beam runs from the deck to whoever lost the card, and a new one flies after it. Whoever knows the card
  reads its rank, the others only that one came.
- **In a battle with tags** both hands are counted first, and the tags are added at the end, with the verdict.
- **Quyết Đấu** shows itself the way a host is crowned: the portrait steps forward with the false skill, somebody smells a
  rat, and it turns into the real one. Buttons, totals and panels stay out of the way until it is over.
- **Where a card comes from** can be seen: a hit from the bottom slides out from under the deck, and a card put on top lands on
  it instead of burning up.

## When a skill is used

- A stripe in the colour of the skill crosses the table with its name and a shout. The girl of that skill slides in on the left, large
  and without a background. She stands on the lower edge of the stripe and reaches almost to the top of the screen, and the table
  behind her gets darker. The last lines of the log, which are written where she stands, are out of sight until she has left.
- She, the name and the shout slide in fast, slow down and stand still until they leave. **Owner**: she comes to a stop without
  passing her place and being pulled back.
- It takes 1.2 seconds, enough to read the longest shout. Saving a hand with Vùng Ký Ức has no stripe, only a flash.
- She always belongs to the name beside her. Quyết Đấu's girl only appears once everyone knows who she is, because a false skill
  never costs a use and so has no stripe.

## Án Tử

- The moment she is called, she appears next to her player as a small figure with a scythe. She stands there and breathes, and blinks
  now and then, until the host's first battle.
- Then the table goes dark and chains rattle at the edges. She walks a round through the middle of the table with butterflies
  behind her, past everyone who could be hit, in seat order, and stops for each of them for the same time.
- Only the player she is looking at is in the light, with all of their cards lit alike.
- Nobody can tell who is hit until she has passed them all. Then she is gone, and the whole table is dark. The next moment she stands
  before whoever it is, leaps, and brings the scythe down on the card. Everything stands still for a moment, the table shakes,
  and the card flies to the middle, face-up.
- If several players share the best hand, there is one of her before each of them, and all of them strike at once. She
  walks past neither her own player nor the host, because she never hits them. If nobody is hit, she closes her eyes and leaves.
- Until the blade comes down the cut cards stay in their hands on screen, and totals do not move, although the browser knows
  better.
- It takes 4 seconds when she has two players to look at, and 5 when the host has used her and there are three, after a wait of up to a second for [the bar](sound.md#the-beat). How many are hit
  makes no difference. The cards that replace the cut ones are dealt after that, face-down, and only then does her player
  get to choose one of the cut ones. A chain pulls it to their hand.
- Your own skill panel makes room for her while she is on her way.

## Chí Mạng

- Whenever somebody hits while a player with Chí Mạng has uses left, a small maid dashes from that player's seat to the middle of the
  table, with blue shadows of herself behind her. She arrives just before the card and stops it with her blade.
- For a moment everything stands still: first black shapes on white, then white ones on black, then the colours again in blue light.
  Then the card spins and floats before her.
- **Her player decides while she stands there and breathes.** The question stands below her feet.
- **If the card is sent on**, she takes it apart with four blows. The table is dark, and only the player who gets the card is in the
  light. Two blows knock it about, the third sends it up into the air, and she turns to that player, leaps, and slams it over to
  them. Everything stands still once more at the last blow.
- **If it is not**, or Tố Giác cancels it, she dashes back, and the card goes on to whoever drew it.
- Until the card has landed it looks to everybody as it did before it was sent on, and nobody's total moves.
- A Quyết Đấu disguised as Chí Mạng has a maid too, who does the same up to the question. Without her everyone would know.
- Stopping the card takes half a second, letting it go 0.2, and the four blows with the throw 1.5. Whoever comes to the table
  while she waits finds her standing there.

## Đoạt Mệnh

- **Whenever somebody else hits** while a player with Đoạt Mệnh has uses left and a card to give, a small girl with white hair dashes from that
  player's seat to the middle and throws a string of blue-green light at the card. It ties itself around the card. A pale light goes over the
  table, everything stands still for a moment, pieces fly off, and the card is jerked to its place and trembles.
- **Her player decides while she holds it.** The card floats on the string. Now and then it tears at it, and she leans back and pulls. The
  question stands below her feet. Her player sees what the card is first, and then she ties it up.
- **If they take it**, she pulls, the string bursts, and the card spins on to its new owner in a straight line. The card that is given for it
  sets out at the same moment and passes a little to the side. She stands there and breathes again while both are still in the air.
- **If they do not**, or Tố Giác cancels it, the string bursts, she dashes back, and the card goes on to whoever drew it.
- **To steal in your own turn** you press ĐOẠT MỆNH, and she stands next to you, breathes and blinks while you choose. Nobody else sees that.
  She stands a little further from your portrait than the other girls do, so that the cards of the player on your right do not hide her
  face. Then she dashes to the other side of the table from the card, and ties it up and pulls where it lies.
- While she pulls, the table is dark, and only the two players the card moves between are in the light. Until the string bursts the card
  looks to everybody as it did before, and totals change when it has landed.
- She stands where neither she nor her string is in the way of the card.
- Stopping a card takes half a second, letting it go 0.2, a swap 1.1 and a theft 1.7. Whoever comes to the table while she holds a card finds her there.
- A Quyết Đấu disguised as Đoạt Mệnh has her too, who does the same up to the question. Without her everyone would know.
- The swap of [Chiếm Hữu](../game/skills.md#chiếm-hữu) has nothing to do with her.

## Chí Mạng and Đoạt Mệnh together

- Only one of them stops the card at a time. The first is the one whose player [is asked first](../game/skills.md#when-skills-meet).
- When she lets it go, it stays in the air where it is. She is off, and the other one dashes in and stops it again, with her blade or with her string.
- When the first one has sent it to somebody or taken it, the other one fetches it from the hand it is in by then.
- Whoever comes second needs half a second more, because she cannot set out while the card is still on its way from the deck.

## Giả Kim Thuật

- **The first time it is used in a turn** a small girl with white pigtails appears on the table, across from the cards of her player, out of
  a circle of violet signs. She stands there until the turn is over, breathes and blinks, and a violet flame burns in her hand.
- **Every time it is used** the table goes dark, and only the card that has to go is in the light. She takes the flame, floats up with the
  circles behind her, and it grows over her head. Then she shoots it at the card. It explodes, pieces fly off, and the other cards jump
  aside. The card is thrown off at that very moment and flies to the deck in a curve, shaking and turning over once: fast at first, slower
  and slower up to the middle of the curve, where it all but hangs in the air, and then faster and faster into the deck. She is on the
  ground again before it gets there.
- The curve goes up first and then across. From the top of the screen it dips into the table instead, because there is no room above.
- The hit, the middle of the curve and the landing each fall on a beat.
- The total and the number of the deck change when the card has landed.
- A [fake ace](../game/skills.md#biến-hình) breaks into stars where it is, a beat after the hit, because it has no deck to go to.
- In your own turn she stands above the question, on the left. When somebody stops a card you draw, there is room for all of them.
- In the turn of the others she would be in the way of that, so she leaves through her circle and comes back when the card has gone on. For a
  battle, and when Án Tử strikes, she does so in every turn.
- While [Tố Giác's girl](#tố-giác) is at work in the turn of somebody else, she waits until there is room.
- When Tố Giác cancels the skill she has come for nothing, and stays all the same.
- In the [tutorial](tutorial.md) nobody sits on either side and the coach talks where she would stand, so she stands on the right.
- One shot takes 2 seconds. Whoever comes to the table during the turn finds her there.
- [Giấu Bài](../game/skills.md#giấu-bài) and other skills that send a card back have nothing to do with her.

## Tố Giác

- **Whenever somebody pays for a skill that Tố Giác could cancel**, a small girl in a police cap appears across the table from them, throws her
  handcuffs at their portrait, and pulls it over. The table goes dark meanwhile. The seat is empty then, but for their name and a shadow of their
  picture.
- **The player with Tố Giác decides while she stands there** with the portrait and a blue flame in her hand, and the table is light again.
- **If the skill is cancelled**, her flame grows, and a tiger of blue fire carries the portrait up. She leaps after it, slams it down and stands in
  a pillar of fire. What is left of it flies back to its seat, turning and smoking, and lands there. Only then does the table say HUỶ! and which
  skill it was.
- **If not**, she throws the portrait back, as good as new.
- **The wreck stays in its seat** until that player uses a skill again, or until the turn is over, whoever has it. For a host the turn is over when
  the first battle begins. The same portrait always breaks in the same way, and whoever comes to the table finds it broken.
- The points, the uses, the signs of others on a portrait and the name can be read all the time: in her hands they are on the portrait, and
  above the cracks, and on a wreck they are where they always are.
- A portrait is smaller while she has it, so that the two fit together. It is never the wrong way round, also when she looks to the left.
- When Chí Mạng's or Đoạt Mệnh's girl holds a card in the middle, she stands on the side where there is room.
- Fetching a portrait takes 0.9 seconds, giving it back 0.3 and wrecking it 2.3. The cuffs snap shut and the tiger strikes on a beat. Whoever comes to
  the table while she waits finds her there.
- She does not come when nobody could cancel the skill: for Án Tử, without a use or a card left, or when the talisman of whoever
  uses it is on Tố Giác.

## Tiên Tri

- **The first time she is used in a turn** a small girl appears between the middle and the player on the right, and swings an orb on a cord. She stands there
  until the turn is over, breathes and blinks.
- **Every time she is used** she looks into the future. Her eye opens over the whole screen. She whirls the orb over her head until it bursts into a circle of
  stars, beams break out of that, and for a moment everything is black and white. The zodiac turns over the whole screen, its light turns everything white, and when
  that fades the next cards of the deck lie beside her. Nobody deals or turns them.
- **She holds the circle up for as long as her player is choosing.** Then it folds up into the orb, and she swings it as before.
- **Afterwards** the cards that belong to the deck fly there all at once, and the ones in the hand stay where they are. The others see them change places one after
  the other, because for them it only happens then.
- It looks the same on every screen, from the same spot, whoever uses her. Only the cards differ: their owner sees the faces, everybody else the backs. So does
  whoever [chooses for somebody else](../game/skills.md#quỷ-nhập).
- **A tap skips the film**, for that player only. The choice is there at once, and its time does not start any sooner. The very first moment cannot be skipped, or the tap
  that used the skill could do it. The choice itself cannot be skipped like that.
- While the film covers the table, so do the buttons, the log and the totals stay away.
- The film takes 3.9 seconds, and the moment in black and white falls on a beat.
- The two films are only fetched once somebody at the table has Tiên Tri. She does the same without them if they are not there in time.
- She makes room for a battle, for Án Tử's strike, for the girls who stop a card, and for [Tố Giác's](#tố-giác), and comes back afterwards. When Tố Giác could cancel her, she only
  begins once that is decided. When it is cancelled, she does not look, and stays all the same.
- Whoever comes to the table while somebody is choosing finds her with the circle and the cards, without the film.
- Used right before a battle, she leaves when it starts.

## Quyết Đấu

- **Before every battle of her player with the host** a small gunslinger jumps out of their portrait and stands next to them.
  The first time that is right after the mask is off. She breathes and blinks, and spins her gun now and then, while they decide
  about Cuồng Nộ.
- **If they get rid of a card**, it flies to the middle. She jumps there too, spins her gun, turns, and blows it back to the deck with
  one shot. Whoever could not see that card before sees only its back.
- **During the battle** she stands between the two hands, and VS makes room for her. She rolls there when it begins.
- **Whenever her player wins**, she turns to the other hand and fires. Its cards are knocked away and come back, because the host still
  needs them. After a loss or a tie she lowers her gun. Then she leaves.
- **When she brings her player back**, the whole lost hand flies to the middle. She spins, turns and shoots at it twice, rolls closer, and
  shoots a third time. The first two shots knock the cards about, and the third blows them back to the deck. Then she jumps
  back to her player, the two new cards are dealt, and she stays through the whole extra turn, up to the second battle.
- Everything stands still for a moment at each hit, longest at the last one of a series. The table is dark while she shoots cards
  away, and only her player is in the light.
- Three shots take 1.5 seconds, and the one for a single card takes 1.1. The one after a win takes no extra time, it fits into the end
  of the battle.
- If Tố Giác cancels the second battle, she does not come for the lost hand. Once Suy Luận has found Quyết Đấu out, she does not come at all.
- She stays away from a duel, which does not unmask her player.
- Whoever comes to the table while she waits finds her standing there.
- Browsers fetch her pictures only once they know who has Quyết Đấu, so that nothing gives the disguise away.

## Biến Hình

- Her portrait pops up, the wand swings, and a ribbon of stars finds its way to the hand. The ace spins in the air, bursts into
  stars and lands. It takes a second and a half.
- When she turns a card into one, the ribbon finds that card instead. It stays as it is until the star lands in its place.
- The ace looks like none of the 52: pink, violet and gold, with a star, bows on the corners, a slow shimmer and a light behind it.
  Its back has a star as well and glows less, because everyone may know that it is there.
- When it would have to go into the deck, it breaks into stars.

## Vùng Ký Ức

- **The first time somebody goes back in a turn** a small girl appears where [Tiên Tri's](#tiên-tri) stands, and stays until that turn is over, whoever's it is. Saving a hand does
  not bring her.
- **Every time** she turns back time. Her eye lights up until its light fills the screen, and her film begins. When it ends the table is there again, but behind all players
  and cards there is a storm and a huge clock.
- **The clock** ticks back three times. Then its hands race back while the cards of the hand fly into the deck one by one, and it stops when the last one
  is in. A ring of light goes out from it, the table shakes a little, and the cards of the saved hand come out.
- **When they are all there** the table comes back in a circle that grows from the middle, and she lowers her hands.
- It looks the same on every screen, from the same spot, whoever goes back. Only the cards fly from and to different places. Players, names, totals and buttons
  are never darker than usual in front of the clock.
- **A tap skips the film**, for that player only. They see the clock at once.
- It takes 3.9 seconds until the first card leaves. That is on a beat, and so are the moment the clock stops and the one in which the last card has landed.
- It is only fetched once somebody at the table has Vùng Ký Ức. If it is not there in time she begins with the clock.
- She makes room for the same ones as Tiên Tri's girl, and waits like her when Tố Giác could cancel her. When it is cancelled, no time is turned back.
- She and Tiên Tri's girl are never there together. The one whose skill was used last stays.

## Less motion

For somebody whose device asks for less motion, the girl on the stripe fades in where she stands. Án Tử, Chí Mạng's maid, Đoạt Mệnh's girl, Giả Kim Thuật's, Tố Giác's, Tiên Tri's, Vùng Ký Ức's, Quyết Đấu's gunslinger and Biến Hình fade as well
instead of flying about: a picture that comes and goes, a red line around the cards that are cut, a card that moves from the maid to its
new owner without a fight, one that changes hands without a string, or floats next to Đoạt Mệnh's girl, cards that go back to the deck without being shot, a portrait that is with Tố Giác's girl and then in its seat again, whole or broken but without smoke, and an ace that simply appears. Nothing flashes and nothing stands still. It
takes the same time, so nobody waits longer or shorter. Only the films of Tiên Tri and Vùng Ký Ức are left out altogether. The circle and the cards are there at once, and so is the choice. The storm fades in with
the clock, without rain, and there is no white.
The screen does not shake for them unless they switch that on.

## During a minigame

- A curtain of diamonds falls over the table and lifts again over the game. After the results it does the same the other way
  round. Behind it the table is not even drawn, so a slow phone has everything it can do for the game.
- Everyone has the colour of their place at your table: you are gold, and from your right on blue, pink and green. In a race your
  own cube is in front and in full colour, and the others are faint. For spectators nobody is.
- On the board nobody is faint, because everybody matters. Your own cube is the one with the arrow.
- Every plot carries the suit of its owner too, for whoever cannot tell the colours apart, and jumps when it changes hands. Taking
  several in a row from others is a SANG TÊN!
- The crown flies from head to head. Rays turn around its new wearer as long as nobody can take it, and flicker before they go
  out. Whoever has been robbed sways, with stars around their head. The wearer does not stop dead before a rest but slows down,
  and ducks to get going again.
- What happens to you there is said in big letters: LÊN NGÔI! when you take the crown from the floor, SOÁN NGÔI! from somebody
  else, and MẤT NGÔI! when it is gone. They stay on the board, and look for a spot where they hide neither cube.
- A cube follows the server's idea of time and never the drawing. A device that draws fewer pictures sees the same run.
- The results go from the last to the first. Everyone stands on as many chips as they got points, and the winner is ANH CẢ.
- Nothing is drawn after the games that gave the idea. The course is a casino at night: spades, chips and signs, and for flying
  the columns of a courthouse. One board is a plan of building plots, spread out on the green cloth of the table. The other is
  the floor of a palace, with the star of a Đông Sơn drum in it.

## Numbers and words come after the picture

A number that changes too early gives away what the animation is about to show. So your total waits until your cards have
landed, however slow the device. A log line appears when its event is over, and nobody is stamped QUẮC while a battle plays.

## Where to change a look

| To change | Go to |
|---|---|
| How much things bounce | [juice](../../src/client/game/slab.ts), [Spring](../../src/client/game/spring.ts) |
| How long something takes | [playTime](../../src/protocol/pacing.ts), in beats. The server waits for it too, see [time](../protocol/messages-and-time.md#time) |
| How the table moves with the music | [#dance](../../src/client/game/stage.ts) |
| Shouts, sparks, beams, confetti, screen shake | [play](../../src/client/game/stage.ts), [Fx](../../src/client/game/fx.ts) |
| The stripe when a skill is used, where its girl stands and how large she is | [#cutIn](../../src/client/game/stage.ts), [cutIn](../../src/client/game/art/cutins.ts) |
| A battle | [#battleSigns](../../src/client/game/stage.ts), [#fight](../../src/client/game/stage.ts) |
| The player cards: gold frame, beads, stamps, name, uses, time bar | [SeatView](../../src/client/game/seatView.ts) |
| The points and their glow | [ScoreChip](../../src/client/game/scoreChip.ts) |
| ĐANG CÓ LƯỢT | [TurnTag](../../src/client/game/turnTag.ts) |
| The host's entrance | [#enthrone](../../src/client/game/stage.ts) |
| Chí Mạng's three cards | [#holdUp](../../src/client/game/stage.ts) |
| Lừa Đảo's pool | [#chooseFromPool](../../src/client/game/stage.ts), [#shuffle](../../src/client/game/stage.ts), [poolSpots](../../src/client/game/layout.ts) |
| Points moving from card to card | [#lend](../../src/client/game/stage.ts) |
| Swapping cards: what a tap does, the two rows, the thread of Duyên | [Trade](../../src/client/game/trade.ts), [#layTrade](../../src/client/game/stage.ts), [rowSpots](../../src/client/game/layout.ts), [tie](../../src/client/game/cardView.ts) |
| The crush's hand in the middle, and how two hands change places | [#court](../../src/client/game/stage.ts), [courtSpots](../../src/client/game/layout.ts), [#rename](../../src/client/game/stage.ts) |
| The tags of Áp Chế | [#stampTags](../../src/client/game/stage.ts) |
| Quyết Đấu showing itself | [#unmask](../../src/client/game/stage.ts) |
| How long each part of the big effects takes | [EFFECTS](../../src/protocol/pacing.ts) |
| Án Tử's walk, chains and butterflies, and where she strikes | [Reaper](../../src/client/game/reaper.ts), [#execute](../../src/client/game/stage.ts) |
| How fast the maid is | [MAID_SPEED](../../src/protocol/pacing.ts), together with her beats in [EFFECTS](../../src/protocol/pacing.ts) |
| The maid's dash, where the card floats, what each blow does to it, the pictures in which everything stands still | [Maid](../../src/client/game/maid.ts), [#parry](../../src/client/game/stage.ts), [#takeApart](../../src/client/game/stage.ts) |
| How fast the gunslinger is | [GUN_SPEED](../../src/protocol/pacing.ts), together with her beats in [EFFECTS](../../src/protocol/pacing.ts) |
| Her shots, jumps and rolls, how often she spins her gun, what her shots do to the cards | [Gunslinger](../../src/client/game/gunslinger.ts), [#shootAway](../../src/client/game/stage.ts), [#lastShot](../../src/client/game/stage.ts) |
| How long each part of the string takes | [EFFECTS](../../src/protocol/pacing.ts) |
| The string, the path of the card, where Đoạt Mệnh's girl stands | [Grappler](../../src/client/game/grappler.ts), [#snatch](../../src/client/game/stage.ts), [throwSpot](../../src/client/game/layout.ts) |
| How long each part of the shot at a card takes | [EFFECTS](../../src/protocol/pacing.ts) |
| Where Giả Kim Thuật's girl stands, the orb, the explosion, the way to the deck, her hair | [blastSpot](../../src/client/game/layout.ts), [Chemist](../../src/client/game/chemist.ts), [#blast](../../src/client/game/stage.ts) |
| When she makes room for others | [#keepChemist](../../src/client/game/stage.ts) |
| How long each part of an arrest takes | [EFFECTS](../../src/protocol/pacing.ts) |
| Tố Giác's girl, her chain, her fire and the way of a portrait, where she stands | [Police](../../src/client/game/police.ts), [#cuff](../../src/client/game/stage.ts), [#wreck](../../src/client/game/stage.ts), [cuffSpot](../../src/client/game/layout.ts) |
| How a portrait breaks, its cracks and burns, and how it hangs and smokes in its seat | [wreck](../../src/client/game/art/wreck.ts), [SeatView](../../src/client/game/seatView.ts) |
| How long each part of Tiên Tri's film takes | [EFFECTS](../../src/protocol/pacing.ts) |
| Tiên Tri's girl, the way of her orb, the beams, when she covers what, and who sees her film when | [Seer](../../src/client/game/seer.ts), [#foresee](../../src/client/game/stage.ts), [#keepSeer](../../src/client/game/stage.ts) |
| How she stands and swings, her circle of stars, her two films | [sway.ts](../../src/client/game/art/sway.ts), [Circle](../../src/client/game/art/zodiac.ts), [Film](../../src/client/game/art/film.ts) |
| Where she and her cards are | [seerSpot](../../src/client/game/layout.ts), [visionSpots](../../src/client/game/layout.ts) |
| How long each part of going back takes | [EFFECTS](../../src/protocol/pacing.ts) |
| Vùng Ký Ức's girl, the light in her eye, the storm, and how the table comes back | [Keeper](../../src/client/game/keeper.ts), [#turnBack](../../src/client/game/stage.ts), [#keepKeeper](../../src/client/game/stage.ts) |
| How the wind takes her hair and clothes, the clock and its hands | [Gale](../../src/client/game/art/gale.ts), [Clock](../../src/client/game/art/clock.ts) |
| The pictures of all eight, their size, Án Tử's steps | [Figure](../../src/client/game/art/figure.ts), [figures](../../src/client/assets/figures/README.md) |
| Biến Hình's cast, the look of the ace | [#conjure](../../src/client/game/stage.ts), [starFace](../../src/client/game/art/cards.ts), [#glitter](../../src/client/game/cardView.ts) |
| Pictures of a chain, a butterfly, a wand, a talisman and a knot | [props.ts](../../src/client/game/art/props.ts) |
| A minigame: curtain, title, countdown | [Show](../../src/client/game/minigame/show.ts) |
| The course as it is drawn, the camera, sparks | [Track](../../src/client/game/minigame/track.ts) |
| The board as it is drawn, the arrow, streaks | [Field](../../src/client/game/minigame/field.ts) |
| Their pictures: spades, chips, columns, city, clouds, plots | [art.ts](../../src/client/game/minigame/art.ts) |
| The cubes: how they turn, squash, flap and fall | [Cube](../../src/client/game/minigame/cube.ts) |
| Its clock and ranking, its results | [board.ts](../../src/client/game/minigame/board.ts), [Podium](../../src/client/game/minigame/podium.ts) |
| Where things are placed | [layout.ts](../../src/client/game/layout.ts) |
| The swirling background and its colours | [MOODS](../../src/client/game/background.ts) |

## Decisions

- **Owner:** the background takes its swirl from Balatro. The table is laid out like Sanguosha, with player cards that
  show skill, points and name.
- Every other diamond of the background is dark, as in the pictures of the girls.
- **Owner:** 8-bit pixel art, bouncy, and cards that move as if they were 3D.
- **Owner:** everyone's time bar is visible, the points glow harder the higher they get, the host comes to the middle of the
  table and has a gilded frame, and a floating tag points at whoever's turn it is.
- **Owner:** altered cards keep their number while face-down, Quyết Đấu shows itself with a big banner, and a halved hand
  always shows both numbers.
- **Owner:** when a skill is used, its girl appears without a background next to its name and shout. The owner supplied the pictures.
- **Owner:** Án Tử waits next to her player and not in the middle of the table. She stands there as a small figure, walks past everyone,
  and then suddenly appears before the one she hits. The owner supplied her pictures.
- **Owner:** what Án Tử and Biến Hình look like, as written above, with at most two bright flashes a second.
- **Owner:** Chí Mạng's maid dashes to the middle and stops the card, with frozen pictures of the impact. She stands there while the
  player is asked, does her whole series of blows if they say yes, and the card is thrown to the target. The owner supplied her pictures.
- **Owner:** she fights twice as fast as she was drawn. She stands and breathes at the speed she was drawn.
- **Owner:** Đoạt Mệnh's girl throws a magic string, ties up the card and sends it to its new owner in a straight line, without an arc. The
  string does not reel it in. The speed is the owner's as well, and final: it does not get faster like that of the maid. For the beat of the music there is only a wait
  before it and a rest after it. The owner supplied her
  pictures, the times and the path.
- **Owner:** Án Tử and the maid are equally tall. They can be on the table together, and on a phone a difference is easy to see.
- **Owner:** Quyết Đấu's gunslinger comes after the mask is off and stands there while her player decides about Cuồng Nộ. A card they get
  rid of she shoots away with the first shot of her series. She shoots whenever they win, in the first battle and in the second.
- **Owner:** when her player comes back, she shoots the lost hand away with the whole series and stays with them, blinking and
  spinning her gun. The owner supplied her pictures.
- She is as tall as the other two and fights twice as fast as she was drawn, like the maid.
- **Owner:** a duel does not unmask Quyết Đấu, so she has no part in it.
- **Owner:** nobody but the two players sees the cards of a duel. The rest sees who has won.
- The host's cards come back after her shot. They are still the host's hand for the battles that follow.
- **Owner:** she also stops a card that somebody draws, like the maid: she shows up, and the card is tied up. If both could, the game decides who
  is first. The maid stops it, jumps away, and then the card is tied up, or the other way round.
- **Owner:** pieces fly, the card shakes, and a slight flash goes over the table when her string closes and when it bursts.
- While her player chooses what to steal she waits next to them like Án Tử and the gunslinger, and she is as tall as they are.
- She stops every hit too, whether her player wants to be asked or not, for the same reason as the maid.
- **Owner:** Giả Kim Thuật's girl appears when the skill is used for the first time in a turn, stands there until the turn is over, and blasts
  the card away whenever it is used. The owner supplied her pictures.
- **Owner:** she charges and shoots a little faster than she was timed at first. The card flies off right away instead of shaking in the
  hand, and shakes on its way: a curve that is fast, slow at its highest point, and fast again.
- **Owner:** she stands opposite the card and faces it, with open space above her. For the player at the top
  that is on the right of the middle, facing left, clear of the sign of the turn and of the line that says who is being waited for.
- She is as tall as the other girls, and so smaller than the owner drew her next to the table. The explosion has the size it had next to a card.
- In your own turn she stands higher than the owner had her, because the question and its buttons are there.
- **Owner:** Tố Giác's girl appears and takes the portrait whenever a skill can be cancelled, while her player is asked. Then she beats it to
  pieces or gives it back. The owner supplied her pictures, the times and how a portrait breaks.
- **Owner:** the portrait stays broken until that player uses a skill again or the turn is over. For the host that is when the battles begin.
- She comes whether her player wants to be asked or not, for the same reason as the maid.
- She is as tall as the other girls. Portraits are larger next to her than in the owner's film, so they shrink on the way to her to the size they
  had there.
- She lets go of the portrait with the same throw as her handcuffs, because the owner's film only shows what happens when a skill is cancelled.
- **Owner:** Tiên Tri's girl looks into the future with two films, and the cards lie there when the light fades. She holds the circle up until her player is done.
  She stands in the same spot for everybody and is never mirrored. The owner supplied her pictures, films, times and three sounds.
- She stays until the turn is over, like Giả Kim Thuật's girl.
- She is as tall as the other girls, and so a little smaller than the owner drew her.
- **Owner:** Vùng Ký Ức's girl turns back time with a film, and then a clock runs back behind the table while the cards fly. The owner supplied her pictures, the film, the
  clock, the times and three sounds. She and the clock are never mirrored, and nothing in front of the clock gets darker.
- She only comes for going back, stands in the same spot for everybody and stays until the turn is over, like Tiên Tri's girl.
- The cards keep the pace they always had, on the beat. So the clock runs for longer than in the owner's film when there are many of them.
- **Owner:** cards are swapped one by one, and the player sees them change places and their total change. A button takes
  everything back. That goes for a crush's hand as well.
- **Owner:** Tiên Tri's cards have two rows over the hand, the top of the deck first and then the bottom, which is empty at
  first.
- **Owner:** Lừa Đảo marks the card that cannot be put in again, and Giấu Bài shows its owner what they have put on the deck for
  as long as it lies there.
- What has been swapped is only on that player's screen until they are done. So reloading the page takes it back.
- On a phone the cards lie a little higher than on a desk, because the question is below them.
- Only one of the maid's frozen pictures is bright, and it is gone after a twentieth of a second. The other blows light up nothing but the card.
- The maid stops every hit as long as there is a use left, also when her player does not want to be asked until the next turn. Staying away
  would tell the others about that switch.
- Án Tử's feet go by the distance and not by the clock, so they never slide. That is why she walks a small round in the middle instead of
  going up to every portrait: on a wide screen she would have to run.
- One of her for everyone who is hit, instead of one blow after another, so that a tie takes no longer and gives nothing away.