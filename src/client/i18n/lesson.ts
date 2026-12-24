/** What the coach says in the tutorial. The numbers are those of the stacked cards in game/lesson.ts. */
export const LESSON = {
  title: 'HƯỚNG DẪN CHƠI',
  you: 'Bạn',
  rival: 'Bot Cà Khịa',
  leave: 'THOÁT',
  next: 'TIẾP',

  hello: 'Chơi thử 2 ván với bot là biết chơi liền. Luật gốc dễ ẹc: gom bài càng gần 21 nút càng tốt, quá 21 là QUẮC.',
  firstHit: 'Bạn có lá 5 với lá 4, mới được 9 nút. Thấp lè tè. Bấm RÚT để lấy thêm 1 lá.',
  secondHit: 'Lên 15 nút rồi, mà vẫn còn hơi thấp. RÚT thêm lá nữa coi!',
  stand: '21 nút, đẹp nhất rồi, rút nữa là quắc. Bấm DẰN để dừng lại.',
  battle: 'Tới lượt NHÀ CÁI. Nhà cái luôn đi cuối, rồi XÉT BÀI từng người: hai bên lật bài, ai gần 21 hơn thì ăn.',
  won: 'Nhà cái rút lố thành 25 nút, QUẮC! Bạn thắng xét bài nên được +2 điểm. Nếu hòa thì mỗi bên +1.',

  skills: 'Ván này tới bạn làm cái. Giờ có thêm KỸ NĂNG, mỗi người một cái: bạn có GIẢ KIM THUẬT, còn bot có CHÍ MẠNG.',
  returnNine: 'Bot dùng CHÍ MẠNG, đẩy lá 9 qua cho bạn! Thành 24 nút, quắc mất tiêu. Bấm GIẢ KIM THUẬT, rồi TRẢ LÁ NÀY để tống nó đi.',
  thirdHit: 'Hết quắc! Còn 15 nút, tới lượt bạn mà. Bấm RÚT thử coi.',
  returnMore: 'Lá 8, thành 23 nút, lại QUẮC! Không sao, làm lại: bấm GIẢ KIM THUẬT, chạm lá 8 hoặc lá 5, rồi TRẢ LÁ NÀY.',
  returnLast: 'Trả luôn lá nhỏ còn lại, chừa mỗi lá K thôi. Tin tui đi!',
  lastHit: 'Còn đúng 1 lá K là 10 nút. Hít sâu một hơi, rồi RÚT!',
  blackjack: 'XÌ DÁCH! Đúng 2 lá mà được 21 nút, ăn liền +3 điểm khỏi cần xét bài. Dùng kỹ năng đúng lúc là vậy đó!',

  end: {
    title: 'VÁN CUỐI, AI CAO NHẤT THÌ THẮNG',
    rule: 'Có người chạm 15 điểm thì ván đó là VÁN CUỐI. Hết ván, ai nhiều điểm nhất là thắng cả trận!',
    tie: 'Hòa nhau ở đỉnh thì chơi thêm ván nữa.',
    again: 'HỌC LẠI',
    play: 'CHƠI THÔI!',
  },
} as const;
