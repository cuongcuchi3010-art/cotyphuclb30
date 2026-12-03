/**
 * Thẻ Cơ Hội & Khí Vận (mỗi bộ 16 thẻ). Đơn vị: triệu đồng.
 * `text` hiển thị cho người chơi; `effect` là hiệu ứng chạy trong engine.
 */

export type CardEffect =
  /** Đi tới ô (luôn đi tiến). Đi qua Khởi Hành thì nhận lương. */
  | { type: 'moveTo'; to: number }
  /** Đi tới công ty truyền thông gần nhất phía trước; có chủ thì trả gấp đôi */
  | { type: 'nearestTransport' }
  /** Đi tới tiện ích gần nhất phía trước; có chủ thì tung xúc xắc trả 10× */
  | { type: 'nearestUtility' }
  /** fixed = không nhân hệ số tiền Freestyle (vd. trúng Vietlott 3 tỷ) */
  | { type: 'collect'; amount: number; fixed?: boolean }
  | { type: 'pay'; amount: number; fixed?: boolean }
  | { type: 'jailFree' }
  | { type: 'back'; steps: number }
  | { type: 'goToJail' }
  | { type: 'repairs'; perHouse: number; perHotel: number }
  | { type: 'payEach'; amount: number }
  | { type: 'collectEach'; amount: number }
  /** Cháy nhà: mất 1 cấp nhà trên một ô ngẫu nhiên của mình */
  | { type: 'fire' }
  /** Đập nhà hàng xóm: phá 1 cấp nhà trên một ô ngẫu nhiên của người khác */
  | { type: 'demolishNeighbor' }
  /** Buộc tặng 1 ô đất (chưa có nhà) của mình cho một người chơi khác ngẫu nhiên */
  | { type: 'giftProperty' }
  /** Nhận miễn phí 1 ô đất ngẫu nhiên còn thuộc ngân hàng */
  | { type: 'freeProperty' }
  /** Tổ chức lễ hội: chọn 1 ô của mình, tiền thuê ô đó ×2 (thay lễ hội cũ) */
  | { type: 'festival' }
  /** Ác Quỷ: hoán đổi toàn bộ tài sản với người chơi tự chọn */
  | { type: 'swapAssets' }
  /** Ác Quỷ: đóng băng mọi ô đất trên bàn (không thu thuê, không xây) trong `rounds` vòng */
  | { type: 'freeze'; rounds: number }
  /** Ác Quỷ: Thiên Lôi phá sập hết nhà trên `count` ô có nhà ngẫu nhiên */
  | { type: 'thunder'; count: number }
  /** Ác Quỷ: chọn 1 ô bất kỳ để đi tới */
  | { type: 'teleport' }
  /** Cờ Chủ tịch: mỗi dự án (đang hoạt động) thuộc ngành `sector` của người rút nhận (+) / nộp (−) `amount` */
  | { type: 'perSector'; sector: 'CN' | 'NN' | 'KT'; amount: number }
  /** Cờ Chủ tịch: mỗi dự án (đang hoạt động) của người rút nhận (+) / nộp (−) `amount` */
  | { type: 'perProject'; amount: number }
  /** Cờ Chủ tịch: nhận `amount` nếu tỉnh có đủ 3 ngành */
  | { type: 'ifBalanced'; amount: number }
  /** Cờ Chủ tịch: nộp `amount` nếu tỉnh chưa có đủ 3 ngành */
  | { type: 'ifUnbalanced'; amount: number }
  /** Cờ Chủ tịch: nộp `share` × tiền mặt đang có (làm tròn) */
  | { type: 'shareOfCash'; share: number };

export type DeckId = 'chance' | 'chest';

export interface Card {
  id: string;
  deck: DeckId;
  text: string;
  effect: CardEffect;
  /** Logo thương hiệu tuỳ chọn: client/public/logos/<logo> */
  logo?: string;
  /** Chỉ có trong bộ bài ở chế độ Freestyle */
  freestyleOnly?: boolean;
  /** Bộ thẻ Ác Quỷ: chỉ có khi Freestyle bật tuỳ chọn Bộ thẻ Ác Quỷ */
  devil?: boolean;
  /** Chỉ có trong chế độ Cờ Chủ tịch (và chế độ này chỉ dùng các thẻ có cờ này) */
  xhcn?: boolean;
}

export const DECK_NAMES: Record<DeckId, string> = {
  chance: 'Cơ Hội',
  chest: 'Khí Vận',
};

export const CHANCE_CARDS: readonly Card[] = [
  {
    id: 'ch01',
    deck: 'chance',
    text: 'Bay thẳng tới TP.HCM – Phố Đồng Khởi.',
    effect: { type: 'moveTo', to: 39 },
  },
  {
    id: 'ch02',
    deck: 'chance',
    text: 'Về Khởi Hành, nhận 200 tr.',
    effect: { type: 'moveTo', to: 0 },
  },
  {
    id: 'ch03',
    deck: 'chance',
    text: 'Du lịch Hạ Long. Đi qua Khởi Hành thì nhận 200 tr.',
    effect: { type: 'moveTo', to: 24 },
  },
  {
    id: 'ch04',
    deck: 'chance',
    text: 'Về thăm Huế. Đi qua Khởi Hành thì nhận 200 tr.',
    effect: { type: 'moveTo', to: 11 },
  },
  {
    id: 'ch05',
    deck: 'chance',
    text: 'Đi công tác tới công ty gần nhất phía trước (METUB/MMusic/MonoX/Melive). Có chủ: trả gấp đôi tiền thuê. Chưa có chủ: được mua.',
    effect: { type: 'nearestTransport' },
  },
  {
    id: 'ch06',
    deck: 'chance',
    text: 'Đi công tác tới công ty gần nhất phía trước (METUB/MMusic/MonoX/Melive). Có chủ: trả gấp đôi tiền thuê. Chưa có chủ: được mua.',
    effect: { type: 'nearestTransport' },
  },
  {
    id: 'ch07',
    deck: 'chance',
    text: 'Đi tới công ty tiện ích gần nhất phía trước (EVN/Viettel). Có chủ: tung xúc xắc, trả 10× tổng. Chưa có chủ: được mua.',
    effect: { type: 'nearestUtility' },
  },
  {
    id: 'ch08',
    deck: 'chance',
    text: 'Nhận cổ tức cổ phiếu Vinamilk: 50 tr.',
    effect: { type: 'collect', amount: 50 },
    logo: 'vinamilk',
  },
  {
    id: 'ch09',
    deck: 'chance',
    text: 'Thẻ Bảo Lãnh — Luật sư bảo lãnh thành công: dùng để ra khỏi Phòng Tạm Giữ. Giữ lại hoặc bán được.',
    effect: { type: 'jailFree' },
  },
  { id: 'ch10', deck: 'chance', text: 'Đi lùi 3 ô.', effect: { type: 'back', steps: 3 } },
  {
    id: 'ch11',
    deck: 'chance',
    text: 'Vượt đèn đỏ: về Phòng Tạm Giữ ngay, không qua Khởi Hành, không nhận 200 tr.',
    effect: { type: 'goToJail' },
  },
  {
    id: 'ch12',
    deck: 'chance',
    text: 'Sửa chữa nhà cửa: trả 25 tr mỗi nhà, 100 tr mỗi khách sạn.',
    effect: { type: 'repairs', perHouse: 25, perHotel: 100 },
  },
  {
    id: 'ch13',
    deck: 'chance',
    text: 'Phạt nguội vượt tốc độ: trả 15 tr.',
    effect: { type: 'pay', amount: 15 },
  },
  {
    id: 'ch14',
    deck: 'chance',
    text: 'Ghé thăm METUB. Đi qua Khởi Hành thì nhận 200 tr.',
    effect: { type: 'moveTo', to: 5 },
    logo: 'metub',
  },
  {
    id: 'ch15',
    deck: 'chance',
    text: 'Được bầu làm Chủ tịch HĐQT: trả mỗi người chơi 50 tr.',
    effect: { type: 'payEach', amount: 50 },
  },
  {
    id: 'ch16',
    deck: 'chance',
    text: 'Dự án bất động sản sinh lời: nhận 150 tr.',
    effect: { type: 'collect', amount: 150 },
  },
  {
    id: 'ch17',
    deck: 'chance',
    text: 'Cháy nhà! Một căn nhà bất kỳ của bạn bị thiêu rụi (mất 1 nhà).',
    effect: { type: 'fire' },
  },
  {
    id: 'ch18',
    deck: 'chance',
    text: 'Tranh chấp đất đai: bạn được chọn 1 căn nhà của người khác để đập.',
    effect: { type: 'demolishNeighbor' },
  },
  {
    id: 'ch19',
    deck: 'chance',
    text: 'Làm từ thiện bắt buộc: chọn 1 ô đất (chưa xây nhà) của bạn để tặng cho một người chơi khác.',
    effect: { type: 'giftProperty' },
  },
  {
    id: 'ch20',
    deck: 'chance',
    text: '🎉 Tổ chức Lễ hội! Chọn 1 ô đất của bạn: tiền thuê ô đó tăng ngẫu nhiên ×2 đến ×4.',
    effect: { type: 'festival' },
  },
  {
    id: 'ch21',
    deck: 'chance',
    text: '🎰 Trúng Vietlott Jackpot! Nhận 3 tỷ.',
    effect: { type: 'collect', amount: 3000, fixed: true },
    freestyleOnly: true,
  },
  {
    id: 'ch22',
    deck: 'chance',
    text: '😈 Ác Quỷ · Băng giá! Toàn bộ nhà đất của bạn bị đóng băng 3 vòng: ai dừng ở ô của bạn không phải trả tiền thuê, bạn cũng không được xây nhà.',
    effect: { type: 'freeze', rounds: 3 },
    devil: true,
  },
  {
    id: 'ch23',
    deck: 'chance',
    text: '😈 Ác Quỷ · Thiên Lôi đánh xuống! 3 ô có nhà ngẫu nhiên trên bàn bị phá sập hết nhà.',
    effect: { type: 'thunder', count: 3 },
    devil: true,
  },
  {
    id: 'ch24',
    deck: 'chance',
    text: '😈 Ác Quỷ · Dịch chuyển! Chọn 1 ô bất kỳ trên bàn cờ để đi tới (qua Khởi Hành vẫn nhận lương).',
    effect: { type: 'teleport' },
    devil: true,
  },
];

export const CHEST_CARDS: readonly Card[] = [
  {
    id: 'kv01',
    deck: 'chest',
    text: 'Về Khởi Hành, nhận 200 tr.',
    effect: { type: 'moveTo', to: 0 },
  },
  {
    id: 'kv02',
    deck: 'chest',
    text: 'Ngân hàng tính nhầm lãi có lợi cho bạn: nhận 200 tr.',
    effect: { type: 'collect', amount: 200 },
  },
  {
    id: 'kv03',
    deck: 'chest',
    text: 'Khám sức khoẻ định kỳ: trả 50 tr.',
    effect: { type: 'pay', amount: 50 },
  },
  {
    id: 'kv04',
    deck: 'chest',
    text: 'Bán cổ phiếu Vingroup: nhận 50 tr.',
    effect: { type: 'collect', amount: 50 },
    logo: 'vingroup',
  },
  {
    id: 'kv05',
    deck: 'chest',
    text: 'Thẻ Bảo Lãnh — Luật sư bảo lãnh thành công: dùng để ra khỏi Phòng Tạm Giữ. Giữ lại hoặc bán được.',
    effect: { type: 'jailFree' },
  },
  {
    id: 'kv06',
    deck: 'chest',
    text: 'Về Phòng Tạm Giữ ngay, không qua Khởi Hành, không nhận 200 tr.',
    effect: { type: 'goToJail' },
  },
  {
    id: 'kv07',
    deck: 'chest',
    text: 'Thưởng Tết: nhận 100 tr.',
    effect: { type: 'collect', amount: 100 },
  },
  {
    id: 'kv08',
    deck: 'chest',
    text: 'Hoàn thuế thu nhập cá nhân: nhận 20 tr.',
    effect: { type: 'collect', amount: 20 },
  },
  {
    id: 'kv09',
    deck: 'chest',
    text: 'Lì xì Tết: mỗi người chơi lì xì bạn 10 tr.',
    effect: { type: 'collectEach', amount: 10 },
  },
  {
    id: 'kv10',
    deck: 'chest',
    text: 'Bảo hiểm nhân thọ đáo hạn: nhận 100 tr.',
    effect: { type: 'collect', amount: 100 },
  },
  {
    id: 'kv11',
    deck: 'chest',
    text: 'Viện phí: trả 100 tr.',
    effect: { type: 'pay', amount: 100 },
  },
  {
    id: 'kv12',
    deck: 'chest',
    text: 'Đóng học phí cho con: trả 50 tr.',
    effect: { type: 'pay', amount: 50 },
  },
  {
    id: 'kv13',
    deck: 'chest',
    text: 'Phí tư vấn: nhận 25 tr.',
    effect: { type: 'collect', amount: 25 },
  },
  {
    id: 'kv14',
    deck: 'chest',
    text: 'Phường sửa đường trước nhà: trả 40 tr mỗi nhà, 115 tr mỗi khách sạn.',
    effect: { type: 'repairs', perHouse: 40, perHotel: 115 },
  },
  {
    id: 'kv15',
    deck: 'chest',
    text: 'Giải nhì karaoke tổ dân phố: nhận 10 tr.',
    effect: { type: 'collect', amount: 10 },
  },
  {
    id: 'kv16',
    deck: 'chest',
    text: 'Nhận thừa kế: 100 tr.',
    effect: { type: 'collect', amount: 100 },
  },
  {
    id: 'kv17',
    deck: 'chest',
    text: 'Chúc mừng sinh nhật! Mỗi người chơi tặng bạn 20 tr.',
    effect: { type: 'collectEach', amount: 20 },
  },
  {
    id: 'kv18',
    deck: 'chest',
    text: 'Chập điện: một căn nhà bất kỳ của bạn bị cháy (mất 1 nhà).',
    effect: { type: 'fire' },
  },
  {
    id: 'kv19',
    deck: 'chest',
    text: 'Trúng thưởng bốc thăm: nhận miễn phí 1 ô đất bất kỳ còn thuộc ngân hàng.',
    effect: { type: 'freeProperty' },
  },
  {
    id: 'kv20',
    deck: 'chest',
    text: '🎉 Lễ hội làng! Chọn 1 ô đất của bạn để mở hội: tiền thuê ô đó tăng ngẫu nhiên ×2 đến ×4.',
    effect: { type: 'festival' },
  },
  {
    id: 'kv21',
    deck: 'chest',
    text: '💸 Đầu tư thua lỗ, trả cho giang hồ 1 tỷ.',
    effect: { type: 'pay', amount: 1000, fixed: true },
    freestyleOnly: true,
  },
  {
    id: 'kv22',
    deck: 'chest',
    text: '😈 Ác Quỷ · Hoán đổi số phận! Đổi toàn bộ tài sản (tiền, đất, nhà) của bạn với một người chơi khác được chọn ngẫu nhiên.',
    effect: { type: 'swapAssets' },
    devil: true,
  },
];

/**
 * Cờ Chủ tịch. `chest` = Chỉ Thị Trung Ương (ô 2, 17), `chance` = Biến Động (ô 22, 36), 17 thẻ. Ô 7 Sòng Bạc Tiền, ô 33 Đấu Trí.
 * Đặt SAU các thẻ cũ trong bộ bài để chỉ số thẻ của ván cũ đã lưu không đổi.
 */
const x = (id: string, deck: DeckId, text: string, effect: CardEffect): Card => ({
  id,
  deck,
  text,
  effect,
  xhcn: true,
});

export const XHCN_CHEST_CARDS: readonly Card[] = [
  x('xc01', 'chest', 'Trung ương cấp vốn đầu tư công: nhận 200 tỷ.', {
    type: 'collect',
    amount: 200,
  }),
  x('xc02', 'chest', 'Chương trình nông thôn mới: mỗi dự án Nông nghiệp của bạn nhận 30 tỷ.', {
    type: 'perSector',
    sector: 'NN',
    amount: 30,
  }),
  x('xc03', 'chest', 'Chỉ thị tiết kiệm chi thường xuyên: mỗi dự án của bạn nộp 10 tỷ.', {
    type: 'perProject',
    amount: -10,
  }),
  x('xc04', 'chest', 'Triệu tập về Kho Bạc: đi thẳng tới Kho Bạc và quyết toán.', {
    type: 'moveTo',
    to: 0,
  }),
  x('xc05', 'chest', 'Triệu tập họp kiểm điểm: vào Thanh Tra.', { type: 'goToJail' }),
  x('xc06', 'chest', 'Miễn kiểm điểm: giữ thẻ này để ra khỏi Thanh Tra một lần.', {
    type: 'jailFree',
  }),
  x('xc07', 'chest', 'Tương thân tương ái: hỗ trợ mỗi tỉnh khác 30 tỷ.', {
    type: 'payEach',
    amount: 30,
  }),
  x('xc08', 'chest', 'Bằng khen thi đua: nếu tỉnh bạn có đủ 3 ngành, nhận 200 tỷ.', {
    type: 'ifBalanced',
    amount: 200,
  }),
  x('xc09', 'chest', 'Điều chỉnh lương cơ sở: nộp 80 tỷ.', { type: 'pay', amount: 80 }),
  x('xc10', 'chest', 'Thu hút đầu tư nước ngoài: mỗi dự án Công nghiệp của bạn nhận 30 tỷ.', {
    type: 'perSector',
    sector: 'CN',
    amount: 30,
  }),
  x('xc11', 'chest', 'Kích cầu du lịch: mỗi dự án Kinh tế của bạn nhận 30 tỷ.', {
    type: 'perSector',
    sector: 'KT',
    amount: 30,
  }),
  x('xc12', 'chest', 'Hoàn thành vượt kế hoạch: nhận 100 tỷ.', { type: 'collect', amount: 100 }),
  x('xc13', 'chest', 'Kết nghĩa các tỉnh: mỗi tỉnh khác gửi bạn 20 tỷ.', {
    type: 'collectEach',
    amount: 20,
  }),
  x('xc14', 'chest', 'Kiểm toán Nhà nước: nộp 10% ngân sách đang có.', {
    type: 'shareOfCash',
    share: 0.1,
  }),
  x('xc15', 'chest', 'Vốn đối ứng: nhận 150 tỷ.', { type: 'collect', amount: 150 }),
  x(
    'xc16',
    'chest',
    'Giao Dự Án Trọng Điểm: đi tới ô Dự Án Trọng Điểm (qua Kho Bạc thì quyết toán).',
    {
      type: 'moveTo',
      to: 20,
    },
  ),
];

export const XHCN_CHANCE_CARDS: readonly Card[] = [
  x('xb01', 'chance', 'Bão lũ: mỗi dự án Nông nghiệp của bạn nộp 30 tỷ.', {
    type: 'perSector',
    sector: 'NN',
    amount: -30,
  }),
  x('xb02', 'chance', 'Hạn mặn: nộp 100 tỷ.', { type: 'pay', amount: 100 }),
  x('xb03', 'chance', 'Giá nông sản tăng: mỗi dự án Nông nghiệp của bạn nhận 25 tỷ.', {
    type: 'perSector',
    sector: 'NN',
    amount: 25,
  }),
  x('xb04', 'chance', 'Xuất khẩu gặp khó: mỗi dự án Công nghiệp của bạn nộp 25 tỷ.', {
    type: 'perSector',
    sector: 'CN',
    amount: -25,
  }),
  x('xb05', 'chance', 'Sự cố môi trường: nộp 150 tỷ.', { type: 'pay', amount: 150 }),
  x('xb06', 'chance', 'Dịch bệnh: mỗi dự án của bạn nộp 15 tỷ.', {
    type: 'perProject',
    amount: -15,
  }),
  x('xb07', 'chance', 'Được mùa bội thu: nhận 100 tỷ.', { type: 'collect', amount: 100 }),
  x('xb08', 'chance', 'Giải ngân chậm: lùi lại 3 ô.', { type: 'back', steps: 3 }),
  x('xb09', 'chance', 'Thanh tra đột xuất: vào Thanh Tra.', { type: 'goToJail' }),
  x('xb10', 'chance', 'Lạm phát: nộp 10% ngân sách đang có.', { type: 'shareOfCash', share: 0.1 }),
  x('xb11', 'chance', 'Bất động sản trầm lắng: mỗi dự án Kinh tế của bạn nộp 25 tỷ.', {
    type: 'perSector',
    sector: 'KT',
    amount: -25,
  }),
  x('xb12', 'chance', 'Chuyển giao công nghệ mới: mỗi dự án Công nghiệp của bạn nhận 25 tỷ.', {
    type: 'perSector',
    sector: 'CN',
    amount: 25,
  }),
  x('xb13', 'chance', 'Khách quốc tế tăng: mỗi dự án Kinh tế của bạn nhận 25 tỷ.', {
    type: 'perSector',
    sector: 'KT',
    amount: 25,
  }),
  x('xb14', 'chance', 'Giải phóng mặt bằng chậm: nộp 100 tỷ.', { type: 'pay', amount: 100 }),
  x('xb15', 'chance', 'Kiều hối về địa phương: nhận 80 tỷ.', { type: 'collect', amount: 80 }),
  x('xb16', 'chance', 'Dư luận về đầu tư dàn trải: nếu tỉnh bạn chưa có đủ 3 ngành, nộp 120 tỷ.', {
    type: 'ifUnbalanced',
    amount: 120,
  }),
  x(
    'xb17',
    'chance',
    '🔄 Hoán đổi danh phận! Đổi toàn bộ tỉnh (ngân sách, dự án, hạ tầng, Tự Chủ Tài Chính, mức thuế, số kỳ quyết toán, vốn ODA) với một tỉnh khác được chọn ngẫu nhiên.',
    { type: 'swapAssets' },
  ),
];

export const DECKS: Record<DeckId, readonly Card[]> = {
  chance: [...CHANCE_CARDS, ...XHCN_CHANCE_CARDS],
  chest: [...CHEST_CARDS, ...XHCN_CHEST_CARDS],
};

export function cardById(id: string): Card {
  const c = [...DECKS.chance, ...DECKS.chest].find((x) => x.id === id);
  if (!c) throw new Error(`Không có thẻ ${id}`);
  return c;
}

/** Thẻ có dùng trong ván này không (thẻ chỉ-Freestyle, thẻ Ác Quỷ, thẻ Cờ Chủ tịch) */
export function cardEnabled(card: Card, freestyle: boolean, devil = false, xhcn = false): boolean {
  if (xhcn || card.xhcn) return xhcn && !!card.xhcn;
  if (card.devil) return freestyle && devil;
  return freestyle || !card.freestyleOnly;
}

/** Chỉ số các thẻ dùng trong bộ bài theo chế độ chơi */
export function deckIndices(
  deck: DeckId,
  freestyle: boolean,
  devil = false,
  xhcn = false,
): number[] {
  return DECKS[deck]
    .map((_, i) => i)
    .filter((i) => cardEnabled(DECKS[deck][i]!, freestyle, devil, xhcn));
}
