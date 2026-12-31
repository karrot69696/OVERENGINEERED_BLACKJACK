# Accounts and results

## Who you are

- **Guest:** a name and a portrait, kept in this browser for 180 days. Everything works except statistics.
- **Google:** the same, plus statistics and a place on the leaderboard. The first sign-in keeps the name and portrait
  you already had. The game asks Google for a name and an account number, never an email address.
- Sign-in lives in a signed cookie, so there is no list of sessions. A new `SESSION_SECRET` signs everyone out.
- Without a Google key the button is hidden, and everyone is a guest.
- Google refuses to sign people in inside Zalo, Messenger and similar apps. There the game suggests a normal browser.
- Names are 1 to 12 characters: letters of any language, digits, spaces and `. _ - ! ?`

## Privacy and terms

- `/privacy` says what is kept about people, why and for how long. `/terms` says what is expected of players: no real money, no
  insulting names, no cheating. Google wants both addresses before everybody may sign in, and a link to the first one in the menu.
- They are promises. When the game starts or stops keeping something about people, or keeps it for longer, the page changes in the
  same commit, with a new date. The texts are in [legal.ts](../../src/client/i18n/legal.ts).
- They promise that somebody who asks gets their account, statistics and name in old results deleted. The game has no button for
  it. The owner does it in the database.
- Neither page needs an account or the server's answer, so they open even when the server is out of its daily limit.

## Statistics

- A match counts when at least two people were in it. [AIs](ai-players.md) are not people here: they are saved like bots. It is saved when at least one of them was signed in.
- The leaderboard shows 20 players by matches won. With equal wins, fewer matches played ranks higher.
- Totals are kept up to date per player, so the leaderboard never has to read old matches.
- A match and its totals are written together or not at all, and saving the same match twice changes nothing.
- The tables are in [0001_init.sql](../../migrations/0001_init.sql).

## Feedback

- After a match everyone who played it, AIs too, can give the game one to five stars and up to 300 characters, once, until the next
  match starts. The whole room reads it on the results screen.
- It is saved with the name, and with how their match went: place, points, rounds, skills, how many people and AIs. Guests' feedback is
  saved too, also when the match itself [is not](#statistics).
- The owner reads it with `npm run feedback`, newest first.
- The table is in [0002_feedback.sql](../../migrations/0002_feedback.sql).

## When saving fails

The result stays in the room, which tries again after 30 seconds, then after twice as long each time, for about a day and
a half ([Outbox](../../src/server/outbox.ts)). That is longer than any daily limit lasts. Feedback travels the same way.

## Decisions

- **Owner:** Google sign-in with statistics. The owner makes the Google key.
- **Owner:** privacy and terms are pages of the game itself, at `/privacy` and `/terms`.
- **Owner:** feedback is about the game and not about the other players. The room and the owner can read it.
- Guests can do everything except collect statistics, so a link is enough to play.
