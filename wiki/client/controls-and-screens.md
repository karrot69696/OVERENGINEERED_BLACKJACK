# Controls and screens

## Choosing

- Choosing a card or a player takes two steps: tap it, then confirm with the button or by tapping it again. A slip of the
  thumb never costs a card. If there is only one possible choice, it is already chosen.
- Where the number of players is open, as in Đào Lửa, tapping someone again lets go of them, and only the button confirms.
- Hitting, standing, passing, saving and going back take one tap.
- On your turn as the host, tapping a player starts choosing them for a battle.
- Tapping a portrait at any other time explains that player's skill.
- A button that cannot be used stays where it is and says why.
- **In disguise** (Vua Lì Đòn) the panel next to your portrait reads "đang giả dạng: …", and tapping it explains both skills. A
  false question looks like the real one, but says that it is only for show, its button is dead, and it does not tick in the
  last seconds.
- "Đừng hỏi tới lượt sau" stops reactions until the next turn starts, whoever's turn that is.

Which buttons there are is decided in [Controls](../../src/client/game/controls.ts), which reads the question from the
server. The buttons themselves are drawn by [Hud](../../src/client/ui/hud.tsx).

| Key | |
|---|---|
| S | Use your skill |
| R | Hit. After Quay Xe's button: go back |
| D | Stand, or battle as the host |
| L | Save your hand (Quay Xe) |
| Enter | Confirm, or go on |
| Esc | Cancel, or let a reaction go |

## Screens

| Screen | Where |
|---|---|
| Menu, with cards drifting behind it | [Menu](../../src/client/ui/menu.tsx) |
| [Tutorial](tutorial.md) | [LessonScreen](../../src/client/ui/lesson.tsx) |
| Name and portrait, rules, settings, leaderboard | [dialogs.tsx](../../src/client/ui/dialogs.tsx) |
| Room before the match | [Lobby](../../src/client/ui/lobby.tsx) |
| The table, with buttons, log, phrases and timer | [Hud](../../src/client/ui/hud.tsx) |
| Result after the match | [Results](../../src/client/ui/lobby.tsx) |

- A room's link is `/r/CODE`. Opening it asks for a name first if this browser has none.
- Settings stay in this browser: music, sound effects, fast animations, screen shake and old-screen lines. The music slider
  appears once there is music. Screen shake starts switched off for people who asked their device for less motion.
- **Waiting time** (Thời gian chờ) is different, because it [belongs to the room](../server/rooms.md). In the menu it is what
  your next room starts with. In a room it is in the lobby and in the settings during a match, where only the room leader
  can change it and the others can read it. What a leader picks there is also remembered for their next room.
- Ready-made phrases replace a chat. One person can send one every 1.2 seconds.
- A phone held upright gets a message asking to turn it.

## Decisions

- **Owner:** computers and phones held sideways. Upright is not supported.
- **Owner:** everything the player reads is Vietnamese, in Xì Dách slang.
- Reactions can be muted, but only until the next turn, so nobody forgets that they did it.
