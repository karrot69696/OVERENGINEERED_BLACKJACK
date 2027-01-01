import { DEFAULT_RULES } from '../../engine/index.ts';

const { least, winPoints } = DEFAULT_RULES;

/** What the coach says in the tutorial. The other numbers are those of the stacked cards in game/lesson.ts. */
export const LESSON = {
  title: 'HƯỚNG DẪN CHƠI',
  you: 'Bạn',
  rival: 'Bot Cà Khịa',
  leave: 'THOÁT',
  next: 'TIẾP',

  hello: 'Bạn đang chơi Last Deal, một trò xì dách kì lạ, nơi mỗi người sẽ có 1 kỹ năng có thể thay đổi cục diện ván bài như phá đám, thay đổi số nút, ép bạn làm theo ý họ, hoặc chọn bạn làm crush, và nhiều tình huống khó đỡ khác. Mục tiêu là có tổng số nút trên tay càng gần 21 càng tốt, nhiều hơn sẽ bị QUẮC, sau đó thắng trong những lần xét bài để thu thập điểm.',
  firstHit: 'Bạn đang có lá 5 và lá 4, tổng cộng 9 nút. Số nút này còn thấp. Bấm RÚT để lấy thêm 1 lá.',
  secondHit: `Bạn đang có 15 nút, vẫn còn NON. Khi xét bài, bài dưới ${least.player} nút cũng thua như bài quắc (riêng nhà cái thì dưới ${least.host}). Bấm RÚT để lấy thêm 1 lá nữa.`,
  stand: 'Bạn đã có 21 nút, số nút cao nhất mà không bị quắc. Bấm DẰN để kết thúc lượt.',
  battle: 'Tới lượt NHÀ CÁI. Nhà cái luôn đi cuối và phải XÉT BÀI từng người: hai bên cùng lật bài, ai gần 21 nút hơn thì thắng.',
  won: 'Nhà cái có 25 nút nên bị QUẮC! Bạn thắng lần xét bài này và được +2 điểm. Nếu hòa, mỗi bên được +1 điểm.',

  skills: 'Ván này bạn làm cái. Từ ván này, mỗi người có 1 KỸ NĂNG riêng: bạn có GIẢ KIM THUẬT, bot có CHÍ MẠNG.',
  returnNine: 'Bot dùng CHÍ MẠNG để đẩy lá 9 sang tay bạn. Bạn có 24 nút và đang bị quắc, nhưng vẫn có thể dùng kỹ năng để cứu bài. Bấm GIẢ KIM THUẬT, chọn lá 9, rồi bấm TRẢ LÁ NÀY để trả lá đó về đáy chồng bài.',
  thirdHit: 'Bạn còn 15 nút và không còn bị quắc. Lượt của bạn vẫn tiếp tục. Bấm RÚT để lấy thêm 1 lá.',
  returnMore: 'Bạn rút được lá 8, tổng cộng 23 nút, lại bị QUẮC! Bấm GIẢ KIM THUẬT lần nữa, chọn lá 8 hoặc lá 5, rồi bấm TRẢ LÁ NÀY.',
  returnLast: 'Dùng GIẢ KIM THUẬT thêm 1 lần để trả lá nhỏ còn lại, chỉ giữ lá K. Khi trên tay còn 1 lá, bạn có cơ hội đạt được xì dách.',
  lastHit: 'Bạn còn 1 lá K, tính là 10 nút. Nếu rút được lá A, bạn sẽ có xì dách. Bấm RÚT!',
  blackjack: 'XÌ DÁCH! Bạn có đúng 2 lá với tổng 21 nút và được thưởng ngay 3 điểm mà không cần xét bài. Dùng kỹ năng đúng lúc có thể biến bài quắc thành bài thắng.',

  end: {
    title: 'HẾT VÒNG CÁI: AI NHIỀU ĐIỂM NHẤT THÌ THẮNG',
    rule: `Mỗi ván có 1 người làm cái, xoay vòng. Khi ai cũng đã làm cái số lần bằng nhau và có người đạt ${winPoints} điểm trở lên, trận đấu kết thúc: người có nhiều điểm nhất thắng cả trận.`,
    tie: 'Nếu có nhiều người cùng dẫn đầu với số điểm bằng nhau, cả bàn chơi thêm từng ván cho tới khi chỉ còn 1 người dẫn đầu.',
    again: 'HỌC LẠI',
    play: 'CHƠI THÔI!',
  },
} as const;
