# Accounts and results

## Who you are

- **Guest:** a name and a portrait, kept in this browser for 180 days. Everything works except statistics.
- **Google:** the same, plus statistics and a place on the leaderboard. The first sign-in keeps the name and portrait
  you already had. The game asks Google for a name and an account number, never an email address.
- Sign-in lives in a signed cookie, so there is no list of sessions. A new `SESSION_SECRET` signs everyone out.
- Without a Google key the button is hidden, and everyone is a guest.
- Google refuses to sign people in inside Zalo, Messenger and similar apps. There the game suggests a normal browser.
- Names are 1 to 12 characters: letters of any language, digits, spaces and `. _ - ! ?`

## Statistics

- A match counts when at least two people were in it. It is saved when at least one of them was signed in.
- The leaderboard shows 20 players by matches won. With equal wins, fewer matches played ranks higher.
- Totals are kept up to date per player, so the leaderboard never has to read old matches.
- A match and its totals are written together or not at all, and saving the same match twice changes nothing.
- The tables are in [0001_init.sql](../../migrations/0001_init.sql).

## When saving fails

The result stays in the room, which tries again after 30 seconds, then after twice as long each time, for about a day and
a half ([Outbox](../../src/server/outbox.ts)). That is longer than any daily limit lasts.

## Decisions

- **Owner:** Google sign-in with statistics. The owner makes the Google key.
- Guests can do everything except collect statistics, so a link is enough to play.
