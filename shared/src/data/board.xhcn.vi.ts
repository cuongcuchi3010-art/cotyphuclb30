/**
 * Bàn cờ chế độ Cờ Chủ tịch (rules.mode = 'xhcn').
 * Giữ nguyên 40 vị trí và `kind` của board.vi.ts (giá các ô cũng trùng), nên hình học bàn cờ không đổi.
 * File này chỉ đổi tên ô, gán ngành cho từng dự án và giá nâng cấp. Số liệu chép từ docs/xhcn/xhcn-data.json.
 * - Ô đất (street) và 2 ô tiện ích cũ (12, 28) là DỰ ÁN, mỗi dự án thuộc 1 ngành.
 * - 4 ô công ty truyền thông (5, 15, 25, 35) là HẠ TẦNG.
 */

export type Sector = 'CN' | 'NN' | 'KT';

export const SECTORS: readonly Sector[] = ['CN', 'NN', 'KT'];

export const SECTOR_INFO: Record<Sector, { name: string; short: string; color: string }> = {
  CN: { name: 'Công nghiệp', short: 'CN', color: '#B5651D' },
  NN: { name: 'Nông nghiệp', short: 'NN', color: '#4C9A2A' },
  KT: { name: 'Kinh tế', short: 'KT', color: '#1F6FB2' },
};

/** Màu ô hạ tầng */
export const INFRA_COLOR = '#8A8F98';

export interface XhcnSquare {
  name: string;
  /** Tên ngắn hiển thị trên ô */
  short?: string;
  /** Biểu tượng hiển thị trên ô */
  icon?: string;
  /** Chỉ có ở ô dự án */
  sector?: Sector;
  /** Giá nâng 1 cấp (chỉ ô dự án) */
  upgradeCost?: number;
}

const p = (
  name: string,
  sector: Sector,
  upgradeCost: number,
  icon: string,
  short?: string,
): XhcnSquare => ({
  name,
  sector,
  upgradeCost,
  icon,
  short,
});

export const XHCN_SQUARES: Record<number, XhcnSquare> = {
  0: { name: 'Kho Bạc – Kỳ Quyết Toán', short: 'Kho Bạc', icon: '🏛️' },
  1: p('HTX Nông Nghiệp', 'NN', 50, '🌾', 'HTX Nông Nghiệp'),
  2: { name: 'Chỉ Thị Trung Ương', short: 'Chỉ Thị', icon: '📜' },
  3: p('Trạm Giống Cây Trồng', 'NN', 50, '🌱', 'Trạm Giống'),
  4: { name: 'Nộp Ngân Sách Trung Ương', short: 'Nộp 10%', icon: '💰' },
  5: { name: 'Cảng Biển', icon: '⚓' },
  6: p('Xưởng Cơ Khí', 'CN', 50, '🔧'),
  7: { name: 'Biến Động', icon: '⚡' },
  8: p('Nhà Máy Dệt May', 'CN', 50, '🧵', 'Dệt May'),
  9: p('Nhà Máy Xi Măng', 'CN', 50, '🏗️', 'Xi Măng'),
  10: { name: 'Thanh Tra / Ghé Thăm', short: 'Thanh Tra', icon: '🔍' },
  11: p('Chợ Đầu Mối', 'KT', 100, '🛒'),
  12: p('Nhà Máy Thuỷ Điện', 'CN', 100, '⚡', 'Thuỷ Điện'),
  13: p('Cửa Hàng Mậu Dịch', 'KT', 100, '🏪', 'Mậu Dịch'),
  14: p('Khu Du Lịch Sinh Thái', 'KT', 100, '🏞️', 'Du Lịch Sinh Thái'),
  15: { name: 'Ga Đường Sắt', icon: '🚆' },
  16: p('Cánh Đồng Mẫu Lớn', 'NN', 100, '🌾', 'Cánh Đồng'),
  17: { name: 'Chỉ Thị Trung Ương', short: 'Chỉ Thị', icon: '📜' },
  18: p('Vùng Nuôi Thuỷ Sản', 'NN', 100, '🐟', 'Thuỷ Sản'),
  19: p('Công Trình Thuỷ Lợi', 'NN', 100, '💧', 'Thuỷ Lợi'),
  20: { name: 'Dự Án Trọng Điểm', short: 'Trọng Điểm', icon: '🎯' },
  21: p('Khu Công Nghiệp', 'CN', 150, '🏭'),
  22: { name: 'Biến Động', icon: '⚡' },
  23: p('Nhà Máy Đóng Tàu', 'CN', 150, '🚢', 'Đóng Tàu'),
  24: p('Khu Liên Hợp Gang Thép', 'CN', 150, '⚙️', 'Gang Thép'),
  25: { name: 'Sân Bay', icon: '✈️' },
  26: p('Trung Tâm Thương Mại', 'KT', 150, '🏬', 'TT Thương Mại'),
  27: p('Khu Kinh Tế Cửa Khẩu', 'KT', 150, '🛂', 'Cửa Khẩu'),
  28: p('Nhà Máy Lọc Dầu', 'CN', 100, '🛢️', 'Lọc Dầu'),
  29: p('Ngân Hàng Phát Triển Tỉnh', 'KT', 150, '🏦', 'Ngân Hàng'),
  30: { name: 'Đoàn Thanh Tra Về Tỉnh', short: 'Đoàn Thanh Tra', icon: '🚨' },
  31: p('Nông Trường Cà Phê', 'NN', 200, '☕', 'Cà Phê'),
  32: p('Tổ Hợp Chế Biến Nông Sản', 'NN', 200, '🥫', 'Chế Biến'),
  33: { name: 'Chỉ Thị Trung Ương', short: 'Chỉ Thị', icon: '📜' },
  34: p('Kho Dự Trữ Lương Thực', 'NN', 200, '🍚', 'Kho Lương Thực'),
  35: { name: 'Đường Cao Tốc', short: 'Cao Tốc', icon: '🛣️' },
  36: { name: 'Biến Động', icon: '⚡' },
  37: p('Khu Kinh Tế Ven Biển', 'KT', 200, '🌊', 'KT Ven Biển'),
  38: { name: 'Quỹ Phòng Chống Thiên Tai', short: 'Quỹ Thiên Tai', icon: '🌀' },
  39: p('Trung Tâm Tài Chính', 'KT', 200, '💹', 'Tài Chính'),
};

/** Các ô dự án (24 ô: 8 CN, 8 NN, 8 KT) */
export const XHCN_PROJECTS: readonly number[] = Object.entries(XHCN_SQUARES)
  .filter(([, sq]) => sq.sector)
  .map(([i]) => Number(i));

/** Các ô hạ tầng */
export const XHCN_INFRA: readonly number[] = [5, 15, 25, 35];

export const XHCN_DECK_NAMES = { chest: 'Chỉ Thị Trung Ương', chance: 'Biến Động' } as const;

export function xhcnSquare(index: number): XhcnSquare {
  const sq = XHCN_SQUARES[index];
  if (!sq) throw new Error(`Ô không tồn tại: ${index}`);
  return sq;
}
