# Bots

- They fill empty seats when a match starts, and take over for people who [drop out](../server/rooms.md).
- A bot is given the table exactly as a person in that seat would see it, so it cannot cheat. Cards it has not seen count
  as 7, and a hidden hand that stood counts as at least 17. A skill in disguise fools it like everyone else.
- They answer at once. The short pause on screen is only shown, see [time](../protocol/messages-and-time.md).
- Six names and faces, one way of playing.

## How they play

- **Enemies:** for a player, only the host. For the host, everyone not battled yet. Skills are never aimed at anyone else
  on purpose.
- **Hitting:** always below 17, and up to 18 with four cards, for Ngũ linh. From 17 it is a gamble that gets rarer as the
  risk grows.
- **As the host:** the player with the most cards is battled first, because a long hand has most likely gone over 21.
- **Skills:** they use one when it improves their own hand or hurts an enemy, with some chance involved.
- **Gạt Giò** throws away what is in the way, like Trả Hàng. **Cho Vay** saves a hand that is just over 21, or pushes an
  enemy over. **Đào Lửa** is for any hand below 18 or over 21, with as many guests as possible. **Bắt Bài** is used when the
  card it costs was in the way, or now and then to stop an enemy.
- **After a Vua Lì Đòn** they draw until the half of their hand beats the host's cards, which lie open by then.
- **In disguise** they let every false question go at once, as bots do with real ones. With a false Quay Xe they save hands
  like a bot with a real one.

## Decisions

- **Owner:** bots fill empty seats and replace people who disconnect.
- **Owner:** bots play and answer to every skill, and never read a hidden one.
- Bots choose by the **kind** of choice (a card, players, save or go back) unless they were taught about that skill or step.
  So they can use a new skill at once, but with the judgement meant for an old one until
  [Mind](../../src/engine/bot.ts) is taught better.
- A bot can never block a room. If its answer is not legal, the same happens as when time runs out.
