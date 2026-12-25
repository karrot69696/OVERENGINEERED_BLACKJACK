/** Every word the player reads. Numbers of the game come from its rules, so a text can never disagree with them. */
import { DEFAULT_RULES, HALF_LIMIT, type MinigameId, type RaceId, type SkillBlock, type SkillId } from '../../engine/index.ts';
import type { EmoteId } from '../../protocol/messages.ts';

const { blackjack, bustUses, crushPoints, duelPoints, foldPoints, foresight, helpedBonuses, loan, minigameMs, minigamePoints, restock, stakes, stealPoints, visions } = DEFAULT_RULES;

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
      use: `Lượt của bạn, tốn 1 lần dùng: trả 1 lá trên tay về đáy bộ bài. Xì dách hay ngũ linh có được nhờ kỹ năng thì mỗi loại chỉ ăn điểm ${helpedBonuses} lần mỗi ván.`,
      passive: `Đầu lượt được +${restock.player} lần dùng. Làm nhà cái thì +${restock.host}.`,
      shout: 'SẮT VỤN HOÁ VÀNG!',
      ask: () => 'Chọn 1 lá để trả về đáy bộ bài',
      confirm: 'TRẢ LÁ NÀY',
    },
    hackNao: {
      name: 'Giao Kèo',
      use: 'Lượt của bạn, tốn 1 lần dùng: chọn 2 người, mỗi người lật 1 lá cho cả bàn xem. Bạn chọn 1 trong 2 lá, lá đó được cộng thêm phần chênh lệch. A tính 1, J Q K tính 11 12 13.',
      passive: null,
      shout: 'KÝ VÀO ĐÂY NÀO!',
      ask: () => 'Chọn 2 người để giao kèo',
      confirm: 'GIAO KÈO!',
    },
    latKeo: {
      name: 'Đoạt Mệnh',
      use: 'Khi người khác rút bài, tốn 1 lần dùng: tráo 1 lá trên tay bạn lấy lá vừa rút.',
      passive: 'Luôn thấy lá mà người khác vừa rút.',
      shout: 'LÁ ĐÓ LÀ CỦA TA!',
      ask: (a) => `${drew(a)}Tráo lá nào của bạn?`,
      confirm: 'TRÁO!',
    },
    quayXe: {
      name: 'Vùng Ký Ức',
      use: 'Lưu tay bài bất cứ lúc nào, miễn phí. Tốn 1 lần dùng: quay về đúng những số đã lưu. Chất có thể khác, điểm cộng thêm thì mất.',
      passive: 'Được hỏi khi tới lượt người khác và mỗi khi số nút của bạn thay đổi.',
      shout: 'COI NHƯ CHƯA CÓ GÌ!',
      ask: () => 'Lưu tay bài, hay quay về bài đã lưu?',
      confirm: 'QUAY VỀ',
    },
    beLai: {
      name: 'Chí Mạng',
      use: 'Khi có người rút bài, kể cả bạn, tốn 1 lần dùng: đẩy lá đó sang tay người khác.',
      passive: `Đầu ván được xem trước ${foresight} lá trên cùng.`,
      shout: 'ĐỠ NÀY!',
      ask: (a) => `${drew(a)}${a?.mine ? 'Đẩy cho ai không?' : 'Đẩy lá đó cho ai?'}`,
      confirm: 'ĐẨY QUA!',
    },
    gatGio: {
      name: 'Giấu Bài',
      use: 'Lượt của bạn, tốn 1 lần dùng: úp 1 lá trên tay lên đầu bộ bài, không ai biết là lá gì. Người rút kế tiếp lãnh đủ.',
      passive: 'Bạn luôn rút bài từ dưới đáy, nên không tự dính lá mình giấu.',
      shout: 'CÓ AI THẤY GÌ ĐÂU!',
      ask: () => 'Chọn 1 lá để úp lên đầu bộ bài',
      confirm: 'GIẤU LÁ NÀY',
    },
    choVay: {
      name: 'Nợ Máu',
      use: `Lượt của bạn, tốn 1 lần dùng: bạn và 1 người khác, mỗi người lật 1 lá cho cả bàn xem. Lá của bạn bớt ${loan} nút, lá của họ cộng ${loan} nút. Lá cho vay phải từ ${loan + 1} nút trở lên, A tính 1, J Q K tính 10. Không cho 1 người vay 2 lần liền.`,
      passive: null,
      shout: 'NỢ NÀY TRẢ BẰNG MÁU!',
      ask: () => 'Chọn 1 con nợ',
      confirm: 'CHO VAY!',
    },
    daoLua: {
      name: 'Lừa Đảo',
      use: 'Lượt của bạn, tốn 1 lần dùng: rủ người khác góp vốn, còn mấy lần dùng thì rủ được mấy người. Bạn và họ cùng úp 1 lá ra giữa bàn. Bạn xem hết rồi lấy 1 lá, lật cho cả bàn thấy. Mấy lá còn lại xào lên, chia lại cho mỗi người 1 lá.',
      passive: null,
      shout: 'GÓP VỐN ĐI, BAO UY TÍN!',
      ask: () => 'Rủ ai góp vốn?',
      confirm: 'GỌI VỐN!',
    },
    batBai: {
      name: 'Tố Giác',
      use: 'Khi người khác tốn lần dùng để xài kỹ năng, tốn 1 lần dùng và bỏ 1 lá xuống đáy bộ bài: kỹ năng đó bị huỷ, còn lần dùng của họ mất luôn.',
      passive: `Đầu ván được chia 3 lá, giữ lại 2. Làm cái mà nhờ chọn bài mới có xì dách thì chỉ được +${blackjack}, ván vẫn chơi tiếp.`,
      shout: 'BẮT QUẢ TANG!',
      ask: () => 'Bỏ 1 lá để tố giác không?',
      confirm: 'TỐ GIÁC!',
    },
    liDon: {
      name: 'Quyết Đấu',
      use: `Tự kích hoạt khi bạn thua nhà cái, tốn 1 lần dùng: bỏ hết bài cũ, nhận 2 lá mới, đi thêm 1 lượt, rồi nhà cái phải xét bạn lần nữa. Lần đó chỉ tính một nửa số nút của bạn, làm tròn xuống, nên tới ${HALF_LIMIT} nút vẫn chưa quắc.`,
      passive: 'Giả dạng kỹ năng bạn vừa bỏ, cho tới khi lộ mặt.',
      shout: 'LẠI NÀO, CHƯA XONG ĐÂU!',
      ask: () => 'Kỹ năng này tự kích hoạt',
      confirm: 'ĐÁNH TIẾP!',
    },
    anhEm: {
      name: 'Vũ Hội',
      use: `Lượt của bạn, tốn 1 lần dùng: cả bàn gác bài, cùng chơi 1 trò trong ${minigameMs / 1000} giây. Nhất +${minigamePoints[0]}, nhì +${minigamePoints[1]}, ba +${minigamePoints[2]} điểm, bằng nhau thì ăn như nhau. Xong trò, ván bài đi tiếp từ chỗ cũ.`,
      passive: null,
      shout: 'MỜI CẢ BÀN NHẬP TIỆC!',
      ask: () => 'Mời cả bàn chơi 1 trò không?',
      confirm: 'MỞ VŨ HỘI!',
    },
    chiemHuu: {
      name: 'Chiếm Hữu',
      use: 'Lượt của bạn, tốn 1 lần dùng: tráo 1 lá với crush, ai cũng tự chọn lá mình đưa. Lá bạn nhận thì cả bàn đều thấy.',
      passive: `Đầu ván chọn 1 crush, không ai hay. Crush thắng nhà cái: bạn +${crushPoints} điểm. Crush thua mà bạn còn phải xét bài: 2 người tráo 1 lá miễn phí. Mỗi thứ 1 lần mỗi ván.`,
      shout: 'CẬU LÀ CỦA TỚ, CỦA TỚ!',
      ask: () => 'Đưa lá nào cho crush?',
      confirm: 'ĐƯA LÁ NÀY',
    },
    quyNhap: {
      name: 'Quỷ Nhập',
      use: 'Lượt của bạn, hoặc ngay trước lượt người khác, tốn 1 lần dùng: dán bùa lên 1 người chưa tới lượt. Tới lượt họ, bạn quyết định việc đầu tiên họ phải làm: rút, dùng kỹ năng, hay xét bài nếu họ làm cái.',
      passive: `Lần đầu bạn quắc trong ván: +${bustUses} lần dùng, chỉ mình bạn biết.`,
      shout: 'NGOAN, NGHE LỜI NÀO!',
      ask: () => 'Dán bùa lên ai?',
      confirm: 'DÁN BÙA!',
    },
    xoaSo: {
      name: 'Xoá Sổ',
      use: 'Lượt của bạn, tốn 1 lần dùng: chọn 1 lá trên tay bất kỳ ai, úp cũng được. Tới hết ván lá đó tính 0 nút, nhưng vẫn là 1 lá khi đếm ngũ linh.',
      passive: null,
      shout: 'LỖI 00: KHÔNG TÌM THẤY!',
      ask: () => 'Chọn 1 lá bất kỳ trên bàn để xoá về 0',
      confirm: 'XOÁ LÁ NÀY',
    },
    bienHinh: {
      name: 'Biến Hình',
      use: 'Lượt của bạn, tốn 1 lần dùng: tặng 1 lá A giả cho bất kỳ ai, kể cả bạn hay người đã dằn. A giả cũng tính 11, 10 hoặc 1, nhưng không được đếm là 1 lá khi xét xì dách, ngũ linh. Về bộ bài là tan biến.',
      passive: null,
      shout: 'ÁNH SAO ƠI, BIẾN HÌNH!',
      ask: () => 'Tặng lá A giả cho ai?',
      confirm: 'BIẾN HÌNH!',
    },
    khoMau: {
      name: 'Khô Máu',
      use: `Lượt của bạn, tốn 1 lần dùng: thách 1 người không làm cái. Không dám thì họ nộp ${foldPoints} điểm. Dám thì hết ván so bài, ai thua mất ${duelPoints} điểm cho người kia. Khi làm cái: xét bài 1 người với điểm nhân ${stakes}, họ né thì cũng nộp ${foldPoints} điểm.`,
      passive: null,
      shout: 'CHƠI KHÔ MÁU LUÔN!',
      ask: () => 'Khô máu với ai?',
      confirm: 'KHÔ MÁU!',
    },
    chemDau: {
      name: 'Chém Đầu',
      use: 'Lượt của bạn, tốn 1 lần dùng: ngay trước khi nhà cái xét bài lần đầu, ai bài cao nhất mà chưa quắc sẽ bị chém lá lớn nhất rồi được bù 1 lá. Nhà cái chỉ dính khi chính nhà cái dùng. Bạn thoát thì được đổi 1 lá của mình lấy 1 lá bị chém.',
      passive: null,
      shout: 'AI CAO NHẤT, CÚI ĐẦU!',
      ask: () => 'Tuyên án cả bàn không?',
      confirm: 'TUYÊN ÁN!',
    },
    suyLuan: {
      name: 'Suy Luận',
      use: `Lượt của bạn, tốn 1 lần dùng: đoán bài 1 người chưa lật. Trúng "quắc": lấy của họ ${stealPoints} điểm. Trúng "chưa quắc": bỏ 1 lá của bạn xuống đáy. Trúng "Quyết Đấu": lột mặt nạ, huỷ luôn kỹ năng. Ván có Quỷ Nhập thì trúng Quyết Đấu chỉ được bỏ 1 lá, kỹ năng vẫn còn. Đoán trật: lật 1 lá của bạn. Mỗi người đoán 1 lần.`,
      passive: null,
      shout: 'CHỈ CÓ MỘT SỰ THẬT!',
      ask: () => 'Bạn nghi ai?',
      confirm: 'CHỈ MẶT!',
    },
    tienTri: {
      name: 'Tiên Tri',
      use: `Lượt của bạn, tốn 1 lần dùng: xem ${visions} lá trên cùng, rồi để từng lá lên đầu hay xuống đáy, thứ tự tuỳ bạn. Bỏ mấy lá xuống đáy thì phải rút bấy nhiêu lá từ trên đầu.`,
      passive: null,
      shout: 'ĐÈN SÁNG, TA THẤY HẾT!',
      ask: () => `Soi ${visions} lá trên cùng không?`,
      confirm: 'SOI ĐÈN!',
    },
  } satisfies Record<SkillId, SkillText>,

  blocked: {
    reactiveOnly: 'Kỹ năng này tự hỏi bạn khi có cơ hội',
    automatic: 'Kỹ năng này tự kích hoạt',
    noUses: 'Hết lần dùng rồi',
    noTarget: 'Chưa dùng được lúc này',
  } satisfies Record<SkillBlock, string>,

  /** For whoever hides behind another skill. */
  disguise: {
    as: (skill: string) => `đang giả dạng: ${skill}`,
    seen: 'Cả bàn đang tưởng bạn là:',
    /** On a button that belongs to the false skill. */
    blocked: 'Đồ giả mà, bấm không ăn thua đâu',
    react: (skill: string) => `Đang giả dạng ${skill}. Làm bộ suy nghĩ rồi bỏ qua nha!`,
    save: 'Lưu bài cho cả bàn tưởng thật. Quay về thì chịu, đồ giả mà!',
    look: `Làm bộ ngó trước ${foresight} lá đi. Đồ giả mà, có thấy gì đâu!`,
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
    halved: 'TÍNH NỬA',
    fromBottom: 'RÚT TỪ ĐÁY',
    onTop: 'ÚP LÊN ĐẦU',
    deckTop: 'MẤY LÁ TRÊN CÙNG',
    peeking: 'ngó đầu bộ bài',
    cancelled: 'HUỶ!',
    vs: 'VS',
    win: 'ĂN!',
    lose: 'THUA',
    tie: 'HÒA',
    /** Above the cards that Tiên Tri sorts. */
    onDeck: 'LÊN ĐẦU',
    underDeck: 'XUỐNG ĐÁY',
    duel: 'KHÔ MÁU',
    bubble: { bust: 'QUẮC RỒI!', alive: 'CHƯA QUẮC!', liar: 'QUYẾT ĐẤU!' },
    right: 'TRÚNG PHÓC!',
    wrong: 'TRẬT LẤT!',
    struckOut: 'VỀ 0!',
  },

  /** `how` starts with what you do on this device. `oops` is what you hear when you crash. */
  /** `how` is what to do, for a finger or for a keyboard. */
  minigames: {
    chayNo: { name: 'CHẠY NỢ', how: (touch: boolean) => `${press(touch)} để nhảy. Vấp là về lại lá cờ gần nhất.`, go: 'CHẠY!', score: metres },
    lachLuat: { name: 'LÁCH LUẬT', how: (touch: boolean) => `${press(touch)} để bay lên. Đụng là về lại lá cờ gần nhất.`, go: 'BAY!', score: metres },
    sotDat: { name: 'SỐT ĐẤT', how: (touch: boolean) => `${steer(touch)} để rẽ. Lướt qua lô nào là ăn lô đó, kể cả đất có chủ.`, go: 'XUỐNG TIỀN!', score: (n: number) => `${n} lô` },
    cuopNgoi: { name: 'CƯỚP NGÔI', how: (touch: boolean) => `${steer(touch)} để rẽ. Đụng vua là giật được vương miện, đội càng lâu càng lắm vàng.`, go: 'CƯỚP!', score: (n: number) => `${n} vàng` },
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
  rig: { label: 'Thử trò chơi:', off: 'tắt', any: 'ngẫu nhiên', note: 'Chỉ có trên máy đang làm game: chủ phòng luôn được chia Vũ Hội.', skill: 'Thử kỹ năng:', skillNote: 'Chỉ có trên máy đang làm game: chủ phòng luôn được chia kỹ năng này.' },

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
    crush: 'CHẤM NGƯỜI NÀY',
    trade: 'ĐƯA LÁ NÀY',
    puppet: 'ÉP!',
    claim: 'LẤY LÁ NÀY',
    give: 'ĐỔI LÁ NÀY',
    toss: 'BỎ LÁ NÀY',
    expose: 'LẬT LÁ NÀY',
    duel: '', stake: '', guess: '', // these have a button for every answer
    sort: (n: number) => (n === 0 ? 'ĐỂ YÊN, KHỎI RÚT' : `XONG, RÚT ${n} LÁ`),
    /** `card` is what is on it, or its number for somebody who may not see that. */
    place: (card: string, low: boolean) => `LÁ ${card}: ${low ? 'XUỐNG ĐÁY' : 'LÊN ĐẦU'}`,
    turnAround: 'ĐỔI THỨ TỰ',
    mute: 'Đừng hỏi tới lượt sau',
  },

  /** Buttons for whatever is neither a card nor a player. Two are named after the skill they use, see `#picking`. */
  modes: {
    snapshot: 'LƯU BÀI',
    accept: 'CHƠI LUÔN!',
    fold: `NỘP ${foldPoints} ĐIỂM`,
    hit: 'BẮT RÚT',
    skill: 'BẮT DÙNG KỸ NĂNG',
    battle: 'BẮT XÉT BÀI',
    bust: 'QUẮC',
    alive: 'CHƯA QUẮC',
    liar: 'QUYẾT ĐẤU',
  },

  hints: {
    crush: 'Chọn crush cho ván này. Không ai biết đâu!',
    trade: (who: string | null) => (who ? `${who} đòi tráo bài với bạn! Chọn 1 lá để đưa` : 'Chọn 1 lá để đưa cho crush'),
    talisman: (who: string) => `Sắp tới lượt ${who}. Dán bùa không?`,
    noTalisman: 'Hết bùa rồi. Làm bộ suy nghĩ rồi bỏ qua nha!',
    possess: (who: string) => `Bùa có tác dụng! ${who} phải làm gì trước?`,
    puppet: (who: string, skill: string) => `Chọn giùm ${who}: ${skill}`,
    puppetFoe: (who: string) => `${who} phải xét bài ai trước?`,
    puppetCard: (who: string) => `Chọn giùm ${who} 1 lá`,
    duel: (who: string) => `${who} thách khô máu! Hết ván so bài, thua mất ${duelPoints} điểm`,
    stake: (who: string) => `Nhà cái ${who} đòi xét bài x${stakes} điểm! Né thì nộp ${foldPoints} điểm, khỏi xét`,
    claim: 'Bạn thoát nạn! Lấy 1 lá bị chém không?',
    give: 'Bỏ lá nào của bạn xuống đáy để đổi?',
    guess: (who: string) => `Bài ${who} đang ra sao?`,
    toss: 'Đoán trúng! Bỏ 1 lá của bạn xuống đáy',
    expose: 'Đoán trật! Chọn 1 lá của bạn để lật ra',
    sort: 'Lá bên trái ra trước. Bỏ mấy lá xuống đáy thì rút bấy nhiêu lá',
    sortBlind: (who: string) => `Chọn giùm ${who}, không được xem đâu! Bỏ mấy lá thì họ rút bấy nhiêu`,
    draft: 'Chọn kỹ năng cho ván này',
    draftHost: 'Ván này bạn làm cái.',
    draftUnder: (host: string) => `Ván này ${host} làm cái.`,
    yourTurn: 'Tới lượt bạn. Dùng kỹ năng, rút thêm hay dằn?',
    hostTurn: 'Bạn làm cái. Rút thêm, hoặc chọn một người để xét bài.',
    pickFoe: 'Chọn người để xét bài',
    reveal: (who: string) => `${who} đưa giao kèo! Chọn 1 lá của bạn để lật`,
    boost: (n: number) => `Chọn lá được cộng +${n}`,
    lend: `Chọn lá đem cho vay. Lá đó bớt ${loan} nút`,
    borrow: (who: string) => `${who} cho bạn vay ${loan} nút! Chọn 1 lá để lật ra nhận`,
    pool: (who: string | null) => (who ? `${who} gọi vốn! Lẹ lên, góp 1 lá` : 'Chọn 1 lá của bạn để góp chung'),
    take: 'Vốn về đủ rồi! Lấy 1 lá, cả bàn sẽ thấy lá đó',
    drop: 'Được chia 3 lá mà chỉ giữ 2. Bỏ lá nào xuống đáy?',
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
        'CHƯA KỊP XÀO BÀI ĐÃ THẮNG', 'TỔ ĐỘ, CẤM CÃI', 'SINH RA Ở VẠCH ĐÍCH', 'AI ĐÓ GỌI CÔNG AN ĐI', 'HAI LÁ LÀ ĐỦ RỒI',
        'NHÂN VẬT CHÍNH LÀ ĐÂY', 'KHÔNG CÔNG BẰNG VÀ AI CŨNG BIẾT', 'TÍNH TOÁN GÌ ĐÂU, HÊN THÔI', 'BÀI NÀY CÓ HACK?', 'LỜI TIÊN TRI ĐÃ ỨNG NGHIỆM',
      ]),
    fiveCards: () =>
      any([
        'NĂM LÁ MÀ VẪN CÒN THỞ', 'THAM MÀ KHÔNG THÂM', 'GOM BÀI NHƯ GOM DEAL', 'GAN TO HƠN BÀI', 'TOÁN HỌC CHỊU THUA',
        'RỦ CẢ HỌ HÀNG LÊN BÀN', 'BỘ BÀI HẾT Ý TƯỞNG RỒI',
      ]),
    /** A good hand that earns nothing: "ăn" is to win, "ăn chay" is to eat vegetarian. */
    refused: { blackjack: 'XÌ DÁCH NÀY ĂN CHAY THÔI!', fiveCards: 'NGŨ LINH NÀY ĂN CHAY THÔI!' },
    refusedWhy: `Nhờ kỹ năng thì mỗi ván chỉ ăn điểm ${helpedBonuses} lần`,
    bust: () => any(['QUẮC! T_T', 'QUẮC! THAM THÌ THÂM', 'QUẮC! RÚT CHI NỮA TRỜI', 'QUẮC! TIỄN KHÁCH']),
    newHost: (name: string) =>
      any([
        `CẢ BÀN NHÌN ${name}`, `${name} CẦM CÁI, ĐỪNG RUN`, `BÀI NẰM TRONG TAY ${name}`, `XIN CHIA BUỒN VỚI ${name}`,
        `${name} NẮM VẬN MỆNH CẢ BÀN`, `CHÚC MỪNG, ${name} LÀ VẤN ĐỀ`,
      ]),
    hostBlackjack: 'NHÀ CÁI XÌ DÁCH! DẸP VÁN!',
    yourTurn: 'TỚI LƯỢT BẠN!',
    turnOf: (name: string) => `LƯỢT CỦA ${name}`,
    hostTurn: (name: string) => `NHÀ CÁI ${name} RA TAY`,
    saved: 'ĐÃ LƯU BÀI',
    uses: (n: number) => `+${n} LẦN DÙNG`,
    roundOver: 'HẾT VÁN',
    overtime: 'HÒA Ở ĐỈNH! THÊM VÁN NỮA!',
    champion: (name: string) => `${name} THẮNG TRẬN!`,
    boosted: (n: number) => `+${n} NÚT!`,
    lent: (n: number) => `-${n} NÚT`,
    cancelled: (skill: string) => `${skill} BỊ TỐ GIÁC!`,
    suspicious: 'KHOAN, CÓ GÌ ĐÓ SAI SAI...',
    wasFake: (skill: string) => `${skill} GÌ ĐÂU, ĐỒ GIẢ ĐÓ!`,
    rematch: (name: string) => `${name} ĐÒI ĐÁNH LẠI!`,
    hostAgain: (name: string) => `NHÀ CÁI ${name} XÉT TIẾP`,
    crushPicked: 'ĐÃ CÓ NGƯỜI ĐỂ THƯƠNG',
    crushShown: (name: string) => `${name} LÀ CRUSH ĐÓ!`,
    haunted: 'DÍNH BÙA!',
    possessed: {
      hit: (name: string) => `${name} BỊ ÉP RÚT!`,
      skill: (name: string) => `${name} BỊ ÉP DÙNG KỸ NĂNG!`,
      battle: (name: string) => `${name} BỊ ÉP XÉT BÀI!`,
      none: 'BÙA RỚT, KHÔNG SAO CẢ',
    },
    duelOn: 'KHÔ MÁU THÌ KHÔ MÁU!',
    duelOff: (name: string) => `${name} CHẠY MẤT DÉP!`,
    scythe: 'LƯỠI HÁI ĐANG CHỜ...',
    nobody: 'HÔM NAY THA CHO ĐÓ',
    severed: 'LẤY LUÔN ĐẦU NÀY!',
    usesLost: 'KỸ NĂNG BỊ HUỶ!',
    usesHidden: `QUẮC RỒI, +${bustUses} BÙA!`,
    onlyYou: 'Chỉ mình bạn biết',
    sorted: (bottom: number) => (bottom === 0 ? 'ĐỂ YÊN HẾT TRÊN ĐẦU' : `${bottom} LÁ XUỐNG ĐÁY`),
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
    refused: { blackjack: 'Xì dách ăn chay: +0 điểm', fiveCards: 'Ngũ linh ăn chay: +0 điểm' },
    saved: (who: string) => `${who} lưu tay bài`,
    returned: (who: string) => `${who} trả 1 lá về đáy`,
    placed: (who: string) => `${who} úp 1 lá lên đầu bộ bài`,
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
    half: (total: number) => `, tính nửa của ${total}`,
    crushPicked: (who: string) => `${who} đã chọn crush`,
    crush: (who: string, crush: string) => `Crush của ${who} là ${crush}!`,
    talisman: (by: string, who: string) => `${by} dán bùa lên ${who}`,
    possessed: { hit: (who: string) => `${who} bị ép rút bài`, skill: (who: string) => `${who} bị ép dùng kỹ năng`, battle: (who: string) => `${who} bị ép xét bài` },
    talismanOff: (who: string) => `Bùa trên người ${who} rớt mất`,
    struckOut: (who: string) => `1 lá của ${who} bị xoá về 0`,
    fake: (who: string) => `${who} nhận 1 lá A giả`,
    fakeGone: (who: string) => `Lá A giả của ${who} tan biến`,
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
    sorted: (who: string, n: number) => (n === 0 ? `${who} để yên bộ bài` : `${who} bỏ ${n} lá xuống đáy, rút ${n} lá`),
    deck: (who: string) => `${who} ngó đầu bộ bài`,
    minigame: (game: string, list: string) => `${game}: ${list}`,
  },

  emotes: {
    lendi: 'Lên đi!',
    runtay: 'Run tay quá',
    ngon: 'Ngon lành!',
    thoixong: 'Thôi xong',
    bao: 'Bao trà đá nha',
    cay: 'Cay thế!',
    tinhqua: 'Tính hết rồi',
    hehe: 'Hehehe',
  } satisfies Record<EmoteId, string>,

  menu: {
    create: 'TẠO PHÒNG',
    join: 'VÀO PHÒNG',
    rules: 'LUẬT CHƠI',
    learn: 'HƯỚNG DẪN CHƠI',
    board: 'BẢNG VÀNG',
    settings: 'CÀI ĐẶT',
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
    crt: 'Màn hình cũ (sọc CRT)',
    shake: 'Rung màn hình',
    fast: 'Diễn nhanh',
    askTime: 'Thời gian chờ',
    seconds: (n: number) => `${n} giây`,
    askTimeNote: (turn: number, react: number) => `Mỗi lượt ${turn} giây, mỗi lần hỏi kỹ năng ${react} giây.`,
    askTimeRoom: 'Áp dụng cho cả phòng.',
    askTimeOwn: 'Dùng cho phòng bạn tạo.',
    askTimeLeader: 'Chủ phòng mới chỉnh được.',
    less: 'Bớt giờ',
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
