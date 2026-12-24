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
| fix quay xe card accidentally grabbing cards from the deck that was boosted by hack não | Going back (`rewind`) takes cards out of the `deck`. A boost is the `bonus` of a card on the table, and the deck stores printed cards only, so a card that comes out of it must have none | `rewind`, `returnToDeck`, `cardBoosted`, `bonus` | [Boosts](wiki/game/skills.md#boosts-and-loans), [Quay Xe](wiki/game/skills.md#quay-xe) |
| build a skill that forces everyone into a minigame chosen by caster, whoever wins gets 2 points and caster gets 1 point | A new skill. Picking the minigame is a new kind of choice, everyone playing at once is `askEach`, and giving points is something no skill can do yet | `SKILL_IDS`, `askEach`, `Ctx`, `ChoiceSpec`, `PickAsk`, `PointReason`, `TableEvent` | [Adding a skill](wiki/engine/new-skill.md) |
| hey i have this audio replace the thing where card bounces with this one | The bounce is `juice`, and silent. The sound with it is `card` when a card is dealt or drawn, or `hover` when you point at one. Sounds cannot come from files yet | `SOUNDS`, `sfx.play('card')`, `sfx.play('hover')`, `juice` | [Using an audio file](wiki/client/sound.md#using-an-audio-file) |
| vineboom when someone quắc | Quắc is going over 21. It stays secret until the battle, so the moment is the verdict in `#fight`, where the word QUẮC appears | `BUST_OVER`, `#fight`, `vi.shouts.bust`, `SOUNDS` | [Someone goes over 21](wiki/client/sound.md#someone-goes-over-21-quắc) |

## Skills

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Trả Hàng** Deliverance, return or throw away a card, trả bài | `traHang`, `returnToDeck` | [traHang](src/engine/skills/tra-hang.ts#L4), [#ctx.returnToDeck](src/engine/match.ts#L672) | [skills](wiki/game/skills.md#trả-hàng) <!-- tra hang, tra bai --> |
| **Hack Não** Neural Gambit, two players show a card, chênh lệch | `hackNao`, `askEach`, `strength` | [hackNao](src/engine/skills/hack-nao.ts#L10) | [skills](wiki/game/skills.md#hack-não) <!-- hack nao, chenh lech --> |
| **Lật Kèo** Fatal Deal, swap, tráo bài, steal the card they drew, nhìn bài người khác rút | `latKeo`, `swap`, `peekCard` | [latKeo](src/engine/skills/lat-keo.ts#L7), [#ctx.swap](src/engine/match.ts#L713) | [skills](wiki/game/skills.md#lật-kèo) <!-- lat keo, trao bai, nhin bai nguoi khac rut --> |
| **Quay Xe** ChronoSphere, Chronosphere, time travel, rewind, go back, undo, snapshot, save hand, lưu bài | `quayXe`, `rewind`, `snapshot`, `timeModes` | [quayXe](src/engine/skills/quay-xe.ts#L11), [#ctx.rewind](src/engine/match.ts#L781), [#ctx.timeModes](src/engine/match.ts#L681) | [skills](wiki/game/skills.md#quay-xe) <!-- luu bai --> |
| **Bẻ Lái** Destiny Deflect, send the card to someone else, đẩy bài, xem trước 3 lá | `beLai`, `cardMoved`, `peekDeck` | [beLai](src/engine/skills/be-lai.ts#L10), [#ctx.move](src/engine/match.ts#L724), [#ctx.peekDeck](src/engine/match.ts#L771) | [skills](wiki/game/skills.md#bẻ-lái) <!-- be lai, day bai, xem truoc 3 la --> |
| **Gạt Giò** trip up, banana peel, vỏ chuối, put a card on top of the deck, draw from the bottom, rút từ đáy | `gatGio`, `drawsFrom` | [gatGio](src/engine/skills/gat-gio.ts#L4), [#draw](src/engine/match.ts#L602), [#pullOut](src/client/game/stage.ts#L646) | [skills](wiki/game/skills.md#gạt-giò) <!-- gat gio, vo chuoi, rut tu day --> |
| **Cho Vay Nặng Lãi** loan shark, lend, borrow, con nợ, tín dụng đen, minus 3, take points off a card, trừ nút | `choVay`, `lentTo`, `pointsLent`, `loan` | [choVay](src/engine/skills/cho-vay.ts#L11), [#ctx.lend](src/engine/match.ts#L737), [#lend](src/client/game/stage.ts#L658) | [skills](wiki/game/skills.md#cho-vay-nặng-lãi) <!-- cho vay nang lai, con no, tin dung den, tru nut --> |
| **Đào Lửa** pyramid scheme, ponzi, góp vốn, gọi vốn, everyone puts a card in, the pool, cards in the middle | `daoLua`, `pool`, `cardsPooled`, `poolMs` | [daoLua](src/engine/skills/dao-lua.ts#L12), [#ctx.pool](src/engine/match.ts#L744), [#ctx.dealPool](src/engine/match.ts#L754), [poolSpots](src/client/game/layout.ts#L122) | [skills](wiki/game/skills.md#đào-lửa) <!-- dao lua, gop von, goi von --> |
| **Bắt Bài** called it, read you, cancel a skill, huỷ kỹ năng, counterspell, nope, three cards at the start, chia 3 lá | `batBai`, `counter`, `skillCancelled`, `against` | [batBai](src/engine/skills/bat-bai.ts#L5), [Counter](src/engine/skill.ts#L128), [#use](src/engine/match.ts#L543) | [skills](wiki/game/skills.md#bắt-bài) <!-- bat bai, huy ky nang, chia 3 la --> |
| **Vua Lì Đòn** king of the beaten, come back after a loss, rematch, đánh lại, second battle, half of the hand, tính nửa | `liDon`, `rematch`, `halved`, `battleValue` | [liDon](src/engine/skills/li-don.ts#L7), [#ctx.rematch](src/engine/match.ts#L792), [battleValue](src/engine/cards.ts#L56) | [skills](wiki/game/skills.md#vua-lì-đòn) <!-- vua li don, danh lai, tinh nua --> |
| **Disguise** fake skill, giả dạng, đồ giả, hidden skill, lộ mặt, fake prompt, false question | `disguises`, `decoy`, `worn`, `unmasked` | [Disguise](src/engine/table.ts#L34), [fromOutside](src/engine/view.ts#L12), [#ctx](src/engine/match.ts#L665), [#pretend](src/server/room-core.ts#L363), [#fake](src/client/game/controls.ts#L78) | [skills](wiki/game/skills.md#the-disguise), [hidden cards](wiki/engine/hidden-cards.md#a-hidden-skill) <!-- gia dang, do gia, lo mat --> |
| **Boost** buff, bonus, the +n or −n on a card, shiny or rainbow card, cộng nút | `bonus`, `cardBoosted`, `foil` | [#ctx.boost](src/engine/match.ts#L733), [play.cardBoosted](src/client/game/stage.ts#L525), [foil](src/client/game/slab.ts#L169), [#tag](src/client/game/cardView.ts#L133) | [skills](wiki/game/skills.md#boosts-and-loans) <!-- cong nut --> |
| **Uses** charges, ammo, lần dùng, số lần, hết lượt dùng skill, how many times per round | `uses`, `gainUses`, `usesGained`, `restock` | [DEFAULT_RULES](src/engine/rules.ts#L47), [#use](src/engine/match.ts#L543), [#pay](src/engine/match.ts#L563) | [skills](wiki/game/skills.md#true-for-all-of-them) <!-- lan dung, so lan, het luot dung skill --> |
| **Reaction** "it asks me", popup, phản ứng, passive, trigger, counter | `onEvent`, `onChange`, `ReactAsk` | [onEvent](src/engine/skill.ts#L112), [onChange](src/engine/skill.ts#L116), [#fire](src/engine/match.ts#L420) | [flow](wiki/engine/flow-and-events.md#when-skills-react) <!-- phan ung --> |
| **What a skill can do** effect, power, caster, target, all players at once | `Ctx`, `askEach` | [Ctx](src/engine/skill.ts#L46), [#ctx](src/engine/match.ts#L665) | [new skill](wiki/engine/new-skill.md) |
| **Which skill you get** random skills, đổi kỹ năng, chiêu, dị năng | `SKILL_IDS`, `shuffleSkills` | [SKILL_IDS](src/engine/table.ts#L14), [SKILLS](src/engine/skills/index.ts#L14), [setUpRound](src/engine/match.ts#L129) | [rules](wiki/game/rules.md#a-round) <!-- doi ky nang, chieu, di nang --> |

## Rules and flow

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Points** score, config, balance, every number of the game, điểm, +2, 15 to win, thắng trận | `DEFAULT_RULES`, `winPoints`, `pointsGained`, `PointReason` | [DEFAULT_RULES](src/engine/rules.ts#L47), [#gain](src/engine/match.ts#L634), [PointReason](src/engine/table.ts#L79) | [rules](wiki/game/rules.md#points) <!-- diem, thang tran --> |
| **Hand value** total, nút, tổng, ace is 1, 10 or 11, J Q K | `handValue`, `BUST_OVER` | [handValue](src/engine/cards.ts#L31) | [rules](wiki/game/rules.md#hand-value) <!-- nut, tong --> |
| **Going over 21** quắc, bust, busted, cháy, nổ, over 21, still drawing after a bust | `BUST_OVER`, `bust` | [BUST_OVER](src/engine/cards.ts#L13), [#fight](src/client/game/stage.ts#L803), [#stamp](src/client/game/seatView.ts#L196), [vi.shouts.bust](src/client/i18n/vi.ts#L210) | [rules](wiki/game/rules.md#going-over-21-quắc) <!-- quac, chay, no --> |
| **Xì dách** xì lác, blackjack, natural, 21 with two cards | `dealtBlackjack`, `hostBlackjack`, `blackjack` | [#payDealtBlackjacks](src/engine/match.ts#L296), [#payBonusHands](src/engine/match.ts#L471) | [rules](wiki/game/rules.md#points) <!-- xi dach, xi lac --> |
| **Ngũ linh** 5 lá, Quintet, five cards | `fiveCards`, `paidHands` | [#payBonusHands](src/engine/match.ts#L471), [#markPaid](src/engine/match.ts#L499) | [rules](wiki/game/rules.md#points) <!-- ngu linh, 5 la --> |
| **Bonus with the help of a skill** farming, farm điểm, nerf trả hàng, manipulation, "why did I get no points for my xì dách", ăn chay, once per round | `helped`, `helpedTo`, `helpedBonuses`, `bonusRefused` | [#payBonusHands](src/engine/match.ts#L471), [#emit](src/engine/match.ts#L586), [DEFAULT_RULES](src/engine/rules.ts#L47) | [rules](wiki/game/rules.md#points) <!-- farm diem, nerf tra hang, why did i get no points for my xi dach, an chay --> |
| **Host** dealer, nhà cái, làm cái, cầm cái, CÁI badge | `host`, `#hostTurn` | [#hostTurn](src/engine/match.ts#L321), [setUpRound](src/engine/match.ts#L129) | [rules](wiki/game/rules.md#a-round) <!-- nha cai, lam cai, cam cai, cai badge --> |
| **Battle** xét bài, so bài, showdown, duel, fight | `battleStarted`, `battleResolved` | [#battle](src/engine/match.ts#L356), [#fight](src/client/game/stage.ts#L803) | [rules](wiki/game/rules.md#battles) <!-- xet bai, so bai --> |
| **Tie** hòa, hoà, draw (nobody wins), overtime, thêm ván | `tie`, `overtime` | [#battle](src/engine/match.ts#L356), [#endRound](src/engine/match.ts#L378) | [rules](wiki/game/rules.md#winning) <!-- hoa, them van --> |
| **Hit** rút, rút bài, draw a card, bốc | `cardDrawn`, `#hitOrSkill` | [#hitOrSkill](src/engine/match.ts#L342), [#draw](src/engine/match.ts#L602) | [rules](wiki/game/rules.md#a-round) <!-- rut, rut bai, boc --> |
| **Stand** dằn, dằn bài, stop, pass the turn | `stood` | [#playerTurn](src/engine/match.ts#L309) | [rules](wiki/game/rules.md#a-round) <!-- dan, dan bai --> |
| **Round, match** ván, trận, new round, end of the game | `roundStarted`, `roundEnded`, `matchEnded` | [#playRound](src/engine/match.ts#L263), [#endRound](src/engine/match.ts#L378) | [rules](wiki/game/rules.md#a-round) <!-- van, tran --> |
| **Deck** bộ bài, chồng bài, top or bottom of the deck, shuffle, xào bài, random | `deck`, `returnToDeck`, `freshDeck`, `shuffle` | [freshDeck](src/engine/cards.ts#L15), [shuffle](src/engine/rng.ts#L67), [#draw](src/engine/match.ts#L602) | [hidden cards](wiki/engine/hidden-cards.md) <!-- bo bai, chong bai, xao bai --> |
| **Time to answer** hết giờ, timer, clock, 60 seconds, 16 seconds, AFK | `actionMs`, `reactMs`, `pickMs`, `lookMs`, `poolMs`, `dropMs`, `decoyMs`, `fallback`, `timeoutAnswer` | [DEFAULT_RULES](src/engine/rules.ts#L47), [timeoutAnswer](src/engine/asks.ts#L132) | [rules](wiki/game/rules.md#time-to-answer) <!-- het gio --> |
| **Waiting time setting** thời gian chờ, more time to think, too fast to read, ask duration | `askTime`, `ASK_TIMES`, `#timeFor` | [ASK_TIMES](src/protocol/messages.ts#L20), [#timeFor](src/server/room-core.ts#L358), [AskTimeSetting](src/client/ui/dialogs.tsx#L100) | [rules](wiki/game/rules.md#time-to-answer), [screens](wiki/client/controls-and-screens.md#screens) <!-- thoi gian cho --> |
| **Question** prompt, choice, target, "choose a card", legal, cheating with fake answers | `ActionAsk`, `PickAsk`, `LookAsk`, `ChoiceSpec`, `isLegal` | [ChoiceSpec](src/engine/asks.ts#L6), [PickAsk](src/engine/asks.ts#L48), [LookAsk](src/engine/asks.ts#L71), [isLegal](src/engine/asks.ts#L111) | [new skill](wiki/engine/new-skill.md#when-it-needs-something-the-game-cannot-do-yet) |
| **Bot** AI, máy, computer player, bot ngu, bot too smart, who the bot battles first | `botAnswer`, `Mind`, `BOTS` | [Mind](src/engine/bot.ts#L36), [#wantsCard](src/engine/bot.ts#L128), [BOTS](src/server/room-core.ts#L117) | [bots](wiki/game/bots.md) <!-- may --> |
| **Hidden card** cheat, leak, thấy bài người khác, face-down | `redact`, `viewOf`, `knownBy` | [redact](src/engine/view.ts#L20), [viewOf](src/engine/view.ts#L78) | [hidden cards](wiki/engine/hidden-cards.md) <!-- thay bai nguoi khac --> |
| **Saved match** room woke up wrong, replay, restore, version | `ENGINE_VERSION`, `restore` | [restore](src/engine/match.ts#L201), [ENGINE_VERSION](src/engine/match.ts#L40) | [flow](wiki/engine/flow-and-events.md#saving-a-match) |

## Events

Everything that can happen on the table. The link shows what each looks like. To see what one does to the table, who may
see it and how long it takes, grep its name in `applyEvent`, `redact` and `durationOf`.

| Event | What happened | On screen |
|---|---|---|
| `roundStarted` | New host, skills handed out | [play.roundStarted](src/client/game/stage.ts#L421), [#enthrone](src/client/game/stage.ts#L996) |
| `cardDrawn` | A card left the deck: dealt, hit, taken back by Quay Xe, or extra for Bắt Bài and Vua Lì Đòn | [play.cardDrawn](src/client/game/stage.ts#L437) |
| `dealtBlackjack` | 21 with the first two cards | [play.dealtBlackjack](src/client/game/stage.ts#L446) |
| `handsDealt` | Everyone has two cards, and dealt Xì dách are paid. Bắt Bài's third card comes now | [play.handsDealt](src/client/game/stage.ts#L447) |
| `playStarted` | Dealing is over | [play.playStarted](src/client/game/stage.ts#L448) |
| `turnStarted` | Someone's turn | [play.turnStarted](src/client/game/stage.ts#L450) |
| `turnResumed` | The host goes on after the extra turn of a Vua Lì Đòn. Not a new turn, so nothing that waits for one | [play.turnResumed](src/client/game/stage.ts#L451) |
| `stood` | Someone stands | [play.stood](src/client/game/stage.ts#L465) |
| `battleStarted` | The host picked someone to fight | [play.battleStarted](src/client/game/stage.ts#L471) |
| `cardsRevealed` | Cards turned up for everyone: battle, Xì dách, Ngũ linh, Hack Não, Cho Vay | [#reveal](src/client/game/stage.ts#L735) |
| `battleResolved` | Totals counted, winner known | [#fight](src/client/game/stage.ts#L803) |
| `pointsGained` | Stars fly to a portrait | [#gain](src/client/game/stage.ts#L868) |
| `bonusRefused` | A Xì dách or Ngũ linh made with a skill earns nothing, because one has been paid already. Only its owner is told | [play.bonusRefused](src/client/game/stage.ts#L488) |
| `roundEnded` | Round over, or overtime | [play.roundEnded](src/client/game/stage.ts#L493) |
| `matchEnded` | We have a winner: confetti | [play.matchEnded](src/client/game/stage.ts#L498) |
| `skillUsed` | A skill was used and paid for | [#cutIn](src/client/game/stage.ts#L901) |
| `skillCancelled` | Bắt Bài stopped a skill that was already paid for | [play.skillCancelled](src/client/game/stage.ts#L574) |
| `usesGained` | Trả Hàng got extra uses | [play.usesGained](src/client/game/stage.ts#L601) |
| `cardReturned` | A card went back into the deck, to the bottom or the top | [play.cardReturned](src/client/game/stage.ts#L506) |
| `cardsSwapped` | Lật Kèo swapped two cards | [play.cardsSwapped](src/client/game/stage.ts#L518) |
| `cardMoved` | Bẻ Lái sent a card to someone else | [play.cardMoved](src/client/game/stage.ts#L514) |
| `cardBoosted` | Hack Não made a card worth more | [play.cardBoosted](src/client/game/stage.ts#L525) |
| `pointsLent` | Cho Vay Nặng Lãi moved points from one card to another | [#lend](src/client/game/stage.ts#L658) |
| `cardsPooled` | Đào Lửa: everyone's card lies in the middle | [play.cardsPooled](src/client/game/stage.ts#L542) |
| `poolTaken` | Its owner took one, for all to see | [play.poolTaken](src/client/game/stage.ts#L549) |
| `poolDealt` | The rest was shuffled and dealt back, as cards with new numbers | [#shuffle](src/client/game/stage.ts#L689) |
| `cardsHidden` | Shown cards turned face-down again | [play.cardsHidden](src/client/game/stage.ts#L521) |
| `snapshotTaken` | Quay Xe saved a hand | [play.snapshotTaken](src/client/game/stage.ts#L607) |
| `cardPeeked` | Lật Kèo's owner saw a card someone drew. Without a face, they only pretend to have that skill | [play.cardPeeked](src/client/game/stage.ts#L614) |
| `deckPeeked` | Bẻ Lái's owner sees the top three cards | [#holdUp](src/client/game/stage.ts#L1044) |
| `unmasked` | Vua Lì Đòn shows itself, because it is used or the round is over | [#unmask](src/client/game/stage.ts#L1011) |
| `rematch` | Vua Lì Đòn has two new cards, a turn and a battle ahead, and half a hand | [play.rematch](src/client/game/stage.ts#L593) |
| `thinking` | A bot pretends to think | [play.thinking](src/client/game/stage.ts#L627) |

## On screen

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Bounce** nảy, tưng tưng, wobble, juice, squash, springy, "feels stiff" | `juice`, `Spring` | [juice](src/client/game/slab.ts#L216), [Spring](src/client/game/spring.ts#L2) | [animation](wiki/client/table-and-animation.md) <!-- nay, tung tung --> |
| **3D card** tilt, warp, bend, perspective, nghiêng, bóng, shadow, balatro feel | `Slab`, `tiltX`, `lean` | [Slab](src/client/game/slab.ts#L154), [lean](src/client/game/cardView.ts#L109) | [animation](wiki/client/table-and-animation.md) <!-- nghieng, bong --> |
| **Flip** turn over, lật bài, face-up, úp bài | `flip`, `glance` | [turn](src/client/game/cardView.ts#L70), [glance](src/client/game/cardView.ts#L78), [#reveal](src/client/game/stage.ts#L735) | [animation](wiki/client/table-and-animation.md) <!-- lat bai, up bai --> |
| **Card flying** bay, dealing, chia bài, move, swap | `#travel`, `#arrange`, `deckSpot` | [#arrange](src/client/game/stage.ts#L209), [#deal](src/client/game/stage.ts#L336), [#travel](src/client/game/stage.ts#L723) | [animation](wiki/client/table-and-animation.md) <!-- chia bai --> |
| **Burning card** cháy lá bài, dissolve, vanish | `dissolve` | [#leave](src/client/game/stage.ts#L354), [dissolve](src/client/game/slab.ts#L170) | [animation](wiki/client/table-and-animation.md) <!-- chay la bai --> |
| **Note on a face-down card** the little number, "how do I know that card" | `#memo` | [#tag](src/client/game/cardView.ts#L133) | [hidden cards](wiki/engine/hidden-cards.md) |
| **Too slow, too fast** animation speed, chậm, delay, diễn nhanh, skip animation | `durationOf`, `pace` | [durationOf](src/protocol/pacing.ts#L10), [#speed](src/client/game/game.ts#L204) | [time](wiki/protocol/messages-and-time.md#time) <!-- cham, dien nhanh --> |
| **Shouts** announcer, big words in the middle, câu cà khịa, jokes | `vi.shouts`, `banner` | [vi.shouts](src/client/i18n/vi.ts#L195), [say](src/client/game/fx.ts#L118), [play](src/client/game/stage.ts#L402) | [text](wiki/client/art-and-text.md#words) <!-- cau ca khia --> |
| **Skill stripe** cut-in, banner with the hero, "the anime thing" | `#cutIn`, `shout` | [#cutIn](src/client/game/stage.ts#L901) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) |
| **Battle scene** VS, counting up, numbers climbing | `#battleSigns`, `battleSpots` | [#battleSigns](src/client/game/stage.ts#L792), [#fight](src/client/game/stage.ts#L803) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) |
| **Stars, sparks, confetti, beam** hiệu ứng, particles, pháo giấy | `burst`, `confetti`, `beam` | [burst](src/client/game/fx.ts#L62), [confetti](src/client/game/fx.ts#L76), [beam](src/client/game/fx.ts#L90) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- hieu ung, phao giay --> |
| **Screen shake** rung màn hình, too shaky | `rumble`, `shakeOn` | [rumble](src/client/game/fx.ts#L49) | [screens](wiki/client/controls-and-screens.md#screens) <!-- rung man hinh --> |
| **Background** nền, swirl, colour of each phase | `MOODS`, `mood` | [MOODS](src/client/game/background.ts#L63) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- nen --> |
| **Player card** hero, khung chân dung, name ribbon, point beads, crest, stamp (DẰN, QUẮC, ĐÃ XÉT, RỚT MẠNG) | `SeatView`, `#beads`, `#stamp`, `#ribbon` | [#beads](src/client/game/seatView.ts#L184), [#stamp](src/client/game/seatView.ts#L196), [#seat](src/client/game/stage.ts#L271) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- khung chan dung, dan, quac, da xet, rot mang --> |
| **Gold frame** khung vàng, gilded avatar, crown and rubies around the host | `#gild`, `#twinkle` | [#gild](src/client/game/seatView.ts#L170) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- khung vang --> |
| **Point chip** chip điểm, số điểm, glowing score, glow, embers, "my points" | `ScoreChip`, `heat`, `sunburst` | [ScoreChip](src/client/game/scoreChip.ts#L69), [chip](src/client/game/scoreChip.ts#L55) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- chip diem, so diem --> |
| **Turn tag** đang có lượt, whose turn, floating arrow over a player | `TurnTag`, `turnSpot`, `turnTag` | [TurnTag](src/client/game/turnTag.ts#L19), [turnSpot](src/client/game/layout.ts#L53) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- dang co luot --> |
| **Host's entrance** ra mắt nhà cái, nhà cái reveal, avatar zooms in the middle, crowned | `#enthrone`, `throneSpot`, `newHost` | [#enthrone](src/client/game/stage.ts#L996), [throneSpot](src/client/game/layout.ts#L61) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- ra mat nha cai, nha cai reveal --> |
| **The big reveal** unmasking, lộ mặt, "khoan, có gì đó sai sai", portrait in the middle after a battle | `#unmask`, `suspicious`, `wasFake` | [#unmask](src/client/game/stage.ts#L1011), [#present](src/client/game/stage.ts#L970) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- lo mat, co gi do sai sai --> |
| **Totals** tổng nút, "17+?", "27 → 13", number above the cards, my total | `#total`, `Total`, `vi.table.half` | [#total](src/client/game/stage.ts#L321), [Total](src/client/ui/hud.tsx#L164) | [animation](wiki/client/table-and-animation.md#numbers-and-words-come-after-the-picture) <!-- tong nut --> |
| **Next three cards** foresight, deck preview, ngó bài, held up in the middle, top right numbers | `foresight`, `peek`, `#holdUp` | [#holdUp](src/client/game/stage.ts#L1044), [#recall](src/client/game/game.ts#L233) | [skills](wiki/game/skills.md#bẻ-lái) <!-- ngo bai --> |
| **Layout** position, chỗ ngồi, overlap, too small, notch, zoom | `placeOf`, `seatSpot`, `mySpots`, `pickScale` | [seatSpot](src/client/game/layout.ts#L34), [mySpots](src/client/game/layout.ts#L74), [pickScale](src/client/game/layout.ts#L28) | [animation](wiki/client/table-and-animation.md) <!-- cho ngoi --> |
| **Menu cards** cards floating behind the menu | `ornaments` | [ornaments](src/client/game/stage.ts#L1080) | [screens](wiki/client/controls-and-screens.md#screens) |
| **Card faces** J Q K, nón lá, áo dài, mặt lá bài, card back, suits | `drawCardSheet`, `court`, `RANK_TEXT` | [drawCardSheet](src/client/game/art/cards.ts#L25), [court](src/client/game/art/cards.ts#L121), [back](src/client/game/art/cards.ts#L207) | [art](wiki/client/art-and-text.md#pictures) <!-- non la, ao dai, mat la bai --> |
| **Portrait** avatar, ảnh đại diện, chân dung, hero picture, my own image | `PORTRAIT_IDS`, `standIn` | [PORTRAIT_IDS](src/client/game/art/portraits.ts#L32), [portrait](src/client/game/art/portraits.ts#L38) | [art](wiki/client/art-and-text.md#pictures) <!-- anh dai dien, chan dung --> |
| **Icons and colours** skill icon, màu, palette | `ART`, `SKILL_COLOUR`, `SKILL_TILE` | [ART](src/client/game/art/icons.ts#L24), [SKILL_COLOUR](src/client/game/art/icons.ts#L11), [C](src/client/game/art/palette.ts#L2) | [art](wiki/client/art-and-text.md#pictures) <!-- mau --> |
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
| [SOUNDS.boost](src/client/audio/sfx.ts#L106) | Hack Não's boost lands on a card. A card is taken out of Đào Lửa's pool | power up |
| [SOUNDS.camera](src/client/audio/sfx.ts#L107) | Quay Xe saves a hand | chụp hình, shutter <!-- chup hinh --> |
| [SOUNDS.crown](src/client/audio/sfx.ts#L114) | The new host is crowned in the middle of the table | fanfare, trumpets, kèn, đội vương miện <!-- ken, doi vuong mien --> |
| [SOUNDS.unmask](src/client/audio/sfx.ts#L170) | Vua Lì Đòn shows itself | dun dun dun, reveal, lộ mặt <!-- lo mat --> |
| [SOUNDS.win](src/client/audio/sfx.ts#L120) | You win the match | victory |
| [SOUNDS.over](src/client/audio/sfx.ts#L125) | Someone else wins the match | game over |
| [SOUNDS.join](src/client/audio/sfx.ts#L126) | Someone enters the room, or sends a phrase | ding |
| [SOUNDS.traHang](src/client/audio/sfx.ts#L127), [SOUNDS.hackNao](src/client/audio/sfx.ts#L128), [SOUNDS.latKeo](src/client/audio/sfx.ts#L131), [SOUNDS.quayXe](src/client/audio/sfx.ts#L132), [SOUNDS.beLai](src/client/audio/sfx.ts#L136), [SOUNDS.gatGio](src/client/audio/sfx.ts#L138), [SOUNDS.choVay](src/client/audio/sfx.ts#L145), [SOUNDS.daoLua](src/client/audio/sfx.ts#L152), [SOUNDS.batBai](src/client/audio/sfx.ts#L158), [SOUNDS.liDon](src/client/audio/sfx.ts#L164) | That skill is used | tiếng skill <!-- tieng skill --> |
| None | Someone goes over 21 | quắc, vine boom <!-- quac --> |

## Screens and words

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Any text in the game** typo, dịch, sửa chữ, wording | `vi` | [vi](src/client/i18n/vi.ts#L29), [RULES](src/client/i18n/rules.ts#L6) | [text](wiki/client/art-and-text.md#words) <!-- dich, sua chu --> |
| **Buttons in a match** RÚT, DẰN, XÉT BÀI, BỎ QUA, nút bấm, greyed out | `Controls`, `vi.buttons`, `vi.blocked` | [#turn](src/client/game/controls.ts#L171), [#picking](src/client/game/controls.ts#L186), [Console](src/client/ui/hud.tsx#L81) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- rut, dan, xet bai, bo qua, nut bam --> |
| **Hint** the line above the buttons, "tới lượt bạn…" | `#hint`, `vi.hints` | [#hint](src/client/game/controls.ts#L210), [vi.hints](src/client/i18n/vi.ts#L177) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- toi luot ban --> |
| **Tapping** chọn lá, chọn người, misclick, double tap, confirm | `tapCard`, `tapSeat` | [tapCard](src/client/game/controls.ts#L89), [tapSeat](src/client/game/controls.ts#L97) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- chon la, chon nguoi --> |
| **Shortcuts** keyboard, phím tắt | `key`, `useKeys` | [#turn](src/client/game/controls.ts#L171), [press](src/client/game/game.ts#L121), [useKeys](src/client/ui/keys.ts#L4) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- phim tat --> |
| **Stop asking me** mute reactions, đừng hỏi, auto pass | `autoPass`, `canMute` | [setAutoPass](src/client/game/game.ts#L128), [#nextInstant](src/server/room-core.ts#L370) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- dung hoi --> |
| **Timer bar** đồng hồ, fuse, thanh thời gian, bar under the other players | `Fuse`, `timer` | [Fuse](src/client/ui/hud.tsx#L178), [timer](src/client/game/seatView.ts#L105) | [time](wiki/protocol/messages-and-time.md#time), [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- dong ho, thanh thoi gian --> |
| **Log** nhật ký, history, what just happened | `describe`, `vi.log` | [describe](src/client/game/log.ts#L6), [vi.log](src/client/i18n/vi.ts#L234) | [animation](wiki/client/table-and-animation.md#numbers-and-words-come-after-the-picture) <!-- nhat ky --> |
| **Phrases** emote, chat, bong bóng, "Cay thế!" | `EMOTES`, `vi.emotes` | [EMOTES](src/protocol/messages.ts#L23), [Emotes](src/client/ui/hud.tsx#L208), [vi.emotes](src/client/i18n/vi.ts#L262) | [screens](wiki/client/controls-and-screens.md#screens) <!-- bong bong, cay the --> |
| **Skill description** what does this skill do, tap a hero | `SkillInfo`, `inspected` | [SkillInfo](src/client/ui/dialogs.tsx#L56), [vi.skills](src/client/i18n/vi.ts#L33) | [screens](wiki/client/controls-and-screens.md#screens) |
| **Menu** màn hình chính, title, tạo phòng, vào phòng | `Menu`, `JoinDialog` | [Menu](src/client/ui/menu.tsx#L15) | [screens](wiki/client/controls-and-screens.md#screens) <!-- man hinh chinh, tao phong, vao phong --> |
| **Lobby** phòng chờ, ghế, start button, copy link, gửi link | `Lobby`, `roomLink` | [Lobby](src/client/ui/lobby.tsx#L15), [roomLink](src/client/ui/lobby.tsx#L10) | [rooms](wiki/server/rooms.md) <!-- phong cho, ghe, gui link --> |
| **Results** kết quả, end screen, bảng điểm | `Results`, `tally` | [Results](src/client/ui/lobby.tsx#L69), [count](src/engine/match.ts#L820) | [accounts](wiki/server/accounts-and-results.md#statistics) <!-- ket qua, bang diem --> |
| **Tutorial** hướng dẫn chơi, học chơi, coach, practice, first time playing | `Lesson`, `LessonScreen`, `LESSON`, `SCENES` | [SCENES](src/client/game/lesson.ts#L39), [Lesson](src/client/game/lesson.ts#L111), [LessonScreen](src/client/ui/lesson.tsx#L15), [LESSON](src/client/i18n/lesson.ts#L2) | [tutorial](wiki/client/tutorial.md) <!-- huong dan choi, hoc choi --> |
| **Rules screen** luật chơi, how to play | `RULES`, `RulesDialog` | [RULES](src/client/i18n/rules.ts#L6), [RulesDialog](src/client/ui/dialogs.tsx#L70) | [rules](wiki/game/rules.md) <!-- luat choi --> |
| **Settings** cài đặt, volume, âm lượng, CRT, sọc màn hình | `Settings`, `changeSettings`, `crt` | [defaults](src/client/settings.ts#L18), [SettingsDialog](src/client/ui/dialogs.tsx#L142) | [screens](wiki/client/controls-and-screens.md#screens) <!-- cai dat, am luong, soc man hinh --> |
| **No sound** mất tiếng, câm, silent phone, first tap | `onTap`, `wakeAudio` | [onTap](src/client/tap.ts#L7), [wakeAudio](src/client/audio/sfx.ts#L10) | [sound](wiki/client/sound.md) <!-- mat tieng, cam --> |
| **Music** nhạc nền, soundtrack, ost, bgm | `startMusic`, `hasMusic` | [startMusic](src/client/audio/music.ts#L13) | [sound](wiki/client/sound.md#music) <!-- nhac nen --> |
| **Phone** điện thoại, landscape, xoay ngang, screen goes dark, tắt màn hình, khoá máy, page reloads by itself | `rotate`, `keepAwake`, `fit`, `vite:ws:disconnect` | [App](src/client/app.tsx#L50), [keepAwake](src/client/awake.ts#L5), [playNothing](src/client/awake.ts#L24), [fit](src/client/main.tsx#L29) | [phones](wiki/client/controls-and-screens.md#phones) <!-- dien thoai, tat man hinh, khoa may --> |
| **Look of the menus** css, panel, button style, màu nút | `.btn`, `.panel` | [ui.css](src/client/ui/ui.css), [Btn](src/client/ui/parts.tsx#L10) | [art](wiki/client/art-and-text.md) <!-- mau nut --> |

## Rooms, accounts, hosting

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Disconnect** rớt mạng, văng, lag out, bot plays for me, chơi hộ, chơi giùm | `AWAY_GRACE`, `awaySince`, `drop` | [AWAY_GRACE](src/server/room-core.ts#L39), [#nextInstant](src/server/room-core.ts#L370) | [rooms](wiki/server/rooms.md#what-happens-when) <!-- rot mang, vang, choi ho, choi gium --> |
| **Reconnect** đang nối lại, stuck, frozen, F5, reload | `RoomSocket`, `sync`, `RETRY` | [RoomSocket](src/client/net/socket.ts#L11), [join](src/server/room-core.ts#L161), [#submit](src/client/game/game.ts#L253) | [bad connection](wiki/protocol/messages-and-time.md#a-bad-connection) <!-- dang noi lai --> |
| **Lag** clock is wrong, not enough time, out of sync, behind | `busyUntil`, `NETWORK_GRACE`, `deadlines` | [#advance](src/server/room-core.ts#L318), [#speed](src/client/game/game.ts#L204), [NETWORK_GRACE](src/protocol/pacing.ts#L81) | [time](wiki/protocol/messages-and-time.md#time) |
| **Frozen table** bị đứng, đơ, đứng hình, came back from another tab | `#wake`, `AWAY`, `reportError` | [#wake](src/client/game/stage.ts#L204) | [animation](wiki/client/table-and-animation.md) <!-- bi dung, do, dung hinh --> |
| **Room leader** chủ phòng, who can start, owner of the room | `#leader`, `leads` | [#leader](src/server/room-core.ts#L485), [#start](src/server/room-core.ts#L289) | [rooms](wiki/server/rooms.md) <!-- chu phong --> |
| **Seat** ghế, spectator, đang xem, 5th player, room is full | `#fillSeats`, `MAX_PEOPLE`, `watching` | [#fillSeats](src/server/room-core.ts#L453), [MAX_PEOPLE](src/server/room-core.ts#L46) | [rooms](wiki/server/rooms.md) <!-- ghe, dang xem --> |
| **Room code** mã phòng, link, invite, address bar | `CODE_ALPHABET`, `placeInUrl` | [CODE_ALPHABET](src/protocol/messages.ts#L15), [createRoom](src/server/index.ts#L66), [placeInUrl](src/client/app.tsx#L25) | [rooms](wiki/server/rooms.md) <!-- ma phong --> |
| **Room closed** phòng đóng, hết hạn, disappears | `EMPTY_ROOM_TTL`, `ABANDONED_TTL`, `CLOSE` | [tick](src/server/room-core.ts#L252), [alarm](src/server/room.ts#L87), [CLOSE](src/protocol/messages.ts#L134) | [rooms](wiki/server/rooms.md#what-happens-when) <!-- phong dong, het han --> |
| **Messages** websocket, packet, protocol, spam | `ServerMessage`, `parseClientMessage`, `MAX_PER_SECOND` | [ServerMessage](src/protocol/messages.ts#L124), [parseClientMessage](src/protocol/messages.ts#L60), [#tooFast](src/server/room.ts#L151) | [messages](wiki/protocol/messages-and-time.md#messages) |
| **Login** đăng nhập, Google, guest, khách, tài khoản, cookie | `whoIs`, `googleStart`, `saveProfile` | [whoIs](src/server/auth.ts#L22), [googleStart](src/server/auth.ts#L65), [ProfileDialog](src/client/ui/dialogs.tsx#L18) | [accounts](wiki/server/accounts-and-results.md#who-you-are) <!-- dang nhap, khach, tai khoan --> |
| **Name** nickname, đổi tên, tên bị từ chối | `cleanName`, `NAME_MAX` | [cleanName](src/server/auth.ts#L14), [NAME_MAX](src/protocol/messages.ts#L11) | [accounts](wiki/server/accounts-and-results.md#who-you-are) <!-- doi ten, ten bi tu choi --> |
| **Statistics** thành tích, bảng vàng, leaderboard, ranking, lịch sử trận | `saveMatch`, `leaderboard`, `player_stats` | [saveMatch](src/server/stats.ts#L6), [leaderboard](src/server/stats.ts#L63), [BoardDialog](src/client/ui/dialogs.tsx#L168), [player_stats](migrations/0001_init.sql#L38) | [accounts](wiki/server/accounts-and-results.md#statistics) <!-- thanh tich, bang vang, lich su tran --> |
| **Lost result** mất điểm, match not saved | `Outbox`, `report:` | [Outbox](src/server/outbox.ts#L25), [#finish](src/server/room-core.ts#L381) | [accounts](wiki/server/accounts-and-results.md#when-saving-fails) <!-- mat diem --> |
| **Hosting** deploy, publish, lên mạng, free plan, limit, Cloudflare | `ROOMS`, `d1_databases` | [wrangler.jsonc](wrangler.jsonc) | [hosting](wiki/server/hosting.md), [README](README.md#put-it-online-for-free) <!-- len mang --> |
| **Same wifi** LAN, network address, play from my phone, phone loads slowly, wrong address in the link | `networkAddress`, `network-address`, `lightForPhones` | [networkAddress](vite.config.ts#L11), [lightForPhones](vite.config.ts#L23), [roomLink](src/client/ui/lobby.tsx#L10) | [README](README.md#play-it-on-your-computer), [phones](wiki/client/controls-and-screens.md#phones) |
| **Tests** simulate, bots playing thousands of matches, rig a hand | `rig`, `invariants` | [rig](test/helpers.ts#L40), [invariants.ts](test/invariants.ts) | [README](README.md#tests) |

## Keeping it true

`npm run registry` fills in what it can, and says what no longer matches: a name that moved, a word that finds nothing, a link to a missing page or heading, or a skill, event or sound without a row. It runs by itself:

- after every edit in Claude Code ([settings.json](.claude/settings.json)),
- before every commit ([pre-commit](tools/hooks/pre-commit), switched on by `npm run setup`),
- as part of `npm test`.

To add a row, write the link without a line number, as in `[quayXe](src/engine/skills/quay-xe.ts)`. The label must be the
name in that file. If the file has it twice, say which one: `[#ctx.rewind](src/engine/match.ts)`.
