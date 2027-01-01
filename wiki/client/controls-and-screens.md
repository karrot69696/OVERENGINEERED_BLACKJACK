# Controls and screens

## Choosing

- Choosing a card or a player takes two steps: tap it, then confirm with the button or by tapping it again. A slip of the
  thumb never costs a card. If there is only one possible choice, it is already chosen.
- Where the number of players is open, as in Lừa Đảo, tapping someone again lets go of them, and only the button confirms.
- Picking a skill before the round works the same way: tap a girl, then CHỌN or her again. A skill with a long text gets more room
  for it and shows less of its girl. If that is still not enough, the text scrolls, and its lower edge glows until the end is reached.
- Where either a player or a card will do (Biến Hình), tapping one lets go of the other, and the button says what it is going to
  be: TẶNG LÁ A or BIẾN LÁ NÀY.
- Hitting, standing, passing, saving and going back take one tap. So does answering a duel, an accusation, what
  [Quỷ Nhập](../game/skills.md#quỷ-nhập) makes somebody do first, and whether Giấu Bài puts somebody else's card on top or at
  the bottom.
- Quỷ Nhập has one button for each number of talismans, YỂM 1 LÁ and YỂM 2 LÁ. Tapping the player again is for one.
- **Swapping cards** (Tiên Tri, Chiếm Hữu): tap two places, in any order, and what lies there changes places at once. Your total
  follows. Swap as often as you like. A card counts as lying where it is by then, so tapping the same two places again takes the
  swap back. Every hand keeps its number of cards.
  - **With the deck** there are two rows beside her, ĐỈNH CHỒNG BÀI for the top of the deck and below it ĐÁY CHỒNG BÀI for the
    bottom. Both are read in the order in which the cards will be drawn. The three cards lie in the upper row at first and the
    lower one is empty. Cards can go to an empty place, or change places within the rows. The small numbers next to the deck
    follow. The last card that you took is tied with the red thread of [Duyên](../game/skills.md#duyên).
  - **With a crush** their hand is held up in the middle, with its total. Tap a card of theirs and one of yours.
  - **VỀ BAN ĐẦU** takes everything back.
  - The other button says GIỮ NGUYÊN BÀI, and once something has moved XONG, or with a crush how many cards it is, as in ĐỔI 2
    LÁ. Nothing is final before that.
  - When the time runs out, what has been swapped by then counts.
- Putting tags on hands (Áp Chế): one button for each tag and hand. Pressing it again takes the tag off, and XONG is for being sure.
- Picking the game for Vũ Hội works like picking a skill: tap a picture, then the button or the picture again.
- On your turn as the host, tapping a player starts choosing them for a battle.
- Tapping a portrait at any other time explains that player's skill. For an [AI](../server/ai-players.md) it also says which one it is and
  what its traits are, and the room leader can send it away there.
- A button that cannot be used stays where it is and says why.
- **In disguise** (Quyết Đấu) the panel next to your portrait reads "đang giả dạng: …", and tapping it explains both skills. A
  false question looks like the real one, but says that it is only for show, its button is dead, and it does not tick in the
  last seconds.
- "Đừng hỏi tới lượt sau" stops reactions until the next turn starts, whoever's turn that is.

Which buttons there are is decided in [Controls](../../src/client/game/controls.ts), which reads the question from the
server. The buttons themselves are drawn by [Hud](../../src/client/ui/hud.tsx).

| Key | |
|---|---|
| 1, 2 | Choose a skill before the round. The same key again takes it |
| S | Use your skill |
| R | Hit. After Vùng Ký Ức's button: go back |
| D | Stand, or battle as the host |
| L | Save your hand (Vùng Ký Ức) |
| 1, 2, 3 | Suy Luận: the three things to accuse somebody of. Vũ Hội: the four games |
| 1 to 4 | Áp Chế: +3 for you, +3 for them, −3 for you, −3 for them |
| 1, 2 | Giấu Bài, somebody else's card: on top, to the bottom |
| 2 | Quỷ Nhập: two talismans. Enter is for one |
| Enter | Confirm, or go on |
| Esc | Cancel, or let a reaction go |

While you write in the chat, keys are only letters.

### In a minigame

- **In a race** there is one thing to do: press. The whole screen is the button, for a finger or a mouse, and so are the space
  bar and ↑. In TRỐN NỢ, keep it down and the cube jumps again whenever it lands.
- **On the board** you say which way: drag anywhere on the screen, or use the arrows or WASD. A short move of the finger is
  enough, and it need not leave the glass between two turns. An arrow at your cube shows at once where it is going to go, also
  while it cannot move.
- The screen says how it works until you have done it once.
- The table's buttons are gone and its keys do nothing until the results are over, because S, R and D would play a card.

## Screens

| Screen | Where |
|---|---|
| Menu, with cards drifting behind it | [Menu](../../src/client/ui/menu.tsx) |
| [Tutorial](tutorial.md) | [LessonScreen](../../src/client/ui/lesson.tsx) |
| Name and portrait, rules, settings, leaderboard | [dialogs.tsx](../../src/client/ui/dialogs.tsx) |
| [Privacy and terms](../server/accounts-and-results.md#privacy-and-terms), linked at the top right of the menu | [LegalDialog](../../src/client/ui/dialogs.tsx) |
| Room before the match | [Lobby](../../src/client/ui/lobby.tsx) |
| [Minigames](../game/minigames.md), drawn like the table and without any buttons | [Show](../../src/client/game/minigame/show.ts) |
| Picking a skill | [Draft](../../src/client/ui/draft.tsx) |
| Picking a game for Vũ Hội, from a picture of each | [Party](../../src/client/ui/party.tsx) |
| The table, with buttons, log, chat and timer | [Hud](../../src/client/ui/hud.tsx) |
| Result after the match | [Results](../../src/client/ui/lobby.tsx) |
| [Feedback](../server/accounts-and-results.md#feedback), below the results | [FeedbackBox](../../src/client/ui/feedback.tsx) |
| Chat, in the lobby, at the table and on the results | [ChatPanel](../../src/client/ui/chat.tsx) |
| Inviting an [AI](../server/ai-players.md) | [InviteDialog](../../src/client/ui/agents.tsx) |

- A room's link is `/r/CODE`. Opening it asks for a name first if this browser has none.
- Settings stay in this browser: music, sound effects, [whose chat lines are read out loud](sound.md#reading-the-chat-out-loud), fast animations, screen shake and old-screen lines. The music slider
  appears once there is music. Screen shake starts switched off for people who asked their device for less motion.
- **Waiting time** (Thời gian chờ) is different, because it [belongs to the room](../server/rooms.md). In the menu it is what
  your next room starts with. In a room it is in the lobby and in the settings during a match, where only the room leader
  can change it and the others can read it. What a leader picks there is also remembered for their next room.
- **Points to win** (Điểm để thắng), a slider from 10 to 30, is in the same places and works the same way. During a match it
  cannot be moved.

## Chat

- Whoever has a seat gets a bubble over it, for as long as it takes to read. What spectators say, and everything in the lobby, shows
  beside the chat button for that time.
- The button counts what you have not read. The panel has the last lines, the ready-made phrases and the voice switch.
- Tapping a name stops that person's or AI's lines, on your screen only and until you leave the room. Tapping again brings them back.
- While you pick a skill or a game no bubble shows, because it would lie over what you are reading.
- An AI has a blue sign with "AI" at its name, everywhere.

## Phones

- A phone held upright gets a message asking to turn it.
- In a room the screen stays on. A phone that locks itself while others play loses its line, and
  [a bot takes over](../server/rooms.md#what-happens-when).

A phone on the same wifi as `npm run dev` visits without https, and browsers then refuse things that a published page may
do. The game finds another way:

| Refused without https | What happens instead |
|---|---|
| Keeping the screen on | It plays an empty video, because phones stay on during one. On an iPhone the video needs sound, so it gets silence |
| Copying to the clipboard | It copies from a hidden text field. If that is refused too, it shows the link |
| The phone's own menu for sending a link | The button copies the link |

Two more things are different there, because `npm run dev` is made for the computer it runs on:

- Vite loads a page again when its line drops. On a phone that waits until the player is back in the menu, or every locked
  screen would cost them part of the match. So after a change to the code, a phone that slept still shows the old version:
  reload it.
- Phones get the code compressed and without source maps, 1 MB in place of 13.

## Decisions

- **Owner:** computers and phones held sideways. Upright is not supported.
- **Owner:** everything the player reads is Vietnamese, in Xì Dách slang. Only what [an AI](../server/ai-players.md) says may be English.
- Reactions can be muted, but only until the next turn, so nobody forgets that they did it.
