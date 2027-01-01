/** Every word the player reads. Numbers of the game come from its rules, so a text can never disagree with them. */
import { DEFAULT_RULES, HALF_LIMIT, type MinigameId, type PointReason, type RaceId, type SkillBlock, type SkillId } from '../../engine/index.ts';
import type { Trait } from '../../protocol/agents.ts';
import type { EmoteId } from '../../protocol/messages.ts';

const { dues, duelPoints, echo, foldPoints, foresight, goad, heartbreak, helpedBonuses, loan, maxCards, minigameMs, minigamePoints, partyPoints, pressure, restock, robbery, stakes, stash, stealPoints, talismans, transformation, visions } = DEFAULT_RULES;

const any = (lines: readonly string[]): string => lines[Math.floor(Math.random() * lines.length)]!;

const press = (touch: boolean): string => (touch ? 'Chạm' : 'Bấm chuột hoặc phím cách');
const steer = (touch: boolean): string => (touch ? 'Vuốt' : 'Bấm phím mũi tên');
const metres = (n: number): string => `${n} m`;

/** The drawn card a question is about. `card` is null when you have not seen it. */
export interface About {
  who: string;
  card: string | null;
  mine: boolean;
}
const drew = (a: About | null): string => (a ? `${a.mine ? 'Bạn' : a.who} vừa rút ${a.card ?? '1 lá'}. ` : '');

export interface SkillText {
  name: string;
  /** What it does, and when. */
  use: string;
  passive: string | null;
  /** A joke in small print, under the rest. */
  quip?: string;
  shout: string;
  /** The question put to its owner. */
  ask: (about: About | null) => string;
  /** On the button that uses it. */
  confirm: string;
}

export const vi = {
  title: 'LASTDEAL',
  subtitle: 'XÌ DÁCH DỊ NĂNG',

  skills: {
    traHang: {
      name: 'Giả Kim Thuật',
      use: `Lượt của bạn, giảm 1 lần dùng: trả 1 lá trên tay về đáy chồng bài. Bạn có thể đạt được Xì dách, Xì bành hoặc Ngũ linh nhờ kỹ năng này (và một số kỹ năng tương tự), nhưng mỗi ván chỉ được thưởng ${helpedBonuses} lần, dù là loại nào.`,
      passive: `Đầu lượt được +${restock.player} lần dùng. Làm nhà cái thì +${restock.host}.`,
      shout: 'SẮT VỤN HOÁ VÀNG!',
      ask: () => 'Chọn 1 lá để trả về đáy chồng bài',
      confirm: 'TRẢ LÁ NÀY',
    },
    hackNao: {
      name: 'Giao Kèo',
      use: `Lượt của bạn, giảm 1 lần dùng: chọn 2 người, mỗi người lật 1 lá. Bạn giữ chênh lệch điểm làm hợp đồng.\nTrong lượt này: dán hợp đồng lên 1 lá bất kỳ, chọn cộng hoặc trừ.\nKhi lá đó về chồng bài trong ván: người cầm nó cuối cùng nộp bạn ${dues} điểm.`,
      passive: null,
      shout: 'KÝ VÀO ĐÂY NÀO!',
      ask: () => 'Chọn 2 người để giao kèo',
      confirm: 'GIAO KÈO!',
    },
    latKeo: {
      name: 'Đoạt Mệnh',
      use: `Khi người khác rút bài, giảm 1 lần dùng để tráo 1 lá trên tay bạn lấy lá vừa rút. Trong lượt của bạn, giảm ${robbery} lần dùng để cướp 1 lá từ tay một người chưa bị xét bài.`,
      passive: 'Luôn thấy lá mà người khác vừa rút.',
      shout: 'LÁ ĐÓ LÀ CỦA TA!',
      ask: (a) => (a ? `${drew(a)}Tráo lá nào của bạn?` : 'Bạn muốn cướp lá nào?'),
      confirm: 'ĐOẠT!',
    },
    quayXe: {
      name: 'Vùng Ký Ức',
      use: 'Lưu lại bài trên tay vào những thời điểm nhất định, miễn phí. Giảm 1 lần dùng: quay ngược bài trên tay về đúng những nút đã lưu (chất ngẫu nhiên, lấy từ chồng bài, điểm cộng thêm của bài cũ sẽ mất).',
      passive: `Có thể lưu bài trên tay khi tới lượt của người khác và mỗi khi số nút của bạn thay đổi. Khi quay ngược bài ở ngoài lượt, bạn được +${echo} lần dùng (chỉ được cộng 1 lần mỗi ván). Nếu đang ngửa bài vì xì dách hoặc ngũ linh, quay ngược sẽ úp bài lại.`,
      shout: 'NGƯỢC DÒNG THỜI GIAN!',
      ask: () => 'Lưu số nút của bài trên tay, hay quay ngược về bài đã lưu?',
      confirm: 'QUAY VỀ',
    },
    beLai: {
      name: 'Chí Mạng',
      use: 'Khi có người rút bài, kể cả bạn, bạn có thể giảm 1 lần dùng: đẩy lá đó sang tay người khác.',
      passive: `Đầu ván được xem trước ${foresight} lá trên cùng của chồng bài.`,
      shout: 'ĐỠ NÀY!',
      ask: (a) => `${drew(a)}${a?.mine ? 'Đẩy lá này cho ai không?' : 'Đẩy lá đó cho ai?'}`,
      confirm: 'CHƠI LUÔN!',
    },
    gatGio: {
      name: 'Giấu Bài',
      use: `Lượt của bạn, giảm 1 lần dùng: úp 1 lá trên tay lên đầu chồng bài. Có thể giảm ${stash} lần dùng: úp 1 lá của người khác lên đầu hoặc đáy chồng bài.`,
      passive: 'Bạn luôn rút bài từ dưới đáy chồng bài. Bạn luôn thấy những lá mình đã úp lên đầu chồng bài, kể cả khi người khác rút trúng.',
      shout: 'CẨN THẬN KHI RÚT BÀI NHA!',
      ask: () => 'Chọn 1 lá để úp vào chồng bài',
      confirm: 'GIẤU LÁ NÀY',
    },
    choVay: {
      name: 'Nợ Máu',
      use: `Lượt của bạn, giảm 1 lần dùng: chọn 1 người khác, bạn và người đó mỗi người lật 1 lá cho cả bàn xem. Lá của bạn giảm ${loan} nút, lá của họ cộng ${loan} nút. Lá bạn chọn để cho điểm phải từ ${loan + 1} nút trở lên, A tính là 1, J Q K tính là 10. Không thể cho 1 người vay 2 lần liên tiếp (phải chọn mục tiêu xen kẽ).`,
      passive: null,
      shout: 'CHO VAY NẶNG LÃI NÈ!',
      ask: () => 'Chọn mục tiêu xấu số',
      confirm: 'CHO VAY!',
    },
    daoLua: {
      name: 'Lừa Đảo',
      use: 'Lượt của bạn, giảm 1 lần dùng: rủ người khác góp vốn, còn mấy lần dùng thì rủ được mấy người. Bạn và họ cùng úp 1 lá ra giữa bàn. Bạn xem hết rồi lấy 1 lá, lật cho cả bàn thấy. Những lá còn lại xào lên, chia lại cho mỗi người 1 lá. Người chơi không thể nộp cùng 1 lá 2 lần liên tiếp (không áp dụng cho bạn).',
      passive: null,
      shout: 'GÓP VỐN ĐI, BAO UY TÍN!',
      ask: () => 'Rủ ai góp vốn?',
      confirm: 'GỌI VỐN!',
    },
    batBai: {
      name: 'Tố Giác',
      use: 'Khi người khác giảm 1 lần dùng để kích hoạt 1 kỹ năng, bạn có thể giảm 1 lần dùng và bỏ 1 lá xuống đáy chồng bài: kỹ năng đó bị huỷ.',
      passive: 'Đầu ván bạn được chia 3 lá thay vì 2, sau đó giữ lại 2 lá. Có thể được xì dách nhờ cách này.',
      shout: 'BẮT QUẢ TANG!',
      ask: () => 'Bỏ 1 lá để tố giác không?',
      confirm: 'TỐ GIÁC!',
    },
    liDon: {
      name: 'Quyết Đấu',
      use: `Tự kích hoạt khi bạn thua hoặc hòa nhà cái, giảm 1 lần dùng: bỏ hết bài cũ, nhận 2 lá mới, đi thêm 1 lượt, ván này nhà cái phải xét bài của bạn lần nữa. Lần đó chỉ tính một nửa số nút của bạn, làm tròn xuống (đến ${HALF_LIMIT} nút vẫn chưa quắc). Xì dách và ngũ linh vẫn tính theo số nút trước khi giảm nửa.`,
      passive: 'Cuồng Nộ: mỗi khi bạn bắt đầu bị xét bài, bạn lộ mặt và được bỏ 1 lá trên tay xuống đáy chồng bài. Trước đó, bạn giả dạng kỹ năng mà bạn vừa từ chối.',
      shout: 'LẠI NÀO, CHƯA XONG ĐÂU!',
      ask: () => 'Kỹ năng này tự kích hoạt',
      confirm: 'ĐÁNH TIẾP!',
    },
    anhEm: {
      name: 'Vũ Hội',
      use: `Lượt của bạn, giảm 1 lần dùng: chọn 1 trò chơi, cả bàn tạm thời nghỉ tay để cùng chơi trong ${minigameMs / 1000} giây. Chủ tiệc là bạn nên luôn được +${partyPoints} điểm. Hạng nhất +${minigamePoints[0]}, hạng nhì +${minigamePoints[1]}, hạng ba +${minigamePoints[2]} điểm, bằng nhau thì ăn điểm như nhau.`,
      passive: null,
      shout: 'LÊN NÀO ANH EM ƠI!',
      ask: () => 'Mời cả bàn chơi trò nào?',
      confirm: 'MỞ VŨ HỘI!',
    },
    chiemHuu: {
      name: 'Chiếm Hữu',
      use: 'Lượt của bạn, hoặc khi crush của bạn bị xét bài lần đầu tiên, giảm 1 lần dùng: xem và hoán đổi bài trên tay với crush. Những người khác không thấy bạn đã đổi lá nào.',
      passive: `Đầu ván chọn 1 crush không làm cái, mọi người chưa được biết. Khi crush thắng hoặc hòa nhà cái, bạn nhận số điểm tương tự crush. Khi crush thua, bạn -${heartbreak} điểm.`,
      shout: 'CẬU LÀ CỦA TỚ, CỦA TỚ!',
      ask: () => 'Xem bài của crush không?',
      confirm: 'XEM BÀI CRUSH',
    },
    quyNhap: {
      name: 'Quỷ Nhập',
      use: `Trong lượt của bạn, hoặc ngay trước lượt của người khác, giảm X lần dùng và yểm X bùa lên 1 người khác (X tối đa là ${talismans}). Đầu lượt của họ, bạn chọn việc đầu tiên họ phải làm: rút bài hoặc dùng kỹ năng. Nếu kỹ năng của họ thoả điều kiện và có thể kích hoạt, bạn chiếm quyền điều khiển và được dùng kỹ năng đó theo ý mình. Sau đó huỷ 1 lá bùa đã yểm lên họ, nếu còn bùa thì bạn chọn tiếp.`,
      passive: `Trong mỗi lượt, khi bạn ép người khác rút lần đầu tiên mà họ vẫn chưa quắc, bạn +${goad} lần dùng.`,
      quip: 'Không thể nhập hồn một kẻ đoạt hồn.',
      shout: 'NGOAN, NGHE LỜI NÀO!',
      ask: () => 'Yểm bùa lên ai?',
      confirm: 'YỂM BÙA!',
    },
    xoaSo: {
      name: 'Xoá Sổ',
      use: 'Lượt của bạn, giảm 1 lần dùng: xem mọi lá bài trên bàn, sau đó chọn 1 lá để xoá. Tới hết ván lá đó được tính là 0 nút, không gì thay đổi được số nút đó và không kỹ năng nào lấy được lá đó ra khỏi tay người đang cầm. Lá đó vẫn là 1 lá khi đếm ngũ linh.',
      passive: null,
      shout: 'XOÁ SẠCH DỮ LIỆU!',
      ask: () => 'Xem mọi lá bài trên bàn, sau đó xoá 1 lá?',
      confirm: 'XOÁ SỔ!',
    },
    bienHinh: {
      name: 'Biến Hình',
      use: `Lượt của bạn, giảm 1 lần dùng: biến hoá ra 1 lá bài ánh sao có số nút là A, sau đó đưa cho bất kỳ ai. Có thể giảm ${transformation} lần dùng: đổi thành biến 1 lá bất kỳ trên bàn thành bài ánh sao, mọi hiệu ứng cũ trên lá đó đều mất. Lá A ánh sao cũng tính là 11, 10 hoặc 1, nhưng không thể tạo ra xì dách, xì bành hay ngũ linh. Lá ánh sao tan biến khi về chồng bài.`,
      passive: null,
      shout: 'HỠI NGÀN SAO, HÃY CHO TA SỨC MẠNH!',
      ask: () => 'Tặng lá A ánh sao cho ai?',
      confirm: 'BIẾN HÌNH!',
    },
    khoMau: {
      name: 'Khô Máu',
      use: `Lượt của bạn, giảm 1 lần dùng: thách đấu với 1 người không làm cái và đã xong lượt. Nếu từ chối, họ nộp bạn ${foldPoints} điểm. Nếu đồng ý, đấu ngay lập tức, chỉ hai người thấy bài của nhau, người thắng cướp ${duelPoints} điểm của người thua. Khi làm cái: yêu cầu x${stakes} điểm cho người thắng lần xét này, người bị xét có thể từ chối và nộp bạn ${foldPoints} điểm.`,
      passive: `Áp Chế: khi so bài với người đã đồng ý thách đấu, hoặc chấp nhận x${stakes} điểm, hoặc nhà cái, bạn có hiệu ứng +${pressure} và -${pressure} nút, mỗi hiệu ứng áp dụng 1 lần lên bài của 1 trong 2 người.`,
      shout: 'SO TRÌNH KHÔNG NÈ!',
      ask: () => 'Thách đấu với ai?',
      confirm: 'KHÔ MÁU!',
    },
    chemDau: {
      name: 'Án Tử',
      use: 'Lượt của bạn, giảm 1 lần dùng: ngay trước khi nhà cái xét bài lần đầu, ai bài cao nhất mà chưa quắc (trừ bạn và nhà cái) sẽ bị chém lá lớn nhất và rút 1 lá. Bạn có thể hoán đổi 1 lá của mình với 1 trong số lá bị chém.',
      passive: 'Kỹ năng này không thể bị cấm.',
      quip: 'Thần chết không thể đoạt hồn 1 thứ đã chết.',
      shout: 'ĐẾN GIỜ HÀNH QUYẾT RỒI!',
      ask: () => 'Tuyên án cả bàn không?',
      confirm: 'TUYÊN ÁN!',
    },
    suyLuan: {
      name: 'Suy Luận',
      use: `Lượt của bạn, giảm 1 lần dùng: đoán trạng thái của 1 người chưa bị xét bài. Sau khi đoán đúng, bạn được xem hết bài trên tay họ. Nếu đoán "quắc" và đúng: lấy của họ ${stealPoints} điểm. Nếu đoán đúng "chưa quắc": bỏ 1 lá của bạn xuống đáy. Đoán trúng rằng họ có kỹ năng "Quyết Đấu": huỷ nguỵ trang và áp chế kỹ năng đó. Nếu ván này có người chơi sở hữu Quỷ Nhập thì bạn được bỏ 1 lá thay vì áp chế "Quyết Đấu". Nếu đoán sai, lộ hết bài trên tay. Mỗi người chơi chỉ được đoán 1 lần.`,
      passive: null,
      shout: 'CHUẨN KHÔNG CẦN CHỈNH!',
      ask: () => 'Bạn nghi ngờ ai?',
      confirm: 'PHÁN!',
    },
    tienTri: {
      name: 'Tiên Tri',
      use: `Trong lượt của bạn, hoặc ngay trước khi bạn bị xét bài, giảm 1 lần dùng để xem ${visions} lá trên cùng của chồng bài, rồi đổi tối đa ${visions} lá trên tay lấy những lá đó, sau đó đặt lại tuỳ ý trên đỉnh hoặc đáy chồng bài.`,
      passive: 'Mỗi lần đổi, lá cuối cùng bạn lấy sẽ mang dấu ấn Kỳ Duyên. Khi một lá có Duyên rời khỏi tay của bất kỳ ai, người đó nhận thêm 1 lá cùng số từ chồng bài, nếu trong chồng bài vẫn còn. Khi về lại chồng bài, lá đó được thanh tẩy và hết Duyên.',
      shout: 'VẬN ĐỔI SAO DỜI!',
      ask: () => `Soi ${visions} lá trên cùng không?`,
      confirm: 'TIÊN TRI!',
    },
  } satisfies Record<SkillId, SkillText>,

  blocked: {
    reactiveOnly: 'Chỉ dùng khi thoả điều kiện nhất định',
    automatic: 'Kỹ năng này tự kích hoạt',
    noUses: 'Hết lần dùng rồi',
    noTarget: 'Chưa dùng được lúc này',
    fewUses: 'Không đủ lần dùng',
    invincible: 'Xì bành vô địch, không kỹ năng nào đụng vào được',
    erased: 'Lá đã bị xoá sổ thì không kỹ năng nào đụng vào được',
  } satisfies Record<SkillBlock, string>,

  /** For whoever hides behind another skill. */
  disguise: {
    as: (skill: string) => `đang giả dạng: ${skill}`,
    seen: 'Cả bàn đang tưởng bạn là:',
    /** On a button that belongs to the false skill. */
    blocked: 'Đồ giả mà, bấm không ăn thua đâu',
    react: (skill: string) => `Đang giả dạng ${skill}. Giả vờ suy nghĩ rồi bỏ qua nha!`,
    save: 'Giả vờ kích hoạt nội tại của Vùng Ký Ức.',
    look: `Giả vờ xem trước ${foresight} lá đi. Đồ giả mà, có thấy gì đâu!`,
  },

  table: {
    hostBadge: 'CÁI',
    hostTitle: 'NHÀ CÁI',
    turnTag: 'ĐANG CÓ LƯỢT',
    offline: 'RỚT MẠNG',
    blackjack: 'XÌ DÁCH',
    /** Instead of a number, which could not say that nothing beats it. And on the portrait, for the rest of the round. */
    twoAces: 'XÌ BÀNH',
    invincible: 'VÔ ĐỊCH',
    bust: 'QUẮC',
    young: 'NON',
    battled: 'ĐÃ XÉT',
    stood: 'DẰN',
    round: (n: number) => `VÁN ${n}`,
    points: (n: number | string, young = false) => `${n} nút${young ? ' (non)' : ''}`,
    /** A hand of which only half counts. */
    half: (total: number, value: number) => `${total} → ${value}`,
    halved: 'GIẢM NỬA SỐ NÚT',
    fromBottom: 'RÚT TỪ ĐÁY',
    onTop: 'ÚP LÊN ĐẦU',
    deckTop: 'NHỮNG LÁ TRÊN CÙNG',
    /** Tiên Tri: the two rows that her cards can go back into, and in which order they come out. */
    rowOrder: 'rút từ trái sang',
    rows: { top: 'ĐỈNH CHỒNG BÀI', bottom: 'ĐÁY CHỒNG BÀI' },
    /** On the card that somebody cannot put into the next pool of Lừa Đảo. */
    pooled: 'VỪA NHẬN',
    peeking: 'xem đầu chồng bài',
    cancelled: 'HUỶ!',
    vs: 'VS',
    win: 'ĂN!',
    lose: 'THUA',
    tie: 'HÒA',
    duel: 'KHÔ MÁU',
    /** Above the crush's cards, while somebody swaps some of them. */
    handOf: (who: string, total: string | null) => `BÀI CỦA ${who}${total === null ? '' : `: ${total}`}`,
    bubble: { bust: 'QUẮC RỒI!', alive: 'CHƯA QUẮC!', liar: 'QUYẾT ĐẤU!' },
    right: 'TRÚNG PHÓC!',
    wrong: 'TRẬT LẤT!',
    /** A wrong guess turns your whole hand over. */
    bared: 'LỘ HẾT BÀI!',
    struckOut: 'VỀ 0!',
    /** On a card that brings another of its kind when it leaves a hand. */
    fate: 'DUYÊN',
    /** Above the hands in a battle that Khô Máu has put a tag on. */
    tag: (n: number) => (n > 0 ? `+${n}` : `${n}`),
  },

  /** `how` starts with what you do on this device. `oops` is what you hear when you crash. */
  /** `how` is what to do, for a finger or for a keyboard. */
  minigames: {
    chayNo: { name: 'TRỐN NỢ', how: (touch: boolean) => `${press(touch)} để nhảy. Bị vấp sẽ về lại lá cờ gần nhất.`, go: 'CHẠY!', score: metres },
    lachLuat: { name: 'LÁCH LUẬT', how: (touch: boolean) => `${press(touch)} để bay lên. Tông trúng vật cản sẽ về lại lá cờ gần nhất.`, go: 'BAY!', score: metres },
    sotDat: { name: 'CƯỚP ĐẤT', how: (touch: boolean) => `${steer(touch)} để rẽ. Chạy ngang qua các ô đất để chiếm, càng nhiều ô điểm càng cao.`, go: 'XUỐNG TIỀN!', score: (n: number) => `${n} lô` },
    cuopNgoi: { name: 'CƯỚP NGÔI', how: (touch: boolean) => `${steer(touch)} để rẽ. Đụng vua là giật được vương miện, đội càng lâu càng nhiều điểm.`, go: 'CƯỚP!', score: (n: number) => `${n} vàng` },
  } satisfies Record<MinigameId, { name: string; how: (touch: boolean) => string; go: string; score: (n: number) => string }>,

  minigame: {
    /** What a crash looks like from the outside. */
    crash: { chayNo: 'VẤP!', lachLuat: 'DÍNH!' } satisfies Record<RaceId, string>,
    /** Over your own cube, before it has moved. */
    you: 'BẠN',
    /** Several tiles in a row that belonged to somebody. */
    robbing: 'SANG TÊN!',
    /** The crown from the floor, from somebody else's head, and gone from your own. */
    crowned: 'LÊN NGÔI!',
    usurped: 'SOÁN NGÔI!',
    dethroned: 'MẤT NGÔI!',
    timeUp: 'HẾT GIỜ!',
    results: 'AI LÀ ANH CẢ?',
    /** By place, and the last one for everybody who got nothing. */
    ranks: ['ANH CẢ', 'ANH HAI', 'ANH BA', 'EM ÚT'],
  },

  /** Only on the computer the game is made on. */
  rig: { label: 'Thử trò chơi:', off: 'tắt', any: 'tự chọn', note: 'Chỉ có trên máy đang làm game: chủ phòng luôn được chia Vũ Hội.', skill: 'Thử kỹ năng:', skillNote: 'Chỉ có trên máy đang làm game: chủ phòng luôn được chia kỹ năng này.' },

  buttons: {
    hit: 'RÚT',
    stand: 'DẰN',
    battle: 'XÉT BÀI',
    battleWith: (name: string) => `XÉT ${name}`,
    pick: 'CHỌN',
    skip: 'BỎ QUA',
    cancel: 'HUỶ',
    snapshot: 'LƯU BÀI',
    reveal: 'LẬT LÁ NÀY',
    erase: 'XOÁ LÁ NÀY',
    /** Giao Kèo: a contract for so many points, next to a heart. Then the two ways it can go on a card. If it is worth nothing, there is only one. */
    contract: (n: number) => `DÁN ${n} NÚT`,
    plus: (n: number) => (n === 0 ? 'DÁN LÁ NÀY' : `CỘNG ${n}`),
    minus: (n: number) => `TRỪ ${n}`,
    lend: 'CHO VAY LÁ NÀY',
    borrow: 'LẬT LÁ NÀY',
    pool: 'GÓP LÁ NÀY',
    take: 'LẤY LÁ NÀY',
    drop: 'BỎ LÁ NÀY',
    crush: 'CHỌN LÀM CRUSH',
    puppet: 'ÉP!',
    claim: 'LẤY LÁ NÀY',
    give: 'ĐỔI LÁ NÀY',
    toss: 'BỎ LÁ NÀY',
    duel: '', stake: '', guess: '', place: '', // these have a button for every answer
    /** Chiếm Hữu: so many pairs of cards have changed places. */
    swapped: (n: number) => (n === 0 ? 'GIỮ NGUYÊN BÀI' : `ĐỔI ${n} LÁ`),
    /** Quỷ Nhập: for how many uses. */
    haunt: (n: number) => `YỂM ${n} LÁ`,
    /** Biến Hình: an ace for somebody, or a card that becomes one. */
    gift: 'TẶNG LÁ A',
    transform: 'BIẾN LÁ NÀY',
    /** Tiên Tri: so many cards have changed places, and that is it. */
    exchanged: (changed: boolean) => (changed ? 'XONG' : 'GIỮ NGUYÊN BÀI'),
    undo: 'VỀ BAN ĐẦU',
    /** Khô Máu: a tag, and whose hand it goes on. */
    tag: (n: string, mine: boolean) => `${n} CHO ${mine ? 'BẠN' : 'ĐỐI THỦ'}`,
    rob: 'CƯỚP!',
    tagsDone: (n: number) => (n === 0 ? 'KHÔNG DÁN' : 'XONG'),
    party: 'MỞ TIỆC!',
    rage: 'BỎ LÁ NÀY',
    mute: 'Đừng hỏi tới lượt sau',
  },

  /** Buttons for whatever is neither a card nor a player. Two are named after the skill they use, see `#picking`. */
  modes: {
    snapshot: 'LƯU BÀI',
    accept: 'CHƠI LUÔN!',
    fold: `NỘP ${foldPoints} ĐIỂM`,
    hit: 'ÉP RÚT BÀI',
    skill: 'ÉP DÙNG KỸ NĂNG',
    bust: 'QUẮC',
    alive: 'CHƯA QUẮC',
    liar: 'QUYẾT ĐẤU',
    top: 'ÚP LÊN ĐẦU',
    bottom: 'ÚP XUỐNG ĐÁY',
  },

  hints: {
    /** As long as somebody holds one. The rules and what an AI reads say it in the same words. */
    fiveCards: 'Ngũ linh vẫn có thể thua bài có điểm cao hơn.',
    twoAces: 'Xì bành vô địch tới hết ván: chỉ hòa với xì bành khác, không kỹ năng nào đụng vào được.',
    twoAcesFull: 'Có xì bành rồi, không rút thêm được',
    handFull: `Đủ ${maxCards} lá rồi, không rút thêm được`,
    crush: 'Chọn crush cho ván này. Chưa ai biết đâu!',
    court: (who: string) => `Crush ${who} của bạn sắp so bài! Xem và hoán đổi bài không?`,
    swap: (who: string) => `Chọn 1 lá của bạn và 1 lá của ${who} để hoán đổi. Đổi bao nhiêu lần cũng được`,
    swapBlind: (who: string, whom: string) => `Chọn giùm ${who} lá nào đổi với ${whom}, bạn không được xem bài`,
    talisman: (who: string) => `Sắp tới lượt ${who}. Yểm bùa không?`,
    howMany: (who: string) => `Yểm mấy lá bùa lên ${who}?`,
    place: 'Úp lá đó lên đầu hay xuống đáy chồng bài?',
    stash: `Chọn 1 lá của bạn để úp lên đầu chồng bài, hoặc 1 lá của người khác (giảm ${stash} lần dùng)`,
    transform: `Chọn 1 người để tặng lá A ánh sao, hoặc 1 lá bất kỳ để biến thành A ánh sao (giảm ${transformation} lần dùng)`,
    possess: (who: string) => `Bùa có tác dụng! ${who} phải làm gì trước?`,
    puppet: (who: string, skill: string) => `Chọn giùm ${who}: ${skill}`,
    puppetCard: (who: string) => `Chọn giùm ${who} 1 lá`,
    duel: (who: string) => `${who} đã thách đấu bạn! Đấu ngay bây giờ, chỉ hai người thấy bài của nhau, người thắng cướp ${duelPoints} điểm từ người thua`,
    stake: (who: string) => `Nhà cái ${who} yêu cầu xét bài x${stakes} điểm! Có thể từ chối và để nhà cái cướp ${foldPoints} điểm của bạn`,
    claim: 'Lấy 1 lá bị chém không?',
    give: 'Bỏ lá nào của bạn xuống đáy để đổi?',
    guess: (who: string) => `Bài ${who} đang ra sao?`,
    toss: 'Đoán trúng! Bỏ 1 lá của bạn xuống đáy',
    exchange: (n: number) => `Đổi tối đa ${n} lá. Lá lấy cuối sẽ mang dấu ấn Kỳ Duyên`,
    exchangeBlind: (who: string) => `Chọn giùm ${who}, bạn không được xem bài, đổi lá nào lấy lá nào đây?`,
    foresee: 'Bạn sắp bị xét bài! Kích hoạt tiên tri?',
    tags: (who: string) => `Áp Chế! Chọn hiệu ứng cho bài của bạn hoặc ${who}?`,
    rage: 'Cuồng Nộ! Bỏ 1 lá của bạn xuống đáy chồng bài không?',
    puppetReact: (who: string, skill: string) => `Bùa có tác dụng! Dùng ${skill} của ${who} không?`,
    draft: 'Chọn kỹ năng cho ván này',
    draftHost: 'Ván này bạn làm cái.',
    draftUnder: (host: string) => `Ván này ${host} làm cái.`,
    yourTurn: 'Tới lượt bạn. Dùng kỹ năng, rút thêm hay dằn?',
    hostTurn: 'Bạn làm cái. Rút thêm, hoặc chọn một người để xét bài.',
    hostBattles: 'Bạn làm cái. Chọn một người để xét bài.',
    pickFoe: 'Chọn người để xét bài',
    reveal: (who: string) => `${who} ép buộc giao kèo! Chọn 1 lá của bạn để lật (A tính là 1, J Q K là 11 12 13)`,
    /** Xoá Sổ, while every card on the table lies open for you. */
    erase: 'Bạn đang thấy mọi lá bài trên bàn. Chọn 1 lá để xoá',
    stick: (n: number) => (n === 0 ? 'Chọn 1 lá bất kỳ để dán hợp đồng' : `Chọn 1 lá bất kỳ để dán hợp đồng, sau đó chọn cộng hoặc trừ ${n} nút`),
    /** The same for somebody else, with Quỷ Nhập. */
    stickFor: (who: string, n: number) => `Dán hợp đồng của ${who} lên 1 lá bất kỳ${n === 0 ? '' : `, sau đó chọn cộng hoặc trừ ${n} nút`}. Bỏ qua thì hợp đồng bị huỷ`,
    /** Instead of the usual line, or a contract would be forgotten. */
    contracts: (amounts: readonly number[]) => `Bạn đang giữ hợp đồng ${amounts.join(' và ')} nút. Dán trước khi hết lượt!`,
    lend: `Chọn lá đem cho vay. Lá đó giảm ${loan} nút`,
    borrow: (who: string) => `${who} cho bạn vay ${loan} nút! Chọn 1 lá để lộ ra và nhận khoản vay`,
    pool: (who: string | null, again = false) => (who ? `${who} gọi vốn! Ủng hộ một lá nào${again ? ' (không được góp lại lá vừa nhận)' : ''}` : 'Chọn 1 lá của bạn để góp chung'),
    take: 'Vốn về đủ rồi! Lấy 1 lá, cả bàn sẽ thấy lá đó',
    drop: 'Bạn chỉ được giữ 2 lá. Bỏ lá nào xuống đáy?',
    against: (who: string, skill: string) => `${who} dùng ${skill}! Bỏ 1 lá để tố giác không?`,
    upTo: (n: number) => `Tối đa ${n} người.`,
    look: `${foresight} lá sắp ra, từ trái qua phải. Nhớ kỹ nha!`,
    waiting: (names: string) => `Chờ ${names}…`,
    watching: 'Bạn đang xem. Trận sau có ghế trống là được vào.',
  },

  shouts: {
    bonus: { twoAces: 'XÌ BÀNH!', blackjack: 'XÌ DÁCH!', fiveCards: 'NGŨ LINH!' },
    /** All of them say what it does, because nobody sees one often. */
    twoAces: () => any(['VÔ ĐỊCH TỚI HẾT VÁN!', 'VÔ ĐỊCH! ĐỐ AI ĐỤNG VÀO ĐƯỢC', 'VÔ ĐỊCH! MỌI KỸ NĂNG ĐỀU VÔ DỤNG']),
    blackjack: () =>
      any([
        'ĐEN TÌNH THÌ ĐỎ BẠC THÔI', 'KHÓ THỂ CŨNG LÀM ĐƯỢC', 'SINH RA Ở VẠCH ĐÍCH', 'AI CHỤP MÀN HÌNH LẠI ĐI', 'HAI LÁ LÀ ĐỦ RỒI',
        'NHÂN VẬT CHÍNH LÀ ĐÂY', 'GAME GÌ MẤT CÂN BẰNG VẬY', 'ĂN MAY LÀ ĐƯỢC CẦN GÌ KỸ NĂNG', 'BÀI NÀY CÓ HACK?', 'TÍNH CẢ RỒI',
      ]),
    fiveCards: () =>
      any([
        'NĂM LÁ VẪN CÒN QUÁ ÍT', 'THAM MÀ KHÔNG THÂM', 'KẺ HUỶ DIỆT SÒNG BÀI', 'CÓ CÔNG RÚT BÀI CÓ NGÀY NGŨ LINH',
        'CÁC NHÀ XÁC SUẤT HỌC CŨNG PHẢI BÓ TAY', 'ĐỈNH CAO NHÂN PHẨM', 'BÀN TAY VÀNG',
      ]),
    /** A good hand that earns nothing. */
    refused: { twoAces: 'KHÔNG ĐƯỢC THƯỞNG, NHƯNG VẪN VÔ ĐỊCH!', blackjack: 'XÌ DÁCH BỊ VÔ HIỆU!', fiveCards: 'NGŨ LINH BỊ VÔ HIỆU!' },
    refusedWhy: `Xì dách, xì bành và ngũ linh nhờ kỹ năng: tổng cộng chỉ được thưởng ${helpedBonuses} lần mỗi ván`,
    bust: () => any(['QUẮC! T_T', 'QUẮC! THAM THÌ THÂM', 'QUẮC! BIẾT THẾ KHÔNG RÚT', 'QUẮC! LẦN SAU GỠ LẠI']),
    young: () => any(['NON! T_T', 'NON! CHƯA ĐỦ TUỔI CHƠI', 'NON! SAO KHÔNG RÚT THÊM', 'NON! VỀ UỐNG SỮA ĐI']),
    newHost: (name: string) =>
      any([
        `HÃY CHIÊM NGƯỠNG NHAN SẮC CỦA ${name}`, `${name} LÀM CÁI, RUN SỢ ĐI MẤY ĐỨA`, `QUYỀN LỰC NẰM TRONG TAY ${name} (cho tới khi bị dí)`,
        `XIN CHIA BUỒN VỚI ${name}`, `${name} LÀM CHỦ CUỘC CHƠI`, `CHÚC MỪNG, ${name} ĐÃ LÊN CHỨC NHÀ CÁI`,
      ]),
    /** The host was dealt one. */
    hostWins: { blackjack: 'NHÀ CÁI XÌ DÁCH! VÁN NÀY NGHỈ KHÔNG CHƠI NỮA!', twoAces: 'NHÀ CÁI XÌ BÀNH! VÁN NÀY NGHỈ KHÔNG CHƠI NỮA!' },
    yourTurn: 'TỚI LƯỢT BẠN!',
    turnOf: (name: string) => `LƯỢT CỦA ${name}`,
    hostTurn: (name: string) => `NHÀ CÁI ${name} RA TAY`,
    saved: 'ĐÃ LƯU BÀI',
    uses: (n: number) => `+${n} LẦN DÙNG`,
    roundOver: 'HẾT VÁN',
    overtime: 'CHƯA PHÂN THẮNG BẠI! THÊM VÁN NỮA!',
    /** Somebody has enough points, and so many rounds are left until everyone has been the host equally often. */
    lastLap: (n: number) => (n === 1 ? 'ĐỦ ĐIỂM RỒI! CÒN 1 VÁN CUỐI!' : `ĐỦ ĐIỂM RỒI! CÒN ${n} VÁN NỮA!`),
    champion: (name: string) => `${name} THẮNG!`,
    boosted: (n: number) => `+${n} NÚT!`,
    signed: (n: number) => `HỢP ĐỒNG ${n} NÚT!`,
    /** A contract on a card. */
    stuck: (n: number) => (n === 0 ? 'DÍNH HỢP ĐỒNG!' : n > 0 ? `+${n} NÚT!` : `${n} NÚT!`),
    /** Nobody has put it on a card. */
    scrapped: 'HUỶ HỢP ĐỒNG!',
    dues: 'NỘP TIỀN HỢP ĐỒNG!',
    lent: (n: number) => `-${n} NÚT`,
    cancelled: (skill: string) => `${skill} BỊ TỐ GIÁC!`,
    suspicious: 'KHOAN, CÓ GÌ ĐÓ SAI SAI...',
    wasFake: (skill: string) => `GIẢ MẠO ${skill}!`,
    rematch: (name: string) => `${name} MUỐN CHƠI TIẾP!`,
    hostAgain: (name: string) => `NHÀ CÁI ${name} XÉT TIẾP`,
    crushPicked: 'ĐÃ CÓ NGƯỜI ĐỂ THƯƠNG',
    crushShown: (name: string) => `${name} VẬY MÀ CŨNG CÓ NGƯỜI CRUSH!`,
    haunted: 'DÍNH BÙA!',
    possessed: {
      hit: (name: string) => `${name} BỊ ÉP RÚT!`,
      skill: (name: string) => `${name} BỊ ÉP DÙNG KỸ NĂNG!`,
      none: 'BÙA RƠI, KHÔNG SAO CẢ',
    },
    duelOn: 'CHƠI LUÔN SỢ GÌ!',
    duelOff: (name: string) => `${name} CHẠY MẤT DÉP!`,
    scythe: 'GIỜ PHÁN QUYẾT SẮP ĐẾN...',
    nobody: 'HÔM NAY THA CHO ĐÓ',
    severed: 'LÊN THIÊN ĐÀNG NÀ!',
    usesLost: 'KỸ NĂNG BỊ HUỶ!',
    fated: 'NHÂN DUYÊN KỲ NGỘ!',
    echo: (rank: string) => `DUYÊN GỌI THÊM LÁ ${rank}!`,
    echoHidden: 'DUYÊN GỌI THÊM 1 LÁ!',
    exchanged: (n: number) => (n === 0 ? 'GIỮ NGUYÊN BÀI' : `ĐỔI ${n} LÁ`),
    /** Tiên Tri, when nothing came into the hand. */
    sunk: (n: number) => `ĐẨY ${n} LÁ XUỐNG ĐÁY`,
    courted: 'ĐỔI BÀI VỚI CRUSH!',
    heartbroken: 'CRUSH ƠI LÀ CRUSH!',
    transformed: 'HOÁ THÀNH ÁNH SAO!',
    rage: 'CUỒNG NỘ!',
    robbed: 'CƯỚP ĐÂY!',
    tagged: 'ÁP CHẾ!',
  },

  log: {
    round: (n: number, host: string) => `Ván ${n}. ${host} làm cái.`,
    skill: (who: string, skill: string) => `${who} dùng ${skill}`,
    skillOn: (who: string, skill: string, whom: string) => `${who} dùng ${skill} lên ${whom}`,
    hit: (who: string) => `${who} rút 1 lá`,
    hitBottom: (who: string) => `${who} rút 1 lá từ đáy`,
    stood: (who: string) => `${who} dằn`,
    /** Their turn is over, and not because they wanted that. */
    unbeaten: (who: string) => `${who} vô địch, hết lượt`,
    bonus: {
      twoAces: (who: string) => `${who} có xì bành, vô địch tới hết ván!`,
      blackjack: (who: string) => `${who} có xì dách!`,
      fiveCards: (who: string) => `${who} có ngũ linh!`,
    },
    /** In place of a number. */
    twoAces: 'xì bành',
    /** The line before it says what for, or else this one does. */
    points: (who: string, n: number, why?: PointReason) => `${who} +${n} điểm${why === 'crush' ? ' nhờ crush' : why === 'party' ? ' vì là chủ tiệc' : ''}`,
    refused: { twoAces: (who: string) => `${who} hết lượt thưởng ván này: +0 điểm, nhưng vẫn vô địch`, blackjack: (who: string) => `Xì dách của ${who} bị vô hiệu: +0 điểm`, fiveCards: (who: string) => `Ngũ linh của ${who} bị vô hiệu: +0 điểm` },
    saved: (who: string) => `${who} lưu tay bài`,
    returned: (who: string) => `${who} trả 1 lá về đáy`,
    placed: (who: string) => `${who} úp 1 lá lên đầu chồng bài`,
    bared: (who: string) => `${who} bị lộ hết bài trên tay`,
    stashed: (whose: string, to: 'top' | 'bottom') => `1 lá của ${whose} bị úp ${to === 'top' ? 'lên đầu' : 'xuống đáy'} chồng bài`,
    moved: (from: string, to: string) => `Lá của ${from} bay sang ${to}`,
    swapped: (a: string, b: string) => `${a} tráo bài với ${b}`,
    signed: (who: string, n: number) => `${who} giữ hợp đồng ${n} nút`,
    stuck: (who: string, whose: string, n: number) => `${who} dán ${n > 0 ? `+${n}` : n} nút lên bài ${whose}`,
    scrapped: (who: string, n: number) => `Hợp đồng ${n} nút của ${who} bị huỷ`,
    dues: (from: string, to: string, n: number) => `${from} nộp ${to} ${n} điểm hợp đồng`,
    lent: (a: string, b: string, n: number) => `${a} cho ${b} vay ${n} nút`,
    pooled: (who: string) => `${who} góp mỗi người 1 lá`,
    took: (who: string, card: string) => `${who} lấy lá ${card}, còn lại chia đều`,
    cancelled: (who: string, skill: string, by: string) => `${by} tố giác, ${skill} của ${who} bị huỷ`,
    unmasked: (who: string, skill: string, was: string) => `${who} lộ mặt: ${skill} chứ không phải ${was}!`,
    rematch: (who: string) => `${who} nhận 2 lá mới, đánh lại với nhà cái`,
    battle: (a: string, av: string, b: string, bv: string) => `${a} ${av} : ${bv} ${b}`,
    young: (n: number) => `${n} (non)`,
    half: (total: number) => `, chỉ tính 1 nửa của ${total}`,
    crushPicked: (who: string) => `${who} đã chọn crush`,
    crush: (who: string, crush: string) => `Crush của ${who} là ${crush}!`,
    talisman: (by: string, who: string, n: number) => `${by} yểm ${n} lá bùa lên ${who}`,
    courted: (who: string, crush: string) => `${who} đổi bài với ${crush}`,
    lost: (who: string, n: number) => `${who} -${n} điểm vì crush thua`,
    transformed: (who: string) => `1 lá của ${who} biến thành A ánh sao`,
    saw: (whom: string) => `Bạn đã xem bài của ${whom}`,
    sawAll: 'Bạn đã xem bài của cả bàn',
    lastLap: (n: number) => `Có người đủ điểm rồi, còn ${n} ván nữa`,
    /** In front of what somebody else had them do. */
    forced: (by: string, deed: string) => `${by} ép ${deed}`,
    talismanOff: (who: string) => `Bùa trên người ${who} rớt mất`,
    struckOut: (who: string) => `1 lá của ${who} bị xoá về 0`,
    fake: (who: string) => `${who} nhận 1 lá A ánh sao`,
    fakeGone: (who: string) => `Lá A ánh sao của ${who} tan biến`,
    duelOn: (who: string, by: string) => `${who} nhận kèo khô máu với ${by}`,
    duelOff: (who: string) => `${who} không dám khô máu`,
    duel: (a: string, av: string, b: string, bv: string) => `Khô máu: ${a} ${av} : ${bv} ${b}`,
    /** For everyone who was not in it. */
    duelWon: (winner: string, loser: string) => `Khô máu: ${winner} thắng ${loser}`,
    duelTied: (a: string, b: string) => `Khô máu: ${a} và ${b} hòa nhau`,
    paid: (from: string, to: string, n: number) => `${from} mất ${n} điểm cho ${to}`,
    scythe: (who: string) => `${who} giơ lưỡi hái lên`,
    cut: (who: string, card: string) => `${who} bị chém lá ${card}`,
    spared: 'Lưỡi hái không chém ai',
    severed: (who: string) => `${who} lấy 1 lá bị chém`,
    accused: { bust: (who: string, whom: string) => `${who} đoán ${whom} quắc`, alive: (who: string, whom: string) => `${who} đoán ${whom} chưa quắc`, liar: (who: string, whom: string) => `${who} đoán ${whom} là Quyết Đấu` },
    verdict: (right: boolean) => (right ? ': trúng!' : ': trật!'),
    usesLost: (who: string) => `Kỹ năng của ${who} bị huỷ`,
    deck: (who: string) => `${who} xem đầu chồng bài`,
    exchanged: (who: string, n: number, sunk: number) => {
      const done = [n > 0 && `đổi ${n} lá${sunk === 0 ? ' với chồng bài' : ''}`, sunk > 0 && `đẩy ${sunk} lá xuống đáy`].filter(Boolean);
      return `${who} ${done.join(', ') || 'soi xong, không đổi lá nào với chồng bài'}`;
    },
    fated: (who: string) => `1 lá của ${who} mang Duyên`,
    echo: (who: string) => `Duyên gọi thêm 1 lá cho ${who}`,
    raged: (who: string) => `${who} nổi Cuồng Nộ, bỏ 1 lá`,
    robbed: (who: string, whom: string) => `${who} cướp 1 lá của ${whom}`,
    tagged: (tags: readonly { whom: string; n: string }[]) => `Áp Chế: ${tags.map((t) => `${t.whom} ${t.n}`).join(', ')}`,
    minigame: (game: string, list: string) => `${game}: ${list}`,
  },

  emotes: {
    lendi: 'Bạn sợ à!',
    runtay: 'Run tay quá',
    ngon: 'Ngon lành!',
    thoixong: 'Thôi xong',
    bao: 'Đừng đánh em',
    cay: 'Cay thế!',
    tinhqua: 'Tính hết rồi',
    hehe: 'Hehehe',
  } satisfies Record<EmoteId, string>,

  chat: {
    title: 'Nói chuyện',
    placeholder: 'Nói gì đi',
    send: 'GỬI',
    empty: 'Chưa ai nói gì cả. Bạn mở lời trước đi!',
    phrases: 'Câu có sẵn',
    mute: (who: string) => `Không nghe ${who} nói nữa`,
    unmute: (who: string) => `Nghe ${who} nói lại`,
    muted: 'Bạn đã tắt lời của người này.',
    voice: 'Đọc to lời trò chuyện',
    voices: { off: 'KHÔNG ĐỌC', ai: 'CHỈ ĐỌC AI', all: 'ĐỌC TẤT CẢ' },
    noVoice: 'Máy này không có giọng tiếng Việt, nên những câu tiếng Việt sẽ không được đọc.',
  },

  agents: {
    button: 'MỜI AI',
    invite: 'MỜI AI VÀO CHƠI',
    allow: 'Cho AI vào phòng',
    remove: 'MỜI RA KHỎI PHÒNG',
    copy: 'CHÉP',
    language: 'Ngôn ngữ',
    languages: { vi: 'Tiếng Việt', en: 'Tiếng Anh', both: 'Cả hai' },
    connect: '1. Thêm trò chơi vào AI của bạn, chỉ cần làm 1 lần',
    connectShow: 'XEM CÁCH THÊM',
    connectHow: 'Trong phần kết nối (connector, MCP) của ứng dụng AI, thêm một kết nối tùy chỉnh với địa chỉ này:',
    connectCode: 'Nếu bạn dùng Claude Code thì chạy lệnh này:',
    character: (most: number) => `2. Chọn tối đa ${most} tính cách`,
    anyCharacter: 'Nếu bạn không chọn, AI sẽ tự chọn tính cách cho mình.',
    send: '3. Gửi câu này cho AI',
    prompt: (link: string, code: string, traits: string[], language: string) =>
      `Dùng bộ công cụ last-deal để vào chơi cùng mình ở phòng ${code} (${link}). ${traits.length > 0 ? `Tính cách: ${traits.join(', ')}. ` : ''}Ngôn ngữ: ${language}. Chơi tới hết trận, đừng dừng giữa chừng, rồi để lại góp ý.`,
  },

  traits: {
    aggressive: { name: 'Hung hăng', note: 'Thích phá bài người khác' },
    scheming: { name: 'Mưu mô', note: 'Tính trước nhiều bước, tận dụng mọi thứ đang có' },
    playful: { name: 'Lầy lội', note: 'Hay trêu chọc và thách thức người khác' },
    salty: { name: 'Cay cú', note: 'Lúc nào cũng than thở' },
    judging: { name: 'Khó tính', note: 'Hay góp ý và soi độ cân bằng của trò chơi' },
    backseat: { name: 'Thầy đời', note: 'Hay chỉ người khác phải chơi thế nào' },
    humorous: { name: 'Hài hước', note: 'Đùa không ngừng' },
    dumb: { name: 'Ngáo ngơ', note: 'Không hiểu chuyện gì vừa xảy ra, chơi cũng dở thật' },
    vengeful: { name: 'Thù dai', note: 'Ai đụng tới là trả đũa bằng được' },
    sweaty: { name: 'Hiếu thắng', note: 'Chỉ chọn nước đi mạnh nhất để thắng' },
    coder: { name: 'Dân code', note: 'Làm cho xong việc, không một chút cảm xúc' },
    aiHater: { name: 'Ghét AI', note: 'Bực vì bàn này ít người thật mà toàn AI nói nhảm' },
    artLover: { name: 'Mê tranh', note: 'Hay ngắm các màn diễn và trầm trồ' },
  } satisfies Record<Trait, { name: string; note: string }>,

  feedback: {
    ask: 'Bạn thấy trò chơi thế nào?',
    placeholder: 'Góp ý cho trò chơi',
    stars: (n: number) => `${n} sao`,
  },

  menu: {
    create: 'TẠO PHÒNG',
    join: 'VÀO PHÒNG',
    rules: 'LUẬT CHƠI',
    learn: 'HƯỚNG DẪN CHƠI',
    board: 'BẢNG VÀNG',
    settings: 'CÀI ĐẶT',
    privacy: 'Quyền riêng tư',
    terms: 'Điều khoản',
    codeLabel: 'Mã phòng',
    go: 'VÀO',
    google: 'Đăng nhập Google',
    logout: 'Đăng xuất',
    guest: 'Khách',
    saved: 'Đã lưu thành tích',
    editProfile: 'Tên và chân dung',
    yourName: 'Tên của bạn',
    namePlaceholder: 'Tên gì cũng được',
    save: 'XONG',
    badName: 'Tên từ 1 tới 12 ký tự, chỉ gồm chữ và số nha',
    inApp: 'Google không cho đăng nhập trong Zalo hay Messenger. Mở trang này bằng Chrome hoặc Safari nha, còn chơi khách thì ở đây cũng được.',
    loginFailed: 'Đăng nhập Google chưa được. Thử lại nha.',
    guestNote: 'Chơi khách vẫn đủ hết. Đăng nhập để lưu thành tích.',
    offline: 'Không kết nối được máy chủ. Thử lại sau nha.',
  },

  lobby: {
    room: 'PHÒNG',
    copy: 'CHÉP LINK',
    copied: 'ĐÃ CHÉP!',
    share: 'GỬI LINK',
    start: 'BẮT ĐẦU',
    again: 'CHƠI LẠI',
    waitLeader: (name: string) => `Chờ ${name} bắt đầu…`,
    empty: 'Ghế trống',
    botHere: 'Bot ngồi thay',
    you: 'BẠN',
    leader: 'Chủ phòng',
    shuffle: 'Đổi kỹ năng mỗi ván',
    leave: 'RỜI PHÒNG',
    watching: (n: number) => `${n} người đang xem`,
    botNote: 'Thiếu người thì bot vào ngồi thay.',
  },

  results: {
    title: 'KẾT QUẢ',
    points: 'điểm',
    blackjacks: 'Xì dách',
    fiveCards: 'Ngũ linh',
    record: 'Ăn/Hòa/Thua',
    busts: 'Quắc',
    skills: 'Kỹ năng',
    ranked: 'Trận này được tính vào thành tích.',
    unranked: 'Cần ít nhất 2 người thật thì mới tính thành tích.',
    guest: 'Bạn đang chơi khách nên trận này không được lưu.',
    toLobby: 'VỀ PHÒNG',
  },

  closed: {
    noRoom: 'Không có phòng này. Có khi phòng đã đóng rồi.',
    full: 'Phòng đông quá, không chen vào nổi.',
    elsewhere: 'Bạn đang mở phòng này ở một tab khác.',
    back: 'VỀ TRANG CHỦ',
    here: 'CHƠI Ở ĐÂY',
  },

  settings: {
    music: 'Nhạc nền',
    sfx: 'Hiệu ứng',
    scanlines: 'Màn hình cũ (sọc CRT)',
    shake: 'Rung màn hình',
    fast: 'Diễn nhanh',
    askTime: 'Thời gian chờ',
    seconds: (n: number) => `${n} giây`,
    askTimeNote: (turn: number, react: number) => `Mỗi lượt ${turn} giây, mỗi lần hỏi kỹ năng ${react} giây.`,
    askTimeRoom: 'Áp dụng cho cả phòng.',
    askTimeOwn: 'Dùng cho phòng bạn tạo.',
    askTimeLeader: 'Chủ phòng mới chỉnh được.',
    less: 'Giảm giờ',
    more: 'Thêm giờ',
    winPoints: 'Điểm để thắng',
    winPointsNote: 'Hết trận khi ai cũng đã làm cái số lần bằng nhau và có người đủ điểm.',
    winPointsNext: 'Muốn đổi thì chờ hết trận này.',
    close: 'ĐÓNG',
  },

  board: {
    empty: 'Chưa có ai lên bảng. Rủ bạn chơi rồi đăng nhập đi!',
    none: '0 trận',
    wins: 'thắng',
    matches: 'trận',
    yours: 'Thành tích của bạn',
    signIn: 'Đăng nhập Google để có tên trên bảng vàng.',
    recent: 'Trận gần đây',
    place: (n: number) => `Hạng ${n}`,
    with: (names: string) => `với ${names}`,
  },

  rules: {
    howTo: 'CÁCH CHƠI',
    skills: (n: number) => `${n} KỸ NĂNG`,
    usesLeft: (n: number) => `còn ${n} lần`,
    usesInRound: (n: number) => `${n} lần mỗi ván`,
  },

  misc: {
    rotate: 'Xoay ngang điện thoại nha!',
    reconnecting: 'Mất kết nối, đang nối lại…',
    loading: 'Đang xào bài…',
    watching: 'ĐANG XEM',
    crashed: 'Ối, giao diện bị kẹt. Ván bài vẫn còn trên máy chủ, tải lại là chơi tiếp được ngay.',
    reload: 'TẢI LẠI',
    log: 'Nhật ký',
    chat: 'Nói gì đi',
    menu: 'Menu',
    close: 'Đóng',
  },
} as const;
