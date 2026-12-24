/** The rules screen. Kept apart from the rest because it is long. */
export const RULES: { title: string; lines: string[] }[] = [
  {
    title: 'Mục tiêu',
    lines: ['Hết ván, ai dẫn đầu với 15 điểm trở lên thì thắng trận. Nếu hòa ở đỉnh thì chơi thêm ván nữa.', 'Mỗi ván một người làm cái, xoay vòng. Nhà cái đi cuối.'],
  },
  {
    title: 'Tính nút',
    lines: ['J Q K tính 10. A tính 11, 10 hoặc 1, cách nào lợi nhất thì tính cách đó.', 'Quá 21 nút là quắc. Quắc rồi vẫn được rút tiếp hoặc dùng kỹ năng để cứu.'],
  },
  {
    title: 'Lượt chơi',
    lines: [
      'Tới lượt: dùng kỹ năng, Rút thêm hoặc Dằn. Làm bao nhiêu lần cũng được tới khi dằn.',
      'Nhà cái không dằn. Nhà cái xét bài từng người, mỗi người một lần, giữa chừng vẫn được rút thêm.',
    ],
  },
  {
    title: 'Điểm thưởng',
    lines: [
      'Thắng xét bài: +2. Hòa: mỗi bên +1. Cả hai cùng quắc cũng là hòa.',
      'Xì dách (2 lá 21 nút): +3. Ngũ linh (5 lá không quắc): +5. Mỗi tay bài mới đều được thưởng.',
      'Được chia xì dách ngay đầu ván: lật bài ăn điểm, khỏi xét. Nhà cái được chia xì dách: +9 và hết ván luôn.',
    ],
  },
];
