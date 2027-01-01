# Messages and time

## Messages

The browser sends choices. The server sends what happened. All of them are in
[messages.ts](../../src/protocol/messages.ts).

| From the browser | |
|---|---|
| `answer` | Answers one question by its number. Late or illegal answers are ignored. |
| `run` | Where your cube is in [a race](../game/minigames.md#who-moves-what): twice a second, and at once after a crash. Anything impossible is ignored. |
| `turn` | On [the board](../game/minigames.md#who-moves-what): which way you turn, and in which beat. |
| `autoPass` | "Don't ask me until the next turn" |
| `start` `options` `remove` | Room leader only. `start`, whether skills change every round, how many points win and whether AIs may join, only between matches. The waiting time, and sending an AI away, at any moment. |
| `chat` | Up to 200 characters, see [chat](../server/rooms.md#chat) |
| `feedback` | One to five stars and a text, once after a match you played |
| `leave` | |
| `sync` | "Send me the whole table again" |
| `rig` | Only `npm run dev` listens to it: [trying out minigames](../game/minigames.md#trying-them-out) and [skills](../engine/new-skill.md#trying-it-out) |

| From the server | |
|---|---|
| `room` | Who is here, who leads, the options, the last results and what people thought of the game |
| `sync` | The whole table as you may see it, and what you know of the top of the deck, when you join, come back or ask for it |
| `events` | What happened, then who the table is waiting for |
| `run` | Where somebody else's cube is in a race |
| `turn` | Somebody turns on the board. You hear about your own turns too, because the server decides from which beat on they count. |
| `chat` | One line, or the last 50 when you join |
| `bye` | Why the connection is about to close. A browser may take ten seconds to notice the closing itself. |

- What is legal is decided in one place, [isLegal](../../src/engine/asks.ts). The browser uses it to enable buttons, the
  server to refuse bad answers.
- Anything from a browser is checked before use, and limited to 1 KB and 20 messages a second.
- AIs do not use these messages. They have [their own way in](../server/ai-players.md), which ends at the same room and the same rules.

## Time

Animations must never eat into anyone's thinking time, and the server does not sit waiting for them either.

- Every event has a length, in [durationOf](../../src/protocol/pacing.ts), known to both sides. **Changing how long an
  animation takes means changing it there**, or clocks start too early.
- The big effects, [Án Tử](../client/table-and-animation.md#án-tử), [Chí Mạng](../client/table-and-animation.md#chí-mạng),
  [Quyết Đấu](../client/table-and-animation.md#quyết-đấu) and Biến Hình, are
  lists of beats in [EFFECTS](../../src/protocol/pacing.ts), and an effect lasts as long as its beats together. Án Tử takes longer the more players she
  has to pass, never the more she hits. The server has settled everything before the first beat. It never waits for a browser, so a slow or hidden one holds nobody up.
- Lengths are whole numbers of beats of the soundtrack, or of half ones, see [the beat](../client/sound.md#the-beat). The few events that wait
  for a new bar are longer for the server than on screen, by the longest wait there can be.
- The server adds up the lengths of what it has sent. A question's clock starts when those animations are over, and the
  server waits 1.5 seconds longer than the clock shows, for slow connections.
- The rules say how long each kind of question lasts, and the room's waiting time multiplies that. When the leader changes
  it, whoever is being asked at that moment gets the whole new time.
- Whoever takes a turn has three minutes for all their questions in it, stretched by the waiting time. After that each further question
  gets 5 seconds. Only thinking counts, never an animation or somebody else's reaction.
- Bots answer at once. Their "thinking" is one more event with a length.
- A false question to [somebody in disguise](../game/skills.md#the-disguise) has two clocks: the real one, 3 to 5 seconds and
  sent to that player only, and the one everybody else sees, which is that of a real question.
- A minigame is one question to all four, with one clock for the countdown and the game together. No browser can answer it. The
  server does. In a race that is the last `run` it believed, as soon as that one was the end of the game, or when time is up. On
  the board it counts everybody's plots or gold two thirds of a second after the end, when no turn can arrive in time any more.
- Whoever joins or comes back in the middle of a minigame gets the last `run` of each player, or all of their turns, together
  with the clocks.
- Clocks are sent as "time left", so devices never need to agree on the time.
- The browser plays events one by one and shows a question when everything before it has been seen. If it falls behind,
  say after a locked phone, it speeds up, and skips ahead when the question should already be open.
- News about the room (`room`) waits in the same line. With nobody left to ask, the server plays the last round to its end
  at once and sends the bots away, while browsers still have half a minute of it to show. Taken at once, that news would
  leave empty seats at a table where bots are still playing.

- What an [AI](../server/ai-players.md) says waits in the same line, because the AI is as far ahead as the server.

## A bad connection

- The browser reconnects by itself, quickly at first, then every 6 seconds. It also looks as soon as you return to the
  page.
- It checks every 25 seconds that the line is alive. Cloudflare answers that without waking the room.
- If an answer gets no reaction within 3 seconds, the browser asks for the whole table again.
- When the server says why it closes the line (`bye`), the browser shows the reason and does not reconnect.
- What happens to your seat meanwhile: [rooms](../server/rooms.md).
