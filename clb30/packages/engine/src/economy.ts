/**
 * Mọi con số của chế độ CLB30 (đơn vị k). Chỉnh ở đây để cân bằng, không sửa logic.
 * Đây là bản chơi thử; cân bằng lại bằng mô phỏng bot (test/sim.test.ts).
 */
import type { Rules } from './types.js';

export const DEFAULT_RULES: Rules = {
  startingCash: 2000,
  goSalary: 300,
  durationMinutes: 20,
  winSide: true,
  winGroups: true,
  winResorts: true,
  buyback: true,
  firstLapMaxLevel: 2,
  rollSeconds: 15,
  decideSeconds: 20,
  attackCards: true,
};

export const ECONOMY = {
  /** Tiền ra ô kẹt */
  jailFine: 200,
  /** Số lần tung trượt tối đa ở ô kẹt; lần thứ này trượt thì tự ra và đi theo tổng */
  jailMaxTries: 3,
  /** Phí bay ở ô bay */
  travelFee: 50,
  /** Phí đăng cai ở ô Cúp */
  cupFee: 50,
  /** Thang hệ số Cúp: mỗi lần có người đăng cai tăng 1 bậc, tới cuối thì giữ */
  cupLadder: [2, 3, 4, 6, 8, 12],
  /** Thuế: tỷ lệ trên tổng giá trị đất + nhà */
  taxRate: 0.1,
  festivalMult: 1.5,
  groupMult: 2,
  buybackMult: 2,
  /** Giá xây mỗi cấp = giá đất × hệ số (Nhà 1, Nhà 2, Nhà 3, Hotel) */
  buildFactors: [0.5, 0.5, 0.5, 1] as const,
  /** Thuê thành phố = giá đất × hệ số theo cấp (Đất, Nhà 1, Nhà 2, Nhà 3, Hotel) */
  rentFactors: [0.15, 0.5, 1.2, 2.4, 4] as const,
  /** Thuê resort theo số resort chủ đang giữ (1, 2, 3, 4) */
  resortRent: [50, 120, 250, 500] as const,
  /** Cúp điện: số lượt của chủ ô */
  blackoutTurns: 2,
  /** Tiền thẻ */
  cards: {
    bonus100: 100,
    bonus200: 200,
    fine100: 100,
    fine150: 150,
    gift: 100,
  },
} as const;

/** Làm tròn lên bội số 10k */
export function round10(n: number): number {
  return Math.ceil(n / 10) * 10;
}
