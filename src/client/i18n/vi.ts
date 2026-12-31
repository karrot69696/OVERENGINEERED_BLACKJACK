/** Every word the player reads. Numbers of the game come from its rules, so a text can never disagree with them. */
import { DEFAULT_RULES, HALF_LIMIT, type MinigameId, type RaceId, type SkillBlock, type SkillId } from '../../engine/index.ts';
import type { Trait } from '../../protocol/agents.ts';
import type { EmoteId } from '../../protocol/messages.ts';

const { crushPoints, duelPoints, echo, foldPoints, foresight, helpedBonuses, loan, maxCards, minigameMs, minigamePoints, partyPoints, pressure, restock, robbery, stakes, stealPoints, visions } = DEFAULT_RULES;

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
      use: `Lượt của bạn, giảm 1 lần dùng: trả 1 lá trên tay về đáy chồng bài. Bạn có thể đạt được Xì dách và Ngũ linh nhờ kỹ năng này (và một số kỹ năng tương tự), mỗi loại ${helpedBonuses} lần mỗi ván.`,
      passive: `Đầu lượt được +${restock.player} lần dùng. Làm nhà cái thì +${restock.host}.`,
      shout: 'SẮT VỤN HOÁ VÀNG!',
      ask: () => 'Chọn 1 lá để trả về đáy chồng bài',
      confirm: 'TRẢ LÁ NÀY',
    },
    hackNao: {
      name: 'Giao Kèo',
      use: 'Lượt của bạn, giảm 1 lần dùng: chọn 2 người, mỗi người lật 1 lá cho cả bàn xem. Bạn chọn 1 trong 2 lá, lá đó được cộng X nút. X bằng chênh lệch điểm của hai lá đã lật. Lá A tính là 1, J Q K được tính là 11 12 13.',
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
      passive: `Có thể lưu bài trên tay khi tới lượt của người khác và mỗi khi số nút của bạn thay đổi. Khi quay ngược bài ở ngoài lượt, bạn được +${echo} lần dùng (chỉ được cộng 1 lần mỗi ván).`,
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
      use: 'Lượt của bạn, giảm 1 lần dùng: úp 1 lá trên tay lên đầu chồng bài như một món quà nhỏ cho người rút kế tiếp.',
      passive: 'Bạn luôn rút bài từ dưới đáy chồng bài.',
      shout: 'CẨN THẬN KHI RÚT BÀI NHA!',
      ask: () => 'Chọn 1 lá để úp lên đầu chồng bài',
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
      use: 'Lượt của bạn, giảm 1 lần dùng: rủ người khác góp vốn, còn mấy lần dùng thì rủ được mấy người. Bạn và họ cùng úp 1 lá ra giữa bàn. Bạn xem hết rồi lấy 1 lá, lật cho cả bàn thấy. Những lá còn lại xào lên, chia lại cho mỗi người 1 lá.',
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
      use: `Tự kích hoạt khi bạn thua hoặc hòa nhà cái, giảm 1 lần dùng: bỏ hết bài cũ, nhận 2 lá mới, đi thêm 1 lượt, ván này nhà cái phải xét bài của bạn lần nữa. Lần đó chỉ tính một nửa số nút của bạn, làm tròn xuống (đến ${HALF_LIMIT} nút vẫn chưa quắc).`,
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
      use: 'Lượt của bạn, giảm 1 lần dùng: hoán đổi 1 lá với crush, mỗi người tự chọn lá cần đổi. Cả bàn đều thấy được lá bạn nhận được.',
      passive: `Đầu ván chọn 1 crush, mọi người chưa được biết. Khi crush thắng nhà cái: bạn +${crushPoints} điểm. Khi crush thua mà bạn chưa bị xét bài: bạn đổi 1 lá với crush. Mỗi hiệu ứng chỉ kích hoạt một lần mỗi ván.`,
      shout: 'CẬU LÀ CỦA TỚ, CỦA TỚ!',
      ask: () => 'Đưa lá nào cho crush?',
      confirm: 'ĐƯA LÁ NÀY',
    },
    quyNhap: {
      name: 'Quỷ Nhập',
      use: 'Trong lượt của bạn, hoặc ngay trước lượt của người khác, giảm 1 lần dùng để yểm bùa lên 1 người. Tới lượt họ, bạn quyết định việc đầu tiên họ phải làm: rút bài hoặc dùng kỹ năng. Nếu kỹ năng của họ thoả điều kiện và có thể kích hoạt, bạn chiếm quyền điều khiển và được dùng kỹ năng đó theo ý mình. Sau đó huỷ lá bùa đã yểm lên họ.',
      passive: null,
      quip: 'Không thể nhập hồn một kẻ đoạt hồn.',
      shout: 'NGOAN, NGHE LỜI NÀO!',
      ask: () => 'Yểm bùa lên ai?',
      confirm: 'YỂM BÙA!',
    },
    xoaSo: {
      name: 'Xoá Sổ',
      use: 'Lượt của bạn, giảm 1 lần dùng: chọn 1 lá trên tay của bất kỳ ai. Tới hết ván lá đó được tính là 0 nút, nhưng vẫn là 1 lá khi đếm ngũ linh.',
      passive: null,
      shout: 'XOÁ SẠCH DỮ LIỆU!',
      ask: () => 'Chọn 1 lá bất kỳ trên bàn để xoá về 0',
      confirm: 'XOÁ LÁ NÀY',
    },
    bienHinh: {
      name: 'Biến Hình',
      use: 'Lượt của bạn, giảm 1 lần dùng: biến hoá ra 1 lá bài ánh sao có số nút là A, sau đó đưa cho bất kỳ ai. Lá A ánh sao cũng tính là 11, 10 hoặc 1, nhưng không được tính vào số lượng bài khi xét xì dách, ngũ linh. Lá ánh sao tan biến khi về chồng bài.',
      passive: null,
      shout: 'HỠI NGÀN SAO, HÃY CHO TA SỨC MẠNH!',
      ask: () => 'Tặng lá A ánh sao cho ai?',
      confirm: 'BIẾN HÌNH!',
    },
    khoMau: {
      name: 'Khô Máu',
      use: `Lượt của bạn, giảm 1 lần dùng: thách đấu với 1 người không làm cái. Nếu từ chối, họ nộp bạn ${foldPoints} điểm. Nếu đồng ý, đấu vào cuối ván, người thắng cướp ${duelPoints} điểm của người thua. Khi làm cái: yêu cầu x${stakes} điểm cho người thắng lần xét này, người bị xét có thể từ chối và nộp bạn ${foldPoints} điểm.`,
      passive: `Áp Chế: khi so bài với người đã đồng ý thách đấu, bạn có hiệu ứng +${pressure} và -${pressure} nút, mỗi hiệu ứng áp dụng 1 lần lên bài của 1 trong 2 người.`,
      shout: 'SO TRÌNH KHÔNG NÈ!',
      ask: () => 'Thách đấu với ai?',
      confirm: 'KHÔ MÁU!',
    },
    chemDau: {
      name: 'Án Tử',
      use: 'Lượt của bạn, giảm 1 lần dùng: ngay trước khi nhà cái xét bài lần đầu, ai bài cao nhất mà chưa quắc (trừ bạn và nhà cái) sẽ bị chém lá lớn nhất và rút 1 lá. Bạn có thể hoán đổi 1 lá của mình với 1 trong số lá bị chém.',
      passive: null,
      quip: 'Thần chết không thể đoạt hồn 1 thứ đã chết.',
      shout: 'ĐẾN GIỜ HÀNH QUYẾT RỒI!',
      ask: () => 'Tuyên án cả bàn không?',
      confirm: 'TUYÊN ÁN!',
    },
    suyLuan: {
      name: 'Suy Luận',
      use: `Lượt của bạn, giảm 1 lần dùng: đoán trạng thái của 1 người chưa bị xét bài. Nếu đoán "quắc" và đúng: lấy của họ ${stealPoints} điểm. Nếu đoán đúng "chưa quắc": bỏ 1 lá của bạn xuống đáy. Đoán trúng rằng họ có kỹ năng "Quyết Đấu": huỷ nguỵ trang và áp chế kỹ năng đó. Nếu ván này có người chơi sở hữu Quỷ Nhập thì bạn được bỏ 1 lá thay vì áp chế "Quyết Đấu". Nếu đoán sai, lộ 1 lá trên tay. Mỗi người chơi chỉ được đoán 1 lần.`,
      passive: null,
      shout: 'CHUẨN KHÔNG CẦN CHỈNH!',
      ask: () => 'Bạn nghi ngờ ai?',
      confirm: 'PHÁN!',
    },
    tienTri: {
      name: 'Tiên Tri',
      use: `Trong lượt của bạn, hoặc ngay trước khi bạn bị xét bài, giảm 1 lần dùng để xem ${visions} lá trên cùng của chồng bài, rồi đổi tối đa ${visions} lá trên tay lấy những lá đó, sau đó đặt lại đầu chồng bài.`,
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
    bust: 'QUẮC',
    battled: 'ĐÃ XÉT',
    stood: 'DẰN',
    round: (n: number) => `VÁN ${n}`,
    points: (n: number | string) => `${n} nút`,
    /** A hand of which only half counts. */
    half: (total: number, value: number) => `${total} → ${value}`,
    halved: 'GIẢM NỬA SỐ NÚT',
    fromBottom: 'RÚT TỪ ĐÁY',
    onTop: 'ÚP LÊN ĐẦU',
    deckTop: 'NHỮNG LÁ TRÊN CÙNG',
    peeking: 'xem đầu chồng bài',
    cancelled: 'HUỶ!',
    vs: 'VS',
    win: 'ĂN!',
    lose: 'THUA',
    tie: 'HÒA',
    /** Above the cards that Tiên Tri sorts. */
    duel: 'KHÔ MÁU',
    bubble: { bust: 'QUẮC RỒI!', alive: 'CHƯA QUẮC!', liar: 'QUYẾT ĐẤU!' },
    right: 'TRÚNG PHÓC!',
    wrong: 'TRẬT LẤT!',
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
    boost: 'CỘNG LÁ NÀY',
    lend: 'CHO VAY LÁ NÀY',
    borrow: 'LẬT LÁ NÀY',
    pool: 'GÓP LÁ NÀY',
    take: 'LẤY LÁ NÀY',
    drop: 'BỎ LÁ NÀY',
    crush: 'CHỌN LÀM CRUSH',
    trade: 'ĐƯA LÁ NÀY',
    puppet: 'ÉP!',
    claim: 'LẤY LÁ NÀY',
    give: 'ĐỔI LÁ NÀY',
    toss: 'BỎ LÁ NÀY',
    expose: 'LẬT LÁ NÀY',
    duel: '', stake: '', guess: '', // these have a button for every answer
    /** Tiên Tri: so many cards have changed places, and that is it. */
    exchanged: (n: number) => (n === 0 ? 'GIỮ NGUYÊN BÀI' : 'XONG'),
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
  },

  hints: {
    handFull: `Đủ ${maxCards} lá rồi, không rút thêm được`,
    crush: 'Chọn crush cho ván này. Chưa ai biết đâu!',
    trade: (who: string | null) => (who ? `${who} đòi tráo bài với bạn! Chọn 1 lá để đưa` : 'Chọn 1 lá để đưa cho crush'),
    talisman: (who: string) => `Sắp tới lượt ${who}. Yểm bùa không?`,
    possess: (who: string) => `Bùa có tác dụng! ${who} phải làm gì trước?`,
    puppet: (who: string, skill: string) => `Chọn giùm ${who}: ${skill}`,
    puppetCard: (who: string) => `Chọn giùm ${who} 1 lá`,
    duel: (who: string) => `${who} đã thách đấu bạn! Trận đấu diễn ra vào cuối ván, người thắng cướp ${duelPoints} điểm từ người thua`,
    stake: (who: string) => `Nhà cái ${who} yêu cầu xét bài x${stakes} điểm! Có thể từ chối và để nhà cái cướp ${foldPoints} điểm của bạn`,
    claim: 'Lấy 1 lá bị chém không?',
    give: 'Bỏ lá nào của bạn xuống đáy để đổi?',
    guess: (who: string) => `Bài ${who} đang ra sao?`,
    toss: 'Đoán trúng! Bỏ 1 lá của bạn xuống đáy',
    expose: 'Đoán trật! Chọn 1 lá của bạn để lật ra',
    exchange: (n: number) => `Đổi tối đa ${n} lá với chồng bài. Lá bạn lấy cuối cùng sẽ mang dấu ấn Kỳ Duyên`,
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
    pickFoe: 'Chọn người để xét bài',
    reveal: (who: string) => `${who} ép buộc giao kèo! Chọn 1 lá của bạn để lật`,
    boost: (n: number) => `Chọn lá được cộng +${n}`,
    lend: `Chọn lá đem cho vay. Lá đó giảm ${loan} nút`,
    borrow: (who: string) => `${who} cho bạn vay ${loan} nút! Chọn 1 lá để lộ ra và nhận khoản vay`,
    pool: (who: string | null) => (who ? `${who} gọi vốn! Ủng hộ một lá nào` : 'Chọn 1 lá của bạn để góp chung'),
    take: 'Vốn về đủ rồi! Lấy 1 lá, cả bàn sẽ thấy lá đó',
    drop: 'Bạn chỉ được giữ 2 lá. Bỏ lá nào xuống đáy?',
    against: (who: string, skill: string) => `${who} dùng ${skill}! Bỏ 1 lá để tố giác không?`,
    upTo: (n: number) => `Tối đa ${n} người.`,
    look: `${foresight} lá sắp ra, từ trái qua phải. Nhớ kỹ nha!`,
    waiting: (names: string) => `Chờ ${names}…`,
    watching: 'Bạn đang xem. Trận sau có ghế trống là được vào.',
  },

  shouts: {
    bonus: { blackjack: 'XÌ DÁCH!', fiveCards: 'NGŨ LINH!' },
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
    refused: { blackjack: 'XÌ DÁCH BỊ VÔ HIỆU!', fiveCards: 'NGŨ LINH BỊ VÔ HIỆU!' },
    refusedWhy: `Chỉ được ngũ linh và xì dách nhờ kỹ năng, mỗi loại ${helpedBonuses} lần 1 ván`,
    bust: () => any(['QUẮC! T_T', 'QUẮC! THAM THÌ THÂM', 'QUẮC! BIẾT THẾ KHÔNG RÚT', 'QUẮC! LẦN SAU GỠ LẠI']),
    newHost: (name: string) =>
      any([
        `HÃY CHIÊM NGƯỠNG NHAN SẮC CỦA ${name}`, `${name} LÀM CÁI, RUN SỢ ĐI MẤY ĐỨA`, `QUYỀN LỰC NẰM TRONG TAY ${name} (cho tới khi bị dí)`,
        `XIN CHIA BUỒN VỚI ${name}`, `${name} LÀM CHỦ CUỘC CHƠI`, `CHÚC MỪNG, ${name} ĐÃ LÊN CHỨC NHÀ CÁI`,
      ]),
    hostBlackjack: 'NHÀ CÁI XÌ DÁCH! VÁN NÀY NGHỈ KHÔNG CHƠI NỮA!',
    yourTurn: 'TỚI LƯỢT BẠN!',
    turnOf: (name: string) => `LƯỢT CỦA ${name}`,
    hostTurn: (name: string) => `NHÀ CÁI ${name} RA TAY`,
    saved: 'ĐÃ LƯU BÀI',
    uses: (n: number) => `+${n} LẦN DÙNG`,
    roundOver: 'HẾT VÁN',
    overtime: 'CHƯA PHÂN THẮNG BẠI! THÊM VÁN NỮA!',
    champion: (name: string) => `${name} THẮNG!`,
    boosted: (n: number) => `+${n} NÚT!`,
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
    blackjack: (who: string) => `${who} có xì dách!`,
    fiveCards: (who: string) => `${who} có ngũ linh!`,
    points: (who: string, n: number) => `${who} +${n} điểm`,
    refused: { blackjack: 'Xì dách bị vô hiệu: +0 điểm', fiveCards: 'Ngũ linh bị vô hiệu: +0 điểm' },
    saved: (who: string) => `${who} lưu tay bài`,
    returned: (who: string) => `${who} trả 1 lá về đáy`,
    placed: (who: string) => `${who} úp 1 lá lên đầu chồng bài`,
    moved: (from: string, to: string) => `Lá của ${from} bay sang ${to}`,
    swapped: (a: string, b: string) => `${a} tráo bài với ${b}`,
    boosted: (who: string, n: number) => `1 lá của ${who} được +${n} nút`,
    lent: (a: string, b: string, n: number) => `${a} cho ${b} vay ${n} nút`,
    pooled: (who: string) => `${who} góp mỗi người 1 lá`,
    took: (who: string, card: string) => `${who} lấy lá ${card}, còn lại chia đều`,
    cancelled: (who: string, skill: string, by: string) => `${by} tố giác, ${skill} của ${who} bị huỷ`,
    unmasked: (who: string, skill: string, was: string) => `${who} lộ mặt: ${skill} chứ không phải ${was}!`,
    rematch: (who: string) => `${who} nhận 2 lá mới, đánh lại với nhà cái`,
    battle: (a: string, av: number, b: string, bv: number) => `${a} ${av} : ${bv} ${b}`,
    half: (total: number) => `, chỉ tính 1 nửa của ${total}`,
    crushPicked: (who: string) => `${who} đã chọn crush`,
    crush: (who: string, crush: string) => `Crush của ${who} là ${crush}!`,
    talisman: (by: string, who: string) => `${by} yểm bùa lên ${who}`,
    possessed: { hit: (who: string) => `${who} bị ép rút bài`, skill: (who: string) => `${who} bị ép dùng kỹ năng` },
    talismanOff: (who: string) => `Bùa trên người ${who} rớt mất`,
    struckOut: (who: string) => `1 lá của ${who} bị xoá về 0`,
    fake: (who: string) => `${who} nhận 1 lá A ánh sao`,
    fakeGone: (who: string) => `Lá A ánh sao của ${who} tan biến`,
    duelOn: (who: string, by: string) => `${who} nhận kèo khô máu với ${by}`,
    duelOff: (who: string) => `${who} không dám khô máu`,
    duel: (a: string, av: number, b: string, bv: number) => `Khô máu: ${a} ${av} : ${bv} ${b}`,
    paid: (from: string, to: string, n: number) => `${from} mất ${n} điểm cho ${to}`,
    scythe: (who: string) => `${who} giơ lưỡi hái lên`,
    cut: (who: string, card: string) => `${who} bị chém lá ${card}`,
    spared: 'Lưỡi hái không chém ai',
    severed: (who: string) => `${who} lấy 1 lá bị chém`,
    accused: { bust: (who: string, whom: string) => `${who} đoán ${whom} quắc`, alive: (who: string, whom: string) => `${who} đoán ${whom} chưa quắc`, liar: (who: string, whom: string) => `${who} đoán ${whom} là Quyết Đấu` },
    verdict: (right: boolean) => (right ? ': trúng!' : ': trật!'),
    usesLost: (who: string) => `Kỹ năng của ${who} bị huỷ`,
    deck: (who: string) => `${who} xem đầu chồng bài`,
    exchanged: (who: string, n: number) => (n === 0 ? `${who} soi xong rồi giữ nguyên bài` : `${who} đổi ${n} lá với chồng bài`),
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
