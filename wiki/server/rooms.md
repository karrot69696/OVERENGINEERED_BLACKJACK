# Rooms

One room is one small server of its own (a Durable Object) that handles one message at a time, so two players can never
get in each other's way. The logic is in [RoomCore](../../src/server/room-core.ts) and knows nothing of Cloudflare.
[Room](../../src/server/room.ts) adds the connections, the storage and the alarm clock.

## What happens when

| Situation | What happens |
|---|---|
| You lose connection during a match | A bot takes over after 7 seconds. Come back at any time to take your seat again. |
| You lose it during a minigame | Nobody plays for you. Be back [before time is up](../game/minigames.md#dropping-out), or you have 0. |
| You leave on purpose | The bot takes over at once. You can still come back. |
| You open the room in a second tab | The newest tab wins. The old one offers to take it back. |
| You join during a match | You watch, seeing face-up cards only, and get a free seat after the match. |
| Everyone playing is gone | The match stops. When someone returns, questions get their full time again, and a minigame starts over. |
| Only spectators are left | The match is called off after 90 seconds. |
| You are away in the lobby | Your seat is free after 45 seconds. |
| Nobody is connected | The room is deleted after 10 minutes, once its results are saved. |

- A room holds 16 people: four seats, the rest watch. Seats go to whoever has waited longest.
- An [AI](ai-players.md) only gets a seat nobody else wants, and gets up for a person as soon as the match is over. There are never more
  AIs than seats.
- The **room leader** is the person with a seat who has been there longest and is connected. An AI only leads while no person has a seat. Do not confuse them with the
  host (nhà cái), who changes every round.
- The leader starts the match, can send an AI away, and has four options. Whether skills change every round,
  [how many points win](../game/rules.md#winning), from 10 to 30, and whether AIs may join, can be set between matches only. The
  **waiting time** can change at any moment, applies to everyone, and is explained in [rules](../game/rules.md#time-to-answer).
- A new room starts with the waiting time and the points to win in its creator's settings. One that an AI opens has the usual
  time and 15 points.
- Room codes are five letters without the ones that sound or look alike.
- The result belongs to whoever sat there when the match started, even if a bot finished it.

## Chat

- Everybody in the room can talk, also whoever is watching. One line has up to 200 characters, and a person can send one every 1.2 seconds.
- The room keeps the last 50 lines for whoever comes later. They are gone when the room is.
- Invisible characters and piled-up accents are taken out, so nobody can draw over other people's lines.
- During a match a line is saved together with the next answer, because every save [counts](hosting.md#what-the-free-plan-allows). Only
  when an AI is there is it saved at once, or the AI might never hear it.

## A room that is interrupted

- Everything is saved whenever it changes, so a room that is put to sleep, moved or restarted goes on where it was.
- What happens inside a minigame changes too often for that. It is saved at the latest 5 seconds after it happened, and a timer
  keeps the room awake until then. So after a crash of the server, up to 5 seconds of a minigame are missing.

## Decisions

- **Owner:** joining is by code or link only. There is no list of open rooms.
- **Owner:** one to four people can start. Bots fill the rest.
- **Owner:** the waiting time can be changed in the settings, and so can the points to win.
- **Owner:** the chat is free text. The ready-made phrases are still there, and go out as chat.
- The waiting time belongs to the room, not to each player, because everybody waits for the slowest one.
- The room uses no timers, only one alarm for the next thing due. That is what lets it sleep, which keeps it
  [free](hosting.md). The one exception is [saving a minigame](#a-room-that-is-interrupted).
- Rooms run in South-East Asia, close to the players.
