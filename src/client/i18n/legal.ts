/**
 * What the game keeps about people, and the rules for playing. Google asks for both pages before anyone may sign in.
 * They are promises: when the game starts or stops keeping something, change them in the same commit.
 */
const CONTACT = 'Viết tới địa chỉ email hỗ trợ của Last Deal. Địa chỉ này hiện trên màn hình đăng nhập Google khi bạn bấm vào tên trò chơi.';
const UPDATED = 'Cập nhật ngày 31/12/2026.';

export const LEGAL = {
  privacy: {
    title: 'QUYỀN RIÊNG TƯ',
    sections: [
      {
        title: 'Tóm tắt',
        lines: [
          'Last Deal là trò chơi xì dách miễn phí trên trình duyệt. Trang này cho biết trò chơi lưu gì về bạn, để làm gì và trong bao lâu.',
          'Trò chơi không xin email của bạn, không có quảng cáo, không theo dõi bạn trên trang khác và không bán dữ liệu cho ai.',
          UPDATED,
        ],
      },
      {
        title: 'Khi bạn chơi khách',
        lines: [
          'Tên và chân dung bạn chọn được lưu trong cookie trên trình duyệt của bạn, tối đa 180 ngày.',
          'Nếu trong trận có người đã đăng nhập Google, kết quả trận đó được lưu lại, kèm tên bạn đã dùng.',
        ],
      },
      {
        title: 'Khi bạn đăng nhập Google',
        lines: [
          'Trò chơi chỉ xin Google thông tin hồ sơ cơ bản và chỉ dùng 2 thứ: mã số tài khoản để nhận ra bạn ở lần sau, và tên của bạn để gợi ý tên trong trò chơi. Bạn đổi tên này lúc nào cũng được.',
          'Trò chơi không dùng và không lưu ảnh đại diện Google của bạn. Trò chơi không đọc được email, danh bạ hay bất cứ thứ gì khác trong tài khoản Google.',
          'Những thứ được lưu: mã số tài khoản Google, tên và chân dung trong trò chơi, ngày đăng nhập lần đầu và lần gần nhất, kết quả các trận đã chơi và thành tích tổng cộng.',
          'Cookie giữ bạn đăng nhập tối đa 180 ngày.',
        ],
      },
      {
        title: 'Khi bạn trò chuyện và góp ý',
        lines: [
          'Phòng chơi giữ 50 câu trò chuyện gần nhất để người vào sau đọc được. Những câu này bị xóa cùng với phòng.',
          'Góp ý sau trận được lưu lại để người làm trò chơi đọc, gồm số sao, lời góp ý, tên bạn đã dùng và kết quả trận đó của bạn: thứ hạng, điểm, số ván, kỹ năng, số người và số AI trong trận.',
          'Nếu bạn bật phần đọc to lời trò chuyện, giọng đọc là của chính máy bạn. Lời trò chuyện không được gửi đi đâu để đọc.',
        ],
      },
      {
        title: 'Khi trong phòng có AI',
        lines: [
          'Ai có mã phòng cũng có thể mời AI vào chơi. AI luôn có dấu "AI" bên cạnh tên.',
          'AI đọc được những gì một người chơi ở ghế đó đọc được: tên mọi người, diễn biến trận đấu và lời trò chuyện. Những thứ này được gửi tới ứng dụng AI của người đã mời, và công ty làm ra ứng dụng đó xử lý chúng theo quy định riêng của họ.',
          'Nếu bạn không muốn vậy, chủ phòng có thể mời AI ra khỏi phòng hoặc tắt "Cho AI vào phòng".',
        ],
      },
      {
        title: 'Dữ liệu dùng để làm gì',
        lines: ['Để bạn đăng nhập, chơi và trò chuyện cùng người khác, xem lại thành tích và có tên trên Bảng Vàng, và để trò chơi hay hơn nhờ góp ý. Không dùng vào việc nào khác.'],
      },
      {
        title: 'Ai nhìn thấy dữ liệu',
        lines: [
          'Người và AI trong cùng phòng thấy tên, chân dung, lời trò chuyện, góp ý sau trận và những gì bạn làm trong trận.',
          'Bảng Vàng cho mọi người xem tên, chân dung, số trận, số trận thắng và số điểm của những người dẫn đầu đã đăng nhập.',
          'Trò chơi chạy trên máy chủ của Cloudflare, nên dữ liệu được lưu ở đó. Cloudflare cũng ghi nhật ký kỹ thuật trong thời gian ngắn, có thể gồm địa chỉ IP, để máy chủ hoạt động và được bảo vệ.',
          'Ngoài ra, dữ liệu không được chia sẻ cho ai khác, trừ khi pháp luật bắt buộc.',
        ],
      },
      {
        title: 'Lưu trong bao lâu',
        lines: [
          'Phòng chơi, kèm lời trò chuyện, được xóa khoảng 10 phút sau khi người cuối cùng rời đi.',
          'Tài khoản, kết quả trận, thành tích và góp ý được giữ cho tới khi bạn yêu cầu xóa.',
          'Cài đặt như âm lượng chỉ nằm trên trình duyệt của bạn.',
        ],
      },
      {
        title: 'Xóa dữ liệu của bạn',
        lines: [
          'Đăng xuất hoặc xóa cookie thì trình duyệt này không còn nhớ bạn nữa.',
          'Muốn xóa tài khoản, thành tích, góp ý hoặc tên của bạn trong kết quả trận, hãy liên hệ và cho biết tên bạn dùng trong trò chơi.',
          'Bạn cũng có thể ngắt kết nối giữa Last Deal và tài khoản Google bất cứ lúc nào tại myaccount.google.com/connections.',
        ],
      },
      { title: 'Liên hệ', lines: [CONTACT] },
    ],
  },
  terms: {
    title: 'ĐIỀU KHOẢN',
    sections: [
      { title: 'Đồng ý', lines: ['Khi chơi Last Deal, bạn đồng ý với các điều khoản dưới đây. Nếu không đồng ý, vui lòng không chơi.', UPDATED] },
      {
        title: 'Miễn phí và không có tiền thật',
        lines: [
          'Last Deal là trò chơi giải trí miễn phí. Bạn không phải trả tiền và cũng không thể nạp tiền.',
          'Điểm chỉ dùng để phân thắng thua trong trò chơi. Điểm không có giá trị tiền bạc, không đổi được thành tiền hay quà.',
          'Không được dùng trò chơi để cá cược hoặc đánh bạc ăn tiền.',
        ],
      },
      {
        title: 'Khi chơi cùng người khác',
        lines: [
          'Không đặt tên xúc phạm người khác, vi phạm pháp luật hoặc giả làm người khác.',
          'Không chửi bới, quấy rối, đe dọa hay phân biệt đối xử với người khác trong lời trò chuyện, và không gửi thông tin riêng của họ. Trêu nhau cho vui thì được.',
          'Không gian lận bằng công cụ, không phá máy chủ và không làm hỏng trận của người khác. AI vào phòng bằng nút MỜI AI thì không tính là gian lận.',
          'Ai mời AI vào phòng thì chịu trách nhiệm về AI đó. Lời của AI do máy viết ra, có thể sai và không phải ý kiến của người làm trò chơi.',
          'Tên, tài khoản hoặc thành tích vi phạm có thể bị đổi hoặc xóa.',
        ],
      },
      {
        title: 'Không bảo đảm',
        lines: [
          'Trò chơi được cung cấp như hiện có. Trò chơi có thể bị lỗi, tạm ngừng, mất kết quả trận hoặc đóng hẳn mà không báo trước.',
          'Luật chơi, kỹ năng và điểm có thể thay đổi để trò chơi cân bằng hơn.',
          'Trong phạm vi pháp luật cho phép, người làm trò chơi không chịu trách nhiệm về thiệt hại phát sinh từ việc chơi.',
        ],
      },
      { title: 'Dữ liệu của bạn', lines: ['Trang Quyền riêng tư cho biết trò chơi lưu gì về bạn và cách xóa.'] },
      { title: 'Thay đổi', lines: ['Điều khoản có thể được cập nhật. Bản mới nhất luôn nằm ở trang này, kèm ngày cập nhật.'] },
      { title: 'Liên hệ', lines: [CONTACT] },
    ],
  },
} satisfies Record<string, { title: string; sections: { title: string; lines: string[] }[] }>;

export type LegalPage = keyof typeof LEGAL;
