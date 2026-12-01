/**
 * Cờ Chủ tịch (bản đơn giản, xem docs/xhcn/LUAT-DON-GIAN.md): luật thuần, không I/O.
 * Mọi con số gom ở `XHCN` để chỉnh sau khi chơi thử.
 */
import { ownable } from '../data/board.vi.js';
import {
  SECTORS,
  XHCN_INFRA,
  XHCN_PROJECTS,
  xhcnSquare,
  type Sector,
} from '../data/board.xhcn.vi.js';
import type { GameState, PlayerId, PlayerState, TaxLevel } from '../types.js';

export const XHCN = {
  startingCash: 1500,
  /** Cấp dự án tối đa (lưu ở PropertyState.houses) */
  maxLevel: 3,
  /** Thu nhập mỗi kỳ = giá × hệ số theo cấp */
  incomeFactors: [0.2, 0.4, 0.65, 0.9],
  /** Phí ghé thăm = giá × hệ số theo cấp */
  feeFactors: [0.1, 0.35, 0.7, 1.1],
  /** Trợ cấp Trung ương mỗi kỳ (chỉ khi chưa Tự Chủ Tài Chính) */
  subsidy: 150,
  /** Chi an sinh = welfare × số thứ tự kỳ × hệ số quy mô × hệ số cân đối */
  welfare: 150,
  /** Hệ số tăng an sinh mỗi kỳ theo số người chơi lúc đầu ván: 2–3 người 1; 4–5 người 0,5; 6 người 0,3 */
  welfareStepByPlayers: { 2: 1, 3: 1, 4: 0.5, 5: 0.5, 6: 0.3 } as Record<number, number>,
  /** Hệ số quy mô: +5% mỗi dự án, +4% mỗi cấp nâng cấp */
  welfarePerProject: 0.03,
  welfarePerLevel: 0.02,
  /** Hệ số cân đối: 3 ngành bằng nhau → ×0,6; lệch thì +15% cho mỗi dự án chênh (ngành nhiều nhất − ít nhất) */
  welfareBalanced: 0.6,
  welfarePerGap: 0.08,
  /**
   * Mức thuế của tỉnh: nhân thu nhập dự án, phí ghé thăm, chi an sinh, giá nâng cấp.
   * Giữ thuế cao từ kỳ thứ 2 liên tiếp: chi an sinh dùng hệ số "dân bất bình" thay cho hệ số thuế cao.
   */
  tax: {
    low: { income: 0.8, fee: 0.8, welfare: 0.85, upgrade: 0.8 },
    mid: { income: 1, fee: 1, welfare: 1, upgrade: 1 },
    high: { income: 1.25, fee: 1.2, welfare: 1.2, upgrade: 1.2 },
  },
  taxUnrestWelfare: 1.35,
  /** Bán dự án cho Trung Ương: nhận % giá dự án (cộng % tiền đã nâng cấp) */
  sellShare: 0.5,
  /** Vốn vay ODA: lãi mỗi kỳ quyết toán (% tiền gốc) */
  odaRatePct: 10,
  /** ODA: số kỳ quyết toán để có thêm ít nhất 1 hạ tầng */
  odaCommitSettlements: 3,
  /** Đủ 3 ngành: thu nhập dự án × */
  balancedMult: 1.5,
  reformCost: 200,
  /** Đã Tự Chủ Tài Chính: thu nhập dự án × (mất trợ cấp) */
  reformMult: 1.6,
  infraIncome: 40,
  infraFeePer: 25,
  /** Ô 4: nộp tỉ lệ tiền mặt */
  taxShare: 0.1,
  /** Ô 38 */
  disasterFund: 100,
  /** Ô 20, khi đủ 3 ngành */
  emulationBonus: 150,
  /** Giới hạn thời gian ván mặc định (phút) */
  timeLimitMinutes: 60 as const,
} as const;

export function isXhcn(s: GameState): boolean {
  return s.rules.mode === 'xhcn';
}

export function isProjectPos(pos: number): boolean {
  return XHCN_PROJECTS.includes(pos);
}

export function isInfraPos(pos: number): boolean {
  return XHCN_INFRA.includes(pos);
}

export function sectorOf(pos: number): Sector | null {
  return xhcnSquare(pos).sector ?? null;
}

/** Giá nâng 1 cấp của dự án */
export function upgradeCost(pos: number): number {
  return xhcnSquare(pos).upgradeCost ?? 0;
}

export function incomeAt(pos: number, level: number): number {
  return Math.round(ownable(pos).price * XHCN.incomeFactors[level]!);
}

export function feeAt(pos: number, level: number): number {
  return Math.round(ownable(pos).price * XHCN.feeFactors[level]!);
}

function activeOwned(s: GameState, id: PlayerId, list: readonly number[]): number[] {
  return list.filter((i) => {
    const st = s.properties[i];
    return st?.owner === id && !st.mortgaged;
  });
}

/** Số dự án đang hoạt động (không thế chấp) theo ngành */
export function sectorCounts(s: GameState, id: PlayerId): Record<Sector, number> {
  const out: Record<Sector, number> = { CN: 0, NN: 0, KT: 0 };
  for (const i of activeOwned(s, id, XHCN_PROJECTS)) out[sectorOf(i)!]++;
  return out;
}

/**
 * Hệ số chi an sinh của tỉnh:
 * - quy mô: 1 + 5% × số dự án + 4% × tổng cấp nâng cấp (tỉnh càng to, bộ máy càng tốn);
 * - cân đối: 3 ngành có số dự án bằng nhau (≥ 1) → ×0,6; lệch thì × (1 + 15% × (ngành nhiều nhất − ngành ít nhất)).
 */
export function welfareFactor(
  s: GameState,
  id: PlayerId,
): {
  factor: number;
  size: number;
  balance: number;
  projects: number;
  levels: number;
  gap: number;
} {
  const c = sectorCounts(s, id);
  const projects = c.CN + c.NN + c.KT;
  const levels = activeOwned(s, id, XHCN_PROJECTS).reduce(
    (a, i) => a + (s.properties[i]?.houses ?? 0),
    0,
  );
  const size = 1 + XHCN.welfarePerProject * projects + XHCN.welfarePerLevel * levels;
  const vals = SECTORS.map((k) => c[k]);
  const gap = Math.max(...vals) - Math.min(...vals);
  const balance =
    projects === 0 ? 1 : gap === 0 ? XHCN.welfareBalanced : 1 + XHCN.welfarePerGap * gap;
  return { factor: Math.round(size * balance * 100) / 100, size, balance, projects, levels, gap };
}

/** Có đủ 3 ngành (mỗi ngành ít nhất 1 dự án không thế chấp) */
export function isBalanced(s: GameState, id: PlayerId): boolean {
  const c = sectorCounts(s, id);
  return SECTORS.every((k) => c[k] > 0);
}

export function missingSectors(s: GameState, id: PlayerId): Sector[] {
  const c = sectorCounts(s, id);
  return SECTORS.filter((k) => c[k] === 0);
}

/** Số ô (dự án + hạ tầng) đang hoạt động của tỉnh — dùng cho cam kết vốn ODA */
export function activeAssetCount(s: GameState, id: PlayerId): number {
  return activeOwned(s, id, [...XHCN_PROJECTS, ...XHCN_INFRA]).length;
}

export function activeInfraCount(s: GameState, id: PlayerId): number {
  return activeOwned(s, id, XHCN_INFRA).length;
}

/** Phí khi tỉnh khác dừng ở ô `pos` (0 nếu chưa có chủ / thế chấp) */
export function xhcnFee(s: GameState, pos: number): number {
  const st = s.properties[pos];
  if (!st?.owner || st.mortgaged) return 0;
  const base = isInfraPos(pos)
    ? XHCN.infraFeePer * activeInfraCount(s, st.owner)
    : feeAt(pos, st.houses);
  return Math.round(base * XHCN.tax[taxOf(s, st.owner)].fee);
}

/** Bước tăng an sinh mỗi kỳ theo số người chơi lúc đầu ván */
export function welfareStep(s: GameState): number {
  const n = s.players.length;
  return XHCN.welfareStepByPlayers[Math.min(6, Math.max(2, n))] ?? 1;
}

/** Hệ số kỳ của chi an sinh: kỳ 1 = 1, mỗi kỳ sau cộng thêm bước theo số người chơi */
export function periodFactor(s: GameState, k: number): number {
  return Math.round((1 + welfareStep(s) * Math.max(0, k - 1)) * 100) / 100;
}

/** Mức thuế đang áp dụng của tỉnh */
export function taxOf(s: GameState, id: PlayerId): TaxLevel {
  return s.players.find((p) => p.id === id)?.tax ?? 'mid';
}

/** Giá nâng cấp dự án theo mức thuế của chủ ô */
export function upgradeCostFor(s: GameState, pos: number): number {
  const owner = s.properties[pos]?.owner;
  return Math.round(upgradeCost(pos) * (owner ? XHCN.tax[taxOf(s, owner)].upgrade : 1));
}

/** Hệ số an sinh theo thuế (giữ thuế cao từ kỳ thứ 2 liên tiếp: dân bất bình) */
export function taxWelfareMult(p: PlayerState): number {
  const t = p.tax ?? 'mid';
  if (t === 'high' && (p.taxHighStreak ?? 0) >= 1) return XHCN.taxUnrestWelfare;
  return XHCN.tax[t].welfare;
}

export interface Settlement {
  /** Số thứ tự kỳ */
  k: number;
  /** Tổng thu nhập dự án gốc (chưa nhân) */
  projectBase: number;
  /** Thu nhập dự án sau khi nhân đủ 3 ngành / Tự Chủ Tài Chính */
  projectIncome: number;
  infraIncome: number;
  subsidy: number;
  welfare: number;
  /** Hệ số an sinh (quy mô × cân đối) */
  welfareFactor: number;
  /** Hệ số kỳ: 1 + bước × (k − 1), bước theo số người chơi */
  periodFactor: number;
  /** Mức thuế kỳ này và hệ số an sinh theo thuế */
  tax: TaxLevel;
  taxWelfare: number;
  /** Giữ thuế cao kỳ thứ 2 liên tiếp trở đi */
  unrest: boolean;
  /** Lãi vốn vay ODA phải trả kỳ này */
  odaInterest: number;
  balanced: boolean;
  reformed: boolean;
  net: number;
}

/** Quyết toán kỳ thứ `k` của tỉnh `p` theo tài sản hiện tại */
export function settlementFor(
  s: GameState,
  p: PlayerState,
  k: number,
  reformed = !!p.reformed,
): Settlement {
  let projectBase = 0;
  for (const i of activeOwned(s, p.id, XHCN_PROJECTS))
    projectBase += incomeAt(i, s.properties[i]!.houses);
  const balanced = isBalanced(s, p.id);
  const tax = p.tax ?? 'mid';
  const projectIncome =
    projectBase *
    (balanced ? XHCN.balancedMult : 1) *
    (reformed ? XHCN.reformMult : 1) *
    XHCN.tax[tax].income;
  const infraIncome = XHCN.infraIncome * activeInfraCount(s, p.id);
  const subsidy = reformed ? 0 : XHCN.subsidy;
  const wf = welfareFactor(s, p.id);
  const taxWelfare = taxWelfareMult(p);
  const welfare = Math.round(XHCN.welfare * periodFactor(s, k) * wf.factor * taxWelfare);
  const odaInterest = odaInterestOf(s, p.id);
  const net = Math.round(projectIncome + infraIncome + subsidy - welfare - odaInterest);
  return {
    k,
    projectBase,
    projectIncome,
    infraIncome,
    subsidy,
    welfare,
    welfareFactor: wf.factor,
    periodFactor: periodFactor(s, k),
    tax,
    taxWelfare,
    unrest: tax === 'high' && (p.taxHighStreak ?? 0) >= 1,
    odaInterest,
    balanced,
    reformed,
    net,
  };
}

/** Lãi vốn vay ODA mỗi kỳ quyết toán của một tỉnh (10% tiền gốc các khoản ODA đang vay) */
export function odaInterestOf(s: GameState, id: PlayerId): number {
  return (s.loans ?? [])
    .filter((l) => l.oda && l.borrower === id)
    .reduce((a, l) => a + Math.ceil((l.principal * XHCN.odaRatePct) / 100), 0);
}

/**
 * Tiền nhận khi bán lại một ô cho Trung Ương: 50% giá ô + 50% tiền đã nâng cấp.
 * Ô đang thế chấp: tiền thế chấp đã nhận coi như tiền bán (nhận 0).
 */
export function sellValue(s: GameState, pos: number): number {
  const st = s.properties[pos];
  if (!st || st.mortgaged) return 0;
  const price = ownable(pos).price;
  const upgrades = isProjectPos(pos) ? st.houses * upgradeCost(pos) : 0;
  return Math.round((price + upgrades) * XHCN.sellShare);
}

/** Dự báo kỳ quyết toán tới */
export function nextSettlement(s: GameState, p: PlayerState, reformed = !!p.reformed): Settlement {
  return settlementFor(s, p, (p.settlements ?? 0) + 1, reformed);
}

/** Kỳ Tự Chủ Tài Chính của bot (3–6), cố định theo id để mô phỏng tái lập được */
export function botReformAt(id: PlayerId): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 3 + (h % 4);
}
