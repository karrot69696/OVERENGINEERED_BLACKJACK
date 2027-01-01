/** The rules screen. Kept apart from the rest because it is long. */
import { BUST_OVER, DEFAULT_RULES, HALF_LIMIT } from '../../engine/index.ts';
import { MAX_TRAITS } from '../../protocol/agents.ts';
import { TURN_LIMIT } from '../../protocol/pacing.ts';

const { partyPoints, winPoints, battle, tie, blackjack, hostBlackjack, fiveCards, helpedBonuses, minigamePoints, draftMs, skillChoices, crushPoints, duelPoints, foldPoints, stealPoints, stakes, maxCards, least } = DEFAULT_RULES;

export const RULES: { title: string; lines: string[] }[] = [
  {
    title: 'Mục tiêu',
    lines: [`Hết ván, ai dẫn đầu với ${winPoints} điểm trở lên thì thắng trận. Nếu hòa ở đỉnh thì chơi thêm ván nữa.`, 'Mỗi ván một người làm cái, xoay vòng. Nhà cái đi cuối.'],
  },
  {
    title: 'Tính nút',
    lines: [
      'J Q K tính 10. A tính 11, 10 hoặc 1, cách nào lợi nhất thì tính cách đó.',
      `Quá ${BUST_OVER} nút là quắc. Quắc rồi vẫn được rút tiếp hoặc dùng kỹ năng để cứu.`,
      `Dưới ${least.player} nút là non, riêng nhà cái thì dưới ${least.host} nút mới là non. Khi xét bài, bài non cũng bị xử như bài quắc. Bài ngũ linh không bao giờ bị tính là non.`,
    ],
  },
  {
    title: 'Lượt chơi',
    lines: [
      `Tới lượt: dùng kỹ năng, Rút thêm hoặc Dằn. Rút bao nhiêu lần cũng được, miễn là trên tay chưa đủ ${maxCards} lá. Dằn chỉ khi muốn kết thúc lượt.`,
      `Mỗi lượt có tổng cộng ${TURN_LIMIT / 60_000} phút để suy nghĩ, có thể ngắn hoặc dài hơn tùy theo thời gian chờ của phòng. Hết ${TURN_LIMIT / 60_000} phút thì mỗi lần hỏi tiếp theo chỉ còn vài giây.`,
      'Nhà cái không dằn. Nhà cái xét bài từng người, mỗi người một lần, giữa chừng vẫn được rút thêm. Ngoại lệ: kỹ năng Quyết Đấu có thể bắt nhà cái xét lại lần hai.',
    ],
  },
  {
    title: 'Điểm thưởng',
    lines: [
      `Sau khi xét bài: +${battle} điểm cho người thắng. +${tie} cho cả hai nếu hòa điểm. Cả hai cùng quắc, cùng non, hoặc người quắc người non thì vẫn tính là hòa.`,
      `Xì dách (2 lá ${BUST_OVER} nút): Thưởng ${blackjack} điểm. Ngũ linh (5 lá không quắc): Thưởng ${fiveCards} điểm. Khi được xì dách hoặc ngũ linh nhờ rút bài thông thường thì được thưởng vô số lần.`,
      `Khi có sự can thiệp của kỹ năng (thay đổi điểm, thêm bài, cướp bài, bài ánh sao, ...) thì mỗi ván chỉ được thưởng ${helpedBonuses} lần xì dách và ${helpedBonuses} lần ngũ linh.`,
      `Khi Quyết Đấu bị xét bài lần hai, chỉ có số nút dùng để so bài là giảm nửa (từ ${2 * least.player} tới ${HALF_LIMIT} nút thì không non và không quắc). Xì dách và ngũ linh vẫn tính theo tổng số nút trước khi giảm: 5 lá tổng 36 nút không phải là ngũ linh, dù một nửa chỉ là 18.`,
      `Khi được chia xì dách ngay đầu ván bạn sẽ bị buộc lật bài và ăn điểm. Nếu nhà cái được chia xì dách, họ +${hostBlackjack} điểm và ván đó kết thúc.`,
      `Kỹ năng Vũ Hội có thể khiến cả bàn cùng tham gia 1 trò chơi nhỏ, thưởng điểm theo thứ hạng: nhất +${minigamePoints[0]}, nhì +${minigamePoints[1]}, ba +${minigamePoints[2]}, bằng nhau thì ăn điểm như nhau. Người dùng Vũ Hội luôn được +${partyPoints} điểm. Rớt mạng mà không kịp vô lại sẽ không được thưởng.`,
      `Trường hợp cướp điểm: thua khi thách đấu với người dùng kỹ năng Khô Máu: -${duelPoints}, từ chối thách đấu: -${foldPoints}, bị Suy Luận bắt quả tang: -${stealPoints}. Điểm không thể thấp hơn 0.`,
      `Nhà cái dùng kỹ năng Khô Máu thì điểm thắng hoặc hòa của lần xét đó nhân ${stakes}. Khi crush của Chiếm Hữu thắng nhà cái sẽ +${crushPoints} cho người dùng kỹ năng Chiếm Hữu.`,
    ],
  },
  {
    title: 'Kỹ năng',
    lines: [
      `Trước khi chia bài, mỗi người có ${draftMs / 1000} giây để chọn 1 trong ${skillChoices} kỹ năng. Nếu hết giờ, hệ thống sẽ chọn ngẫu nhiên. Không có 2 người nào trùng kỹ năng. Kỹ năng của cả bàn chỉ được công bố khi tất cả đã chọn xong. Số lần dùng chỉ có hiệu lực trong ván đó.`,
      'Lá A ánh sao của Biến Hình được tính là 11, 10 hoặc 1 nút như lá A thường, nhưng không được tính vào số lượng bài khi xét xì dách, ngũ linh. Lá bị Xoá Sổ thì ngược lại: được tính là 0 nút, nhưng vẫn là 1 lá khi đếm ngũ linh.',
      'Người được chia xì dách ngay đầu ván sẽ không bị ảnh hưởng bởi các kỹ năng sau trong ván đó: Chiếm Hữu, Quỷ Nhập, Xoá Sổ, Biến Hình, Khô Máu, Án Tử, Suy Luận.',
      'Lá bị cộng hoặc trừ nút sẽ giữ nguyên hiệu ứng đó, kể cả khi bị úp xuống hoặc chuyển sang tay người khác. Khi về lại chồng bài, lá đó được thanh tẩy: mất hết số nút cộng trừ, hiệu ứng Xoá Sổ và dấu ấn Kỳ Duyên.',
      'Khi lá mang dấu ấn Kỳ Duyên của Tiên Tri rời khỏi tay của bất kỳ ai, người đó nhận thêm 1 lá cùng số từ chồng bài, nếu trong chồng bài vẫn còn. Ngoại lệ: nếu lá đó được trả về chồng bài thì hiệu ứng này không kích hoạt.',
      'Kỹ năng bạn thấy ở người khác có thể là giả. Người sở hữu Quyết Đấu sẽ giả dạng kỹ năng mà họ vừa từ chối, cho tới khi bắt đầu bị xét bài hoặc bị Suy Luận đoán trúng. Nếu phòng tắt "Đổi kỹ năng mỗi ván", mỗi người chỉ chọn kỹ năng 1 lần cho cả trận và Quyết Đấu sẽ không xuất hiện.',
    ],
  },
  {
    title: 'Người chơi AI',
    lines: [
      'Bất kỳ ai có mã phòng đều có thể mời AI như Claude, ChatGPT vào chơi bằng nút MỜI AI ở phòng chờ. AI ngồi vào ghế trống, chơi đúng luật như mọi người và chỉ thấy những lá mà người ở ghế đó được thấy.',
      `Mỗi AI có tối đa ${MAX_TRAITS} tính cách. Tính cách ảnh hưởng tới cả cách nói chuyện lẫn cách chơi. Bấm vào chân dung của AI để xem.`,
      'Khi AI nghĩ quá lâu, máy sẽ đánh thay. Trong trò chơi nhỏ của Vũ Hội, máy cũng chơi thay cho AI. Trận có AI vẫn được tính vào Bảng Vàng nếu có từ 2 người thật trở lên.',
    ],
  },
];
