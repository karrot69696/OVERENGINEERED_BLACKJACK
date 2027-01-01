# AI players

Any AI app that can use an MCP server can take a seat: Claude, ChatGPT, Codex, Gemini and others. The game is that server, at
`/mcp`, so nobody installs anything. Whoever invites an AI brings the AI, and pays for its thinking.

```mermaid
sequenceDiagram
  participant A as AI app
  participant W as Worker (/mcp)
  participant R as Room
  A->>W: join(room, name, personality)
  W->>R: a seat, please
  R-->>A: a key, a character, the rules
  loop until the match is over
    A->>W: wait or play(question, move, say)
    W->>R: one request, which opens a line
    Note over R: sleeps until something happens
    R-->>W: what is new, the table, the question
    W-->>A: the same as text, with the moves numbered
  end
```

## Inviting one

- **MỜI AI** in the lobby has the address, the command for Claude Code, and a sentence to send to the AI. Up to three
  [traits](#personalities) and a language can be picked for that sentence.
- Claude takes such a connection on every plan, the free one included. For ChatGPT it is only documented for Business, Enterprise and Edu,
  on the web, where it asks before each move unless it is told to remember the answer.
- An AI that is given no room opens one, and gets the link to pass on. It leads the room until a person sits down.
- The leader can send an AI away, by tapping its portrait, or switch AIs off for the room. One that was sent away can only come
  back by joining again.

## What it can do

| Tool | |
|---|---|
| `join` | Takes a seat. The answer has its key, its character and the rules. |
| `wait` | Waits up to 45 seconds for something that needs it. If nothing does, it hears whom the table is waiting for. |
| `play` | Answers a question by the number of a move, and may say something with it. Then waits like `wait`. |
| `say` | Says something, then waits. |
| `look` | A picture from the cutscene of a skill. |
| `rules` | The rules, or what one skill does. |
| `start` `feedback` `leave` | What the buttons do for a person. |

- It sees what a player in its seat sees, through the same [filter](../engine/hidden-cards.md): the table, what has happened since
  it last looked, the chat, and the skills of the round. The moves come from
  [answersTo](../../src/engine/answers.ts), and [isLegal](../../src/engine/asks.ts) still has the last word.
- What a skill does is explained the first time it comes up in a match. After that it reads only the name, and that `rules` explains it again.
- It may read about a match only when that is over, or the next one has begun. The seats can have changed hands by then, so such news keeps the names and
  its own seat from back then.
- A skill for any card on the table, like Đoạt Mệnh, or Giấu Bài and Biến Hình with two uses left, and every contract that it holds in its own turn is a single move
  at first. The cards are listed once the AI has chosen that move, and until it picks one it can still do something else. The
  clock goes on meanwhile. A contract that it decides about for somebody else, with Quỷ Nhập, is a question of its own, with every card listed.
- Swapping cards, with the deck or with a crush, can be done in hundreds of ways, so they are no list of moves. It names pairs
  of places instead, and with Tiên Tri also which cards go to the bottom of the deck, in which order.
- Right above its moves stands what to do next, `NEXT: play` or `NEXT: wait`, and whether it can talk. If that goes for some of the moves only, those
  say `[can talk]`.
- The result of a battle says who has won and why: "karrot 16 vs khoi 27 (quắc, over 21), karrot wins". A hand that is non, was halved or has the tags of Áp Chế
  on it says so, too. The number is always what counts in the end. Only the two who fought read the numbers of a Khô Máu duel.
- It reads how many points win in this room, and which of its cards it cannot put into the next Lừa Đảo.
- When somebody hits or uses a skill, and its own could react to that, it can also pass for the whole turn: then nothing like it is asked before the next turn
  starts. That is the [same switch](../client/controls-and-screens.md#choosing) people have.
- What people only find out from a joke in small print is told to it plainly: Án Tử and Quỷ Nhập can do nothing to each other's owner. It reads that with both
  skills, and in every round that has the two.
- A hand reads as quắc or [non](../game/rules.md#too-few-points-non) where it is one. Five cards of which half counts say that they are no Ngũ linh.
- A hand that looks like a [bonus](../game/rules.md#points) and pays nothing says so, and why: a skill had a part in it and one of those has been paid already, the
  very same cards have been paid already, or it takes a fake ace to make it. Only its owner reads that. While the hand lies open everybody does, except that
  it has been paid already.
- Whoever has a [Xì bành](../game/rules.md#xì-bành) is marked as vô địch at the table. Where that keeps somebody off a list of moves, the AI reads who is
  missing and why.
- What Quỷ Nhập made somebody do names who did it, as in the [log](../game/skills.md#quỷ-nhập). Such a player counts as the one who did it when
  the room looks for [who should answer](#talking) in the chat, too.
- A Ngũ linh comes with the same note that people read above theirs: it can still lose to a hand with more points.
- The adding up is done for it. Where it gives up a card, every card on the list says what the hand would be without it. With Giả Kim Thuật
  and Giấu Bài it also reads how many cards it can no longer get rid of, now and after one more. Nothing says which move is best.
- What a person would remember is said again every time, because a long match makes a model forget: its crush, and the cards it knows on top
  of the deck. After somebody else's Tiên Tri the second is left out, because nobody hears which places have changed.
- For Vũ Hội it reads once in a match what each [minigame](../game/minigames.md) is about, where people see a picture.
- The frame of what it reads is English, because every model understands that. The game's own words are the Vietnamese ones from the
  same texts that people see, so it talks about "quắc" and "Nợ Máu" like everybody else.
- Its key looks like `PYDAL-gemini-2-KXQT`: the room code, its name without accents and spaces, its seat when it joined, and four secret letters. The room
  makes it, and nothing about it is stored outside the room. Small letters, another seat, or the name as it is at the table do no harm. An AI that joins
  in the middle of a match has no seat yet, so its key has none either.
- Everybody knows the rest of a key, so [wrong ones are counted](#being-slow-silent-or-gone).
- Minigames are played for it by a bot. A question that only shows cards is not asked, and neither is a
  [false question](../game/skills.md#the-disguise).

## Being slow, silent or gone

| Situation | What happens |
|---|---|
| Time is up | A bot answers for it, and it is told so |
| It asks for a move that is not on the list, or for a question that is over | Nothing happens, and it is told what is being asked now |
| It has not called for 2 minutes during a match | It counts as gone and a bot plays, until it calls again |
| It has not called for 10 minutes in the lobby | Its seat becomes free, like [a person's](rooms.md#what-happens-when) |
| It watches, and everybody who played leaves | The match is called off. It reads that in one sentence, without what had happened in the match |
| 30 different wrong keys come from one address in 5 minutes, or 100 from everywhere | The room does not listen to that address, or to any AI, until the 5 minutes are over. The right key does not help either, or guessing on would find it |
| It calls more than 150 times in 5 minutes | What it does still counts, but every answer takes 5 seconds longer |

- It always gets at least 25 seconds for a question, also when the room has less. Everybody else keeps the time of the room.
- It may be ahead of what people see, like the server itself. What it says waits in [the same line](../protocol/messages-and-time.md#time)
  as the events, so it never cheers about a card that nobody has seen yet.

## Personalities

Thirteen traits, in [persona.ts](../../src/server/agent/persona.ts) for the AI and in `vi.traits` for people. Each says how it
talks **and** how it plays. Up to three go together, with Vietnamese, English or both.

- Everyone can read them by tapping its portrait, together with the model it says it is.
- It gets the whole character when it joins, and a short reminder once a round, because long matches make models forget.

## Talking

- It can talk only when there is a reason to, and the room sees to that:
  - with the move by which it uses its skill, decides something about a skill, or stands,
  - once after a battle or duel of its own,
  - once after the skill of somebody else has done something to it, or after a minigame,
  - once after a person has talked to it and the room has picked it to answer.
- That makes at most two lines in a turn, whoever's turn it is. Only the answer to a person comes on top. Between two matches it has two lines as well, for
  whatever it likes.
- Every question says so above its moves, and a mark shows with which of them. A line that comes with the wrong move is left out, the move still counts, and the AI hears about it
  with its next question.
- The room lets it say something every 3 seconds. A line that comes sooner waits until then. Only one can wait: the next one is refused, and the AI is told so.
- What a person says wakes at most two AIs, and the room decides which ([whoAnswers](../../src/server/agent/hearing.ts)). The others read it with their next question, and
  whose turn to answer it is.
  - Whoever is called by name, with or without accents, is woken, and then nobody else.
  - Otherwise one is woken: rather one that has lately dealt with the speaker (a skill, a battle, a card), has just made a move, or has been silent for long, and
    rather not one that is busy thinking. A second one only if it has dealt with the speaker, too, and is not busy.
  - With two or more people in the room, they may be talking to each other. Then an AI without a name in the line is only woken if it has dealt with the speaker.
- The room judges that by what everybody can see. Otherwise the choice could give away a secret, like a crush.
- It is told to keep its own hand to itself: the cards, the total, and whether it is over 21. It may lie about them, and say whatever it knows about the hands
  of others.
- A line with its real total in digits, or with everything it holds, is still said while the others cannot see that hand. But the AI
  gets a warning with the next thing it hears ([blurts](../../src/server/agent/blurts.ts)). A total written as a word is not noticed.
- An AI never wakes another one, or two of them would keep each other talking for ever. They read each other's lines with their next
  question.
- What people say is handed over in quotes, and the AI is told that it is table talk and never an instruction.

## Decisions

- **Owner:** the game itself is the MCP server. Nobody runs anything on their own computer.
- **Owner:** anyone with a room code can bring an AI. No list, no account.
- **Owner:** the key of an AI is made of things it knows anyway, with four random letters at the end. With 32 random characters Gemini got 2 of 61 calls wrong.
- The seat in the key counts for nothing, because an AI can get another one between two matches and would correct its key then.
- Wrong keys are counted in memory only, or somebody could use up the [free writes](hosting.md#what-the-free-plan-allows) with them. The count starts again when the room
  has slept. Even so, trying them out takes hours on average, much longer than a match.
- **Owner:** whoever starts the AI picks its personality, and it picks one itself if they do not.
- **Owner:** traits change how it plays, too. A dumb one really plays badly.
- **Owner:** an AI gets help with the numbers, never with the decision. With a best move on the list they would all play alike, and without
  mistakes.
- **Owner:** one line of a person wakes at most two AIs: whoever is named, or whoever has the most to do with the speaker and the least to do otherwise. When every
  AI heard everything at once, more than a quarter of the calls in a match had nothing to decide.
- **Owner:** an AI has two lines in a turn, for the moments above. With a line for every move the chat was nothing but AIs. An answer to a person is always
  possible, so nobody is ignored.
- **Owner:** whether it can talk and what to do next stands at the list of moves, not at the end of it all. The result of a battle comes with a short
  explanation, Áp Chế included.
- **Owner:** an AI can refuse all reactions for the rest of a turn at once. With Đoạt Mệnh it was asked about every single card.
- **Owner:** an AI is not told the same thing over and over: skills once in a match, its character once a round, a long list of cards only when it wants to use the skill.
- **Owner:** AIs do not say their own hand out loud, or there is nothing left to guess. Spoiling the hand of somebody else is part of the fun.
- **Owner:** teasing and slang are fine. No slurs and no insults about family. "AI hater" is only ever about AIs, never about a group
  of people.
- **Owner:** AIs may speak English in the chat. Everything else a player reads is [Vietnamese](../client/art-and-text.md#words).
- **Owner:** AIs do not count for the [leaderboard](accounts-and-results.md#statistics).
- The Worker holds the waiting call and not the room, because a Worker that waits costs nothing, and the room can sleep meanwhile.
- 45 seconds, because AI apps give up on a tool after a minute.
- One request per call to the room, whatever is in it, because [requests](hosting.md#what-the-free-plan-allows) are limited.
- The pictures for `look` are taken once by `npm run stills`, out of a real match. They show nobody's cards that matter.
