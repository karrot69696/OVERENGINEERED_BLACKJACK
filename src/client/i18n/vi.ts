/** Every word the player reads. */
import type { SkillBlock, SkillId } from '../../engine/index.ts';
import type { EmoteId } from '../../protocol/messages.ts';

const any = (lines: readonly string[]): string => lines[Math.floor(Math.random() * lines.length)]!;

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
      name: 'Trả Hàng',
      use: 'Lượt của bạn, tốn 1 lần dùng: trả 1 lá trên tay về đáy bộ bài.',
      passive: 'Đầu lượt được +1 lần dùng. Làm nhà cái thì +3.',
      shout: 'HÀNG LỖI, TRẢ LẠI!',
      ask: () => 'Chọn 1 lá để trả về đáy bộ bài',
      confirm: 'TRẢ LÁ NÀY',
    },
    hackNao: {
      name: 'Hack Não',
      use: 'Lượt của bạn, tốn 1 lần dùng: chọn 2 người, mỗi người lật 1 lá cho cả bàn xem. Bạn chọn 1 trong 2 lá, lá đó được cộng thêm phần chênh lệch. A tính 1, J Q K tính 11 12 13.',
      passive: null,
      shout: 'CHO MƯỢN NÃO XÍU!',
      ask: () => 'Chọn 2 người để hack',
      confirm: 'HACK!',
    },
    latKeo: {
      name: 'Lật Kèo',
      use: 'Khi người khác rút bài, tốn 1 lần dùng: tráo 1 lá trên tay bạn lấy lá vừa rút.',
      passive: 'Luôn thấy lá mà người khác vừa rút.',
      shout: 'LÁ ĐÓ CỦA TUI MÀ!',
      ask: (a) => `${drew(a)}Tráo lá nào của bạn?`,
      confirm: 'TRÁO!',
    },
    quayXe: {
      name: 'Quay Xe',
      use: 'Lưu tay bài bất cứ lúc nào, miễn phí. Tốn 1 lần dùng: quay về đúng những số đã lưu. Chất có thể khác, điểm cộng thêm thì mất.',
      passive: 'Được hỏi khi tới lượt người khác và mỗi khi số nút của bạn thay đổi.',
      shout: 'COI NHƯ CHƯA CÓ GÌ!',
      ask: () => 'Lưu tay bài, hay quay về bài đã lưu?',
      confirm: 'QUAY XE',
    },
    beLai: {
      name: 'Bẻ Lái',
      use: 'Khi có người rút bài, kể cả bạn, tốn 1 lần dùng: đẩy lá đó sang tay người khác.',
      passive: 'Đầu ván được xem trước 3 lá trên cùng.',
      shout: 'NÉ GẤP, NÉ GẤP!',
      ask: (a) => `${drew(a)}${a?.mine ? 'Đẩy cho ai không?' : 'Đẩy lá đó cho ai?'}`,
      confirm: 'ĐẨY QUA!',
    },
  } satisfies Record<SkillId, SkillText>,

  blocked: {
    reactiveOnly: 'Kỹ năng này tự hỏi bạn khi có cơ hội',
    noUses: 'Hết lần dùng rồi',
    noTarget: 'Chưa dùng được lúc này',
  } satisfies Record<SkillBlock, string>,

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
    points: (n: number) => `${n} nút`,
    deckTop: '3 LÁ TRÊN CÙNG',
    peeking: 'ngó trước 3 lá',
    vs: 'VS',
    win: 'ĂN!',
    lose: 'THUA',
    tie: 'HÒA',
  },

  buttons: {
    hit: 'RÚT',
    stand: 'DẰN',
    battle: 'XÉT BÀI',
    battleWith: (name: string) => `XÉT ${name}`,
    skip: 'BỎ QUA',
    cancel: 'HUỶ',
    snapshot: 'LƯU BÀI',
    reveal: 'LẬT LÁ NÀY',
    boost: 'CỘNG LÁ NÀY',
    mute: 'Đừng hỏi tới lượt sau',
  },

  hints: {
    yourTurn: 'Tới lượt bạn. Dùng kỹ năng, rút thêm hay dằn?',
    hostTurn: 'Bạn làm cái. Rút thêm, hoặc chọn một người để xét bài.',
    pickFoe: 'Chọn người để xét bài',
    reveal: (who: string) => `${who} hack não! Chọn 1 lá của bạn để lật`,
    boost: (n: number) => `Chọn lá được cộng +${n}`,
    look: 'Ba lá sắp ra, từ trái qua phải. Nhớ kỹ nha!',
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
  },

  log: {
    round: (n: number, host: string) => `Ván ${n}. ${host} làm cái.`,
    skill: (who: string, skill: string) => `${who} dùng ${skill}`,
    skillOn: (who: string, skill: string, whom: string) => `${who} dùng ${skill} lên ${whom}`,
    hit: (who: string) => `${who} rút 1 lá`,
    stood: (who: string) => `${who} dằn`,
    blackjack: (who: string) => `${who} có xì dách!`,
    fiveCards: (who: string) => `${who} có ngũ linh!`,
    points: (who: string, n: number) => `${who} +${n} điểm`,
    saved: (who: string) => `${who} lưu tay bài`,
    returned: (who: string) => `${who} trả 1 lá về đáy`,
    moved: (from: string, to: string) => `Lá của ${from} bay sang ${to}`,
    swapped: (a: string, b: string) => `${a} tráo bài với ${b}`,
    boosted: (who: string, n: number) => `1 lá của ${who} được +${n} nút`,
    battle: (a: string, av: number, b: string, bv: number) => `${a} ${av} : ${bv} ${b}`,
    deck: (who: string) => `${who} ngó trước 3 lá`,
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
