/** The rules screen. Kept apart from the rest because it is long. */
import { BUST_OVER, DEFAULT_RULES } from '../../engine/index.ts';

const { winPoints, battle, tie, blackjack, hostBlackjack, fiveCards, helpedBonuses, minigamePoints, draftMs, skillChoices, crushPoints, duelPoints, foldPoints, stealPoints, stakes } = DEFAULT_RULES;

export const RULES: { title: string; lines: string[] }[] = [
  {
    title: 'Mục tiêu',
    lines: [`Hết ván, ai dẫn đầu với ${winPoints} điểm trở lên thì thắng trận. Nếu hòa ở đỉnh thì chơi thêm ván nữa.`, 'Mỗi ván một người làm cái, xoay vòng. Nhà cái đi cuối.'],
  },
  {
    title: 'Tính nút',
    lines: ['J Q K tính 10. A tính 11, 10 hoặc 1, cách nào lợi nhất thì tính cách đó.', `Quá ${BUST_OVER} nút là quắc. Quắc rồi vẫn được rút tiếp hoặc dùng kỹ năng để cứu.`],
  },
  {
    title: 'Lượt chơi',
    lines: [
      'Tới lượt: dùng kỹ năng, Rút thêm hoặc Dằn. Làm bao nhiêu lần cũng được tới khi dằn.',
      'Nhà cái không dằn. Nhà cái xét bài từng người, mỗi người một lần, giữa chừng vẫn được rút thêm. Chỉ có Quyết Đấu mới bắt nhà cái xét lại lần hai.',
    ],
  },
  {
    title: 'Điểm thưởng',
    lines: [
      `Thắng xét bài: +${battle}. Hòa: mỗi bên +${tie}. Cả hai cùng quắc cũng là hòa.`,
      `Xì dách (2 lá ${BUST_OVER} nút): +${blackjack}. Ngũ linh (5 lá không quắc): +${fiveCards}. Được chia hay tự rút ra thì tay bài mới nào cũng được thưởng. Vẫn mấy lá đó mà đổi số nút thì không được thưởng lại.`,
      `Có kỹ năng nhúng tay vào thì mỗi ván chỉ được thưởng ${helpedBonuses} lần xì dách và ${helpedBonuses} lần ngũ linh. Kỹ năng vừa đổi bài của bạn mà bạn rút tiếp trong lượt đó thì vẫn tính là nhờ kỹ năng.`,
      `Được chia xì dách ngay đầu ván: lật bài ăn điểm, khỏi xét. Nhà cái được chia xì dách: +${hostBlackjack} và hết ván luôn.`,
      `Trò chơi của Vũ Hội: nhất +${minigamePoints[0]}, nhì +${minigamePoints[1]}, ba +${minigamePoints[2]}, bằng nhau thì ăn như nhau. Rớt mạng mà không kịp vô lại thì trắng tay.`,
      `Mất điểm cho nhau: thua Khô Máu -${duelPoints}, không dám chơi -${foldPoints}, bị Suy Luận bắt quả tang quắc -${stealPoints}. Không ai xuống dưới 0, có bao nhiêu mất bấy nhiêu.`,
      `Nhà cái Khô Máu thì điểm thắng, hòa của lần xét đó nhân ${stakes}. Crush của Chiếm Hữu thắng nhà cái: +${crushPoints} cho người thầm thương.`,
    ],
  },
  {
    title: 'Kỹ năng',
    lines: [
      `Trước khi chia bài, mỗi người có ${draftMs / 1000} giây để chọn 1 trong ${skillChoices} kỹ năng, hết giờ thì chọn đại. Không ai trùng ai, và chọn xong hết thì cả bàn mới thấy. Số lần dùng chỉ tính trong ván đó.`,
      'Lá A giả của Biến Hình tính nút như A thật mà không được đếm là 1 lá. Lá bị Xoá Sổ thì ngược lại: 0 nút, nhưng vẫn đếm là 1 lá cho ngũ linh.',
      'Được chia xì dách ngay đầu ván thì coi như xong việc: Chiếm Hữu, Quỷ Nhập, Xoá Sổ, Biến Hình, Khô Máu, Chém Đầu, Suy Luận không đụng tới được.',
      'Lá bị cộng hay trừ nút luôn đeo số đó, úp xuống hay đổi chủ cũng còn. Về lại bộ bài thì hết.',
      'Mà coi chừng: kỹ năng bạn thấy có khi là đồ giả, vì Quyết Đấu chuyên giả dạng người khác. Phòng tắt đổi kỹ năng mỗi ván thì chỉ chọn 1 lần, và không có Quyết Đấu.',
    ],
  },
];
