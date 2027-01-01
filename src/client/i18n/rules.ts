/** The rules screen. Kept apart from the rest because it is long. */
import { BUST_OVER, DEFAULT_RULES, HALF_LIMIT } from '../../engine/index.ts';
import { MAX_TRAITS } from '../../protocol/agents.ts';
import { WIN_POINTS } from '../../protocol/messages.ts';
import { TURN_LIMIT } from '../../protocol/pacing.ts';
import { vi } from './vi.ts';

const { dues, partyPoints, winPoints, battle, tie, twoAces, hostTwoAces, blackjack, hostBlackjack, fiveCards, helpedBonuses, minigamePoints, draftMs, skillChoices, heartbreak, duelPoints, foldPoints, stealPoints, stakes, maxCards, least } = DEFAULT_RULES;

export const RULES: { title: string; lines: string[] }[] = [
  {
    title: 'Mục tiêu',
    lines: [
      'Mỗi ván một người làm cái, xoay vòng. Nhà cái đi cuối.',
      `Trận đấu chỉ kết thúc khi ai cũng đã làm cái số lần bằng nhau, tức là sau ván 4, 8, 12... Lúc đó ai dẫn đầu mà đã đủ điểm (thường là ${winPoints}) thì thắng trận. Chưa ai đủ điểm thì chơi thêm một vòng nữa.`,
      'Nếu lúc đó hòa ở đỉnh thì chơi thêm từng ván, cho tới khi chỉ còn 1 người dẫn đầu.',
      `Chủ phòng có thể chỉnh số điểm để thắng từ ${WIN_POINTS.least} tới ${WIN_POINTS.most} trước khi bắt đầu trận.`,
    ],
  },
  {
    title: 'Tính nút',
    lines: [
      'J Q K tính 10. A tính 11, 10 hoặc 1, cách nào lợi nhất thì tính cách đó.',
      `Quá ${BUST_OVER} nút là quắc. Quắc rồi vẫn được rút tiếp hoặc dùng kỹ năng để cứu.`,
      `Dưới ${least.player} nút là non, riêng nhà cái thì dưới ${least.host} nút mới là non. Khi xét bài, bài non cũng bị xử như bài quắc. Bài ngũ linh không bao giờ bị tính là non. ${vi.hints.fiveCards}`,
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
      `Xì dách (2 lá ${BUST_OVER} nút): Thưởng ${blackjack} điểm. Xì bành (đúng 2 lá A, thay cho xì dách): Thưởng ${twoAces} điểm. Ngũ linh (5 lá không quắc): Thưởng ${fiveCards} điểm. Khi có được những bài này nhờ rút bài thông thường thì được thưởng vô số lần, nhưng cùng những lá bài đó thì không được thưởng lại trong ván.`,
      `${vi.hints.twoAces} Bài đó không thay đổi được nữa, kể cả bằng kỹ năng của chính người cầm, và mọi lá bùa trên người họ rớt mất. Khi xét bài, xì bành thắng mọi bài khác và ăn điểm như thường. Vũ Hội vẫn có họ vì cả bàn cùng chơi.`,
      `Khi có sự can thiệp của kỹ năng (thay đổi điểm, thêm bài, cướp bài, bài ánh sao, ...) thì mỗi người chỉ được thưởng ${helpedBonuses} lần mỗi ván, dù là xì dách, xì bành hay ngũ linh: bài nào có trước thì được thưởng. Bài có được nhờ rút thông thường không tính vào giới hạn này.`,
      `Khi Quyết Đấu bị xét bài lần hai, chỉ có số nút dùng để so bài là giảm nửa (từ ${2 * least.player} tới ${HALF_LIMIT} nút thì không non và không quắc). Xì dách và ngũ linh vẫn tính theo tổng số nút trước khi giảm: 5 lá tổng 36 nút không phải là ngũ linh, dù một nửa chỉ là 18.`,
      `Khi được chia xì dách ngay đầu ván, bạn sẽ bị buộc lật bài, ăn điểm và không có lượt trong ván đó. Bạn vẫn bị nhà cái xét bài như mọi người, nên người khác vẫn có thể phá bài của bạn cho tới lúc đó. Nếu nhà cái được chia xì dách, họ +${hostBlackjack} điểm và ván đó kết thúc.`,
      `Được chia xì bành thì cũng lật bài, ăn điểm và không có lượt, nhưng không ai phá được bài của bạn. Nếu nhà cái được chia xì bành, họ +${hostTwoAces} điểm và ván đó kết thúc.`,
      `Có xì bành ở giữa ván thì lượt của bạn kết thúc ngay. Nếu đã hết lần thưởng nhờ kỹ năng thì không có điểm, nhưng vẫn vô địch. Nhà cái có xì bành ở giữa ván cũng chỉ +${twoAces} điểm, không rút thêm được, và vẫn xét bài tiếp như thường.`,
      `Kỹ năng Vũ Hội có thể khiến cả bàn cùng tham gia 1 trò chơi nhỏ, thưởng điểm theo thứ hạng: nhất +${minigamePoints[0]}, nhì +${minigamePoints[1]}, ba +${minigamePoints[2]}, bằng nhau thì ăn điểm như nhau. Người dùng Vũ Hội luôn được +${partyPoints} điểm. Rớt mạng mà không kịp vô lại sẽ không được thưởng.`,
      `Trường hợp cướp điểm: thua khi thách đấu với người dùng kỹ năng Khô Máu: -${duelPoints}, từ chối thách đấu: -${foldPoints}, bị Suy Luận bắt quả tang: -${stealPoints}, là người cuối cùng cầm một lá có hợp đồng của Giao Kèo khi lá đó về chồng bài: -${dues}. Điểm không thể thấp hơn 0.`,
      `Nhà cái dùng kỹ năng Khô Máu thì điểm thắng hoặc hòa của lần xét đó nhân ${stakes}. Khi crush của Chiếm Hữu thắng hoặc hòa nhà cái, người dùng kỹ năng Chiếm Hữu nhận số điểm tương tự crush, còn khi crush thua thì -${heartbreak}.`,
    ],
  },
  {
    title: 'Kỹ năng',
    lines: [
      `Trước khi chia bài, mỗi người có ${draftMs / 1000} giây để chọn 1 trong ${skillChoices} kỹ năng. Nếu hết giờ, hệ thống sẽ chọn ngẫu nhiên. Không có 2 người nào trùng kỹ năng. Kỹ năng của cả bàn chỉ được công bố khi tất cả đã chọn xong. Số lần dùng chỉ có hiệu lực trong ván đó.`,
      'Lá A ánh sao của Biến Hình được tính là 11, 10 hoặc 1 nút như lá A thường khi cộng nút và khi so bài. Lá A ánh sao không thể tạo ra xì dách hay ngũ linh, và không được tính vào bài trên tay khi xét những trường hợp này. Với xì bành cũng vậy.',
      'Lá bị Xoá Sổ được tính là 0 nút tới hết ván, nhưng vẫn là 1 lá khi đếm ngũ linh. Lá đó ở yên trên tay người đang cầm, không kỹ năng nào lấy đi, đổi chỗ hay cộng trừ được nữa. Kỹ năng nào thay cả bài trên tay (như Vùng Ký Ức hay Quyết Đấu) thì chừa lá đó lại.',
      'Hợp đồng của Giao Kèo bằng chênh lệch của hai lá đã lật, trong đó A tính là 1, J Q K tính là 11 12 13, kèm theo số nút được cộng trừ trước đó. Có thể giữ 2 hợp đồng cùng lúc và dán theo thứ tự tuỳ ý. Dán hợp đồng thì miễn phí, nhưng hết lượt mà chưa dán thì mất. Nếu Giao Kèo bị Quỷ Nhập ép dùng thì người dùng Quỷ Nhập dán hợp đồng đó ngay lúc ấy. Không dán được lên lá đã bị xoá sổ hoặc lên xì bành.',
      'Một lá bị trừ bao nhiêu thì cũng không thấp hơn 0 nút.',
      'Người có xì dách hoặc ngũ linh vẫn chịu ảnh hưởng của mọi kỹ năng cho tới khi bị xét bài: bài đang lật nên ai cũng biết lá nào ngon để lấy. Khi bài đã bị phá thì vẫn có thể quắc hoặc non. Chỉ có xì bành là không ai đụng vào được.',
      'Lá bị cộng hoặc trừ nút sẽ giữ nguyên hiệu ứng đó, kể cả khi bị úp xuống hoặc chuyển sang tay người khác. Khi về lại chồng bài, lá đó được thanh tẩy: mất hết số nút cộng trừ, hợp đồng của Giao Kèo và dấu ấn Kỳ Duyên.',
      'Khi lá mang dấu ấn Kỳ Duyên của Tiên Tri rời khỏi tay của bất kỳ ai, người đó nhận thêm 1 lá cùng số từ chồng bài, nếu trong chồng bài vẫn còn. Ngoại lệ: nếu lá đó được trả về chồng bài thì hiệu ứng này không kích hoạt.',
      'Kỹ năng bạn thấy ở người khác có thể là giả. Người sở hữu Quyết Đấu sẽ giả dạng kỹ năng mà họ vừa từ chối, cho tới khi bắt đầu bị nhà cái xét bài hoặc bị Suy Luận đoán trúng. Khi bị Khô Máu thách đấu thì họ không lộ mặt. Nếu phòng tắt "Đổi kỹ năng mỗi ván", mỗi người chỉ chọn kỹ năng 1 lần cho cả trận và Quyết Đấu sẽ không xuất hiện.',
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
