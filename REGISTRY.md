# Registry

From the words people use to the words in the code. Requests come in Vietnamese, English and slang, and with the names of
the old C++ version. Look the words up here before you search the code.

- **Grep** holds the names to search for, **Where** jumps to the line, **Doc** explains the behaviour.
- Vietnamese words are found with and without accents: search for "rút bài" or "rut bai", in small letters or with `-i`.
- A script fills in the line numbers and the spellings without accents after every edit. The rest is written by hand: see
  [Keeping it true](#keeping-it-true).

## From a request to the code

| Someone says | In this game's words | Grep | Doc |
|---|---|---|---|
| fix quay xe card accidentally grabbing cards from the deck that was boosted by hack não | Going back (`rewind`) takes cards out of the `deck`. A boost is the `bonus` of a card on the table, and the deck stores printed cards only, so a card that comes out of it must have none | `rewind`, `returnToDeck`, `cardBoosted`, `bonus` | [Boosts](wiki/game/skills.md#boosts), [Quay Xe](wiki/game/skills.md#quay-xe) |
| build a skill that forces everyone into a minigame chosen by caster, whoever wins gets 2 points and caster gets 1 point | A new skill. Picking the minigame is a new kind of choice, everyone playing at once is `askEach`, and giving points is something no skill can do yet | `SKILL_IDS`, `askEach`, `Ctx`, `ChoiceSpec`, `PickAsk`, `PointReason`, `TableEvent` | [Adding a skill](wiki/engine/new-skill.md) |
| hey i have this audio replace the thing where card bounces with this one | The bounce is `juice`, and silent. The sound with it is `card` when a card is dealt or drawn, or `hover` when you point at one. Sounds cannot come from files yet | `SOUNDS`, `sfx.play('card')`, `sfx.play('hover')`, `juice` | [Using an audio file](wiki/client/sound.md#using-an-audio-file) |
| vineboom when someone quắc | Quắc is going over 21. It stays secret until the battle, so the moment is the verdict in `#fight`, where the word QUẮC appears | `BUST_OVER`, `#fight`, `vi.shouts.bust`, `SOUNDS` | [Someone goes over 21](wiki/client/sound.md#someone-goes-over-21-quắc) |

## Skills

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Trả Hàng** Deliverance, return or throw away a card, trả bài | `traHang`, `returnToDeck` | [traHang](src/engine/skills/tra-hang.ts#L4), [#ctx.returnToDeck](src/engine/match.ts#L576) | [skills](wiki/game/skills.md#trả-hàng) <!-- tra hang, tra bai --> |
| **Hack Não** Neural Gambit, two players show a card, chênh lệch | `hackNao`, `askEach`, `strength` | [hackNao](src/engine/skills/hack-nao.ts#L10) | [skills](wiki/game/skills.md#hack-não) <!-- hack nao, chenh lech --> |
| **Lật Kèo** Fatal Deal, swap, tráo bài, steal the card they drew, nhìn bài người khác rút | `latKeo`, `swap`, `peekCard` | [latKeo](src/engine/skills/lat-keo.ts#L7), [#ctx.swap](src/engine/match.ts#L610) | [skills](wiki/game/skills.md#lật-kèo) <!-- lat keo, trao bai, nhin bai nguoi khac rut --> |
| **Quay Xe** ChronoSphere, Chronosphere, time travel, rewind, go back, undo, snapshot, save hand, lưu bài | `quayXe`, `rewind`, `snapshot`, `timeModes` | [quayXe](src/engine/skills/quay-xe.ts#L11), [#ctx.rewind](src/engine/match.ts#L647), [#ctx.timeModes](src/engine/match.ts#L582) | [skills](wiki/game/skills.md#quay-xe) <!-- luu bai --> |
| **Bẻ Lái** Destiny Deflect, send the card to someone else, đẩy bài, xem trước 3 lá | `beLai`, `cardMoved`, `peekDeck` | [beLai](src/engine/skills/be-lai.ts#L10), [#ctx.move](src/engine/match.ts#L621), [#ctx.peekDeck](src/engine/match.ts#L639) | [skills](wiki/game/skills.md#bẻ-lái) <!-- be lai, day bai, xem truoc 3 la --> |
| **Boost** buff, bonus, the +n on a card, shiny or rainbow card, cộng nút | `bonus`, `cardBoosted`, `foil` | [#ctx.boost](src/engine/match.ts#L630), [play.cardBoosted](src/client/game/stage.ts#L427), [foil](src/client/game/slab.ts#L169) | [skills](wiki/game/skills.md#boosts) <!-- cong nut --> |
| **Uses** charges, ammo, lần dùng, số lần, hết lượt dùng skill | `uses`, `gainUses`, `usesGained` | [#pay](src/engine/match.ts#L498), [Skill.uses](src/engine/skill.ts#L97) | [skills](wiki/game/skills.md#true-for-all-of-them) <!-- lan dung, so lan, het luot dung skill --> |
| **Reaction** "it asks me", popup, phản ứng, passive, trigger, counter | `onEvent`, `onChange`, `ReactAsk` | [onEvent](src/engine/skill.ts#L80), [onChange](src/engine/skill.ts#L84), [#fire](src/engine/match.ts#L394) | [flow](wiki/engine/flow-and-events.md#when-skills-react) <!-- phan ung --> |
| **What a skill can do** effect, power, caster, target, all players at once | `Ctx`, `askEach` | [Ctx](src/engine/skill.ts#L27), [#ctx](src/engine/match.ts#L572) | [new skill](wiki/engine/new-skill.md) |
| **Which skill you get** random skills, đổi kỹ năng, chiêu, dị năng | `SKILL_IDS`, `shuffleSkills` | [SKILL_IDS](src/engine/table.ts#L14), [SKILLS](src/engine/skills/index.ts#L9), [setUpRound](src/engine/match.ts#L142) | [rules](wiki/game/rules.md#a-round) <!-- doi ky nang, chieu, di nang --> |

## Rules and flow

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Points** score, điểm, +2, 15 to win, thắng trận | `DEFAULT_RULES`, `winPoints`, `pointsGained`, `PointReason` | [DEFAULT_RULES](src/engine/match.ts#L50), [#gain](src/engine/match.ts#L550), [PointReason](src/engine/table.ts#L57) | [rules](wiki/game/rules.md#points) <!-- diem, thang tran --> |
| **Hand value** total, nút, tổng, ace is 1, 10 or 11, J Q K | `handValue`, `BUST_OVER` | [handValue](src/engine/cards.ts#L29) | [rules](wiki/game/rules.md#hand-value) <!-- nut, tong --> |
| **Going over 21** quắc, bust, busted, cháy, nổ, over 21, still drawing after a bust | `BUST_OVER`, `bust` | [BUST_OVER](src/engine/cards.ts#L13), [#fight](src/client/game/stage.ts#L570), [#stamp](src/client/game/seatView.ts#L158), [vi.shouts.bust](src/client/i18n/vi.ts#L132) | [rules](wiki/game/rules.md#going-over-21-quắc) <!-- quac, chay, no --> |
| **Xì dách** xì lác, blackjack, natural, 21 with two cards | `dealtBlackjack`, `hostBlackjack`, `blackjack` | [#payDealtBlackjacks](src/engine/match.ts#L284), [#payBonusHands](src/engine/match.ts#L440) | [rules](wiki/game/rules.md#points) <!-- xi dach, xi lac --> |
| **Ngũ linh** 5 lá, Quintet, five cards | `fiveCards`, `paidHands` | [#payBonusHands](src/engine/match.ts#L440), [#markPaid](src/engine/match.ts#L460) | [rules](wiki/game/rules.md#points) <!-- ngu linh, 5 la --> |
| **Host** dealer, nhà cái, làm cái, cầm cái, CÁI badge | `host`, `#hostTurn` | [#hostTurn](src/engine/match.ts#L309), [setUpRound](src/engine/match.ts#L142) | [rules](wiki/game/rules.md#a-round) <!-- nha cai, lam cai, cam cai, cai badge --> |
| **Battle** xét bài, so bài, showdown, duel, fight | `battleStarted`, `battleResolved` | [#battle](src/engine/match.ts#L334), [#fight](src/client/game/stage.ts#L570) | [rules](wiki/game/rules.md#battles) <!-- xet bai, so bai --> |
| **Tie** hòa, hoà, draw (nobody wins), overtime, thêm ván | `tie`, `overtime` | [#battle](src/engine/match.ts#L334), [#endRound](src/engine/match.ts#L355) | [rules](wiki/game/rules.md#winning) <!-- hoa, them van --> |
| **Hit** rút, rút bài, draw a card, bốc | `cardDrawn`, `#hitOrSkill` | [#hitOrSkill](src/engine/match.ts#L322), [#draw](src/engine/match.ts#L526) | [rules](wiki/game/rules.md#a-round) <!-- rut, rut bai, boc --> |
| **Stand** dằn, dằn bài, stop, pass the turn | `stood` | [#playerTurn](src/engine/match.ts#L297) | [rules](wiki/game/rules.md#a-round) <!-- dan, dan bai --> |
| **Round, match** ván, trận, new round, end of the game | `roundStarted`, `roundEnded`, `matchEnded` | [#playRound](src/engine/match.ts#L254), [#endRound](src/engine/match.ts#L355) | [rules](wiki/game/rules.md#a-round) <!-- van, tran --> |
| **Deck** bộ bài, chồng bài, top or bottom of the deck, shuffle, xào bài, random | `deck`, `freshDeck`, `shuffle` | [freshDeck](src/engine/cards.ts#L15), [shuffle](src/engine/rng.ts#L67), [#draw](src/engine/match.ts#L526) | [hidden cards](wiki/engine/hidden-cards.md) <!-- bo bai, chong bai, xao bai --> |
| **Time to answer** hết giờ, timer, clock, 30 seconds, 8 seconds, AFK | `actionMs`, `reactMs`, `pickMs`, `timeoutAnswer` | [DEFAULT_RULES](src/engine/match.ts#L50), [timeoutAnswer](src/engine/asks.ts#L101) | [rules](wiki/game/rules.md#time-to-answer) <!-- het gio --> |
| **Question** prompt, choice, target, "choose a card", legal, cheating with fake answers | `ActionAsk`, `PickAsk`, `ChoiceSpec`, `isLegal` | [ChoiceSpec](src/engine/asks.ts#L5), [PickAsk](src/engine/asks.ts#L42), [isLegal](src/engine/asks.ts#L81) | [new skill](wiki/engine/new-skill.md#when-it-needs-something-the-game-cannot-do-yet) |
| **Bot** AI, máy, computer player, bot ngu, bot too smart, who the bot battles first | `botAnswer`, `Mind`, `BOTS` | [Mind](src/engine/bot.ts#L31), [#wantsCard](src/engine/bot.ts#L90), [BOTS](src/server/room-core.ts#L109) | [bots](wiki/game/bots.md) <!-- may --> |
| **Hidden card** cheat, leak, thấy bài người khác, face-down | `redact`, `viewOf`, `knownBy` | [redact](src/engine/view.ts#L11), [viewOf](src/engine/view.ts#L50) | [hidden cards](wiki/engine/hidden-cards.md) <!-- thay bai nguoi khac --> |
| **Saved match** room woke up wrong, replay, restore, version | `ENGINE_VERSION`, `restore` | [restore](src/engine/match.ts#L192), [ENGINE_VERSION](src/engine/match.ts#L35) | [flow](wiki/engine/flow-and-events.md#saving-a-match) |

## Events

Everything that can happen on the table. The link shows what each looks like. To see what one does to the table, who may
see it and how long it takes, grep its name in `applyEvent`, `redact` and `durationOf`.

| Event | What happened | On screen |
|---|---|---|
| `roundStarted` | New host, skills handed out | [play.roundStarted](src/client/game/stage.ts#L340) |
| `cardDrawn` | A card left the deck: dealt, hit, or taken back by Quay Xe | [play.cardDrawn](src/client/game/stage.ts#L356) |
| `dealtBlackjack` | 21 with the first two cards | [play.dealtBlackjack](src/client/game/stage.ts#L362) |
| `playStarted` | Dealing is over | [play.playStarted](src/client/game/stage.ts#L363) |
| `turnStarted` | Someone's turn | [play.turnStarted](src/client/game/stage.ts#L365) |
| `stood` | Someone stands | [play.stood](src/client/game/stage.ts#L376) |
| `battleStarted` | The host picked someone to fight | [play.battleStarted](src/client/game/stage.ts#L382) |
| `cardsRevealed` | Cards turned up for everyone: battle, Xì dách, Ngũ linh, Hack Não | [#reveal](src/client/game/stage.ts#L502) |
| `battleResolved` | Totals counted, winner known | [#fight](src/client/game/stage.ts#L570) |
| `pointsGained` | Stars fly to a portrait | [#gain](src/client/game/stage.ts#L631) |
| `roundEnded` | Round over, or overtime | [play.roundEnded](src/client/game/stage.ts#L399) |
| `matchEnded` | We have a winner: confetti | [play.matchEnded](src/client/game/stage.ts#L404) |
| `skillUsed` | A skill was used and paid for | [#cutIn](src/client/game/stage.ts#L664) |
| `usesGained` | Trả Hàng got extra uses | [play.usesGained](src/client/game/stage.ts#L452) |
| `cardReturned` | A card went back into the deck | [play.cardReturned](src/client/game/stage.ts#L412) |
| `cardsSwapped` | Lật Kèo swapped two cards | [play.cardsSwapped](src/client/game/stage.ts#L420) |
| `cardMoved` | Bẻ Lái sent a card to someone else | [play.cardMoved](src/client/game/stage.ts#L416) |
| `cardBoosted` | Hack Não made a card worth more | [play.cardBoosted](src/client/game/stage.ts#L427) |
| `cardsHidden` | Shown cards turned face-down again | [play.cardsHidden](src/client/game/stage.ts#L423) |
| `snapshotTaken` | Quay Xe saved a hand | [play.snapshotTaken](src/client/game/stage.ts#L458) |
| `cardPeeked` | Lật Kèo's owner saw a card someone drew | [play.cardPeeked](src/client/game/stage.ts#L465) |
| `deckPeeked` | Bẻ Lái's owner saw the top three cards | [#foresee](src/client/game/stage.ts#L708) |
| `thinking` | A bot pretends to think | [play.thinking](src/client/game/stage.ts#L477) |

## On screen

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Bounce** nảy, tưng tưng, wobble, juice, squash, springy, "feels stiff" | `juice`, `Spring` | [juice](src/client/game/slab.ts#L216), [Spring](src/client/game/spring.ts#L2) | [animation](wiki/client/table-and-animation.md) <!-- nay, tung tung --> |
| **3D card** tilt, warp, bend, perspective, nghiêng, bóng, shadow, balatro feel | `Slab`, `tiltX`, `lean` | [Slab](src/client/game/slab.ts#L154), [lean](src/client/game/cardView.ts#L109) | [animation](wiki/client/table-and-animation.md) <!-- nghieng, bong --> |
| **Flip** turn over, lật bài, face-up, úp bài | `flip`, `glance` | [turn](src/client/game/cardView.ts#L70), [glance](src/client/game/cardView.ts#L78), [#reveal](src/client/game/stage.ts#L502) | [animation](wiki/client/table-and-animation.md) <!-- lat bai, up bai --> |
| **Card flying** bay, dealing, chia bài, move, swap | `#travel`, `#arrange`, `deckSpot` | [#arrange](src/client/game/stage.ts#L157), [#deal](src/client/game/stage.ts#L262), [#travel](src/client/game/stage.ts#L490) | [animation](wiki/client/table-and-animation.md) <!-- chia bai --> |
| **Burning card** cháy lá bài, dissolve, vanish | `dissolve` | [#leave](src/client/game/stage.ts#L280), [dissolve](src/client/game/slab.ts#L170) | [animation](wiki/client/table-and-animation.md) <!-- chay la bai --> |
| **Note on a face-down card** the little number, "how do I know that card" | `#memo` | [#tag](src/client/game/cardView.ts#L133) | [hidden cards](wiki/engine/hidden-cards.md) |
| **Too slow, too fast** animation speed, chậm, delay, diễn nhanh, skip animation | `durationOf`, `pace` | [durationOf](src/protocol/pacing.ts#L10), [#speed](src/client/game/game.ts#L176) | [time](wiki/protocol/messages-and-time.md#time) <!-- cham, dien nhanh --> |
| **Shouts** announcer, big words in the middle, câu cà khịa, jokes | `vi.shouts`, `banner` | [vi.shouts](src/client/i18n/vi.ts#L120), [say](src/client/game/fx.ts#L118), [play](src/client/game/stage.ts#L324) | [text](wiki/client/art-and-text.md#words) <!-- cau ca khia --> |
| **Skill stripe** cut-in, banner with the hero, "the anime thing" | `#cutIn`, `shout` | [#cutIn](src/client/game/stage.ts#L664) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) |
| **Battle scene** VS, counting up, numbers climbing | `#battleSigns`, `battleSpots` | [#battleSigns](src/client/game/stage.ts#L559), [#fight](src/client/game/stage.ts#L570) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) |
| **Stars, sparks, confetti, beam** hiệu ứng, particles, pháo giấy | `burst`, `confetti`, `beam` | [burst](src/client/game/fx.ts#L62), [confetti](src/client/game/fx.ts#L76), [beam](src/client/game/fx.ts#L90) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- hieu ung, phao giay --> |
| **Screen shake** rung màn hình, too shaky | `rumble`, `shakeOn` | [rumble](src/client/game/fx.ts#L49) | [screens](wiki/client/controls-and-screens.md#screens) <!-- rung man hinh --> |
| **Background** nền, swirl, colour of each phase | `MOODS`, `mood` | [MOODS](src/client/game/background.ts#L63) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- nen --> |
| **Player card** hero, khung chân dung, name ribbon, point beads, crest, stamp (DẰN, QUẮC, ĐÃ XÉT, RỚT MẠNG) | `SeatView`, `#beads`, `#stamp`, `#ribbon` | [#beads](src/client/game/seatView.ts#L142), [#stamp](src/client/game/seatView.ts#L158), [#seat](src/client/game/stage.ts#L203) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- khung chan dung, dan, quac, da xet, rot mang --> |
| **Totals** tổng nút, "17+?", number above the cards, my total | `#total`, `Total` | [#total](src/client/game/stage.ts#L248), [Total](src/client/ui/hud.tsx#L133) | [animation](wiki/client/table-and-animation.md#numbers-and-words-come-after-the-picture) <!-- tong nut --> |
| **Next three cards** foresight, deck preview, top right numbers | `foresight`, `#foresee` | [#foresee](src/client/game/stage.ts#L708), [#recall](src/client/game/game.ts#L202) | [skills](wiki/game/skills.md#bẻ-lái) |
| **Layout** position, chỗ ngồi, overlap, too small, notch, zoom | `placeOf`, `seatSpot`, `mySpots`, `pickScale` | [seatSpot](src/client/game/layout.ts#L34), [mySpots](src/client/game/layout.ts#L57), [pickScale](src/client/game/layout.ts#L28) | [animation](wiki/client/table-and-animation.md) <!-- cho ngoi --> |
| **Menu cards** cards floating behind the menu | `ornaments` | [ornaments](src/client/game/stage.ts#L742) | [screens](wiki/client/controls-and-screens.md#screens) |
| **Card faces** J Q K, nón lá, áo dài, mặt lá bài, card back, suits | `drawCardSheet`, `court`, `RANK_TEXT` | [drawCardSheet](src/client/game/art/cards.ts#L25), [court](src/client/game/art/cards.ts#L121), [back](src/client/game/art/cards.ts#L207) | [art](wiki/client/art-and-text.md#pictures) <!-- non la, ao dai, mat la bai --> |
| **Portrait** avatar, ảnh đại diện, chân dung, hero picture, my own image | `PORTRAIT_IDS`, `standIn` | [PORTRAIT_IDS](src/client/game/art/portraits.ts#L32), [portrait](src/client/game/art/portraits.ts#L38) | [art](wiki/client/art-and-text.md#pictures) <!-- anh dai dien, chan dung --> |
| **Icons and colours** skill icon, màu, palette | `ART`, `SKILL_COLOUR`, `SKILL_TILE` | [ART](src/client/game/art/icons.ts#L19), [SKILL_COLOUR](src/client/game/art/icons.ts#L11), [C](src/client/game/art/palette.ts#L2) | [art](wiki/client/art-and-text.md#pictures) <!-- mau --> |
| **Font** chữ, dấu tiếng Việt, broken letters, emoji looks odd | `LastDeal Pixel`, `VT323` | [PixelText](src/client/game/text.ts#L80), [build-font.py](tools/build-font.py) | [art](wiki/client/art-and-text.md#pictures) <!-- chu, dau tieng viet --> |

## Sounds

All in [SOUNDS](src/client/audio/sfx.ts#L85), all made in code. Say `sfx.play('name')` to play one. See [sound](wiki/client/sound.md).

| Sound | You hear it when | What people call it |
|---|---|---|
| [SOUNDS.card](src/client/audio/sfx.ts#L89) | A card is dealt or drawn. Pointing at the cards in the menu | card bounce, chia bài, rút bài, whoosh of a card <!-- chia bai, rut bai --> |
| [SOUNDS.hover](src/client/audio/sfx.ts#L86) | The pointer goes over a card or button | tiny tick |
| [SOUNDS.click](src/client/audio/sfx.ts#L87) | A button works | button |
| [SOUNDS.error](src/client/audio/sfx.ts#L88) | A button that is not allowed | wrong, bzzt |
| [SOUNDS.flip](src/client/audio/sfx.ts#L90) | A card turns over | lật bài <!-- lat bai --> |
| [SOUNDS.shuffle](src/client/audio/sfx.ts#L91) | A round starts | xào bài <!-- xao bai --> |
| [SOUNDS.whoosh](src/client/audio/sfx.ts#L94) | A card flies to another hand or back to the deck. A battle starts | bay, vút <!-- vut --> |
| [SOUNDS.tick](src/client/audio/sfx.ts#L95) | Skills are handed out, uses are gained | tick |
| [SOUNDS.warn](src/client/audio/sfx.ts#L96) | Your last five seconds | countdown, hết giờ <!-- het gio --> |
| [SOUNDS.thud](src/client/audio/sfx.ts#L97) | Someone stands | dằn bài, slam <!-- dan bai --> |
| [SOUNDS.turn](src/client/audio/sfx.ts#L98) | Someone else's turn, end of a round | |
| [SOUNDS.yourTurn](src/client/audio/sfx.ts#L99) | Your turn | tới lượt <!-- toi luot --> |
| [SOUNDS.count](src/client/audio/sfx.ts#L101) | Totals climbing in a battle, card by card | |
| [SOUNDS.hit](src/client/audio/sfx.ts#L103) | Someone wins a battle. **Not** drawing a card, that is `card` | punch, impact |
| [SOUNDS.lose](src/client/audio/sfx.ts#L105) | You lose a battle | thua, sad trombone |
| [SOUNDS.tie](src/client/audio/sfx.ts#L104) | A battle ends in a tie | hòa <!-- hoa --> |
| [SOUNDS.coin](src/client/audio/sfx.ts#L102) | Points land on a portrait | ăn điểm, ting ting, bling <!-- an diem --> |
| [SOUNDS.jackpot](src/client/audio/sfx.ts#L108) | Xì dách or Ngũ linh | nổ hũ, bling bling <!-- no hu --> |
| [SOUNDS.boost](src/client/audio/sfx.ts#L106) | Hack Não's boost lands on a card | power up |
| [SOUNDS.camera](src/client/audio/sfx.ts#L107) | Quay Xe saves a hand | chụp hình, shutter <!-- chup hinh --> |
| [SOUNDS.win](src/client/audio/sfx.ts#L113) | You win the match | victory |
| [SOUNDS.over](src/client/audio/sfx.ts#L118) | Someone else wins the match | game over |
| [SOUNDS.join](src/client/audio/sfx.ts#L119) | Someone enters the room, or sends a phrase | ding |
| [SOUNDS.traHang](src/client/audio/sfx.ts#L120), [SOUNDS.hackNao](src/client/audio/sfx.ts#L121), [SOUNDS.latKeo](src/client/audio/sfx.ts#L124), [SOUNDS.quayXe](src/client/audio/sfx.ts#L125), [SOUNDS.beLai](src/client/audio/sfx.ts#L129) | That skill is used | tiếng skill <!-- tieng skill --> |
| None | Someone goes over 21 | quắc, vine boom <!-- quac --> |

## Screens and words

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Any text in the game** typo, dịch, sửa chữ, wording | `vi` | [vi](src/client/i18n/vi.ts#L27), [RULES](src/client/i18n/rules.ts#L2) | [text](wiki/client/art-and-text.md#words) <!-- dich, sua chu --> |
| **Buttons in a match** RÚT, DẰN, XÉT BÀI, nút bấm, greyed out | `Controls`, `vi.buttons`, `vi.blocked` | [#turn](src/client/game/controls.ts#L157), [#picking](src/client/game/controls.ts#L172), [Hud](src/client/ui/hud.tsx#L16) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- rut, dan, xet bai, nut bam --> |
| **Hint** the line above the buttons, "tới lượt bạn…" | `#hint`, `vi.hints` | [#hint](src/client/game/controls.ts#L194), [vi.hints](src/client/i18n/vi.ts#L110) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- toi luot ban --> |
| **Tapping** chọn lá, chọn người, misclick, double tap, confirm | `tapCard`, `tapSeat` | [tapCard](src/client/game/controls.ts#L80), [tapSeat](src/client/game/controls.ts#L88) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- chon la, chon nguoi --> |
| **Shortcuts** keyboard, phím tắt | `key`, `onKey` | [#turn](src/client/game/controls.ts#L157), [Room](src/client/app.tsx#L95) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- phim tat --> |
| **Stop asking me** mute reactions, đừng hỏi, auto pass | `autoPass`, `canMute` | [setAutoPass](src/client/game/game.ts#L114), [#nextInstant](src/server/room-core.ts#L333) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- dung hoi --> |
| **Timer bar** đồng hồ, fuse, thanh thời gian | `Fuse`, `timer` | [Fuse](src/client/ui/hud.tsx#L147), [timer](src/client/game/seatView.ts#L84) | [time](wiki/protocol/messages-and-time.md#time) <!-- dong ho, thanh thoi gian --> |
| **Log** nhật ký, history, what just happened | `describe`, `vi.log` | [describe](src/client/game/log.ts#L5), [vi.log](src/client/i18n/vi.ts#L150) | [animation](wiki/client/table-and-animation.md#numbers-and-words-come-after-the-picture) <!-- nhat ky --> |
| **Phrases** emote, chat, bong bóng, "Cay thế!" | `EMOTES`, `vi.emotes` | [EMOTES](src/protocol/messages.ts#L19), [Emotes](src/client/ui/hud.tsx#L177), [vi.emotes](src/client/i18n/vi.ts#L168) | [screens](wiki/client/controls-and-screens.md#screens) <!-- bong bong, cay the --> |
| **Skill description** what does this skill do, tap a hero | `SkillInfo`, `inspected` | [SkillInfo](src/client/ui/dialogs.tsx#L54), [vi.skills](src/client/i18n/vi.ts#L31) | [screens](wiki/client/controls-and-screens.md#screens) |
| **Menu** màn hình chính, title, tạo phòng, vào phòng | `Menu`, `JoinDialog` | [Menu](src/client/ui/menu.tsx#L14) | [screens](wiki/client/controls-and-screens.md#screens) <!-- man hinh chinh, tao phong, vao phong --> |
| **Lobby** phòng chờ, ghế, start button, copy link, gửi link | `Lobby`, `roomLink` | [Lobby](src/client/ui/lobby.tsx#L14), [roomLink](src/client/ui/lobby.tsx#L9) | [rooms](wiki/server/rooms.md) <!-- phong cho, ghe, gui link --> |
| **Results** kết quả, end screen, bảng điểm | `Results`, `tally` | [Results](src/client/ui/lobby.tsx#L65), [count](src/engine/match.ts#L673) | [accounts](wiki/server/accounts-and-results.md#statistics) <!-- ket qua, bang diem --> |
| **Rules screen** luật chơi, hướng dẫn, how to play | `RULES`, `RulesDialog` | [RULES](src/client/i18n/rules.ts#L2), [RulesDialog](src/client/ui/dialogs.tsx#L68) | [rules](wiki/game/rules.md) <!-- luat choi, huong dan --> |
| **Settings** cài đặt, volume, âm lượng, CRT, sọc màn hình | `Settings`, `changeSettings`, `crt` | [defaults](src/client/settings.ts#L15), [SettingsDialog](src/client/ui/dialogs.tsx#L88) | [screens](wiki/client/controls-and-screens.md#screens) <!-- cai dat, am luong, soc man hinh --> |
| **Music** nhạc nền, soundtrack, ost, bgm | `startMusic`, `hasMusic` | [startMusic](src/client/audio/music.ts#L12) | [sound](wiki/client/sound.md#music) <!-- nhac nen --> |
| **Phone** điện thoại, landscape, xoay ngang, screen goes dark | `rotate`, `keepAwake`, `fit` | [App](src/client/app.tsx#L42), [keepAwake](src/client/app.tsx#L82), [fit](src/client/main.tsx#L28) | [screens](wiki/client/controls-and-screens.md#screens) <!-- dien thoai --> |
| **Look of the menus** css, panel, button style, màu nút | `.btn`, `.panel` | [ui.css](src/client/ui/ui.css), [Btn](src/client/ui/parts.tsx#L10) | [art](wiki/client/art-and-text.md) <!-- mau nut --> |

## Rooms, accounts, hosting

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Disconnect** rớt mạng, văng, lag out, bot plays for me, chơi hộ, chơi giùm | `AWAY_GRACE`, `awaySince`, `drop` | [AWAY_GRACE](src/server/room-core.ts#L38), [#nextInstant](src/server/room-core.ts#L333) | [rooms](wiki/server/rooms.md#what-happens-when) <!-- rot mang, vang, choi ho, choi gium --> |
| **Reconnect** đang nối lại, stuck, frozen, F5, reload | `RoomSocket`, `sync`, `RETRY` | [RoomSocket](src/client/net/socket.ts#L11), [join](src/server/room-core.ts#L152), [#submit](src/client/game/game.ts#L217) | [bad connection](wiki/protocol/messages-and-time.md#a-bad-connection) <!-- dang noi lai --> |
| **Lag** clock is wrong, not enough time, out of sync, behind | `busyUntil`, `NETWORK_GRACE`, `deadlines` | [#advance](src/server/room-core.ts#L295), [#speed](src/client/game/game.ts#L176), [NETWORK_GRACE](src/protocol/pacing.ts#L62) | [time](wiki/protocol/messages-and-time.md#time) |
| **Room leader** chủ phòng, who can start, owner of the room | `#leader`, `mayManage` | [#leader](src/server/room-core.ts#L447), [#start](src/server/room-core.ts#L266) | [rooms](wiki/server/rooms.md) <!-- chu phong --> |
| **Seat** ghế, spectator, đang xem, 5th player, room is full | `#fillSeats`, `MAX_PEOPLE`, `watching` | [#fillSeats](src/server/room-core.ts#L415), [MAX_PEOPLE](src/server/room-core.ts#L45) | [rooms](wiki/server/rooms.md) <!-- ghe, dang xem --> |
| **Room code** mã phòng, link, invite | `CODE_ALPHABET`, `codeInUrl` | [CODE_ALPHABET](src/protocol/messages.ts#L15), [createRoom](src/server/index.ts#L65), [codeInUrl](src/client/app.tsx#L18) | [rooms](wiki/server/rooms.md) <!-- ma phong --> |
| **Room closed** phòng đóng, hết hạn, disappears | `EMPTY_ROOM_TTL`, `ABANDONED_TTL`, `CLOSE` | [tick](src/server/room-core.ts#L234), [alarm](src/server/room.ts#L87), [CLOSE](src/protocol/messages.ts#L126) | [rooms](wiki/server/rooms.md#what-happens-when) <!-- phong dong, het han --> |
| **Messages** websocket, packet, protocol, spam | `ServerMessage`, `parseClientMessage`, `MAX_PER_SECOND` | [ServerMessage](src/protocol/messages.ts#L116), [parseClientMessage](src/protocol/messages.ts#L53), [#tooFast](src/server/room.ts#L151) | [messages](wiki/protocol/messages-and-time.md#messages) |
| **Login** đăng nhập, Google, guest, khách, tài khoản, cookie | `whoIs`, `googleStart`, `saveProfile` | [whoIs](src/server/auth.ts#L22), [googleStart](src/server/auth.ts#L65), [ProfileDialog](src/client/ui/dialogs.tsx#L17) | [accounts](wiki/server/accounts-and-results.md#who-you-are) <!-- dang nhap, khach, tai khoan --> |
| **Name** nickname, đổi tên, tên bị từ chối | `cleanName`, `NAME_MAX` | [cleanName](src/server/auth.ts#L14), [NAME_MAX](src/protocol/messages.ts#L11) | [accounts](wiki/server/accounts-and-results.md#who-you-are) <!-- doi ten, ten bi tu choi --> |
| **Statistics** thành tích, bảng vàng, leaderboard, ranking, lịch sử trận | `saveMatch`, `leaderboard`, `player_stats` | [saveMatch](src/server/stats.ts#L6), [leaderboard](src/server/stats.ts#L63), [BoardDialog](src/client/ui/dialogs.tsx#L113), [player_stats](migrations/0001_init.sql#L38) | [accounts](wiki/server/accounts-and-results.md#statistics) <!-- thanh tich, bang vang, lich su tran --> |
| **Lost result** mất điểm, match not saved | `Outbox`, `report:` | [Outbox](src/server/outbox.ts#L25), [#finish](src/server/room-core.ts#L344) | [accounts](wiki/server/accounts-and-results.md#when-saving-fails) <!-- mat diem --> |
| **Hosting** deploy, publish, lên mạng, free plan, limit, Cloudflare | `ROOMS`, `d1_databases` | [wrangler.jsonc](wrangler.jsonc) | [hosting](wiki/server/hosting.md), [README](README.md#put-it-online-for-free) <!-- len mang --> |
| **Same wifi** LAN, network address, play from my phone | `networkAddress`, `network-address` | [networkAddress](vite.config.ts#L9), [roomLink](src/client/ui/lobby.tsx#L9) | [README](README.md#play-it-on-your-computer) |
| **Tests** simulate, bots playing thousands of matches, rig a hand | `rig`, `invariants` | [rig](test/helpers.ts#L39), [invariants.ts](test/invariants.ts) | [README](README.md#tests) |

## Keeping it true

`npm run registry` fills in what it can, and says what no longer matches: a name that moved, a word that finds nothing, a link to a missing page or heading, or a skill, event or sound without a row. It runs by itself:

- after every edit in Claude Code ([settings.json](.claude/settings.json)),
- before every commit ([pre-commit](tools/hooks/pre-commit), switched on by `npm run setup`),
- as part of `npm test`.

To add a row, write the link without a line number, as in `[quayXe](src/engine/skills/quay-xe.ts)`. The label must be the
name in that file. If the file has it twice, say which one: `[#ctx.rewind](src/engine/match.ts)`.
