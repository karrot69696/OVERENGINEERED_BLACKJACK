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
| fix quay xe card accidentally grabbing cards from the deck that was boosted by hack não | Going back (`rewind`) takes cards out of the `deck`. A boost is the `bonus` of a card on the table, and the deck stores printed cards only, so a card that comes out of it must have none | `rewind`, `returnToDeck`, `cardBoosted`, `bonus` | [Boosts](wiki/game/skills.md#boosts-and-loans), [Vùng Ký Ức](wiki/game/skills.md#vùng-ký-ức) |
| build a skill that forces everyone into a minigame chosen by caster, whoever wins gets 2 points and caster gets 1 point | Vũ Hội (`anhEm`) does most of this. There chance picks the game, inside `minigame` in `Ctx`, so letting the caster pick is a new kind of `ChoiceSpec`. Who gets how much is `rewardsOf`, and the numbers are `minigamePoints` | `anhEm`, `minigame`, `ChoiceSpec`, `rewardsOf`, `minigamePoints`, `SKILL_IDS` | [Minigames](wiki/game/minigames.md), [Adding a skill](wiki/engine/new-skill.md) |
| hey i have this audio replace the thing where card bounces with this one | The bounce is `juice`, and silent. The sound with it is `card` when a card is dealt or drawn, or `hover` when you point at one. Sounds cannot come from files yet | `SOUNDS`, `sfx.play('card')`, `sfx.play('hover')`, `juice` | [Using an audio file](wiki/client/sound.md#using-an-audio-file) |
| vineboom when someone quắc | Quắc is going over 21. It stays secret until the battle, so the moment is the verdict in `#fight`, where the word QUẮC appears | `BUST_OVER`, `#fight`, `vi.shouts.bust`, `SOUNDS` | [Someone goes over 21](wiki/client/sound.md#someone-goes-over-21-quắc) |

## Skills

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Giả Kim Thuật** Trả Hàng, Deliverance, return or throw away a card, trả bài | `traHang`, `returnToDeck` | [traHang](src/engine/skills/tra-hang.ts#L4), [#ctx.returnToDeck](src/engine/match.ts#L710) | [skills](wiki/game/skills.md#giả-kim-thuật) <!-- gia kim thuat, tra hang, tra bai --> |
| **Giao Kèo** Hack Não, Neural Gambit, two players show a card, chênh lệch | `hackNao`, `askEach`, `strength` | [hackNao](src/engine/skills/hack-nao.ts#L10) | [skills](wiki/game/skills.md#giao-kèo) <!-- giao keo, hack nao, chenh lech --> |
| **Đoạt Mệnh** Lật Kèo, Fatal Deal, swap, tráo bài, steal the card they drew, nhìn bài người khác rút | `latKeo`, `swap`, `peekCard` | [latKeo](src/engine/skills/lat-keo.ts#L7), [#ctx.swap](src/engine/match.ts#L751) | [skills](wiki/game/skills.md#đoạt-mệnh) <!-- doat menh, lat keo, trao bai, nhin bai nguoi khac rut --> |
| **Vùng Ký Ức** Quay Xe, ChronoSphere, Chronosphere, time travel, rewind, go back, undo, snapshot, save hand, lưu bài | `quayXe`, `rewind`, `snapshot`, `timeModes` | [quayXe](src/engine/skills/quay-xe.ts#L11), [#ctx.rewind](src/engine/match.ts#L819), [#ctx.timeModes](src/engine/match.ts#L719) | [skills](wiki/game/skills.md#vùng-ký-ức) <!-- vung ky uc, luu bai --> |
| **Chí Mạng** Bẻ Lái, Destiny Deflect, send the card to someone else, đẩy bài, xem trước 3 lá | `beLai`, `cardMoved`, `peekDeck` | [beLai](src/engine/skills/be-lai.ts#L10), [#ctx.move](src/engine/match.ts#L762), [#ctx.peekDeck](src/engine/match.ts#L809) | [skills](wiki/game/skills.md#chí-mạng) <!-- chi mang, be lai, day bai, xem truoc 3 la --> |
| **Giấu Bài** Gạt Giò, trip up, banana peel, vỏ chuối, put a card on top of the deck, draw from the bottom, rút từ đáy | `gatGio`, `drawsFrom` | [gatGio](src/engine/skills/gat-gio.ts#L4), [#draw](src/engine/match.ts#L639), [#pullOut](src/client/game/stage.ts#L696) | [skills](wiki/game/skills.md#giấu-bài) <!-- giau bai, gat gio, vo chuoi, rut tu day --> |
| **Nợ Máu** Cho Vay Nặng Lãi, loan shark, lend, borrow, con nợ, tín dụng đen, minus 3, take points off a card, trừ nút | `choVay`, `lentTo`, `pointsLent`, `loan` | [choVay](src/engine/skills/cho-vay.ts#L11), [#ctx.lend](src/engine/match.ts#L775), [#lend](src/client/game/stage.ts#L708) | [skills](wiki/game/skills.md#nợ-máu) <!-- no mau, cho vay nang lai, con no, tin dung den, tru nut --> |
| **Lừa Đảo** Đào Lửa, pyramid scheme, ponzi, góp vốn, gọi vốn, everyone puts a card in, the pool, cards in the middle | `daoLua`, `pool`, `cardsPooled`, `poolMs` | [daoLua](src/engine/skills/dao-lua.ts#L12), [#ctx.pool](src/engine/match.ts#L782), [#ctx.dealPool](src/engine/match.ts#L792), [poolSpots](src/client/game/layout.ts#L122) | [skills](wiki/game/skills.md#lừa-đảo) <!-- lua dao, dao lua, gop von, goi von --> |
| **Tố Giác** Bắt Bài, called it, read you, cancel a skill, huỷ kỹ năng, counterspell, nope, three cards at the start, chia 3 lá | `batBai`, `counter`, `skillCancelled`, `against` | [batBai](src/engine/skills/bat-bai.ts#L5), [Counter](src/engine/skill.ts#L130), [#use](src/engine/match.ts#L580) | [skills](wiki/game/skills.md#tố-giác) <!-- to giac, bat bai, huy ky nang, chia 3 la --> |
| **Quyết Đấu** Vua Lì Đòn, king of the beaten, come back after a loss, rematch, đánh lại, second battle, half of the hand, tính nửa | `liDon`, `rematch`, `halved`, `battleValue` | [liDon](src/engine/skills/li-don.ts#L7), [#ctx.rematch](src/engine/match.ts#L830), [battleValue](src/engine/cards.ts#L56) | [skills](wiki/game/skills.md#quyết-đấu) <!-- quyet dau, vua li don, danh lai, tinh nua --> |
| **Vũ Hội** Mãi Là Anh Em, Brothers Forever, the minigame skill, rủ chơi, game time, everybody plays | `anhEm`, `minigame`, `minigamePoints` | [anhEm](src/engine/skills/anh-em.ts#L7), [#ctx.minigame](src/engine/match.ts#L836) | [skills](wiki/game/skills.md#vũ-hội) <!-- vu hoi, mai la anh em, ru choi --> |
| **Disguise** fake skill, giả dạng, đồ giả, hidden skill, lộ mặt, fake prompt, false question | `disguises`, `decoy`, `worn`, `unmasked` | [Disguise](src/engine/table.ts#L35), [fromOutside](src/engine/view.ts#L12), [#ctx](src/engine/match.ts#L702), [#pretend](src/server/room-core.ts#L459), [#fake](src/client/game/controls.ts#L84) | [skills](wiki/game/skills.md#the-disguise), [hidden cards](wiki/engine/hidden-cards.md#a-hidden-skill) <!-- gia dang, do gia, lo mat --> |
| **Boost** buff, bonus, the +n or −n on a card, shiny or rainbow card, cộng nút | `bonus`, `cardBoosted`, `foil` | [#ctx.boost](src/engine/match.ts#L771), [play.cardBoosted](src/client/game/stage.ts#L554), [foil](src/client/game/slab.ts#L169), [#tag](src/client/game/cardView.ts#L133) | [skills](wiki/game/skills.md#boosts-and-loans) <!-- cong nut --> |
| **Uses** charges, ammo, lần dùng, số lần, hết lượt dùng skill, how many times per round | `uses`, `gainUses`, `usesGained`, `restock` | [DEFAULT_RULES](src/engine/rules.ts#L60), [#use](src/engine/match.ts#L580), [#pay](src/engine/match.ts#L600) | [skills](wiki/game/skills.md#true-for-all-of-them) <!-- lan dung, so lan, het luot dung skill --> |
| **Reaction** "it asks me", popup, phản ứng, passive, trigger, counter | `onEvent`, `onChange`, `ReactAsk` | [onEvent](src/engine/skill.ts#L114), [onChange](src/engine/skill.ts#L118), [#fire](src/engine/match.ts#L457) | [flow](wiki/engine/flow-and-events.md#when-skills-react) <!-- phan ung --> |
| **What a skill can do** effect, power, caster, target, all players at once | `Ctx`, `askEach` | [Ctx](src/engine/skill.ts#L46), [#ctx](src/engine/match.ts#L702) | [new skill](wiki/engine/new-skill.md) |
| **Picking a skill** draft, chọn kỹ năng, chọn tướng, two cards before the round, 40 seconds | `DraftAsk`, `offers`, `dealOffers`, `skillChoices`, `draftMs` | [dealOffers](src/engine/match.ts#L153), [#dealSkills](src/engine/match.ts#L307), [DraftAsk](src/engine/asks.ts#L20), [Draft](src/client/ui/draft.tsx#L13) | [rules](wiki/game/rules.md#picking-a-skill) <!-- chon ky nang, chon tuong --> |
| **Which skill you get** random skills, đổi kỹ năng, chiêu, dị năng | `SKILL_IDS`, `shuffleSkills` | [SKILL_IDS](src/engine/table.ts#L15), [SKILLS](src/engine/skills/index.ts#L15), [setUpRound](src/engine/match.ts#L133) | [rules](wiki/game/rules.md#a-round) <!-- doi ky nang, chieu, di nang --> |

## Rules and flow

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Points** score, config, balance, every number of the game, điểm, +2, 15 to win, thắng trận | `DEFAULT_RULES`, `winPoints`, `pointsGained`, `PointReason` | [DEFAULT_RULES](src/engine/rules.ts#L60), [#gain](src/engine/match.ts#L671), [PointReason](src/engine/table.ts#L83) | [rules](wiki/game/rules.md#points) <!-- diem, thang tran --> |
| **Hand value** total, nút, tổng, ace is 1, 10 or 11, J Q K | `handValue`, `BUST_OVER` | [handValue](src/engine/cards.ts#L31) | [rules](wiki/game/rules.md#hand-value) <!-- nut, tong --> |
| **Going over 21** quắc, bust, busted, cháy, nổ, over 21, still drawing after a bust | `BUST_OVER`, `bust` | [BUST_OVER](src/engine/cards.ts#L13), [#fight](src/client/game/stage.ts#L853), [#stamp](src/client/game/seatView.ts#L196), [vi.shouts.bust](src/client/i18n/vi.ts#L255) | [rules](wiki/game/rules.md#going-over-21-quắc) <!-- quac, chay, no --> |
| **Xì dách** xì lác, blackjack, natural, 21 with two cards | `dealtBlackjack`, `hostBlackjack`, `blackjack` | [#payDealtBlackjacks](src/engine/match.ts#L333), [#payBonusHands](src/engine/match.ts#L508) | [rules](wiki/game/rules.md#points) <!-- xi dach, xi lac --> |
| **Ngũ linh** 5 lá, Quintet, five cards | `fiveCards`, `paidHands` | [#payBonusHands](src/engine/match.ts#L508), [#markPaid](src/engine/match.ts#L536) | [rules](wiki/game/rules.md#points) <!-- ngu linh, 5 la --> |
| **Bonus with the help of a skill** farming, farm điểm, nerf trả hàng, nerf giả kim thuật, manipulation, "why did I get no points for my xì dách", ăn chay, once per round | `helped`, `helpedTo`, `helpedBonuses`, `bonusRefused` | [#payBonusHands](src/engine/match.ts#L508), [#emit](src/engine/match.ts#L623), [DEFAULT_RULES](src/engine/rules.ts#L60) | [rules](wiki/game/rules.md#points) <!-- farm diem, nerf tra hang, nerf gia kim thuat, why did i get no points for my xi dach, an chay --> |
| **Host** dealer, nhà cái, làm cái, cầm cái, CÁI badge | `host`, `#hostTurn` | [#hostTurn](src/engine/match.ts#L358), [setUpRound](src/engine/match.ts#L133) | [rules](wiki/game/rules.md#a-round) <!-- nha cai, lam cai, cam cai, cai badge --> |
| **Battle** xét bài, so bài, showdown, duel, fight | `battleStarted`, `battleResolved` | [#battle](src/engine/match.ts#L393), [#fight](src/client/game/stage.ts#L853) | [rules](wiki/game/rules.md#battles) <!-- xet bai, so bai --> |
| **Tie** hòa, hoà, draw (nobody wins), overtime, thêm ván | `tie`, `overtime` | [#battle](src/engine/match.ts#L393), [#endRound](src/engine/match.ts#L415) | [rules](wiki/game/rules.md#winning) <!-- hoa, them van --> |
| **Hit** rút, rút bài, draw a card, bốc | `cardDrawn`, `#hitOrSkill` | [#hitOrSkill](src/engine/match.ts#L379), [#draw](src/engine/match.ts#L639) | [rules](wiki/game/rules.md#a-round) <!-- rut, rut bai, boc --> |
| **Stand** dằn, dằn bài, stop, pass the turn | `stood` | [#playerTurn](src/engine/match.ts#L346) | [rules](wiki/game/rules.md#a-round) <!-- dan, dan bai --> |
| **Round, match** ván, trận, new round, end of the game | `roundStarted`, `roundEnded`, `matchEnded` | [#playRound](src/engine/match.ts#L275), [#endRound](src/engine/match.ts#L415) | [rules](wiki/game/rules.md#a-round) <!-- van, tran --> |
| **Deck** bộ bài, chồng bài, top or bottom of the deck, shuffle, xào bài, random | `deck`, `returnToDeck`, `freshDeck`, `shuffle` | [freshDeck](src/engine/cards.ts#L15), [shuffle](src/engine/rng.ts#L67), [#draw](src/engine/match.ts#L639) | [hidden cards](wiki/engine/hidden-cards.md) <!-- bo bai, chong bai, xao bai --> |
| **Time to answer** hết giờ, timer, clock, 60 seconds, 16 seconds, AFK | `actionMs`, `reactMs`, `pickMs`, `lookMs`, `poolMs`, `dropMs`, `decoyMs`, `fallback`, `timeoutAnswer` | [DEFAULT_RULES](src/engine/rules.ts#L60), [timeoutAnswer](src/engine/asks.ts#L161) | [rules](wiki/game/rules.md#time-to-answer) <!-- het gio --> |
| **Waiting time setting** thời gian chờ, more time to think, too fast to read, ask duration | `askTime`, `ASK_TIMES`, `#timeFor` | [ASK_TIMES](src/protocol/messages.ts#L22), [#timeFor](src/server/room-core.ts#L454), [AskTimeSetting](src/client/ui/dialogs.tsx#L101) | [rules](wiki/game/rules.md#time-to-answer), [screens](wiki/client/controls-and-screens.md#screens) <!-- thoi gian cho --> |
| **Question** prompt, choice, target, "choose a card", legal, cheating with fake answers | `ActionAsk`, `PickAsk`, `LookAsk`, `ChoiceSpec`, `isLegal` | [ChoiceSpec](src/engine/asks.ts#L6), [PickAsk](src/engine/asks.ts#L57), [LookAsk](src/engine/asks.ts#L80), [isLegal](src/engine/asks.ts#L138) | [new skill](wiki/engine/new-skill.md#when-it-needs-something-the-game-cannot-do-yet) |
| **Bot** AI, máy, computer player, bot ngu, bot too smart, who the bot battles first | `botAnswer`, `Mind`, `BOTS` | [Mind](src/engine/bot.ts#L47), [#wantsCard](src/engine/bot.ts#L139), [BOTS](src/server/room-core.ts#L134) | [bots](wiki/game/bots.md) <!-- may --> |
| **Hidden card** cheat, leak, thấy bài người khác, face-down | `redact`, `viewOf`, `knownBy` | [redact](src/engine/view.ts#L20), [viewOf](src/engine/view.ts#L81) | [hidden cards](wiki/engine/hidden-cards.md) <!-- thay bai nguoi khac --> |
| **Saved match** room woke up wrong, replay, restore, version | `ENGINE_VERSION`, `restore` | [restore](src/engine/match.ts#L213), [ENGINE_VERSION](src/engine/match.ts#L41) | [flow](wiki/engine/flow-and-events.md#saving-a-match) |

## Minigames

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Minigame** trò chơi, party game, arcade, "the game in the middle of a round" | `MINIGAME_IDS`, `GameAsk`, `Show`, `Contest`, `Scene` | [MINIGAME_IDS](src/engine/minigames/index.ts#L16), [GameAsk](src/engine/asks.ts#L99), [Show](src/client/game/minigame/show.ts#L86), [Contest](src/client/game/minigame/contest.ts#L8) | [minigames](wiki/game/minigames.md) <!-- tro choi --> |
| **CHẠY NỢ** jumping game, auto-runner, like geometry dash, gai, spikes, nhảy | `chayNo`, `PIECES`, `layTrack` | [PIECES](src/engine/minigames/course.ts#L97), [layTrack](src/engine/minigames/course.ts#L130), [run](src/engine/minigames/runner.ts#L98) | [minigames](wiki/game/minigames.md) <!-- chay no, nhay --> |
| **LÁCH LUẬT** flying game, like flappy bird, cột, columns, pipes, gap, wings, bay | `lachLuat`, `raiseColumns`, `SKY` | [raiseColumns](src/engine/minigames/course.ts#L157), [fly](src/engine/minigames/runner.ts#L113) | [minigames](wiki/game/minigames.md) <!-- lach luat, cot --> |
| **SỐT ĐẤT** land game, territory, chiếm đất, tô màu, lô, paint the floor, like splatoon or paper.io | `sotDat`, `Land`, `owners`, `Arena`, `ARENA_IDS` | [land](src/engine/minigames/land.ts#L11), [Arena](src/engine/minigames/arena.ts#L27), [CORNERS](src/engine/minigames/grid.ts#L48), [ARENA_IDS](src/engine/minigames/index.ts#L13) | [the board](wiki/game/minigames.md#the-board) <!-- sot dat, chiem dat, to mau, lo --> |
| **CƯỚP NGÔI** crown game, king of the hill, keep away, tag, cướp vương miện, giành ngôi, làm vua, gold, vàng | `cuopNgoi`, `Court`, `wearer`, `worn` | [court](src/engine/minigames/court.ts#L48), [MIDDLE](src/engine/minigames/court.ts#L28), [Arena](src/engine/minigames/arena.ts#L27) | [the crown](wiki/game/minigames.md#the-crown) <!-- cuop ngoi, cuop vuong mien, gianh ngoi, lam vua, vang --> |
| **Stealing the crown** đụng, touch, "I touched him and got nothing", stunned, choáng, cannot move, immunity, bất tử, the king is too slow or too fast | `touch`, `DAZE`, `SAFE`, `PACE`, `dazed`, `safe`, `rests` | [touch](src/engine/minigames/court.ts#L43), [DAZE](src/engine/minigames/court.ts#L13), [SAFE](src/engine/minigames/court.ts#L15), [PACE](src/engine/minigames/court.ts#L11) | [the crown](wiki/game/minigames.md#the-crown) <!-- dung, choang, bat tu --> |
| **Too hard, too easy** difficulty, khó quá, dễ quá, too fast, too slow, gravity, how high it jumps, size of the gaps, size of the board | `BODY`, `PIECES`, `raiseColumns`, `COLUMNS`, `ROWS`, `BEATS_PER_SECOND` | [BODY](src/engine/minigames/runner.ts#L26), [PIECES](src/engine/minigames/course.ts#L97), [BEATS_PER_SECOND](src/engine/minigames/grid.ts#L6) | [the course](wiki/game/minigames.md#the-course-of-a-race), [the board](wiki/game/minigames.md#the-board) <!-- kho qua, de qua --> |
| **Checkpoint** flag, lá cờ, respawn, hồi sinh, back to the start after a crash | `flags`, `standAtFlag`, `DOWN` | [standAtFlag](src/engine/minigames/runner.ts#L72), [DOWN](src/engine/minigames/runner.ts#L34) | [the course](wiki/game/minigames.md#the-course-of-a-race) <!-- la co, hoi sinh --> |
| **Unfair crash** hitbox, đụng oan, "I did not even touch it", a press that did nothing | `hits`, `SOFT`, `LEDGE`, `EARLY` | [hits](src/engine/minigames/runner.ts#L142), [EARLY](src/engine/minigames/runner.ts#L38) | [the course](wiki/game/minigames.md#the-course-of-a-race) <!-- dung oan --> |
| **My turn came late** không rẽ, rẽ trễ, turn ignored, slides on, ran into the wall, "I pressed left and it went straight" | `settleTurn`, `LATE`, `TOO_LATE`, `QUEUE`, `UNHEARD` | [settleTurn](src/engine/minigames/arena.ts#L81), [LATE](src/engine/minigames/grid.ts#L11), [Scramble](src/client/game/minigame/scramble.ts#L28) | [who moves what](wiki/game/minigames.md#who-moves-what) <!-- khong re, re tre --> |
| **Cube** khối vuông, hộp, avatar on a cube, faint players, colour and suit of each player | `Cube`, `TEAM`, `FAINT` | [Cube](src/client/game/minigame/cube.ts#L33), [TEAM](src/client/game/stage.ts#L66), [FAINT](src/client/game/minigame/track.ts#L19) | [animation](wiki/client/table-and-animation.md#during-a-minigame) <!-- khoi vuong, hop --> |
| **Score of a minigame** metres, mét, tiles, gold, who gets the points, tied, bằng điểm, "it counted me wrong" | `metresOf`, `finalScores`, `#scores`, `placesOf`, `rewardsOf`, `minigamePoints` | [metresOf](src/engine/minigames/runner.ts#L165), [finalScores](src/engine/minigames/arena.ts#L88), [#scores](src/server/room-core.ts#L297), [rewardsOf](src/engine/minigames/index.ts#L37), [DEFAULT_RULES](src/engine/rules.ts#L60) | [minigames](wiki/game/minigames.md#true-for-all-of-them) <!-- met, bang diem --> |
| **Cheating in a minigame** hack, speed hack, impossible distance, văng giữa trò | `#follow`, `reach`, `#turn`, `settleTurn` | [#follow](src/server/room-core.ts#L316), [reach](src/engine/minigames/runner.ts#L162), [#turn](src/server/room-core.ts#L336) | [who moves what](wiki/game/minigames.md#who-moves-what) <!-- vang giua tro --> |
| **The others jump about** jitter, giật, rubber band, teleporting cubes, somebody stands still, plots change back, the crown jumps back | `Race`, `Scramble`, `heard`, `slip`, `#slips`, `#turned`, `pilotFor` | [Race](src/client/game/minigame/race.ts#L33), [Scramble](src/client/game/minigame/scramble.ts#L28), [#turned](src/client/game/game.ts#L311), [pilotFor](src/engine/minigames/pilot.ts#L22) | [who moves what](wiki/game/minigames.md#who-moves-what) <!-- giat --> |
| **Bots in a minigame** bot chơi quá giỏi, bot always wins, bots crash too much, bots steal everything | `botPilot`, `botMetres`, `landlord`, `rebel`, `Nature`, `NATURE`, `THEFT` | [botPilot](src/engine/minigames/pilot.ts#L68), [landlord](src/engine/minigames/landlord.ts#L18), [rebel](src/engine/minigames/rebel.ts#L27), [Nature](src/engine/minigames/rival.ts#L11) | [bots](wiki/game/bots.md#in-a-minigame) <!-- bot choi qua gioi --> |
| **Countdown and clock** 3 2 1, đếm ngược, HẾT GIỜ, 30 seconds, ranking at the side, bảng xếp hạng | `countdownMs`, `minigameMs`, `Overhead`, `TimeLeft`, `Ranking` | [DEFAULT_RULES](src/engine/rules.ts#L60), [#call](src/client/game/minigame/show.ts#L240), [TimeLeft](src/client/game/minigame/board.ts#L18), [Ranking](src/client/game/minigame/board.ts#L48) | [minigames](wiki/game/minigames.md) <!-- dem nguoc, het gio, bang xep hang --> |
| **Results of a minigame** podium, bục, AI LÀ ANH CẢ, chips under the cubes | `Podium`, `ranks` | [Podium](src/client/game/minigame/podium.ts#L33), [vi.minigame](src/client/i18n/vi.ts#L180) | [animation](wiki/client/table-and-animation.md#during-a-minigame) <!-- buc, ai la anh ca --> |
| **How the course looks** city, moon, clouds, spades, camera, parallax, nền của trò chơi | `Track`, `layers`, `spike` | [Track](src/client/game/minigame/track.ts#L30), [layers](src/client/game/minigame/art.ts#L148) | [animation](wiki/client/table-and-animation.md#during-a-minigame) <!-- nen cua tro choi --> |
| **How the board looks** plots, blueprint, bản đồ, bản vẽ, colour of the land, the arrow at your cube, SANG TÊN | `Floor`, `Field`, `plan`, `owned`, `PLOT`, `robbing`, `#point` | [Floor](src/client/game/minigame/floor.ts#L30), [Field](src/client/game/minigame/field.ts#L27), [plan](src/client/game/minigame/art.ts#L189), [owned](src/client/game/minigame/art.ts#L207) | [animation](wiki/client/table-and-animation.md#during-a-minigame) <!-- ban do, ban ve, sang ten --> |
| **How the crown looks** palace, trống đồng, vương miện, rays, stars around the head, LÊN NGÔI, SOÁN NGÔI, MẤT NGÔI, big letters in the way | `Throne`, `palace`, `crown`, `star`, `crowned`, `usurped`, `dethroned`, `shout` | [Throne](src/client/game/minigame/throne.ts#L24), [palace](src/client/game/minigame/art.ts#L228), [crown](src/client/game/minigame/art.ts#L292), [CrownHunt](src/client/game/minigame/crownHunt.ts#L19) | [animation](wiki/client/table-and-animation.md#during-a-minigame) <!-- trong dong, vuong mien, len ngoi, soan ngoi, mat ngoi --> |
| **Steering** tap, space bar, phím cách, hold to jump, swipe, vuốt, WASD, arrow keys, phím mũi tên, controls do nothing | `useSteering`, `pressing`, `turning`, `SWIPE`, `WAYS` | [useSteering](src/client/ui/keys.ts#L20), [pressing](src/client/ui/keys.ts#L39), [turning](src/client/ui/keys.ts#L69) | [controls](wiki/client/controls-and-screens.md#in-a-minigame) <!-- phim cach, vuot, phim mui ten --> |
| **Always start a minigame** dev switch, thử trò chơi, debug, test it every round | `rig`, `rigged`, `RigSetting`, `testing` | [RigSetting](src/client/ui/lobby.tsx#L74), [#rigged](src/server/room-core.ts#L403) | [trying them out](wiki/game/minigames.md#trying-them-out) <!-- thu tro choi --> |

## Events

Everything that can happen on the table. The link shows what each looks like. To see what one does to the table, who may
see it and how long it takes, grep its name in `applyEvent`, `redact` and `durationOf`.

| Event | What happened | On screen |
|---|---|---|
| `roundStarted` | New host. If skills change, everyone picks one now | [play.roundStarted](src/client/game/stage.ts#L453), [#enthrone](src/client/game/stage.ts#L1046) |
| `skillsDealt` | Everyone is done picking, and the whole table sees who has what | [play.skillsDealt](src/client/game/stage.ts#L461), [#transform](src/client/game/stage.ts#L671) |
| `cardDrawn` | A card left the deck: dealt, hit, taken back by Vùng Ký Ức, or extra for Tố Giác and Quyết Đấu | [play.cardDrawn](src/client/game/stage.ts#L466) |
| `dealtBlackjack` | 21 with the first two cards | [play.dealtBlackjack](src/client/game/stage.ts#L475) |
| `handsDealt` | Everyone has two cards, and dealt Xì dách are paid. Tố Giác's third card comes now | [play.handsDealt](src/client/game/stage.ts#L476) |
| `playStarted` | Dealing is over | [play.playStarted](src/client/game/stage.ts#L477) |
| `turnStarted` | Someone's turn | [play.turnStarted](src/client/game/stage.ts#L479) |
| `turnResumed` | The host goes on after the extra turn of a Quyết Đấu. Not a new turn, so nothing that waits for one | [play.turnResumed](src/client/game/stage.ts#L480) |
| `stood` | Someone stands | [play.stood](src/client/game/stage.ts#L494) |
| `battleStarted` | The host picked someone to fight | [play.battleStarted](src/client/game/stage.ts#L500) |
| `cardsRevealed` | Cards turned up for everyone: battle, Xì dách, Ngũ linh, Giao Kèo, Nợ Máu | [#reveal](src/client/game/stage.ts#L785) |
| `battleResolved` | Totals counted, winner known | [#fight](src/client/game/stage.ts#L853) |
| `pointsGained` | Stars fly to a portrait | [#gain](src/client/game/stage.ts#L918) |
| `bonusRefused` | A Xì dách or Ngũ linh made with a skill earns nothing, because one has been paid already. Only its owner is told | [play.bonusRefused](src/client/game/stage.ts#L517) |
| `roundEnded` | Round over, or overtime | [play.roundEnded](src/client/game/stage.ts#L522) |
| `matchEnded` | We have a winner: confetti | [play.matchEnded](src/client/game/stage.ts#L527) |
| `skillUsed` | A skill was used and paid for | [#cutIn](src/client/game/stage.ts#L951) |
| `skillCancelled` | Tố Giác stopped a skill that was already paid for | [play.skillCancelled](src/client/game/stage.ts#L603) |
| `usesGained` | Giả Kim Thuật got extra uses | [play.usesGained](src/client/game/stage.ts#L630) |
| `cardReturned` | A card went back into the deck, to the bottom or the top | [play.cardReturned](src/client/game/stage.ts#L535) |
| `cardsSwapped` | Đoạt Mệnh swapped two cards | [play.cardsSwapped](src/client/game/stage.ts#L547) |
| `cardMoved` | Chí Mạng sent a card to someone else | [play.cardMoved](src/client/game/stage.ts#L543) |
| `cardBoosted` | Giao Kèo made a card worth more | [play.cardBoosted](src/client/game/stage.ts#L554) |
| `pointsLent` | Nợ Máu moved points from one card to another | [#lend](src/client/game/stage.ts#L708) |
| `cardsPooled` | Lừa Đảo: everyone's card lies in the middle | [play.cardsPooled](src/client/game/stage.ts#L571) |
| `poolTaken` | Its owner took one, for all to see | [play.poolTaken](src/client/game/stage.ts#L578) |
| `poolDealt` | The rest was shuffled and dealt back, as cards with new numbers | [#shuffle](src/client/game/stage.ts#L739) |
| `cardsHidden` | Shown cards turned face-down again | [play.cardsHidden](src/client/game/stage.ts#L550) |
| `snapshotTaken` | Vùng Ký Ức saved a hand | [play.snapshotTaken](src/client/game/stage.ts#L636) |
| `cardPeeked` | Đoạt Mệnh's owner saw a card someone drew. Without a face, they only pretend to have that skill | [play.cardPeeked](src/client/game/stage.ts#L643) |
| `deckPeeked` | Chí Mạng's owner sees the top three cards | [#holdUp](src/client/game/stage.ts#L1094) |
| `unmasked` | Quyết Đấu shows itself, because it is used or the round is over | [#unmask](src/client/game/stage.ts#L1061) |
| `rematch` | Quyết Đấu has two new cards, a turn and a battle ahead, and half a hand | [play.rematch](src/client/game/stage.ts#L622) |
| `minigameStarted` | Vũ Hội: which game it is, and the number behind everything chance decides in it | [play.minigameStarted](src/client/game/stage.ts#L656), [announce](src/client/game/minigame/show.ts#L146) |
| `minigameEnded` | Time is up: how well everyone did and what they get for it | [play.minigameEnded](src/client/game/stage.ts#L659), [Podium](src/client/game/minigame/podium.ts#L33) |
| `thinking` | A bot pretends to think | [play.thinking](src/client/game/stage.ts#L662) |

## On screen

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Bounce** nảy, tưng tưng, wobble, juice, squash, springy, "feels stiff" | `juice`, `Spring` | [juice](src/client/game/slab.ts#L216), [Spring](src/client/game/spring.ts#L2) | [animation](wiki/client/table-and-animation.md) <!-- nay, tung tung --> |
| **3D card** tilt, warp, bend, perspective, nghiêng, bóng, shadow, balatro feel | `Slab`, `tiltX`, `lean` | [Slab](src/client/game/slab.ts#L154), [lean](src/client/game/cardView.ts#L109) | [animation](wiki/client/table-and-animation.md) <!-- nghieng, bong --> |
| **Flip** turn over, lật bài, face-up, úp bài | `flip`, `glance` | [turn](src/client/game/cardView.ts#L70), [glance](src/client/game/cardView.ts#L78), [#reveal](src/client/game/stage.ts#L785) | [animation](wiki/client/table-and-animation.md) <!-- lat bai, up bai --> |
| **Card flying** bay, dealing, chia bài, move, swap | `#travel`, `#arrange`, `deckSpot` | [#arrange](src/client/game/stage.ts#L229), [#deal](src/client/game/stage.ts#L368), [#travel](src/client/game/stage.ts#L773) | [animation](wiki/client/table-and-animation.md) <!-- chia bai --> |
| **Burning card** cháy lá bài, dissolve, vanish | `dissolve` | [#leave](src/client/game/stage.ts#L386), [dissolve](src/client/game/slab.ts#L170) | [animation](wiki/client/table-and-animation.md) <!-- chay la bai --> |
| **Note on a face-down card** the little number, "how do I know that card" | `#memo` | [#tag](src/client/game/cardView.ts#L133) | [hidden cards](wiki/engine/hidden-cards.md) |
| **Too slow, too fast** animation speed, chậm, delay, diễn nhanh, skip animation | `durationOf`, `pace` | [durationOf](src/protocol/pacing.ts#L10), [#speed](src/client/game/game.ts#L224) | [time](wiki/protocol/messages-and-time.md#time) <!-- cham, dien nhanh --> |
| **Shouts** announcer, big words in the middle, câu cà khịa, jokes | `vi.shouts`, `banner` | [vi.shouts](src/client/i18n/vi.ts#L240), [say](src/client/game/fx.ts#L123), [play](src/client/game/stage.ts#L434) | [text](wiki/client/art-and-text.md#words) <!-- cau ca khia --> |
| **Skill stripe** cut-in, banner with the hero, "the anime thing" | `#cutIn`, `shout` | [#cutIn](src/client/game/stage.ts#L951) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) |
| **Battle scene** VS, counting up, numbers climbing | `#battleSigns`, `battleSpots` | [#battleSigns](src/client/game/stage.ts#L842), [#fight](src/client/game/stage.ts#L853) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) |
| **Stars, sparks, confetti, beam** hiệu ứng, particles, pháo giấy | `burst`, `confetti`, `beam` | [burst](src/client/game/fx.ts#L62), [confetti](src/client/game/fx.ts#L81), [beam](src/client/game/fx.ts#L95) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- hieu ung, phao giay --> |
| **Screen shake** rung màn hình, too shaky | `rumble`, `shakeOn` | [rumble](src/client/game/fx.ts#L49) | [screens](wiki/client/controls-and-screens.md#screens) <!-- rung man hinh --> |
| **Background** nền, swirl, colour of each phase | `MOODS`, `mood` | [MOODS](src/client/game/background.ts#L68) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- nen --> |
| **Player card** hero, khung chân dung, name ribbon, point beads, crest, stamp (DẰN, QUẮC, ĐÃ XÉT, RỚT MẠNG) | `SeatView`, `#beads`, `#stamp`, `#ribbon` | [#beads](src/client/game/seatView.ts#L184), [#stamp](src/client/game/seatView.ts#L196), [#seat](src/client/game/stage.ts#L303) | [animation](wiki/client/table-and-animation.md#where-to-change-a-look) <!-- khung chan dung, dan, quac, da xet, rot mang --> |
| **Gold frame** khung vàng, gilded avatar, crown and rubies around the host | `#gild`, `#twinkle` | [#gild](src/client/game/seatView.ts#L170) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- khung vang --> |
| **Point chip** chip điểm, số điểm, glowing score, glow, embers, "my points" | `ScoreChip`, `heat`, `sunburst` | [ScoreChip](src/client/game/scoreChip.ts#L69), [chip](src/client/game/scoreChip.ts#L55) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- chip diem, so diem --> |
| **Turn tag** đang có lượt, whose turn, floating arrow over a player | `TurnTag`, `turnSpot`, `turnTag` | [TurnTag](src/client/game/turnTag.ts#L19), [turnSpot](src/client/game/layout.ts#L53) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- dang co luot --> |
| **Host's entrance** ra mắt nhà cái, nhà cái reveal, avatar zooms in the middle, crowned | `#enthrone`, `throneSpot`, `newHost` | [#enthrone](src/client/game/stage.ts#L1046), [throneSpot](src/client/game/layout.ts#L61) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- ra mat nha cai, nha cai reveal --> |
| **The big reveal** unmasking, lộ mặt, "khoan, có gì đó sai sai", portrait in the middle after a battle | `#unmask`, `suspicious`, `wasFake` | [#unmask](src/client/game/stage.ts#L1061), [#present](src/client/game/stage.ts#L1020) | [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- lo mat, co gi do sai sai --> |
| **Totals** tổng nút, "17+?", "27 → 13", number above the cards, my total | `#total`, `Total`, `vi.table.half` | [#total](src/client/game/stage.ts#L353), [Total](src/client/ui/hud.tsx#L165) | [animation](wiki/client/table-and-animation.md#numbers-and-words-come-after-the-picture) <!-- tong nut --> |
| **Next three cards** foresight, deck preview, ngó bài, held up in the middle, top right numbers | `foresight`, `peek`, `#holdUp` | [#holdUp](src/client/game/stage.ts#L1094), [#recall](src/client/game/game.ts#L255) | [skills](wiki/game/skills.md#chí-mạng) <!-- ngo bai --> |
| **Layout** position, chỗ ngồi, overlap, too small, notch, zoom | `placeOf`, `seatSpot`, `mySpots`, `pickScale` | [seatSpot](src/client/game/layout.ts#L34), [mySpots](src/client/game/layout.ts#L74), [pickScale](src/client/game/layout.ts#L28) | [animation](wiki/client/table-and-animation.md) <!-- cho ngoi --> |
| **Menu cards** cards floating behind the menu | `ornaments` | [ornaments](src/client/game/stage.ts#L1130) | [screens](wiki/client/controls-and-screens.md#screens) |
| **Card faces** J Q K, nón lá, áo dài, mặt lá bài, card back, suits | `drawCardSheet`, `court`, `RANK_TEXT` | [drawCardSheet](src/client/game/art/cards.ts#L25), [court](src/client/game/art/cards.ts#L121), [back](src/client/game/art/cards.ts#L207) | [art](wiki/client/art-and-text.md#pictures) <!-- non la, ao dai, mat la bai --> |
| **Portrait** avatar, pfp, bot face, ảnh đại diện, chân dung, hero picture, my own image | `PORTRAIT_IDS`, `portraitId` | [PORTRAIT_IDS](src/protocol/portraits.ts#L7), [portrait](src/client/game/art/portraits.ts#L19) | [art](wiki/client/art-and-text.md#pictures) <!-- anh dai dien, chan dung --> |
| **Girl of a skill** anime girl, skill icon, skill portrait, nhân vật nữ, waifu, face on the button, her face is cut off | `heroUrl`, `FACES`, `faceUrl`, `#face` | [FACES](src/client/game/art/heroes.ts#L14), [Face](src/client/ui/parts.tsx#L52), [#face](src/client/game/stage.ts#L299) | [art](wiki/client/art-and-text.md#the-girls) <!-- nhan vat nu --> |
| **Icons and colours** màu, palette | `ART`, `SKILL_COLOUR` | [ART](src/client/game/art/icons.ts#L26), [SKILL_COLOUR](src/client/game/art/icons.ts#L12), [C](src/client/game/art/palette.ts#L2) | [art](wiki/client/art-and-text.md#pictures) <!-- mau --> |
| **Font** chữ, dấu tiếng Việt, broken letters, emoji looks odd | `LastDeal Pixel` | [PixelText](src/client/game/text.ts#L80), [build-font.py](tools/build-font.py) | [art](wiki/client/art-and-text.md#pictures) <!-- chu, dau tieng viet --> |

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
| [SOUNDS.whoosh](src/client/audio/sfx.ts#L94) | A card flies to another hand or back to the deck. A battle starts. The curtain of a minigame | bay, vút <!-- vut --> |
| [SOUNDS.tick](src/client/audio/sfx.ts#L95) | Skills are handed out, uses are gained. Every second you wear the crown in CƯỚP NGÔI, higher and higher | tick |
| [SOUNDS.warn](src/client/audio/sfx.ts#L96) | Your last five seconds, in a minigame as well | countdown, hết giờ <!-- het gio --> |
| [SOUNDS.thud](src/client/audio/sfx.ts#L97) | Someone stands. A minigame is over | dằn bài, slam <!-- dan bai --> |
| [SOUNDS.turn](src/client/audio/sfx.ts#L98) | Someone else's turn, end of a round | |
| [SOUNDS.yourTurn](src/client/audio/sfx.ts#L99) | Your turn | tới lượt <!-- toi luot --> |
| [SOUNDS.count](src/client/audio/sfx.ts#L101) | Totals climbing in a battle, card by card. 3, 2, 1 before a minigame | |
| [SOUNDS.hit](src/client/audio/sfx.ts#L103) | Someone wins a battle. **Not** drawing a card, that is `card` | punch, impact |
| [SOUNDS.lose](src/client/audio/sfx.ts#L105) | You lose a battle | thua, sad trombone |
| [SOUNDS.tie](src/client/audio/sfx.ts#L104) | A battle ends in a tie | hòa <!-- hoa --> |
| [SOUNDS.coin](src/client/audio/sfx.ts#L102) | Points land on a portrait. Chips pile up in a minigame's results | ăn điểm, ting ting, bling <!-- an diem --> |
| [SOUNDS.jackpot](src/client/audio/sfx.ts#L108) | Xì dách or Ngũ linh. The winner of a minigame | nổ hũ, bling bling <!-- no hu --> |
| [SOUNDS.boost](src/client/audio/sfx.ts#L106) | Giao Kèo's boost lands on a card. A card is taken out of Lừa Đảo's pool. The name of a minigame | power up |
| [SOUNDS.camera](src/client/audio/sfx.ts#L107) | Vùng Ký Ức saves a hand | chụp hình, shutter <!-- chup hinh --> |
| [SOUNDS.crown](src/client/audio/sfx.ts#L114) | The new host is crowned in the middle of the table | fanfare, trumpets, kèn, đội vương miện <!-- ken, doi vuong mien --> |
| [SOUNDS.unmask](src/client/audio/sfx.ts#L200) | Quyết Đấu shows itself | dun dun dun, reveal, lộ mặt <!-- lo mat --> |
| [SOUNDS.win](src/client/audio/sfx.ts#L120) | You win the match | victory |
| [SOUNDS.over](src/client/audio/sfx.ts#L125) | Someone else wins the match | game over |
| [SOUNDS.join](src/client/audio/sfx.ts#L126) | Someone enters the room, or sends a phrase | ding |
| [SOUNDS.go](src/client/audio/sfx.ts#L198) | A minigame starts | CHẠY!, BAY!, XUỐNG TIỀN!, CƯỚP!, off you go <!-- chay, xuong tien, cuop --> |
| [SOUNDS.jump](src/client/audio/sfx.ts#L175) | You jump in CHẠY NỢ | boing, tiếng nhảy <!-- tieng nhay --> |
| [SOUNDS.flap](src/client/audio/sfx.ts#L176) | You beat your wings in LÁCH LUẬT | vỗ cánh <!-- vo canh --> |
| [SOUNDS.crash](src/client/audio/sfx.ts#L177) | You crash in a minigame | vấp, đụng, tạch <!-- vap, dung, tach --> |
| [SOUNDS.flag](src/client/audio/sfx.ts#L178) | You pass a flag | checkpoint, qua cờ <!-- qua co --> |
| [SOUNDS.plot](src/client/audio/sfx.ts#L180) | You get a free plot in SỐT ĐẤT. It climbs as long as you keep going | ăn đất, tick <!-- an dat --> |
| [SOUNDS.rob](src/client/audio/sfx.ts#L182) | You take a plot from somebody in SỐT ĐẤT | cướp đất, giật đất <!-- cuop dat, giat dat --> |
| [SOUNDS.usurp](src/client/audio/sfx.ts#L184) | You get the crown in CƯỚP NGÔI. **Not** the crowning of the host, that is `crown` | lên ngôi, soán ngôi, tada <!-- len ngoi, soan ngoi --> |
| [SOUNDS.dethroned](src/client/audio/sfx.ts#L190) | Somebody takes the crown from you in CƯỚP NGÔI | mất ngôi, choáng, dizzy, chirping <!-- mat ngoi, choang --> |
| [SOUNDS.snatch](src/client/audio/sfx.ts#L196) | Somebody takes the crown from somebody else in CƯỚP NGÔI | giật vương miện <!-- giat vuong mien --> |
| [SOUNDS.traHang](src/client/audio/sfx.ts#L127), [SOUNDS.hackNao](src/client/audio/sfx.ts#L128), [SOUNDS.latKeo](src/client/audio/sfx.ts#L131), [SOUNDS.quayXe](src/client/audio/sfx.ts#L132), [SOUNDS.beLai](src/client/audio/sfx.ts#L136), [SOUNDS.gatGio](src/client/audio/sfx.ts#L138), [SOUNDS.choVay](src/client/audio/sfx.ts#L145), [SOUNDS.daoLua](src/client/audio/sfx.ts#L152), [SOUNDS.batBai](src/client/audio/sfx.ts#L158), [SOUNDS.liDon](src/client/audio/sfx.ts#L164), [SOUNDS.anhEm](src/client/audio/sfx.ts#L170) | That skill is used | tiếng skill <!-- tieng skill --> |
| None | Someone goes over 21 | quắc, vine boom <!-- quac --> |

## Screens and words

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Any text in the game** typo, dịch, sửa chữ, wording | `vi` | [vi](src/client/i18n/vi.ts#L33), [RULES](src/client/i18n/rules.ts#L6) | [text](wiki/client/art-and-text.md#words) <!-- dich, sua chu --> |
| **Buttons in a match** RÚT, DẰN, XÉT BÀI, BỎ QUA, nút bấm, greyed out | `Controls`, `vi.buttons`, `vi.blocked` | [#turn](src/client/game/controls.ts#L194), [#picking](src/client/game/controls.ts#L209), [Console](src/client/ui/hud.tsx#L82) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- rut, dan, xet bai, bo qua, nut bam --> |
| **Hint** the line above the buttons, "tới lượt bạn…" | `#hint`, `vi.hints` | [#hint](src/client/game/controls.ts#L233), [vi.hints](src/client/i18n/vi.ts#L219) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- toi luot ban --> |
| **Tapping** chọn lá, chọn người, misclick, double tap, confirm | `tapCard`, `tapSeat` | [tapCard](src/client/game/controls.ts#L95), [tapSeat](src/client/game/controls.ts#L103) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- chon la, chon nguoi --> |
| **Shortcuts** keyboard, phím tắt | `key`, `useKeys` | [#turn](src/client/game/controls.ts#L194), [press](src/client/game/game.ts#L140), [useKeys](src/client/ui/keys.ts#L8) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- phim tat --> |
| **Stop asking me** mute reactions, đừng hỏi, auto pass | `autoPass`, `canMute` | [setAutoPass](src/client/game/game.ts#L147), [#nextInstant](src/server/room-core.ts#L466) | [controls](wiki/client/controls-and-screens.md#choosing) <!-- dung hoi --> |
| **Timer bar** đồng hồ, fuse, thanh thời gian, bar under the other players | `Fuse`, `timer` | [Fuse](src/client/ui/hud.tsx#L179), [timer](src/client/game/seatView.ts#L105) | [time](wiki/protocol/messages-and-time.md#time), [animation](wiki/client/table-and-animation.md#reading-the-table) <!-- dong ho, thanh thoi gian --> |
| **Log** nhật ký, history, what just happened | `describe`, `vi.log` | [describe](src/client/game/log.ts#L6), [vi.log](src/client/i18n/vi.ts#L279) | [animation](wiki/client/table-and-animation.md#numbers-and-words-come-after-the-picture) <!-- nhat ky --> |
| **Phrases** emote, chat, bong bóng, "Cay thế!" | `EMOTES`, `vi.emotes` | [EMOTES](src/protocol/messages.ts#L25), [Emotes](src/client/ui/hud.tsx#L209), [vi.emotes](src/client/i18n/vi.ts#L308) | [screens](wiki/client/controls-and-screens.md#screens) <!-- bong bong, cay the --> |
| **Skill description** what does this skill do, tap a hero | `SkillInfo`, `inspected` | [SkillInfo](src/client/ui/dialogs.tsx#L57), [vi.skills](src/client/i18n/vi.ts#L37) | [screens](wiki/client/controls-and-screens.md#screens) |
| **Menu** màn hình chính, title, tạo phòng, vào phòng | `Menu`, `JoinDialog` | [Menu](src/client/ui/menu.tsx#L15) | [screens](wiki/client/controls-and-screens.md#screens) <!-- man hinh chinh, tao phong, vao phong --> |
| **Lobby** phòng chờ, ghế, start button, copy link, gửi link | `Lobby`, `roomLink` | [Lobby](src/client/ui/lobby.tsx#L16), [roomLink](src/client/ui/lobby.tsx#L11) | [rooms](wiki/server/rooms.md) <!-- phong cho, ghe, gui link --> |
| **Results** kết quả, end screen, bảng điểm | `Results`, `tally` | [Results](src/client/ui/lobby.tsx#L86), [count](src/engine/match.ts#L871) | [accounts](wiki/server/accounts-and-results.md#statistics) <!-- ket qua, bang diem --> |
| **Tutorial** hướng dẫn chơi, học chơi, coach, practice, first time playing | `Lesson`, `LessonScreen`, `LESSON`, `SCENES` | [SCENES](src/client/game/lesson.ts#L39), [Lesson](src/client/game/lesson.ts#L112), [LessonScreen](src/client/ui/lesson.tsx#L15), [LESSON](src/client/i18n/lesson.ts#L2) | [tutorial](wiki/client/tutorial.md) <!-- huong dan choi, hoc choi --> |
| **Rules screen** luật chơi, how to play | `RULES`, `RulesDialog` | [RULES](src/client/i18n/rules.ts#L6), [RulesDialog](src/client/ui/dialogs.tsx#L71) | [rules](wiki/game/rules.md) <!-- luat choi --> |
| **Settings** cài đặt, volume, âm lượng, CRT, sọc màn hình | `Settings`, `changeSettings`, `crt` | [defaults](src/client/settings.ts#L18), [SettingsDialog](src/client/ui/dialogs.tsx#L143) | [screens](wiki/client/controls-and-screens.md#screens) <!-- cai dat, am luong, soc man hinh --> |
| **No sound** mất tiếng, câm, silent phone, first tap | `onTap`, `wakeAudio` | [onTap](src/client/tap.ts#L7), [wakeAudio](src/client/audio/sfx.ts#L10) | [sound](wiki/client/sound.md) <!-- mat tieng, cam --> |
| **Music** nhạc nền, soundtrack, ost, bgm | `startMusic`, `hasMusic` | [startMusic](src/client/audio/music.ts#L13) | [sound](wiki/client/sound.md#music) <!-- nhac nen --> |
| **Phone** điện thoại, landscape, xoay ngang, screen goes dark, tắt màn hình, khoá máy, page reloads by itself | `rotate`, `keepAwake`, `fit`, `vite:ws:disconnect` | [App](src/client/app.tsx#L50), [keepAwake](src/client/awake.ts#L5), [playNothing](src/client/awake.ts#L24), [fit](src/client/main.tsx#L29) | [phones](wiki/client/controls-and-screens.md#phones) <!-- dien thoai, tat man hinh, khoa may --> |
| **Look of the menus** css, panel, button style, màu nút | `.btn`, `.panel` | [ui.css](src/client/ui/ui.css), [Btn](src/client/ui/parts.tsx#L12) | [art](wiki/client/art-and-text.md) <!-- mau nut --> |

## Rooms, accounts, hosting

| Term, and what people call it | Grep | Where | Doc |
|---|---|---|---|
| **Disconnect** rớt mạng, văng, lag out, bot plays for me, chơi hộ, chơi giùm | `AWAY_GRACE`, `awaySince`, `drop` | [AWAY_GRACE](src/server/room-core.ts#L46), [#nextInstant](src/server/room-core.ts#L466) | [rooms](wiki/server/rooms.md#what-happens-when) <!-- rot mang, vang, choi ho, choi gium --> |
| **Reconnect** đang nối lại, stuck, frozen, F5, reload | `RoomSocket`, `sync`, `RETRY` | [RoomSocket](src/client/net/socket.ts#L11), [join](src/server/room-core.ts#L178), [#submit](src/client/game/game.ts#L319) | [bad connection](wiki/protocol/messages-and-time.md#a-bad-connection) <!-- dang noi lai --> |
| **Lag** clock is wrong, not enough time, out of sync, behind | `busyUntil`, `NETWORK_GRACE`, `deadlines` | [#advance](src/server/room-core.ts#L412), [#speed](src/client/game/game.ts#L224), [NETWORK_GRACE](src/protocol/pacing.ts#L87) | [time](wiki/protocol/messages-and-time.md#time) |
| **Frozen table** bị đứng, đơ, đứng hình, came back from another tab | `#wake`, `AWAY`, `reportError` | [#wake](src/client/game/stage.ts#L224) | [animation](wiki/client/table-and-animation.md) <!-- bi dung, do, dung hinh --> |
| **Room leader** chủ phòng, who can start, owner of the room | `#leader`, `leads` | [#leader](src/server/room-core.ts#L585), [#start](src/server/room-core.ts#L373) | [rooms](wiki/server/rooms.md) <!-- chu phong --> |
| **Seat** ghế, spectator, đang xem, 5th player, room is full | `#fillSeats`, `MAX_PEOPLE`, `watching` | [#fillSeats](src/server/room-core.ts#L553), [MAX_PEOPLE](src/server/room-core.ts#L53) | [rooms](wiki/server/rooms.md) <!-- ghe, dang xem --> |
| **Room code** mã phòng, link, invite, address bar | `CODE_ALPHABET`, `placeInUrl` | [CODE_ALPHABET](src/protocol/messages.ts#L17), [createRoom](src/server/index.ts#L66), [placeInUrl](src/client/app.tsx#L25) | [rooms](wiki/server/rooms.md) <!-- ma phong --> |
| **Room closed** phòng đóng, hết hạn, disappears | `EMPTY_ROOM_TTL`, `ABANDONED_TTL`, `CLOSE` | [tick](src/server/room-core.ts#L282), [alarm](src/server/room.ts#L92), [CLOSE](src/protocol/messages.ts#L163) | [rooms](wiki/server/rooms.md#what-happens-when) <!-- phong dong, het han --> |
| **Messages** websocket, packet, protocol, spam | `ServerMessage`, `parseClientMessage`, `MAX_PER_SECOND` | [ServerMessage](src/protocol/messages.ts#L149), [parseClientMessage](src/protocol/messages.ts#L79), [#tooFast](src/server/room.ts#L159) | [messages](wiki/protocol/messages-and-time.md#messages) |
| **Login** đăng nhập, Google, guest, khách, tài khoản, cookie | `whoIs`, `googleStart`, `saveProfile` | [whoIs](src/server/auth.ts#L23), [googleStart](src/server/auth.ts#L66), [ProfileDialog](src/client/ui/dialogs.tsx#L19) | [accounts](wiki/server/accounts-and-results.md#who-you-are) <!-- dang nhap, khach, tai khoan --> |
| **Name** nickname, đổi tên, tên bị từ chối | `cleanName`, `NAME_MAX` | [cleanName](src/server/auth.ts#L15), [NAME_MAX](src/protocol/messages.ts#L13) | [accounts](wiki/server/accounts-and-results.md#who-you-are) <!-- doi ten, ten bi tu choi --> |
| **Statistics** thành tích, bảng vàng, leaderboard, ranking, lịch sử trận | `saveMatch`, `leaderboard`, `player_stats` | [saveMatch](src/server/stats.ts#L6), [leaderboard](src/server/stats.ts#L63), [BoardDialog](src/client/ui/dialogs.tsx#L169), [player_stats](migrations/0001_init.sql#L38) | [accounts](wiki/server/accounts-and-results.md#statistics) <!-- thanh tich, bang vang, lich su tran --> |
| **Lost result** mất điểm, match not saved | `Outbox`, `report:` | [Outbox](src/server/outbox.ts#L25), [#finish](src/server/room-core.ts#L480) | [accounts](wiki/server/accounts-and-results.md#when-saving-fails) <!-- mat diem --> |
| **Hosting** deploy, publish, lên mạng, free plan, limit, Cloudflare | `ROOMS`, `d1_databases` | [wrangler.jsonc](wrangler.jsonc) | [hosting](wiki/server/hosting.md), [README](README.md#put-it-online-for-free) <!-- len mang --> |
| **Same wifi** LAN, network address, play from my phone, phone loads slowly, wrong address in the link | `networkAddress`, `network-address`, `lightForPhones` | [networkAddress](vite.config.ts#L11), [lightForPhones](vite.config.ts#L23), [roomLink](src/client/ui/lobby.tsx#L11) | [README](README.md#play-it-on-your-computer), [phones](wiki/client/controls-and-screens.md#phones) |
| **Tests** simulate, bots playing thousands of matches, rig a hand | `rig`, `invariants` | [rig](test/helpers.ts#L41), [invariants.ts](test/invariants.ts) | [README](README.md#tests) |

## Keeping it true

`npm run registry` fills in what it can, and says what no longer matches: a name that moved, a word that finds nothing, a link to a missing page or heading, or a skill, event or sound without a row. It runs by itself:

- after every edit in Claude Code ([settings.json](.claude/settings.json)),
- before every commit ([pre-commit](tools/hooks/pre-commit), switched on by `npm run setup`),
- as part of `npm test`.

To add a row, write the link without a line number, as in `[quayXe](src/engine/skills/quay-xe.ts)`. The label must be the
name in that file. If the file has it twice, say which one: `[#ctx.rewind](src/engine/match.ts)`.
