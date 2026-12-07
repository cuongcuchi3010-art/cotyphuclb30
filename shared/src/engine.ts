import {
  BOARD_SIZE,
  GO_SALARY,
  GROUP_MEMBERS,
  HOTEL_LEVEL,
  HOTEL_STOCK,
  HOUSE_STOCK,
  JAIL_FINE,
  JAIL_INDEX,
  OWNABLE_INDICES,
  PARKING_INDEX,
  TRANSPORT_INDICES,
  TRANSPORT_RENT,
  UTILITY_INDICES,
  UTILITY_MULTIPLIER,
  isOwnable,
  mortgageTransferFee,
  mortgageValue,
  ownable,
  square,
  unmortgageCost,
  type StreetSquare,
} from './data/board.vi.js';
import { DECKS, cardEnabled, deckIndices, type CardEffect, type DeckId } from './data/cards.vi.js';
import type { Action, Actor, GameEvent, MercyChoice, PlayerAction } from './actions.js';
import type {
  Creditor,
  Debt,
  Festival,
  GameState,
  PlayerId,
  PlayerState,
  PropertyState,
  BuildRule,
  CardChoiceKind,
  Casino,
  CasinoKind,
  BankQuestion,
  Quiz,
  QuizOp,
  Rng,
  Rules,
  TokenId,
  Trade,
  TradeSide,
} from './types.js';
import {
  BANK_LOAN_MAX,
  BANK_LOAN_RATE_PCT,
  BANK_LOAN_TURNS,
  DEFAULT_RULES,
  PLAYER_LOAN_MAX_TURNS,
  QUIZ_MATH_CATEGORY,
} from './types.js';
import {
  XHCN,
  activeAssetCount,
  isBalanced,
  isProjectPos,
  isXhcn,
  buysLeft,
  sectorCounts,
  sellValue as xhcnSellValue,
  upgradeCostFor as xhcnUpgradeCostFor,
  settlementFor,
  xhcnFee,
} from './xhcn/rules.js';

export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}

function fail(msg: string): never {
  throw new GameError(msg);
}

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

// ---------------------------------------------------------------------------
// Khởi tạo
// ---------------------------------------------------------------------------

export interface NewPlayer {
  id: PlayerId;
  name: string;
  token: TokenId;
}

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function rollDice(rng: Rng): [number, number] {
  return [rng.int(1, 6), rng.int(1, 6)];
}

/**
 * Tung khi nhấn giữ canh lực: lực chỉ là hiệu ứng (ghi vào nhật ký),
 * kết quả luôn ngẫu nhiên như tung thường.
 */
export function rollWithPower(rng: Rng, _power?: number): [number, number] {
  return rollDice(rng);
}

export interface CreateOptions {
  /** true (mặc định): bốc thăm thứ tự trước khi vào ván; false: tung xúc xắc chọn thứ tự ngay */
  drawOrder?: boolean;
}

export function createGame(
  players: NewPlayer[],
  rulesIn: Partial<Rules>,
  rng: Rng,
  opts: CreateOptions = {},
): ApplyResult {
  const draw = opts.drawOrder ?? true;
  if (players.length < 2 || players.length > 6) fail('Cần từ 2 đến 6 người chơi');
  const rules: Rules = { ...DEFAULT_RULES, ...rulesIn };
  const events: GameEvent[] = [];

  // Tung xúc xắc chọn thứ tự: cao đi trước, hoà thì tung lại giữa những người hoà
  const rolls: { playerId: PlayerId; dice: [number, number] }[] = [];
  const order = draw
    ? players.map((p) => p.id)
    : decideOrder(
        players.map((p) => p.id),
        rng,
        rolls,
      );

  const byId = new Map(players.map((p) => [p.id, p]));
  const ps: PlayerState[] = order.map((id) => {
    const p = byId.get(id)!;
    return {
      id: p.id,
      name: p.name,
      token: p.token,
      cash: rules.startingCash,
      position: 0,
      inJail: false,
      jailAttempts: 0,
      jailCards: [],
      bankrupt: false,
      stats: { rentCollected: 0, rentPaid: 0, jailVisits: 0, doubles: 0 },
      ...(rules.mode === 'xhcn' ? { settlements: 0, reformed: false } : {}),
    };
  });
  const xhcn = rules.mode === 'xhcn';

  const properties: Record<number, PropertyState> = {};
  for (const i of OWNABLE_INDICES) properties[i] = { owner: null, houses: 0, mortgaged: false };

  const state: GameState = {
    rules,
    players: ps,
    current: 0,
    properties,
    bank:
      rules.mode === 'freestyle' || xhcn
        ? { houses: FREESTYLE_STOCK, hotels: FREESTYLE_STOCK }
        : { houses: rules.houseStock ?? HOUSE_STOCK, hotels: rules.hotelStock ?? HOTEL_STOCK },
    decks: {
      chance: shuffle(
        deckIndices('chance', rules.mode === 'freestyle', rules.devilCards, xhcn),
        rng,
      ),
      chest: shuffle(deckIndices('chest', rules.mode === 'freestyle', rules.devilCards, xhcn), rng),
    },
    jackpot: 0,
    phase: draw ? { kind: 'drawOrder' } : { kind: 'awaitRoll' },
    doublesCount: 0,
    extraRoll: false,
    lastDice: null,
    rolled: false,
    debts: [],
    resume: { kind: 'none' },
    auction: null,
    auctionQueue: [],
    trades: [],
    mortgageChoices: [],
    turn: 1,
    bankruptCount: 0,
    winner: null,
    landings: new Array(BOARD_SIZE).fill(0),
    seq: 0,
    nextTradeId: 1,
    loans: [],
    loanOffers: [],
    nextLoanId: 1,
    lots: draw ? { picks: {}, remaining: ps.map((_, i) => i + 1) } : undefined,
  };
  if (draw) {
    events.push({ t: 'drawStart', count: ps.length });
  } else {
    events.push({ t: 'orderRolls', rolls, order });
    events.push({ t: 'turnStart', playerId: ps[0]!.id, turn: 1 });
  }
  return { state, events };
}

function decideOrder(
  ids: PlayerId[],
  rng: Rng,
  log: { playerId: PlayerId; dice: [number, number] }[],
): PlayerId[] {
  if (ids.length <= 1) return ids;
  const scored = ids.map((id) => {
    const dice = rollDice(rng);
    log.push({ playerId: id, dice });
    return { id, total: dice[0] + dice[1] };
  });
  const totals = [...new Set(scored.map((s) => s.total))].sort((a, b) => b - a);
  const out: PlayerId[] = [];
  for (const t of totals) {
    const tied = scored.filter((s) => s.total === t).map((s) => s.id);
    out.push(...(tied.length > 1 ? decideOrder(tied, rng, log) : tied));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Truy vấn tiện ích
// ---------------------------------------------------------------------------

export function getPlayer(s: GameState, id: PlayerId): PlayerState {
  const p = s.players.find((x) => x.id === id);
  if (!p) fail('Không tìm thấy người chơi');
  return p;
}

export function currentPlayer(s: GameState): PlayerState {
  return s.players[s.current]!;
}

export function getProp(s: GameState, pos: number): PropertyState {
  const p = s.properties[pos];
  if (!p) fail('Ô này không mua bán được');
  return p;
}

export function alivePlayers(s: GameState): PlayerState[] {
  return s.players.filter((p) => !p.bankrupt);
}

export function ownsWholeGroup(s: GameState, owner: PlayerId, pos: number): boolean {
  const sq = square(pos);
  if (sq.kind !== 'street') return false;
  return GROUP_MEMBERS[sq.group].every((i) => s.properties[i]?.owner === owner);
}

function groupOf(pos: number): readonly number[] {
  const sq = square(pos);
  return sq.kind === 'street' ? GROUP_MEMBERS[sq.group] : [pos];
}

/** Cả nhóm (nếu là đất) không có nhà nào */
export function groupHasNoBuildings(s: GameState, pos: number): boolean {
  return groupOf(pos).every((i) => (s.properties[i]?.houses ?? 0) === 0);
}

/**
 * Điều kiện "không có nhà" để thế chấp / giao dịch / tặng.
 * Cổ điển: cả nhóm màu không có nhà. Freestyle (xây theo từng ô, không cần trọn nhóm): chỉ cần chính ô đó không có nhà.
 */
export function blockHasNoBuildings(s: GameState, pos: number): boolean {
  if (isFreestyle(s) || isXhcn(s)) return (s.properties[pos]?.houses ?? 0) === 0;
  return groupHasNoBuildings(s, pos);
}

/** Giá xây 1 cấp ở ô `pos`: Cờ Chủ tịch theo dự án (kể cả ô 12, 28), chế độ khác là houseCost của ô đất */
export function levelCost(s: GameState, pos: number): number {
  if (isXhcn(s)) return xhcnUpgradeCostFor(s, pos);
  const sq = square(pos);
  return sq.kind === 'street' ? sq.houseCost : 0;
}

/** Trọn nhóm màu và không ô nào trong nhóm đang thế chấp */
function canBuildGroup(s: GameState, owner: PlayerId, pos: number): boolean {
  const sq = square(pos);
  if (sq.kind !== 'street') return false;
  return (
    ownsWholeGroup(s, owner, pos) &&
    GROUP_MEMBERS[sq.group].every((i) => !s.properties[i]!.mortgaged)
  );
}

/** Chế độ xây nhà của ván (ván cũ chưa có trường này = Trăm điều khó; Freestyle = theo ô) */
export function buildRuleOf(s: GameState): BuildRule {
  if (isFreestyle(s) || isXhcn(s)) return 'landing';
  return s.rules.buildRule ?? 'combined';
}

/** Ván chơi chế độ Freestyle */
export function isFreestyle(s: GameState): boolean {
  return s.rules.mode === 'freestyle';
}

/** Tiền qua Khởi Hành */
export function goSalary(s: GameState): number {
  return s.rules.goSalary ?? GO_SALARY;
}

/** Hệ số tiền thuê (chỉ Freestyle) */
export function rentMultOf(s: GameState): number {
  return isFreestyle(s) ? (s.rules.rentMult ?? 2) : 1;
}

/** Nhân tiền phạt / thuế / tiền thẻ theo hệ số Freestyle (làm tròn tới triệu) */
export function fee(s: GameState, amount: number): number {
  return isFreestyle(s) ? Math.round(amount * (s.rules.feeMult ?? 2)) : amount;
}

/** Tiền nộp để ra Tạm Giữ */
export function jailFine(s: GameState): number {
  return fee(s, JAIL_FINE);
}

/** Dừng ở ô của mình có được tính là "bước vào lại" để xây không */
function buildPassEligible(s: GameState, owner: PlayerId, pos: number): boolean {
  const rule = buildRuleOf(s);
  if (rule === 'color') return false;
  if (rule === 'landing') return !s.properties[pos]!.mortgaged;
  return canBuildGroup(s, owner, pos);
}

export function countOwned(s: GameState, owner: PlayerId, indices: readonly number[]): number {
  return indices.filter((i) => s.properties[i]?.owner === owner).length;
}

export interface RentContext {
  diceTotal: number;
  transportMultiplier?: number;
  /** Ép hệ số tiện ích (thẻ Cơ Hội: 10×) */
  utilityMultiplier?: number;
}

/** Tiền thuê khi dừng ở ô `pos` (0 nếu chưa có chủ / đang thế chấp) */
export function rentFor(s: GameState, pos: number, ctx: RentContext): number {
  // Cờ Chủ tịch: Dự Án Trọng Điểm nhân phí ghé thăm như Lễ Hội
  if (isXhcn(s)) return xhcnFee(s, pos) * festivalMult(s, pos);
  const base = baseRent(s, pos, ctx);
  return Math.round(base * rentMultOf(s)) * festivalMult(s, pos);
}

/** Freestyle: kho nhà coi như không giới hạn */
export const FREESTYLE_STOCK = 9999;

/** Freestyle: hệ số lễ hội ×2–×5, nghiêng về số nhỏ (trung bình ≈ ×3,2) */
export const FREESTYLE_FESTIVAL_WEIGHTS: readonly [number, number][] = [
  [2, 35],
  [3, 30],
  [4, 20],
  [5, 15],
];

function freestyleFestivalMult(rng: Rng): number {
  let r = rng.int(1, 100);
  for (const [m, w] of FREESTYLE_FESTIVAL_WEIGHTS) {
    if (r <= w) return m;
    r -= w;
  }
  return 2;
}

/** Số ô lễ hội tối đa cùng lúc trên bàn (mặc định; chủ phòng chọn 1–5) */
export const MAX_FESTIVALS = 3;

export function maxFestivals(s: GameState): number {
  return s.rules.maxFestivals ?? MAX_FESTIVALS;
}

/** Các lễ hội còn hiệu lực (ô vẫn thuộc người tổ chức), cũ nhất đứng đầu */
export function activeFestivals(s: GameState): Festival[] {
  const list = s.festivals ?? (s.festival ? [{ ...s.festival, mult: 2 }] : []);
  return list.filter((f) => s.properties[f.pos]?.owner === f.owner);
}

/** Hệ số tiền thuê do lễ hội (1 = không có lễ hội) */
export function festivalMult(s: GameState, pos: number): number {
  return activeFestivals(s).find((f) => f.pos === pos)?.mult ?? 1;
}

/** Ô đang có lễ hội (chủ ô vẫn là người tổ chức) */
export function isFestival(s: GameState, pos: number): boolean {
  return festivalMult(s, pos) > 1;
}

function baseRent(s: GameState, pos: number, ctx: RentContext): number {
  const sq = ownable(pos);
  const st = getProp(s, pos);
  if (!st.owner || st.mortgaged) return 0;
  if (sq.kind === 'street') {
    if (st.houses === 0) {
      const base = sq.rent[0];
      return ownsWholeGroup(s, st.owner, pos) ? base * 2 : base;
    }
    return sq.rent[st.houses]!;
  }
  if (sq.kind === 'transport') {
    const n = countOwned(s, st.owner, TRANSPORT_INDICES);
    return TRANSPORT_RENT[n]! * (ctx.transportMultiplier ?? 1);
  }
  const n = countOwned(s, st.owner, UTILITY_INDICES);
  const mult = ctx.utilityMultiplier ?? UTILITY_MULTIPLIER[n]!;
  return mult * ctx.diceTotal;
}

/** Giá trị thanh lý: tiền + 50% giá nhà + giá thế chấp các ô chưa thế chấp */
export function liquidationValue(s: GameState, id: PlayerId): number {
  const p = getPlayer(s, id);
  let v = p.cash;
  for (const i of OWNABLE_INDICES) {
    const st = s.properties[i]!;
    if (st.owner !== id) continue;
    if (st.houses > 0) v += st.houses * Math.floor(levelCost(s, i) / 2);
    if (!st.mortgaged) v += mortgageValue(i);
  }
  return v;
}

/** Tổng tài sản (chế độ giới hạn thời gian) */
export function netWorth(s: GameState, id: PlayerId): number {
  const p = getPlayer(s, id);
  let v = p.cash;
  for (const i of OWNABLE_INDICES) {
    const st = s.properties[i]!;
    if (st.owner !== id) continue;
    const sq = ownable(i);
    v += st.mortgaged ? Math.floor(sq.price / 2) : sq.price;
    if (st.houses > 0) v += st.houses * levelCost(s, i);
  }
  for (const l of s.loans ?? []) {
    if (l.borrower === id) v -= l.repay;
    if (l.lender === id) v += l.repay;
  }
  return v;
}

/** Dư nợ gốc đang vay ngân hàng */
export function bankLoanPrincipal(s: GameState, id: PlayerId): number {
  return (s.loans ?? [])
    .filter((l) => l.lender === 'bank' && l.borrower === id)
    .reduce((a, l) => a + l.principal, 0);
}

export function bankLoanRepay(amount: number): number {
  return Math.ceil((amount * (100 + BANK_LOAN_RATE_PCT)) / 100);
}

/** Thứ hạng hiện tại theo tổng tài sản (người phá sản xếp cuối) */
export function standings(s: GameState): { id: PlayerId; worth: number; rank: number }[] {
  const alive = alivePlayers(s)
    .map((p) => ({ id: p.id, worth: netWorth(s, p.id) }))
    .sort((a, b) => b.worth - a.worth);
  return alive.map((x, i) => ({ ...x, rank: i + 1 }));
}

export function totalOwed(s: GameState, id: PlayerId): number {
  return s.debts.filter((d) => d.from === id).reduce((a, d) => a + d.amount, 0);
}

export function ranking(s: GameState): PlayerId[] {
  if (s.endReason === 'timeUp') {
    const alive = alivePlayers(s)
      .slice()
      .sort((a, b) => netWorth(s, b.id) - netWorth(s, a.id))
      .map((p) => p.id);
    const dead = s.players
      .filter((p) => p.bankrupt)
      .sort((a, b) => (b.bankruptOrder ?? 0) - (a.bankruptOrder ?? 0))
      .map((p) => p.id);
    return [...alive, ...dead];
  }
  return s.players
    .slice()
    .sort((a, b) => {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      return (b.bankruptOrder ?? 0) - (a.bankruptOrder ?? 0);
    })
    .map((p) => p.id);
}

// ---------------------------------------------------------------------------
// applyAction
// ---------------------------------------------------------------------------

interface Ctx {
  s: GameState;
  ev: GameEvent[];
  rng: Rng;
}

export function applyAction(state: GameState, by: Actor, action: Action, rng: Rng): ApplyResult {
  const s: GameState = structuredClone(state);
  const c: Ctx = { s, ev: [], rng };
  if (s.phase.kind === 'gameOver') fail('Ván đã kết thúc');
  if (by === 'system') {
    applySystem(c, action);
  } else {
    const p = getPlayer(s, by);
    if (p.bankrupt) fail('Bạn đã phá sản');
    applyPlayer(c, p, action as PlayerAction);
  }
  // Đang chờ chọn (thẻ / ô Lễ Hội) mà không còn ô hợp lệ (vd. vừa đổi ô qua giao dịch): tự bỏ qua
  if (s.phase.kind === 'cardChoice' && choiceTargets(s, s.phase.choice).length === 0) autoChoose(c);
  s.seq++;
  return { state: s, events: c.ev };
}

function applySystem(c: Ctx, a: Action): void {
  const { s } = c;
  switch (a.type) {
    case 'auctionClose':
      if (s.phase.kind !== 'auction' || !s.auction) fail('Không có đấu giá');
      closeAuction(c);
      return;
    case 'autoLiquidate': {
      if (s.phase.kind !== 'raiseFunds') fail('Không ở pha gom tiền');
      autoLiquidate(c, s.phase.debtor);
      return;
    }
    case 'forceBankrupt': {
      const p = getPlayer(s, a.playerId);
      if (p.bankrupt) fail('Người chơi đã phá sản');
      forceBankrupt(c, p);
      return;
    }
    case 'timeUp':
      endGame(c, 'timeUp');
      return;
    case 'autoChoose':
      autoChoose(c);
      return;
    case 'mercyTimeout':
      if (s.phase.kind !== 'mercy') fail('Không có quyết định ân huệ nào');
      // Hết giờ: chủ ô chưa trả lời → coi như từ chối
      resolveMercy(c, 'full');
      return;
    case 'casinoTimeout':
      casinoTimeout(c);
      return;
    case 'quizTimeout':
      quizTimeout(c, a.question);
      return;
    case 'autoDraw': {
      if (s.phase.kind !== 'drawOrder' || !s.lots) fail('Không ở pha bốc thăm');
      const n = s.players.length;
      for (const p of s.players) {
        if (s.lots.picks[p.id]) continue;
        const taken = new Set(Object.values(s.lots.picks).map((x) => x.card));
        let card = 0;
        while (taken.has(card) && card < n) card++;
        pickLot(c, p, card);
      }
      finishDraw(c);
      return;
    }
    default:
      fail('Hành động hệ thống không hợp lệ');
  }
}

function requireCurrent(c: Ctx, p: PlayerState): void {
  if (currentPlayer(c.s).id !== p.id) fail('Chưa tới lượt bạn');
}

function requirePhase(c: Ctx, ...kinds: GameState['phase']['kind'][]): void {
  if (!kinds.includes(c.s.phase.kind)) fail('Không thể làm việc này lúc này');
}

/** Người được quản lý tài sản lúc này (xây/bán/thế chấp/chuộc) */
function canManage(s: GameState, p: PlayerState, op: 'build' | 'sell' | 'mortgage' | 'unmortgage') {
  if (s.phase.kind === 'raiseFunds') {
    if (s.phase.debtor === p.id) return op === 'sell' || op === 'mortgage';
    return false;
  }
  if (currentPlayer(s).id !== p.id) return false;
  return s.phase.kind === 'awaitRoll' || s.phase.kind === 'awaitBuy' || s.phase.kind === 'awaitEnd';
}

function applyPlayer(c: Ctx, p: PlayerState, a: PlayerAction): void {
  const { s } = c;
  switch (a.type) {
    case 'roll':
      requireCurrent(c, p);
      requirePhase(c, 'awaitRoll');
      doRoll(c, p, a.power);
      return;
    case 'payBail':
      requireCurrent(c, p);
      requirePhase(c, 'awaitRoll');
      if (!p.inJail) fail('Bạn không ở Phòng Tạm Giữ');
      if (p.cash < jailFine(s)) fail('Không đủ tiền nộp phạt');
      payToBank(c, p, jailFine(s), 'jailFine');
      leaveJail(c, p, 'paid');
      return;
    case 'useJailCard': {
      requireCurrent(c, p);
      requirePhase(c, 'awaitRoll');
      if (!p.inJail) fail('Bạn không ở Phòng Tạm Giữ');
      const deck = p.jailCards.shift();
      if (!deck) fail('Bạn không có Thẻ Bảo Lãnh');
      returnJailCard(s, deck);
      leaveJail(c, p, 'card');
      return;
    }
    case 'buy': {
      requireCurrent(c, p);
      if (s.phase.kind !== 'awaitBuy') fail('Không có ô nào để mua');
      const pos = s.phase.pos;
      const price = ownable(pos).price;
      if (p.cash < price) fail('Không đủ tiền mua ô này');
      if (buysLeft(s, p) === 0)
        fail(
          `Kỳ này đã mua đủ ${XHCN.earlyBuyLimit}/${XHCN.earlyBuyLimit} ô. Giao dịch bớt ô cho tỉnh khác để mua tiếp`,
        );
      p.cash -= price;
      getProp(s, pos).owner = p.id;
      if (isXhcn(s)) p.periodBuys = (p.periodBuys ?? 0) + 1;
      c.ev.push({ t: 'buy', playerId: p.id, pos, price });
      setNeutral(s);
      // Freestyle: mua xong được xây ngay tới 4 nhà
      const firstMax = s.rules.firstBuildMax ?? 4;
      if (isFreestyle(s) && square(pos).kind === 'street' && firstMax > 0) {
        s.buildPass = pos;
        s.buildPassLevel = 0;
        s.buildPassCap = firstMax;
        c.ev.push({ t: 'buildChance', playerId: p.id, pos });
      }
      proceed(c);
      return;
    }
    case 'decline': {
      requireCurrent(c, p);
      if (s.phase.kind !== 'awaitBuy') fail('Không có ô nào để từ chối');
      declineOffer(c, p, s.phase.pos);
      return;
    }
    case 'bid':
      placeBid(c, p, a.amount);
      return;
    case 'build':
      if (!canManage(s, p, 'build')) fail('Chỉ được xây nhà trong lượt của mình');
      {
        const n = a.count ?? 1;
        if (!Number.isInteger(n) || n < 1 || n > 5) fail('Số nhà không hợp lệ');
        // Xây liền n cấp: cấp nào không hợp lệ thì dừng cả lệnh (không xây dở dang)
        for (let k = 0; k < n; k++) build(c, p, a.pos);
      }
      return;
    case 'sell':
      if (!canManage(s, p, 'sell')) fail('Không thể bán nhà lúc này');
      sellBuilding(c, p, a.pos);
      return;
    case 'setTax': {
      if (!isXhcn(s)) fail('Chỉ có ở chế độ Cờ Chủ tịch');
      requireCurrent(c, p);
      p.taxNext = a.level;
      c.ev.push({ t: 'taxSet', playerId: p.id, level: a.level });
      return;
    }
    case 'sellProject': {
      if (!isXhcn(s)) fail('Chỉ có ở chế độ Cờ Chủ tịch');
      if (!canManage(s, p, 'mortgage')) fail('Không thể bán lúc này');
      const st = getProp(s, a.pos);
      if (st.owner !== p.id) fail('Ô này không phải của bạn');
      const amount = xhcnSellValue(s, a.pos);
      st.owner = null;
      st.houses = 0;
      st.mortgaged = false;
      s.mortgageChoices = s.mortgageChoices.filter((m) => m.pos !== a.pos);
      p.cash += amount;
      c.ev.push({ t: 'projectSold', playerId: p.id, pos: a.pos, amount });
      return;
    }
    case 'mortgage':
      if (!canManage(s, p, 'mortgage')) fail('Không thể thế chấp lúc này');
      mortgage(c, p, a.pos);
      return;
    case 'unmortgage':
      if (!canManage(s, p, 'unmortgage')) fail('Chỉ được chuộc ô trong lượt của mình');
      unmortgage(c, p, a.pos);
      return;
    case 'mortgageChoice':
      mortgageChoice(c, p, a.pos, a.redeem);
      return;
    case 'endTurn':
      requireCurrent(c, p);
      requirePhase(c, 'awaitEnd');
      nextTurn(c);
      return;
    case 'reform':
      // Cờ Chủ tịch: Tự Chủ Tài Chính trong lượt mình, trước khi tung. Một chiều.
      if (!isXhcn(s)) fail('Chỉ có trong chế độ Cờ Chủ tịch');
      requireCurrent(c, p);
      requirePhase(c, 'awaitRoll');
      if (p.reformed) fail('Tỉnh đã Tự Chủ Tài Chính rồi');
      if (p.cash < XHCN.reformCost) fail('Không đủ tiền để Tự Chủ Tài Chính');
      p.cash -= XHCN.reformCost;
      p.reformed = true;
      c.ev.push({ t: 'reform', playerId: p.id, cost: XHCN.reformCost });
      return;
    case 'payDebt': {
      if (s.phase.kind !== 'raiseFunds' || s.phase.debtor !== p.id) fail('Bạn không có nợ');
      const d = s.debts[0]!;
      if (p.cash < d.amount) fail('Chưa đủ tiền để trả');
      proceed(c);
      return;
    }
    case 'declareBankruptcy': {
      if (s.phase.kind !== 'raiseFunds' || s.phase.debtor !== p.id) fail('Bạn không có nợ');
      if (liquidationValue(s, p.id) >= totalOwed(s, p.id))
        fail('Bạn vẫn có thể gom đủ tiền, chưa thể tuyên bố phá sản');
      bankrupt(c, p, s.debts[0]!.to);
      proceed(c);
      return;
    }
    case 'resign':
      forceBankrupt(c, p);
      return;
    case 'drawLot':
      drawLot(c, p, a.card);
      return;
    case 'chooseDemolish':
      requireCurrent(c, p);
      if (s.phase.kind !== 'cardChoice' || s.phase.choice !== 'demolish')
        fail('Không có gì để chọn');
      doDemolish(c, p, a.pos);
      setNeutral(s);
      proceed(c);
      return;
    case 'casinoBet':
      casinoBet(c, p, a.amount);
      return;
    case 'casinoStake':
      casinoStake(c, p, a.pos);
      return;
    case 'casinoPass':
      casinoPass(c, p);
      return;
    case 'casinoRoll':
      casinoRoll(c, p);
      return;
    case 'quizJoin':
      quizJoin(c, p);
      return;
    case 'quizPass':
      quizPass(c, p);
      return;
    case 'quizAnswer':
      quizAnswer(c, p, a.value);
      return;
    case 'mercyRequest': {
      const d = mercyDebt(s, p.id);
      if (!d) fail('Chỉ xin ân huệ được khi không đủ tiền trả tiền thuê');
      d.mercyAsked = true;
      s.phase = {
        kind: 'mercy',
        pos: d.pos!,
        owner: d.to as PlayerId,
        payer: p.id,
        amount: d.amount,
      };
      c.ev.push({ t: 'mercyRequested', owner: d.to as PlayerId, payer: p.id, amount: d.amount });
      return;
    }
    case 'mercyChoice': {
      const ph = s.phase;
      if (ph.kind !== 'mercy' || ph.owner !== p.id)
        fail('Không có lời xin ân huệ nào để quyết định');
      resolveMercy(c, a.choice);
      return;
    }
    case 'chooseFestival':
      requireCurrent(c, p);
      if (s.phase.kind !== 'cardChoice' || s.phase.choice !== 'festival')
        fail('Không có gì để chọn');
      doFestival(c, p, a.pos);
      setNeutral(s);
      proceed(c);
      return;
    case 'chooseSwap':
      requireCurrent(c, p);
      if (s.phase.kind !== 'cardChoice' || s.phase.choice !== 'swap') fail('Không có gì để chọn');
      doSwap(c, p, a.to);
      setNeutral(s);
      proceed(c);
      return;
    case 'chooseTeleport':
      requireCurrent(c, p);
      if (s.phase.kind !== 'cardChoice' || s.phase.choice !== 'teleport')
        fail('Không có gì để chọn');
      if (!Number.isInteger(a.pos) || a.pos < 0 || a.pos >= BOARD_SIZE || a.pos === p.position)
        fail('Hãy chọn một ô khác ô đang đứng');
      setNeutral(s);
      doTeleport(c, p, a.pos);
      proceed(c);
      return;
    case 'chooseGift':
      requireCurrent(c, p);
      if (s.phase.kind !== 'cardChoice' || s.phase.choice !== 'gift') fail('Không có gì để chọn');
      doGift(c, p, a.pos, a.to);
      setNeutral(s);
      proceed(c);
      return;
    case 'bankLoan':
      takeBankLoan(c, p, a.amount);
      return;
    case 'repayLoan':
      repayLoan(c, p, a.id);
      return;
    case 'proposeLoan':
      proposeLoan(c, p, a);
      return;
    case 'acceptLoan':
      acceptLoan(c, p, a.id);
      return;
    case 'rejectLoan': {
      const o = s.loanOffers.find((x) => x.id === a.id);
      if (!o || o.to !== p.id) fail('Không tìm thấy đề nghị vay');
      s.loanOffers = s.loanOffers.filter((x) => x !== o);
      c.ev.push({ t: 'loanRejected', id: o.id, by: p.id });
      return;
    }
    case 'cancelLoan': {
      const o = s.loanOffers.find((x) => x.id === a.id);
      if (!o || o.from !== p.id) fail('Không tìm thấy đề nghị vay');
      s.loanOffers = s.loanOffers.filter((x) => x !== o);
      c.ev.push({ t: 'loanCancelled', id: o.id, reason: 'withdrawn' });
      return;
    }
    case 'proposeTrade':
      proposeTrade(c, p, a);
      return;
    case 'acceptTrade':
      acceptTrade(c, p, a.id);
      return;
    case 'rejectTrade': {
      const t = s.trades.find((x) => x.id === a.id);
      if (!t || t.to !== p.id) fail('Không tìm thấy đề nghị');
      s.trades = s.trades.filter((x) => x.id !== a.id);
      c.ev.push({ t: 'tradeRejected', tradeId: a.id, by: p.id });
      return;
    }
    case 'cancelTrade': {
      const t = s.trades.find((x) => x.id === a.id);
      if (!t || t.from !== p.id) fail('Không tìm thấy đề nghị');
      s.trades = s.trades.filter((x) => x.id !== a.id);
      c.ev.push({ t: 'tradeCancelled', tradeId: a.id, reason: 'withdrawn' });
      return;
    }
    default:
      fail('Hành động không hợp lệ');
  }
}

/** Phase trung gian trong lúc xử lý (sẽ được proceed() đặt lại) */
function setNeutral(s: GameState): void {
  s.phase = { kind: 'awaitEnd' };
}

// ---------------------------------------------------------------------------
// Tung xúc xắc, di chuyển, tạm giữ
// ---------------------------------------------------------------------------

function doRoll(c: Ctx, p: PlayerState, power?: number): void {
  const { s, rng } = c;
  if (power !== undefined && (!Number.isInteger(power) || power < 1 || power > 100))
    fail('Lực tung không hợp lệ');
  const dice = rollWithPower(rng, power);
  const doubles = dice[0] === dice[1];
  const total = dice[0] + dice[1];
  s.lastDice = dice;
  s.rolled = true;
  if (doubles) p.stats.doubles++;

  if (p.inJail) {
    c.ev.push({ t: 'roll', playerId: p.id, dice, doubles, purpose: 'jail', power });
    if (doubles) {
      p.inJail = false;
      p.jailAttempts = 0;
      s.extraRoll = false;
      c.ev.push({ t: 'leaveJail', playerId: p.id, how: 'doubles' });
      setNeutral(s);
      moveBy(c, p, total);
      landOn(c, p, { diceTotal: total });
      proceed(c);
      return;
    }
    p.jailAttempts++;
    s.extraRoll = false;
    if (p.jailAttempts >= 3) {
      // Lần thứ 3 thất bại: bắt buộc trả 50, đi theo lần tung này
      p.inJail = false;
      p.jailAttempts = 0;
      c.ev.push({ t: 'leaveJail', playerId: p.id, how: 'forced' });
      s.debts.push({ from: p.id, to: 'bank', amount: jailFine(s), reason: 'jailFine' });
      s.resume = { kind: 'moveAfterJail', steps: total };
      setNeutral(s);
      proceed(c);
      return;
    }
    c.ev.push({ t: 'jailStay', playerId: p.id, attempts: p.jailAttempts });
    s.phase = { kind: 'awaitEnd' };
    return;
  }

  c.ev.push({ t: 'roll', playerId: p.id, dice, doubles, purpose: 'move', power });
  if (doubles) {
    s.doublesCount++;
    if (s.doublesCount >= 3) {
      sendToJail(c, p, 'doubles');
      s.extraRoll = false;
      setNeutral(s);
      proceed(c);
      return;
    }
    s.extraRoll = true;
  } else {
    s.extraRoll = false;
  }
  setNeutral(s);
  moveBy(c, p, total, true);
  landOn(c, p, { diceTotal: total });
  proceed(c);
}

function leaveJail(c: Ctx, p: PlayerState, how: 'paid' | 'card'): void {
  p.inJail = false;
  p.jailAttempts = 0;
  c.ev.push({ t: 'leaveJail', playerId: p.id, how });
  // Vẫn ở pha awaitRoll: tung bình thường
}

function sendToJail(c: Ctx, p: PlayerState, reason: 'square' | 'card' | 'doubles'): void {
  const from = p.position;
  p.position = JAIL_INDEX;
  p.inJail = true;
  p.jailAttempts = 0;
  p.stats.jailVisits++;
  c.s.extraRoll = false;
  c.s.doublesCount = 0;
  c.ev.push({ t: 'move', playerId: p.id, from, to: JAIL_INDEX, steps: 0 });
  c.ev.push({ t: 'jail', playerId: p.id, reason });
}

/** Đi tiến `steps` ô, nhận lương nếu qua Khởi Hành */
function moveBy(c: Ctx, p: PlayerState, steps: number, byDice = false): void {
  const from = p.position;
  const to = (from + steps) % BOARD_SIZE;
  p.position = to;
  c.ev.push({ t: 'move', playerId: p.id, from, to, steps });
  if (from + steps >= BOARD_SIZE) {
    if (isXhcn(c.s)) {
      xhcnSettle(c, p);
      return;
    }
    const amount = byDice && to === 0 && c.s.rules.doubleGo ? goSalary(c.s) * 2 : goSalary(c.s);
    p.cash += amount;
    c.ev.push({ t: 'passGo', playerId: p.id, amount });
  }
}

/** Cờ Chủ tịch: qua / dừng Kho Bạc thì quyết toán một kỳ. Âm thì thành khoản nợ ngân hàng. */
function xhcnSettle(c: Ctx, p: PlayerState): void {
  p.settlements = (p.settlements ?? 0) + 1;
  p.periodBuys = 0;
  const r = settlementFor(c.s, p, p.settlements);
  c.ev.push({
    t: 'settlement',
    playerId: p.id,
    k: r.k,
    projectIncome: Math.round(r.projectIncome),
    infraIncome: r.infraIncome,
    subsidy: r.subsidy,
    welfare: r.welfare,
    welfareFactor: r.welfareFactor,
    periodFactor: r.periodFactor,
    tax: r.tax,
    unrest: r.unrest,
    odaInterest: r.odaInterest,
    balanced: r.balanced,
    reformed: r.reformed,
    net: r.net,
  });
  if (r.net >= 0) p.cash += r.net;
  else c.s.debts.push({ from: p.id, to: 'bank', amount: -r.net, reason: 'settlement' });
  odaCommitments(c, p);
  // Thuế: đếm số kỳ liên tiếp giữ thuế cao, rồi áp dụng mức đã chọn cho kỳ sau
  p.taxHighStreak = r.tax === 'high' ? (p.taxHighStreak ?? 0) + 1 : 0;
  if (p.taxNext) p.tax = p.taxNext;
}

/** ODA: có thêm hạ tầng thì đạt cam kết; quá 2 kỳ mà chưa có thì ODA bị thu hồi, trả gốc ngay */
function odaCommitments(c: Ctx, p: PlayerState): void {
  const { s } = c;
  const owned = activeAssetCount(s, p.id);
  for (const l of s.loans.filter((x) => x.oda && x.borrower === p.id && !x.oda.met)) {
    if (owned > l.oda!.infraBase) {
      l.oda!.met = true;
      c.ev.push({ t: 'odaCommitMet', playerId: p.id });
    } else if ((p.settlements ?? 0) >= l.oda!.deadline) {
      s.loans = s.loans.filter((x) => x !== l);
      s.debts.push({ from: p.id, to: 'bank', amount: l.principal, reason: 'loan' });
      c.ev.push({ t: 'odaRecalled', playerId: p.id, amount: l.principal });
    }
  }
}

function moveToForward(c: Ctx, p: PlayerState, to: number): void {
  const steps = (to - p.position + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE;
  moveBy(c, p, steps);
}

function landOn(c: Ctx, p: PlayerState, ctx: RentContext): void {
  const { s } = c;
  const pos = p.position;
  const sq = square(pos);
  s.landings[pos] = (s.landings[pos] ?? 0) + 1;
  c.ev.push({ t: 'land', playerId: p.id, pos });

  const ck = casinoKindAt(s, pos);
  if (ck === 'quiz') {
    openQuiz(c, p, pos);
    return;
  }
  if (ck) {
    openCasino(c, p, ck, pos);
    return;
  }
  if (isOwnable(sq)) {
    const st = getProp(s, pos);
    if (!st.owner) {
      // Cờ Chủ tịch, 5 kỳ đầu: đã mua đủ ô trong kỳ thì báo; giao dịch bớt ô cho tỉnh khác để mua được
      if (buysLeft(s, p) === 0)
        c.ev.push({ t: 'buyLimit', playerId: p.id, pos, limit: XHCN.earlyBuyLimit });
      s.phase = { kind: 'awaitBuy', pos };
      c.ev.push({ t: 'offer', playerId: p.id, pos });
      return;
    }
    if (isXhcn(s) && st.owner === p.id) {
      // Dừng lại dự án của mình: được nâng 1 cấp (tối đa cấp 3)
      if (isProjectPos(pos) && !st.mortgaged && st.houses < XHCN.maxLevel) {
        s.buildPass = pos;
        s.buildPassLevel = st.houses;
        s.buildPassCap = st.houses + 1;
        c.ev.push({ t: 'buildChance', playerId: p.id, pos });
      }
      return;
    }
    if (st.owner === p.id && sq.kind === 'street' && buildPassEligible(s, p.id, pos)) {
      s.buildPass = pos;
      s.buildPassLevel = st.houses;
      s.buildPassCap = null;
      c.ev.push({ t: 'buildChance', playerId: p.id, pos });
      return;
    }
    if (st.owner === p.id || st.mortgaged) return;
    const owner = getPlayer(s, st.owner);
    if (owner.bankrupt) return;
    if (isFrozen(s, owner.id)) {
      c.ev.push({ t: 'frozenRent', playerId: p.id, pos });
      return;
    }
    const amount = rentFor(s, pos, ctx);
    if (amount > 0) s.debts.push({ from: p.id, to: owner.id, amount, reason: 'rent', pos });
    return;
  }
  if (isXhcn(s) && (sq.kind === 'tax' || sq.kind === 'parking')) {
    xhcnSpecialSquare(c, p, pos);
    return;
  }
  switch (sq.kind) {
    case 'tax':
      s.debts.push({ from: p.id, to: 'bank', amount: fee(s, sq.amount), reason: 'tax', pos });
      return;
    case 'chance':
    case 'chest':
      drawCard(c, p, sq.kind);
      return;
    case 'goToJail':
      sendToJail(c, p, 'square');
      return;
    case 'parking':
      // Ô Lễ Hội: bật thay Cà Phê, hoặc luôn có ở Freestyle
      if ((s.rules.festivalSquare || isFreestyle(s)) && pos === PARKING_INDEX) {
        // Ô Lễ Hội: chọn 1 ô đất của mình để tổ chức (thuê ×2)
        if (festivalTargets(s, p.id).length === 0) return;
        s.phase = { kind: 'cardChoice', choice: 'festival' };
        c.ev.push({ t: 'choosing', playerId: p.id, choice: 'festival' });
        return;
      }
      if (jackpotOn(s) && s.jackpot > 0 && pos === PARKING_INDEX) {
        p.cash += s.jackpot;
        c.ev.push({ t: 'collect', playerId: p.id, amount: s.jackpot, reason: 'jackpot' });
        s.jackpot = 0;
      }
      return;
    default:
      return;
  }
}

// ---------------------------------------------------------------------------
// Thẻ bài
// ---------------------------------------------------------------------------

/** Cờ Chủ tịch: ô 4 (nộp 10% tiền mặt), ô 38 (Quỹ Thiên Tai), ô 20 (Dự Án Trọng Điểm) */
function xhcnSpecialSquare(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  if (pos === PARKING_INDEX) {
    // Dự Án Trọng Điểm: chọn 1 ô của mình, phí ghé thăm ×2–×4 (như Lễ Hội)
    if (festivalTargets(s, p.id).length === 0) return;
    s.phase = { kind: 'cardChoice', choice: 'festival' };
    c.ev.push({ t: 'choosing', playerId: p.id, choice: 'festival' });
    return;
  }
  const amount =
    pos === 4
      ? Math.round(Math.max(0, p.cash) * XHCN.taxShare)
      : pos === 38
        ? XHCN.disasterFund
        : 0;
  if (amount > 0) s.debts.push({ from: p.id, to: 'bank', amount, reason: 'tax', pos });
}

function cardsEnabledFor(s: GameState) {
  return (card: (typeof DECKS)[DeckId][number]) =>
    cardEnabled(card, isFreestyle(s), !!s.rules.devilCards, isXhcn(s));
}

function returnJailCard(s: GameState, deck: DeckId): void {
  const enabled = cardsEnabledFor(s);
  const idx = DECKS[deck].findIndex((card) => card.effect.type === 'jailFree' && enabled(card));
  s.decks[deck].push(idx);
}

/** Cờ Chủ tịch: thẻ cộng (+) / trừ (−) tiền của người rút */
function cardMoney(c: Ctx, p: PlayerState, amount: number): void {
  if (amount > 0) {
    p.cash += amount;
    c.ev.push({ t: 'collect', playerId: p.id, amount, reason: 'card' });
  } else if (amount < 0) {
    c.s.debts.push({ from: p.id, to: 'bank', amount: -amount, reason: 'card' });
  } else {
    c.ev.push({ t: 'cardNoEffect', playerId: p.id });
  }
}

function drawCard(c: Ctx, p: PlayerState, deck: DeckId): void {
  const { s } = c;
  let idx = s.decks[deck].shift();
  // Ván Cổ điển lưu từ trước có thể còn thẻ chỉ-Freestyle trong bộ: bỏ hẳn thẻ đó
  const enabled = cardsEnabledFor(s);
  while (idx !== undefined && !enabled(DECKS[deck][idx]!)) idx = s.decks[deck].shift();
  if (idx === undefined) return; // không thể xảy ra (bộ bài luôn có ít nhất 15 thẻ)
  const card = DECKS[deck][idx]!;
  c.ev.push({ t: 'card', playerId: p.id, deck, cardId: card.id });
  if (card.effect.type === 'jailFree') {
    p.jailCards.push(deck);
    c.ev.push({ t: 'getJailCard', playerId: p.id, deck });
  } else {
    s.decks[deck].push(idx);
  }
  applyCard(c, p, card.effect);
}

function nextIndexFrom(pos: number, targets: readonly number[]): number {
  for (let k = 1; k <= BOARD_SIZE; k++) {
    const i = (pos + k) % BOARD_SIZE;
    if (targets.includes(i)) return i;
  }
  return targets[0]!;
}

function applyCard(c: Ctx, p: PlayerState, e: CardEffect): void {
  const { s } = c;
  switch (e.type) {
    case 'moveTo':
      moveToForward(c, p, e.to);
      landOn(c, p, { diceTotal: diceTotal(s) });
      return;
    case 'nearestTransport': {
      moveToForward(c, p, nextIndexFrom(p.position, TRANSPORT_INDICES));
      landOn(c, p, { diceTotal: diceTotal(s), transportMultiplier: 2 });
      return;
    }
    case 'nearestUtility': {
      moveToForward(c, p, nextIndexFrom(p.position, UTILITY_INDICES));
      const st = getProp(s, p.position);
      if (st.owner && st.owner !== p.id && !st.mortgaged) {
        const dice = rollDice(c.rng);
        c.ev.push({
          t: 'roll',
          playerId: p.id,
          dice,
          doubles: dice[0] === dice[1],
          purpose: 'utility',
        });
        landOn(c, p, { diceTotal: dice[0] + dice[1], utilityMultiplier: 10 });
      } else {
        landOn(c, p, { diceTotal: diceTotal(s) });
      }
      return;
    }
    case 'collect': {
      const amount = e.fixed ? e.amount : fee(s, e.amount);
      p.cash += amount;
      c.ev.push({ t: 'collect', playerId: p.id, amount, reason: 'card' });
      return;
    }
    case 'pay':
      s.debts.push({
        from: p.id,
        to: 'bank',
        amount: e.fixed ? e.amount : fee(s, e.amount),
        reason: 'card',
      });
      return;
    case 'jailFree':
      return;
    case 'back': {
      const from = p.position;
      const to = (from - e.steps + BOARD_SIZE) % BOARD_SIZE;
      p.position = to;
      c.ev.push({ t: 'move', playerId: p.id, from, to, steps: -e.steps });
      landOn(c, p, { diceTotal: diceTotal(s) });
      return;
    }
    case 'goToJail':
      sendToJail(c, p, 'card');
      return;
    case 'repairs': {
      let amount = 0;
      for (const i of OWNABLE_INDICES) {
        const st = s.properties[i]!;
        if (st.owner !== p.id) continue;
        if (st.houses === HOTEL_LEVEL) amount += fee(s, e.perHotel);
        else amount += st.houses * fee(s, e.perHouse);
      }
      if (amount > 0) s.debts.push({ from: p.id, to: 'bank', amount, reason: 'card' });
      return;
    }
    case 'payEach':
      for (const o of alivePlayers(s)) {
        if (o.id !== p.id)
          s.debts.push({ from: p.id, to: o.id, amount: fee(s, e.amount), reason: 'payEach' });
      }
      return;
    case 'collectEach':
      for (const o of alivePlayers(s)) {
        if (o.id !== p.id)
          s.debts.push({ from: o.id, to: p.id, amount: fee(s, e.amount), reason: 'collectEach' });
      }
      return;
    case 'fire': {
      const targets = OWNABLE_INDICES.filter((i) => {
        const st = s.properties[i]!;
        return st.owner === p.id && st.houses > 0;
      });
      if (targets.length === 0) {
        c.ev.push({ t: 'cardNoEffect', playerId: p.id });
        return;
      }
      const pos = targets[c.rng.int(0, targets.length - 1)]!;
      loseOneLevel(s, pos);
      c.ev.push({
        t: 'houseLost',
        playerId: p.id,
        pos,
        level: s.properties[pos]!.houses,
        reason: 'fire',
      });
      return;
    }
    case 'festival': {
      if (festivalTargets(s, p.id).length === 0) {
        c.ev.push({ t: 'cardNoEffect', playerId: p.id });
        return;
      }
      s.phase = { kind: 'cardChoice', choice: 'festival' };
      c.ev.push({ t: 'choosing', playerId: p.id, choice: 'festival' });
      return;
    }
    case 'demolishNeighbor': {
      // Người rút thẻ tự chọn căn nhà của người khác để đập
      if (demolishTargets(s, p.id).length === 0) {
        c.ev.push({ t: 'cardNoEffect', playerId: p.id });
        return;
      }
      s.phase = { kind: 'cardChoice', choice: 'demolish' };
      c.ev.push({ t: 'choosing', playerId: p.id, choice: 'demolish' });
      return;
    }
    case 'giftProperty': {
      // Người rút thẻ tự chọn ô đất của mình và người nhận
      if (giftTargets(s, p.id).length === 0 || alivePlayers(s).length < 2) {
        c.ev.push({ t: 'cardNoEffect', playerId: p.id });
        return;
      }
      s.phase = { kind: 'cardChoice', choice: 'gift' };
      c.ev.push({ t: 'choosing', playerId: p.id, choice: 'gift' });
      return;
    }
    case 'freeze': {
      // Đóng băng toàn bộ nhà đất của người rút thẻ
      const until = s.turn + e.rounds * alivePlayers(s).length;
      s.frozen = { ...(s.frozen ?? {}), [p.id]: until };
      c.ev.push({ t: 'frozen', playerId: p.id, until });
      return;
    }
    case 'thunder': {
      const built = OWNABLE_INDICES.filter((i) => (s.properties[i]?.houses ?? 0) > 0);
      const hits: { pos: number; owner: PlayerId; houses: number }[] = [];
      for (let k = 0; k < e.count && built.length > 0; k++) {
        const pos = built.splice(c.rng.int(0, built.length - 1), 1)[0]!;
        const st = s.properties[pos]!;
        hits.push({ pos, owner: st.owner!, houses: st.houses });
        if (st.houses === HOTEL_LEVEL) s.bank.hotels++;
        else s.bank.houses += st.houses;
        st.houses = 0;
      }
      if (hits.length === 0) c.ev.push({ t: 'cardNoEffect', playerId: p.id });
      else c.ev.push({ t: 'thunder', playerId: p.id, hits });
      return;
    }
    case 'swapAssets': {
      // Hoán đổi với một người chơi khác chọn NGẪU NHIÊN (không được chọn)
      const others = alivePlayers(s).filter((o) => o.id !== p.id);
      if (others.length === 0) {
        c.ev.push({ t: 'cardNoEffect', playerId: p.id });
        return;
      }
      doSwap(c, p, others[c.rng.int(0, others.length - 1)]!.id);
      return;
    }
    case 'teleport': {
      s.phase = { kind: 'cardChoice', choice: 'teleport' };
      c.ev.push({ t: 'choosing', playerId: p.id, choice: 'teleport' });
      return;
    }
    case 'perSector':
      cardMoney(c, p, e.amount * sectorCounts(s, p.id)[e.sector]);
      return;
    case 'perProject': {
      const n = Object.values(sectorCounts(s, p.id)).reduce((a, b) => a + b, 0);
      cardMoney(c, p, e.amount * n);
      return;
    }
    case 'ifBalanced':
      cardMoney(c, p, isBalanced(s, p.id) ? e.amount : 0);
      return;
    case 'ifUnbalanced':
      cardMoney(c, p, isBalanced(s, p.id) ? 0 : -e.amount);
      return;
    case 'shareOfCash':
      cardMoney(c, p, -Math.round(Math.max(0, p.cash) * e.share));
      return;
    case 'freeProperty': {
      const free = OWNABLE_INDICES.filter(
        (i) => s.properties[i]!.owner === null && !casinoKindAt(s, i),
      );
      if (free.length === 0) {
        c.ev.push({ t: 'cardNoEffect', playerId: p.id });
        return;
      }
      const pos = free[c.rng.int(0, free.length - 1)]!;
      s.properties[pos]!.owner = p.id;
      c.ev.push({ t: 'propertyWon', playerId: p.id, pos });
      return;
    }
  }
}

function diceTotal(s: GameState): number {
  return s.lastDice ? s.lastDice[0] + s.lastDice[1] : 7;
}

// ---------------------------------------------------------------------------
// Bốc thăm thứ tự xuất phát
// ---------------------------------------------------------------------------

/** Số được rút ngẫu nhiên ĐÚNG LÚC lật lá thăm → không ai biết trước */
function pickLot(c: Ctx, p: PlayerState, card: number): void {
  const lots = c.s.lots!;
  const i = c.rng.int(0, lots.remaining.length - 1);
  const number = lots.remaining.splice(i, 1)[0]!;
  lots.picks[p.id] = { card, number };
  c.ev.push({ t: 'lotDrawn', playerId: p.id, card, number });
}

function drawLot(c: Ctx, p: PlayerState, card: number): void {
  const { s } = c;
  if (s.phase.kind !== 'drawOrder' || !s.lots) fail('Không ở pha bốc thăm');
  if (s.lots.picks[p.id]) fail('Bạn đã bốc thăm rồi');
  if (!Number.isInteger(card) || card < 0 || card >= s.players.length) fail('Lá thăm không hợp lệ');
  if (Object.values(s.lots.picks).some((x) => x.card === card)) fail('Lá này đã có người bốc');
  pickLot(c, p, card);
  if (s.players.every((x) => s.lots!.picks[x.id])) finishDraw(c);
}

function finishDraw(c: Ctx): void {
  const { s } = c;
  const picks = s.lots!.picks;
  s.players.sort((a, b) => picks[a.id]!.number - picks[b.id]!.number);
  s.current = 0;
  s.turn = 1;
  s.phase = { kind: 'awaitRoll' };
  c.ev.push({ t: 'orderDrawn', order: s.players.map((p) => p.id) });
  c.ev.push({ t: 'turnStart', playerId: s.players[0]!.id, turn: 1 });
}

// ---------------------------------------------------------------------------
// Quyền ân huệ
// ---------------------------------------------------------------------------

/** Chủ ô còn quyền ân huệ với người này không */
export function canMercy(s: GameState, owner: PlayerId, payer: PlayerId): boolean {
  if (s.rules.mercy === false || owner === payer) return false;
  return !(s.mercyUsed?.[owner] ?? []).includes(payer);
}

/** Khoản thuê đang chặn (người này thiếu tiền) mà còn xin ân huệ được */
export function mercyDebt(s: GameState, pid: PlayerId): Debt | null {
  if (s.phase.kind !== 'raiseFunds' || s.phase.debtor !== pid) return null;
  const d = s.debts[0];
  if (!d || d.from !== pid || d.reason !== 'rent' || d.to === 'bank' || d.mercyAsked) return null;
  if (getPlayer(s, pid).cash >= d.amount) return null;
  return canMercy(s, d.to, pid) ? d : null;
}

function resolveMercy(c: Ctx, choice: MercyChoice): void {
  const { s } = c;
  const ph = s.phase;
  if (ph.kind !== 'mercy') return;
  const amount = choice === 'free' ? 0 : choice === 'half' ? Math.ceil(ph.amount / 2) : ph.amount;
  if (choice !== 'full') {
    s.mercyUsed = { ...(s.mercyUsed ?? {}) };
    s.mercyUsed[ph.owner] = [...(s.mercyUsed[ph.owner] ?? []), ph.payer];
  }
  const d = s.debts.find(
    (x) => x.from === ph.payer && x.to === ph.owner && x.reason === 'rent' && x.pos === ph.pos,
  );
  if (d) {
    if (amount > 0) d.amount = amount;
    else s.debts.splice(s.debts.indexOf(d), 1);
  }
  c.ev.push({ t: 'mercy', owner: ph.owner, payer: ph.payer, pos: ph.pos, choice, amount });
  // Quay lại Gom tiền / trả nợ: đủ tiền thì trả luôn và đi tiếp
  s.phase = { kind: 'raiseFunds', debtor: ph.payer };
  proceed(c);
}

// ---------------------------------------------------------------------------
// Freestyle: Sòng Bạc
// ---------------------------------------------------------------------------

/** Ô Sòng Bạc Tiền / Sòng Bạc Đất (thay EVN / Viettel ở chế độ Freestyle) */
export const CASINO_CASH_POS = 12;
export const CASINO_LAND_POS = 28;
const CASINO_MIN_BET = 10;
/** Cược Sòng Bạc Tiền không giới hạn (cap = 0): mỗi người cược tối đa bằng tiền mặt của mình */
export const CASINO_UNLIMITED = 0;

/** Cờ Chủ tịch: Sòng Bạc Tiền ở ô 7, Đấu Trí ở ô 33 (thay 1 ô Biến Động và 1 ô Chỉ Thị) */
export const XHCN_CASINO_CASH_POS = 7;
export const XHCN_QUIZ_POS = 33;

export function casinoKindAt(s: GameState, pos: number): CasinoKind | null {
  if (isXhcn(s))
    return pos === XHCN_CASINO_CASH_POS ? 'cash' : pos === XHCN_QUIZ_POS ? 'quiz' : null;
  if (!isFreestyle(s)) return null;
  if (pos === CASINO_CASH_POS) return 'cash';
  // Ô 28: Đấu Trí (đã thay hẳn Sòng Bạc Đất)
  if (pos === CASINO_LAND_POS) return 'quiz';
  return null;
}

/** Ô người chơi có thể đặt ở Sòng Bạc Đất: mọi ô của mình (nhà / khách sạn trên ô đi kèm) */
export function casinoStakeTargets(s: GameState, pid: PlayerId): number[] {
  // Freestyle xây nhà ngay nên ô nào cũng có nhà: cho đặt mọi ô của mình, nhà đi kèm ô
  return OWNABLE_INDICES.filter((i) => s.properties[i]!.owner === pid && !casinoKindAt(s, i));
}

/**
 * Sòng Bạc Tiền: phần nhà cái còn trả được = tiền mặt nhà cái − tổng cược của người khác.
 * Tổng cược của cả bàn không vượt tiền mặt nhà cái, nên thua hết nhà cái vẫn trả đủ.
 */
export function casinoHouseRoom(s: GameState, exceptId?: PlayerId): number {
  const k = s.casino;
  if (!k || k.kind !== 'cash') return 0;
  let taken = 0;
  for (const [id, v] of Object.entries(k.bets)) if (id !== exceptId) taken += v;
  return Math.max(0, getPlayer(s, k.opener).cash - taken);
}

/** Mức cược tối đa của một người ở Sòng Bạc Tiền đang mở: tiền mặt của mình và phần nhà cái còn trả được */
export function casinoBetLimit(s: GameState, pid: PlayerId): number {
  const k = s.casino;
  if (!k || k.kind !== 'cash') return 0;
  const cash = getPlayer(s, pid).cash;
  const own = k.cap > 0 ? Math.min(k.cap, cash) : cash;
  return Math.max(0, Math.min(own, casinoHouseRoom(s, pid)));
}

const sumDice = (d: [number, number]) => d[0] + d[1];

function openCasino(c: Ctx, p: PlayerState, kind: CasinoKind, pos: number): void {
  const { s } = c;
  const others = alivePlayers(s).filter((o) => o.id !== p.id);
  let eligible: PlayerId[];
  let cap = 0;
  if (kind === 'cash') {
    const bettors = others.filter((o) => o.cash >= CASINO_MIN_BET);
    if (p.cash < CASINO_MIN_BET) {
      c.ev.push({ t: 'casinoSkip', kind, opener: p.id, reason: 'noCash' });
      return;
    }
    // Không giới hạn mức cược: nhà cái thua mà thiếu tiền thì phải gom tiền / phá sản như nợ thường
    cap = CASINO_UNLIMITED;
    eligible = bettors.map((o) => o.id);
    if (eligible.length === 0) {
      c.ev.push({ t: 'casinoSkip', kind, opener: p.id, reason: 'noPlayers' });
      return;
    }
  } else {
    eligible = alivePlayers(s)
      .filter((o) => casinoStakeTargets(s, o.id).length > 0)
      .map((o) => o.id);
    if (eligible.length < 2) {
      c.ev.push({ t: 'casinoSkip', kind, opener: p.id, reason: 'noPlayers' });
      return;
    }
  }
  s.casino = {
    kind,
    pos,
    opener: p.id,
    stage: 'bet',
    eligible,
    bets: {},
    passed: [],
    cap,
    rollers: [],
    rolls: {},
    round: 0,
  };
  s.phase = { kind: 'casino' };
  c.ev.push({ t: 'casinoOpen', kind, pos, opener: p.id, cap });
}

function requireCasinoBet(s: GameState, p: PlayerState) {
  const k = s.casino;
  if (s.phase.kind !== 'casino' || !k || k.stage !== 'bet') fail('Bàn cược không mở');
  if (!k.eligible.includes(p.id)) fail('Bạn không tham gia được bàn này');
  return k;
}

function casinoBet(c: Ctx, p: PlayerState, amount: number): void {
  const k = requireCasinoBet(c.s, p);
  if (k.kind !== 'cash') fail('Bàn này cược bằng ô đất');
  if (!Number.isInteger(amount) || amount < CASINO_MIN_BET)
    fail(`Cược tối thiểu ${CASINO_MIN_BET} tr`);
  const max = casinoBetLimit(c.s, p.id);
  if (max < CASINO_MIN_BET) fail('Nhà cái đã hết khả năng trả, không nhận thêm cược');
  if (amount > max) fail(`Cược tối đa ${max} (trong khả năng trả của nhà cái)`);
  k.bets[p.id] = amount;
  k.passed = k.passed.filter((x) => x !== p.id);
  c.ev.push({ t: 'casinoBet', playerId: p.id, amount });
  maybeStartRolling(c);
}

function casinoStake(c: Ctx, p: PlayerState, pos: number): void {
  const k = requireCasinoBet(c.s, p);
  if (k.kind !== 'land') fail('Bàn này cược bằng tiền');
  if (!casinoStakeTargets(c.s, p.id).includes(pos))
    fail('Chọn một ô của bạn mà cả nhóm chưa có nhà');
  k.bets[p.id] = pos;
  k.passed = k.passed.filter((x) => x !== p.id);
  c.ev.push({ t: 'casinoStake', playerId: p.id, pos });
  maybeStartRolling(c);
}

function casinoPass(c: Ctx, p: PlayerState): void {
  const k = requireCasinoBet(c.s, p);
  delete k.bets[p.id];
  if (!k.passed.includes(p.id)) k.passed.push(p.id);
  c.ev.push({ t: 'casinoPass', playerId: p.id });
  maybeStartRolling(c);
}

/** Mọi người đã quyết định → đổ xí ngầu ngay */
function maybeStartRolling(c: Ctx): void {
  const k = c.s.casino!;
  if (k.eligible.every((id) => id in k.bets || k.passed.includes(id))) startRolling(c);
}

function startRolling(c: Ctx): void {
  const k = c.s.casino!;
  const players = Object.keys(k.bets).filter((id) => k.eligible.includes(id));
  const enough = k.kind === 'cash' ? players.length >= 1 : players.length >= 2;
  if (!enough) {
    c.ev.push({ t: 'casinoCancel', kind: k.kind });
    closeCasino(c);
    return;
  }
  k.stage = 'roll';
  // Sòng tiền: nhà cái đổ cuối cùng
  k.rollers = k.kind === 'cash' ? [...players.filter((id) => id !== k.opener), k.opener] : players;
  k.rolls = {};
  k.round++;
  c.ev.push({ t: 'casinoRolling', kind: k.kind, rollers: k.rollers, round: k.round });
}

function casinoRoll(c: Ctx, p: PlayerState): void {
  const k = c.s.casino;
  if (c.s.phase.kind !== 'casino' || !k || k.stage !== 'roll') fail('Chưa tới lúc đổ xí ngầu');
  if (!k.rollers.includes(p.id)) fail('Bạn không đổ ở vòng này');
  if (k.rolls[p.id]) fail('Bạn đã đổ rồi');
  if (k.kind === 'cash' && p.id === k.opener && !casinoHouseTurn(k))
    fail('Nhà cái đổ cuối cùng, chờ mọi người đổ xong');
  rollFor(c, p.id);
  if (k.rollers.every((id) => k.rolls[id])) resolveCasino(c);
}

/** Sòng tiền: mọi người cược đã đổ xong, tới lượt nhà cái */
export function casinoHouseTurn(k: Casino): boolean {
  return k.rollers.every((id) => id === k.opener || !!k.rolls[id]);
}

function rollFor(c: Ctx, id: PlayerId): void {
  const k = c.s.casino!;
  const dice = rollDice(c.rng);
  k.rolls[id] = dice;
  c.ev.push({ t: 'casinoRoll', playerId: id, dice });
}

function casinoTimeout(c: Ctx): void {
  const k = c.s.casino;
  if (c.s.phase.kind !== 'casino' || !k) fail('Không có bàn cược');
  if (k.stage === 'bet') {
    startRolling(c);
    return;
  }
  for (const id of k.rollers) if (!k.rolls[id]) rollFor(c, id);
  resolveCasino(c);
}

function resolveCasino(c: Ctx): void {
  const { s } = c;
  const k = s.casino!;
  if (k.kind === 'cash') {
    const openerDice = k.rolls[k.opener]!;
    const a = sumDice(openerDice);
    const results = k.rollers
      .filter((id) => id !== k.opener)
      .map((id) => {
        const dice = k.rolls[id]!;
        const bet = k.bets[id]!;
        const b = sumDice(dice);
        const outcome: 'win' | 'lose' | 'push' = b > a ? 'win' : b < a ? 'lose' : 'push';
        if (outcome === 'win')
          s.debts.push({ from: k.opener, to: id, amount: bet, reason: 'casino', pos: k.pos });
        if (outcome === 'lose')
          s.debts.push({ from: id, to: k.opener, amount: bet, reason: 'casino', pos: k.pos });
        return { playerId: id, bet, dice, outcome };
      });
    c.ev.push({ t: 'casinoResult', kind: 'cash', opener: k.opener, openerDice, results });
    closeCasino(c);
    return;
  }
  // Sòng đất: ai cao nhất lấy hết; hoà điểm cao nhất thì những người đó đổ lại
  const best = Math.max(...k.rollers.map((id) => sumDice(k.rolls[id]!)));
  const top = k.rollers.filter((id) => sumDice(k.rolls[id]!) === best);
  if (top.length > 1) {
    c.ev.push({ t: 'casinoTie', players: top, total: best });
    k.rollers = top;
    k.rolls = {};
    k.round++;
    c.ev.push({ t: 'casinoRolling', kind: 'land', rollers: top, round: k.round });
    return;
  }
  const winner = getPlayer(s, top[0]!);
  const won: { pos: number; from: PlayerId }[] = [];
  for (const [id, pos] of Object.entries(k.bets)) {
    if (id === winner.id) continue;
    // Ô phải còn của người đặt lúc trao; nhà / khách sạn trên ô đi kèm
    if (!casinoStakeTargets(s, id).includes(pos)) continue;
    const st = s.properties[pos]!;
    st.owner = winner.id;
    s.mortgageChoices = s.mortgageChoices.filter((m) => m.pos !== pos);
    if (st.mortgaged) {
      s.debts.push({
        from: winner.id,
        to: 'bank',
        amount: mortgageTransferFee(pos),
        reason: 'mortgageFee',
        pos,
      });
      s.mortgageChoices.push({ playerId: winner.id, pos });
    }
    if (s.buildPass === pos) s.buildPass = null;
    won.push({ pos, from: id });
  }
  c.ev.push({
    t: 'casinoResult',
    kind: 'land',
    winner: winner.id,
    dice: k.rolls[winner.id]!,
    won,
    players: Object.keys(k.bets),
    rolls: { ...k.rolls },
  });
  closeCasino(c);
}

// ---------------------------------------------------------------------------
// Freestyle: Đấu Trí (ô 28)
// ---------------------------------------------------------------------------

/** Tiền vào cửa: ngẫu nhiên 100 tr – 1 tỷ, bước 50 tr (không theo hệ số tiền phạt) */
export const QUIZ_STAKE_MIN = 100;
export const QUIZ_STAKE_BASE_MAX = 1000;

/** Cờ Chủ tịch: vào cửa 20–200 tỷ, bước 10 (tiền khởi đầu chỉ 1.500) */
export const XHCN_QUIZ_STAKE = { min: 20, max: 200, step: 10 } as const;

/** Mức vào cửa tối đa của ô Đấu Trí: 1 tỷ (Cờ Chủ tịch: 200) */
export function quizStakeMax(s: GameState): number {
  return isXhcn(s) ? XHCN_QUIZ_STAKE.max : QUIZ_STAKE_BASE_MAX;
}
/** Tỉ lệ chia quỹ: nhất 75%, nhì 25% */
export const QUIZ_FIRST_SHARE = 0.75;

export function quizAnswerOf(q: { a: number; op: QuizOp; b: number }): number {
  return q.op === '+' ? q.a + q.b : q.op === '-' ? q.a - q.b : q.a * q.b;
}

/** Phép tính nhẩm: cộng / trừ số có 2 chữ số, hoặc nhân; kèm 4 đáp án và vị trí đáp án đúng */
export function makeMathQuestion(rng: Rng): BankQuestion {
  const k = rng.int(0, 2);
  let q: { a: number; op: QuizOp; b: number };
  if (k === 0) q = { a: rng.int(12, 99), op: '+', b: rng.int(12, 99) };
  else if (k === 1) {
    const a = rng.int(30, 99);
    q = { a, op: '-', b: rng.int(11, a - 5) };
  } else q = { a: rng.int(3, 12), op: '×', b: rng.int(6, 19) };
  const ans = quizAnswerOf(q);
  const opts = quizOptions(ans, q, rng);
  return {
    category: QUIZ_MATH_CATEGORY,
    difficulty: 1,
    text: `${q.a} ${q.op} ${q.b} = ?`,
    options: opts.map(String),
    answerIndex: opts.indexOf(ans),
  };
}

/** 3 đáp án nhiễu sát đáp án đúng (lệch 1, 2, 10 hoặc một thừa số), xáo trộn vị trí */
function quizOptions(ans: number, q: { a: number; op: QuizOp }, rng: Rng): number[] {
  const near = [1, -1, 2, -2, 10, -10, ...(q.op === '×' ? [q.a, -q.a] : [9, -9, 11, -11])];
  const picks: number[] = [];
  while (picks.length < 3) {
    const v = ans + near[rng.int(0, near.length - 1)]!;
    if (v >= 0 && v !== ans && !picks.includes(v)) picks.push(v);
  }
  const all = [ans, ...picks];
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

function openQuiz(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  const stake = isXhcn(s)
    ? c.rng.int(
        XHCN_QUIZ_STAKE.min / XHCN_QUIZ_STAKE.step,
        XHCN_QUIZ_STAKE.max / XHCN_QUIZ_STAKE.step,
      ) * XHCN_QUIZ_STAKE.step
    : rng50(c.rng, quizStakeMax(s));
  const eligible = alivePlayers(s)
    .filter((o) => o.cash >= stake)
    .map((o) => o.id);
  if (eligible.length < 2) {
    c.ev.push({ t: 'quizSkip', opener: p.id, stake });
    return;
  }
  s.quiz = {
    pos,
    opener: p.id,
    stake,
    stage: 'join',
    eligible,
    joined: [],
    passed: [],
    pot: 0,
    question: null,
    answered: [],
    correct: [],
  };
  s.phase = { kind: 'quiz' };
  c.ev.push({ t: 'quizOpen', pos, opener: p.id, stake });
}

function rng50(rng: Rng, max: number): number {
  return rng.int(QUIZ_STAKE_MIN / 50, max / 50) * 50;
}

function requireQuiz(s: GameState, stage: Quiz['stage']): Quiz {
  const q = s.quiz;
  if (s.phase.kind !== 'quiz' || !q) fail('Không có Đấu Trí nào đang mở');
  if (q.stage !== stage) fail(stage === 'join' ? 'Đã hết giờ vào chơi' : 'Chưa tới lúc trả lời');
  return q;
}

function quizJoin(c: Ctx, p: PlayerState): void {
  const q = requireQuiz(c.s, 'join');
  if (!q.eligible.includes(p.id)) fail(`Cần ít nhất ${q.stake} tr tiền mặt để vào chơi`);
  if (q.joined.includes(p.id)) fail('Bạn đã vào chơi rồi');
  if (p.cash < q.stake) fail('Không đủ tiền mặt');
  p.cash -= q.stake;
  q.pot += q.stake;
  q.joined.push(p.id);
  q.passed = q.passed.filter((x) => x !== p.id);
  c.ev.push({ t: 'quizJoin', playerId: p.id, stake: q.stake });
  maybeQuizReady(c);
}

function quizPass(c: Ctx, p: PlayerState): void {
  const q = requireQuiz(c.s, 'join');
  if (!q.eligible.includes(p.id)) fail('Bạn không ở bàn này');
  if (q.joined.includes(p.id)) fail('Bạn đã bỏ tiền vào quỹ');
  if (!q.passed.includes(p.id)) q.passed.push(p.id);
  c.ev.push({ t: 'quizPass', playerId: p.id });
  maybeQuizReady(c);
}

function maybeQuizReady(c: Ctx): void {
  const q = c.s.quiz!;
  if (q.eligible.every((id) => q.joined.includes(id) || q.passed.includes(id))) quizEndJoin(c);
}

/** Hết thời gian vào chơi: đủ 2 người thì chuẩn bị, không thì hoàn tiền */
function quizEndJoin(c: Ctx): void {
  const { s } = c;
  const q = s.quiz!;
  if (q.joined.length < 2) {
    for (const id of q.joined) getPlayer(s, id).cash += q.stake;
    c.ev.push({ t: 'quizCancel' });
    closeQuiz(c);
    return;
  }
  q.stage = 'ready';
  c.ev.push({ t: 'quizReady', players: [...q.joined], pot: q.pot });
}

function quizAnswer(c: Ctx, p: PlayerState, value: number): void {
  const q = requireQuiz(c.s, 'question');
  if (!q.joined.includes(p.id)) fail('Bạn không tham gia lượt này');
  if (q.answered.includes(p.id)) fail('Mỗi người chỉ được trả lời 1 lần');
  if (!Number.isInteger(value) || value < 0 || value >= q.question!.options.length)
    fail('Hãy chọn một trong 4 đáp án');
  q.answered.push(p.id);
  const ok = value === q.answer;
  if (ok) q.correct.push(p.id);
  c.ev.push({ t: 'quizAnswer', playerId: p.id, ok });
  if (q.correct.length >= 2 || q.answered.length >= q.joined.length) resolveQuiz(c);
}

function quizTimeout(c: Ctx, bank?: BankQuestion): void {
  const q = c.s.quiz;
  if (c.s.phase.kind !== 'quiz' || !q) fail('Không có Đấu Trí nào đang mở');
  if (q.stage === 'join') {
    // Ai chưa quyết thì coi như không chơi
    for (const id of q.eligible)
      if (!q.joined.includes(id) && !q.passed.includes(id)) q.passed.push(id);
    quizEndJoin(c);
  } else if (q.stage === 'ready') {
    q.stage = 'question';
    // Câu hỏi ngân hàng do máy chủ chọn; không có thì máy ra phép tính nhẩm
    const full = bank ?? makeMathQuestion(c.rng);
    const { answerIndex, ...shown } = full;
    q.question = shown;
    q.answer = answerIndex;
    if (full.id !== undefined) c.s.quizUsed = [...(c.s.quizUsed ?? []), full.id];
    c.ev.push({ t: 'quizQuestion', question: shown });
  } else resolveQuiz(c);
}

function resolveQuiz(c: Ctx): void {
  const { s } = c;
  const q = s.quiz!;
  const answer = q.question!.options[q.answer ?? -1] ?? '';
  const [first, second] = q.correct;
  let prize1 = 0;
  let prize2 = 0;
  if (!first) {
    // Không ai đúng: hoàn tiền vào cửa
    for (const id of q.joined) getPlayer(s, id).cash += q.stake;
  } else if (!second) {
    // Chỉ một người đúng: nhận cả quỹ
    prize1 = q.pot;
    getPlayer(s, first).cash += prize1;
  } else {
    prize1 = Math.round(q.pot * QUIZ_FIRST_SHARE);
    prize2 = q.pot - prize1;
    getPlayer(s, first).cash += prize1;
    getPlayer(s, second).cash += prize2;
  }
  c.ev.push({
    t: 'quizResult',
    answer,
    pot: q.pot,
    first: first ?? null,
    second: second ?? null,
    prize1,
    prize2,
    refunded: !first,
  });
  closeQuiz(c);
}

function closeQuiz(c: Ctx): void {
  c.s.quiz = null;
  setNeutral(c.s);
  proceed(c);
}

function closeCasino(c: Ctx): void {
  c.s.casino = null;
  setNeutral(c.s);
  proceed(c);
}

/** Ô có nhà của người khác (để đập) */
export function demolishTargets(s: GameState, pid: PlayerId): number[] {
  return OWNABLE_INDICES.filter((i) => {
    const st = s.properties[i]!;
    if (!st.owner || st.owner === pid || st.houses === 0) return false;
    return !getPlayer(s, st.owner).bankrupt;
  });
}

/** Ô của mình có thể tổ chức lễ hội (không thế chấp) */
export function festivalTargets(s: GameState, pid: PlayerId): number[] {
  return OWNABLE_INDICES.filter(
    (i) => s.properties[i]!.owner === pid && !s.properties[i]!.mortgaged,
  );
}

function doFestival(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  if (!festivalTargets(s, p.id).includes(pos)) fail('Hãy chọn một ô đất (không thế chấp) của bạn');
  const mult = isFreestyle(s)
    ? freestyleFestivalMult(c.rng)
    : isXhcn(s)
      ? c.rng.int(2, XHCN.projectMultMax)
      : c.rng.int(2, 4);
  // Tổ chức lại ở ô đang có lễ hội thì bốc lại hệ số
  const list = activeFestivals(s).filter((f) => f.pos !== pos);
  list.push({ pos, owner: p.id, mult });
  const ended: number[] = [];
  while (list.length > maxFestivals(s)) ended.push(list.shift()!.pos);
  s.festivals = list;
  s.festival = null;
  c.ev.push({ t: 'festival', playerId: p.id, pos, mult, ended });
}

/** Ô của mình có thể tặng (cả nhóm không có nhà) */
export function giftTargets(s: GameState, pid: PlayerId): number[] {
  return OWNABLE_INDICES.filter((i) => s.properties[i]!.owner === pid && blockHasNoBuildings(s, i));
}

function doDemolish(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  if (!demolishTargets(s, p.id).includes(pos)) fail('Hãy chọn một căn nhà của người khác');
  const st = s.properties[pos]!;
  loseOneLevel(s, pos);
  c.ev.push({
    t: 'houseLost',
    playerId: st.owner!,
    pos,
    level: st.houses,
    reason: 'demolish',
    by: p.id,
  });
}

function doGift(c: Ctx, p: PlayerState, pos: number, to: PlayerId): void {
  const { s } = c;
  if (!giftTargets(s, p.id).includes(pos)) fail('Hãy chọn một ô đất (nhóm chưa có nhà) của bạn');
  const rcv = s.players.find((x) => x.id === to);
  if (!rcv || rcv.bankrupt || rcv.id === p.id) fail('Hãy chọn người nhận');
  s.properties[pos]!.owner = rcv.id;
  s.mortgageChoices = s.mortgageChoices.filter((m) => m.pos !== pos);
  if (s.buildPass === pos) s.buildPass = null;
  c.ev.push({ t: 'propertyGifted', from: p.id, to: rcv.id, pos });
}

/** Ác Quỷ: hoán đổi toàn bộ tài sản (tiền, đất + nhà, Thẻ Bảo Lãnh) giữa hai người */
function doSwap(c: Ctx, p: PlayerState, to: PlayerId): void {
  const { s } = c;
  const q = s.players.find((x) => x.id === to);
  if (!q || q.bankrupt || q.id === p.id) fail('Hãy chọn một người chơi khác');
  [p.cash, q.cash] = [q.cash, p.cash];
  [p.jailCards, q.jailCards] = [q.jailCards, p.jailCards];
  for (const i of OWNABLE_INDICES) {
    const st = s.properties[i]!;
    if (st.owner === p.id) st.owner = q.id;
    else if (st.owner === q.id) st.owner = p.id;
  }
  // Lễ hội đi theo ô
  if (s.festivals)
    s.festivals = s.festivals.map((f) =>
      f.owner === p.id ? { ...f, owner: q.id } : f.owner === q.id ? { ...f, owner: p.id } : f,
    );
  if (isXhcn(s)) {
    // Cờ Chủ tịch (Hoán đổi danh phận): đổi cả tỉnh — Tự Chủ, thuế, số kỳ quyết toán, vốn ODA
    [p.reformed, q.reformed] = [q.reformed, p.reformed];
    [p.tax, q.tax] = [q.tax, p.tax];
    [p.taxNext, q.taxNext] = [q.taxNext, p.taxNext];
    [p.taxHighStreak, q.taxHighStreak] = [q.taxHighStreak, p.taxHighStreak];
    [p.settlements, q.settlements] = [q.settlements, p.settlements];
    for (const l of s.loans ?? []) {
      if (!l.oda) continue;
      if (l.borrower === p.id) l.borrower = q.id;
      else if (l.borrower === q.id) l.borrower = p.id;
    }
  }
  s.mortgageChoices = s.mortgageChoices.filter((m) => m.playerId !== p.id && m.playerId !== q.id);
  s.buildPass = null;
  c.ev.push({ t: 'assetsSwapped', a: p.id, b: q.id });
}

/** Ác Quỷ: đi thẳng tới ô đã chọn (luôn đi tiến, qua Khởi Hành nhận lương) */
function doTeleport(c: Ctx, p: PlayerState, pos: number): void {
  c.ev.push({ t: 'teleport', playerId: p.id, pos });
  moveToForward(c, p, pos);
  landOn(c, p, { diceTotal: diceTotal(c.s) });
}

/** Nhà đất của người chơi này đang bị Băng giá */
export function isFrozen(s: GameState, ownerId: PlayerId | null | undefined): boolean {
  const until = ownerId ? s.frozen?.[ownerId] : undefined;
  return until != null && s.turn < until;
}

/** Số lượt còn đóng băng của người chơi (0 nếu không) */
export function frozenLeft(s: GameState, ownerId: PlayerId): number {
  return isFrozen(s, ownerId) ? s.frozen![ownerId]! - s.turn : 0;
}

/** Các ô người chơi hiện tại có thể chọn ở pha cardChoice */
function choiceTargets(s: GameState, choice: CardChoiceKind): number[] {
  const id = currentPlayer(s).id;
  if (choice === 'swap')
    return alivePlayers(s)
      .filter((x) => x.id !== id)
      .map((_, k) => k);
  if (choice === 'teleport') return [0];
  if (choice === 'festival') return festivalTargets(s, id);
  if (choice === 'demolish') return demolishTargets(s, id);
  return s.players.some((p) => !p.bankrupt && p.id !== id) ? giftTargets(s, id) : [];
}

/** Lựa chọn ngẫu nhiên khi hết giờ / mất kết nối / bot */
function autoChoose(c: Ctx): void {
  const { s } = c;
  const p = currentPlayer(s);
  const ph = s.phase;
  if (ph.kind !== 'cardChoice') fail('Không có gì để chọn');
  setNeutral(s);
  if (ph.choice === 'festival') {
    // Tự chọn: ô có giá cao nhất
    const t = festivalTargets(s, p.id).sort((a, b) => ownable(b).price - ownable(a).price);
    if (t.length) doFestival(c, p, t[0]!);
    else c.ev.push({ t: 'cardNoEffect', playerId: p.id });
  } else if (ph.choice === 'swap') {
    // Tự chọn: người có nhiều tài sản nhất
    const others = alivePlayers(s)
      .filter((o) => o.id !== p.id)
      .sort((a, b) => netWorth(s, b.id) - netWorth(s, a.id));
    if (others[0]) doSwap(c, p, others[0].id);
    else c.ev.push({ t: 'cardNoEffect', playerId: p.id });
  } else if (ph.choice === 'teleport') {
    // Tự chọn: về Khởi Hành
    doTeleport(c, p, p.position === 0 ? 1 : 0);
  } else if (ph.choice === 'demolish') {
    const t = demolishTargets(s, p.id);
    if (t.length) doDemolish(c, p, t[c.rng.int(0, t.length - 1)]!);
    else c.ev.push({ t: 'cardNoEffect', playerId: p.id });
  } else {
    const t = giftTargets(s, p.id);
    const others = alivePlayers(s).filter((o) => o.id !== p.id);
    if (t.length && others.length)
      doGift(c, p, t[c.rng.int(0, t.length - 1)]!, others[c.rng.int(0, others.length - 1)]!.id);
    else c.ev.push({ t: 'cardNoEffect', playerId: p.id });
  }
  proceed(c);
}

/** Mất 1 cấp nhà (cháy / bị đập): nhà về kho; khách sạn xuống mức nhà kho đáp ứng được */
function loseOneLevel(s: GameState, pos: number): void {
  const st = s.properties[pos]!;
  if (st.houses === HOTEL_LEVEL) {
    const k = Math.min(4, s.bank.houses);
    s.bank.hotels++;
    s.bank.houses -= k;
    st.houses = k;
  } else if (st.houses > 0) {
    st.houses--;
    s.bank.houses++;
  }
}

// ---------------------------------------------------------------------------
// Tiền, nợ, tiến trình lượt
// ---------------------------------------------------------------------------

const JACKPOT_REASONS = new Set(['tax', 'card', 'jailFine']);

/** Hũ tiền chỉ chạy khi ô 20 vẫn là Cà Phê (không bật ô Lễ Hội) */
export function jackpotOn(s: GameState): boolean {
  return s.rules.jackpot && !s.rules.festivalSquare && !isFreestyle(s);
}

function payToBank(c: Ctx, p: PlayerState, amount: number, reason: Debt['reason']): void {
  p.cash -= amount;
  if (jackpotOn(c.s) && JACKPOT_REASONS.has(reason)) {
    c.s.jackpot += amount;
    c.ev.push({ t: 'pay', from: p.id, to: 'jackpot', amount, reason });
  } else {
    c.ev.push({ t: 'pay', from: p.id, to: 'bank', amount, reason });
  }
}

/** Trả các khoản nợ trong hàng đợi. false = có người phải gom tiền. */
function settle(c: Ctx): boolean {
  const { s } = c;
  while (s.debts.length > 0) {
    const d = s.debts[0]!;
    const debtor = getPlayer(s, d.from);
    if (debtor.bankrupt || (d.to !== 'bank' && getPlayer(s, d.to).bankrupt)) {
      s.debts.shift();
      continue;
    }
    if (debtor.cash < d.amount) {
      if (s.phase.kind !== 'raiseFunds' || s.phase.debtor !== debtor.id) {
        s.phase = { kind: 'raiseFunds', debtor: debtor.id };
        c.ev.push({
          t: 'raiseFunds',
          playerId: debtor.id,
          owed: d.amount - debtor.cash,
          to: d.to,
        });
      }
      return false;
    }
    s.debts.shift();
    if (d.to === 'bank') {
      payToBank(c, debtor, d.amount, d.reason);
    } else {
      const cr = getPlayer(s, d.to);
      debtor.cash -= d.amount;
      cr.cash += d.amount;
      if (d.reason === 'rent') {
        cr.stats.rentCollected += d.amount;
        debtor.stats.rentPaid += d.amount;
      }
      c.ev.push({
        t: 'pay',
        from: debtor.id,
        to: cr.id,
        amount: d.amount,
        reason: d.reason,
        pos: d.pos,
      });
    }
  }
  if (s.phase.kind === 'raiseFunds') setNeutral(s);
  return true;
}

/**
 * Tiếp tục ván sau mỗi bước: trả nợ → việc còn dở (resume) → đấu giá trong hàng đợi →
 * tung tiếp / chờ kết thúc lượt / chuyển lượt.
 */
function proceed(c: Ctx): void {
  const { s } = c;
  for (let guard = 0; guard < 100; guard++) {
    if (s.phase.kind === 'gameOver') return;
    if (alivePlayers(s).length <= 1) {
      endGame(c, 'lastStanding');
      return;
    }
    if (
      s.phase.kind === 'awaitBuy' ||
      s.phase.kind === 'auction' ||
      s.phase.kind === 'cardChoice' ||
      s.phase.kind === 'casino' ||
      s.phase.kind === 'quiz' ||
      s.phase.kind === 'mercy'
    )
      return;
    if (!settle(c)) return;

    const cur = currentPlayer(s);
    if (s.resume.kind === 'moveAfterJail') {
      const steps = s.resume.steps;
      s.resume = { kind: 'none' };
      if (!cur.bankrupt) {
        moveBy(c, cur, steps);
        landOn(c, cur, { diceTotal: steps });
        continue;
      }
    }
    if (s.auctionQueue.length > 0) {
      const pos = s.auctionQueue.shift()!;
      if (getProp(s, pos).owner === null) startAuction(c, pos);
      continue;
    }
    if (cur.bankrupt) {
      nextTurn(c);
      return;
    }
    if (s.extraRoll && !cur.inJail) {
      // Vừa tung đôi: được tung tiếp
      s.extraRoll = false;
      s.rolled = false;
    }
    s.phase = s.rolled ? { kind: 'awaitEnd' } : { kind: 'awaitRoll' };
    return;
  }
  fail('Lỗi nội bộ: vòng lặp xử lý quá dài');
}

function nextTurn(c: Ctx): void {
  const { s } = c;
  if (alivePlayers(s).length <= 1) {
    endGame(c, 'lastStanding');
    return;
  }
  let i = s.current;
  do {
    i = (i + 1) % s.players.length;
  } while (s.players[i]!.bankrupt);
  s.current = i;
  s.turn++;
  s.doublesCount = 0;
  s.extraRoll = false;
  s.rolled = false;
  s.resume = { kind: 'none' };
  s.mortgageChoices = [];
  s.buildPass = null;
  s.buildPassCap = null;
  s.phase = { kind: 'awaitRoll' };
  const cur = s.players[i]!;
  c.ev.push({ t: 'turnStart', playerId: cur.id, turn: s.turn });
  // Khoản vay đến hạn: tự động thu (thiếu thì vào pha Gom tiền)
  let due = false;
  for (const l of s.loans.filter((x) => x.borrower === cur.id && !x.oda)) {
    l.turnsLeft--;
    if (l.turnsLeft <= 0) {
      s.loans = s.loans.filter((x) => x !== l);
      s.debts.push({ from: cur.id, to: l.lender, amount: l.repay, reason: 'loan' });
      c.ev.push({ t: 'loanDue', lender: l.lender, borrower: cur.id, amount: l.repay });
      due = true;
    }
  }
  if (due) proceed(c);
}

function endGame(c: Ctx, reason: 'lastStanding' | 'timeUp'): void {
  const { s } = c;
  s.endReason = reason;
  s.auction = null;
  s.auctionQueue = [];
  s.debts = [];
  s.trades = [];
  s.loanOffers = [];
  const rank = ranking(s);
  s.winner = rank[0] ?? null;
  s.phase = { kind: 'gameOver' };
  c.ev.push({ t: 'gameOver', winner: s.winner, reason, ranking: rank });
}

// ---------------------------------------------------------------------------
// Mua & đấu giá
// ---------------------------------------------------------------------------

function declineOffer(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  c.ev.push({ t: 'decline', playerId: p.id, pos });
  setNeutral(s);
  if (s.rules.auctions) {
    startAuction(c, pos);
    return;
  }
  proceed(c);
}

export const AUCTION_MIN_BID = 10;

function startAuction(c: Ctx, pos: number): void {
  const { s } = c;
  s.auction = {
    pos,
    highBid: 0,
    highBidder: null,
    bidders: alivePlayers(s).map((p) => p.id),
    seq: 0,
  };
  s.phase = { kind: 'auction' };
  c.ev.push({ t: 'auctionStart', pos });
}

function placeBid(c: Ctx, p: PlayerState, amount: number): void {
  const { s } = c;
  const a = s.auction;
  if (s.phase.kind !== 'auction' || !a) fail('Không có đấu giá');
  if (!a.bidders.includes(p.id)) fail('Bạn không tham gia đấu giá này');
  if (!Number.isInteger(amount)) fail('Giá phải là số nguyên (triệu)');
  if (a.highBidder === p.id) fail('Bạn đang là người trả giá cao nhất');
  if (amount < AUCTION_MIN_BID) fail(`Giá tối thiểu là ${AUCTION_MIN_BID} tr`);
  if (amount <= a.highBid) fail('Phải trả cao hơn giá hiện tại');
  if (amount > p.cash) fail('Không được trả quá số tiền mặt đang có');
  if (buysLeft(s, p) === 0) fail(`Kỳ này đã mua đủ ${XHCN.earlyBuyLimit} ô`);
  a.highBid = amount;
  a.highBidder = p.id;
  a.seq++;
  c.ev.push({ t: 'bid', playerId: p.id, amount });
}

function closeAuction(c: Ctx): void {
  const { s } = c;
  const a = s.auction!;
  s.auction = null;
  if (a.highBidder) {
    const w = getPlayer(s, a.highBidder);
    if (!w.bankrupt && w.cash >= a.highBid) {
      w.cash -= a.highBid;
      getProp(s, a.pos).owner = w.id;
      if (isXhcn(s)) w.periodBuys = (w.periodBuys ?? 0) + 1;
      c.ev.push({ t: 'auctionWon', playerId: w.id, pos: a.pos, amount: a.highBid });
    } else {
      c.ev.push({ t: 'auctionNoBids', pos: a.pos });
    }
  } else {
    c.ev.push({ t: 'auctionNoBids', pos: a.pos });
  }
  setNeutral(s);
  proceed(c);
}

// ---------------------------------------------------------------------------
// Nhà, khách sạn, thế chấp
// ---------------------------------------------------------------------------

function requireOwnedStreet(s: GameState, p: PlayerState, pos: number): StreetSquare {
  const sq = square(pos);
  if (sq.kind !== 'street') fail('Chỉ xây nhà trên ô đất');
  if (getProp(s, pos).owner !== p.id) fail('Ô này không phải của bạn');
  return sq;
}

/**
 * Luật xây nhà theo `rules.buildRule`:
 * - combined (Trăm điều khó): trọn nhóm màu (không ô nào thế chấp) + BƯỚC VÀO LẠI ô đó.
 * - color: trọn nhóm màu, xây bất cứ lúc nào trong lượt mình; khách sạn khi ô đã có 4 nhà.
 * - landing: bước vào lại ô của mình (ô không thế chấp), không cần trọn màu.
 * Khi phải bước vào ô: mỗi lần dừng xây tuỳ ý tới 4 nhà; khách sạn chỉ khi lúc bước vào đã có 4 nhà.
 */
export function canBuild(s: GameState, p: PlayerState, pos: number): string | null {
  if (isXhcn(s)) return canUpgradeXhcn(s, p, pos);
  const sq = square(pos);
  if (sq.kind !== 'street') return 'Chỉ xây nhà trên ô đất';
  const st = s.properties[pos]!;
  if (st.owner !== p.id) return 'Ô này không phải của bạn';
  if (isFrozen(s, p.id)) return 'Đất của bạn đang bị đóng băng';
  const rule = buildRuleOf(s);
  if (rule !== 'landing') {
    if (!ownsWholeGroup(s, p.id, pos)) return 'Cần sở hữu trọn nhóm màu';
    if (GROUP_MEMBERS[sq.group].some((i) => s.properties[i]!.mortgaged))
      return 'Có ô trong nhóm đang thế chấp';
  } else if (st.mortgaged) return 'Ô đang thế chấp';
  if (st.houses >= HOTEL_LEVEL) return 'Ô đã có khách sạn';
  if (rule !== 'color') {
    if (s.buildPass !== pos) return 'Chỉ được xây khi bước vào lại ô này';
    if (st.houses === 4 && s.buildPassLevel !== 4)
      return 'Khách sạn chỉ xây được khi bước vào ô đã có sẵn 4 nhà';
    if (s.buildPassCap != null && st.houses >= s.buildPassCap)
      return `Lần đầu chỉ được xây tối đa ${s.buildPassCap} nhà`;
  }
  if (st.houses === 4) {
    if (s.bank.hotels < 1) return 'Ngân hàng đã hết khách sạn';
  } else if (s.bank.houses < 1) return 'Ngân hàng đã hết nhà';
  if (p.cash < sq.houseCost) return 'Không đủ tiền';
  return null;
}

/** Cờ Chủ tịch: dừng lại dự án của mình thì nâng 1 cấp, tối đa cấp 3 */
function canUpgradeXhcn(s: GameState, p: PlayerState, pos: number): string | null {
  if (!isProjectPos(pos)) return 'Chỉ nâng cấp được dự án';
  const st = s.properties[pos]!;
  if (st.owner !== p.id) return 'Dự án này không phải của bạn';
  if (st.mortgaged) return 'Dự án đang thế chấp';
  if (st.houses >= XHCN.maxLevel) return `Dự án đã ở cấp tối đa (${XHCN.maxLevel})`;
  if (s.buildPass !== pos) return 'Chỉ được nâng cấp khi dừng lại ô này';
  if (s.buildPassCap != null && st.houses >= s.buildPassCap) return 'Mỗi lần dừng chỉ nâng 1 cấp';
  if (p.cash < xhcnUpgradeCostFor(s, pos)) return 'Không đủ tiền';
  return null;
}

function build(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  const err = canBuild(s, p, pos);
  if (err) fail(err);
  const cost = levelCost(s, pos);
  const st = s.properties[pos]!;
  p.cash -= cost;
  if (st.houses === 4) {
    s.bank.hotels--;
    s.bank.houses += 4;
  } else {
    s.bank.houses--;
  }
  st.houses++;
  c.ev.push({ t: 'build', playerId: p.id, pos, level: st.houses, cost });
}

export function canSell(s: GameState, p: PlayerState, pos: number): string | null {
  const sq = square(pos);
  if (isXhcn(s) ? !isProjectPos(pos) : sq.kind !== 'street') return 'Ô này không có nhà';
  const st = s.properties[pos]!;
  if (st.owner !== p.id) return 'Ô này không phải của bạn';
  if (st.houses === 0) return 'Ô này không có nhà';
  return null;
}

function sellBuilding(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  const err = canSell(s, p, pos);
  if (err) fail(err);
  if (!isXhcn(s)) requireOwnedStreet(s, p, pos);
  const st = s.properties[pos]!;
  const half = Math.floor(levelCost(s, pos) / 2);
  let refund: number;
  if (st.houses === HOTEL_LEVEL) {
    // Đổi khách sạn lấy 4 nhà; nếu kho thiếu thì xuống mức nhà kho đáp ứng được
    const k = Math.min(4, s.bank.houses);
    s.bank.hotels++;
    s.bank.houses -= k;
    refund = half * (1 + (4 - k));
    st.houses = k;
  } else {
    s.bank.houses++;
    st.houses--;
    refund = half;
  }
  p.cash += refund;
  c.ev.push({ t: 'sell', playerId: p.id, pos, level: st.houses, refund });
}

function mortgage(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  const st = getProp(s, pos);
  if (st.owner !== p.id) fail('Ô này không phải của bạn');
  if (st.mortgaged) fail('Ô đã thế chấp');
  if (!blockHasNoBuildings(s, pos))
    fail(
      isFreestyle(s)
        ? 'Phải bán hết nhà trên ô trước khi thế chấp'
        : 'Phải bán hết nhà trong nhóm trước khi thế chấp',
    );
  const amount = mortgageValue(pos);
  st.mortgaged = true;
  p.cash += amount;
  s.mortgageChoices = s.mortgageChoices.filter((m) => m.pos !== pos);
  c.ev.push({ t: 'mortgage', playerId: p.id, pos, amount });
}

function unmortgage(c: Ctx, p: PlayerState, pos: number): void {
  const { s } = c;
  const st = getProp(s, pos);
  if (st.owner !== p.id) fail('Ô này không phải của bạn');
  if (!st.mortgaged) fail('Ô không thế chấp');
  const choice = s.mortgageChoices.find((m) => m.pos === pos && m.playerId === p.id);
  const amount = choice ? mortgageValue(pos) : unmortgageCost(pos);
  if (p.cash < amount) fail('Không đủ tiền chuộc');
  p.cash -= amount;
  st.mortgaged = false;
  s.mortgageChoices = s.mortgageChoices.filter((m) => m.pos !== pos);
  c.ev.push({ t: 'unmortgage', playerId: p.id, pos, amount });
}

function mortgageChoice(c: Ctx, p: PlayerState, pos: number, redeem: boolean): void {
  const { s } = c;
  const ch = s.mortgageChoices.find((m) => m.pos === pos && m.playerId === p.id);
  if (!ch) fail('Không có lựa chọn chuộc cho ô này');
  if (s.phase.kind === 'auction') fail('Đợi đấu giá kết thúc');
  if (redeem) {
    const amount = mortgageValue(pos);
    if (p.cash < amount) fail('Không đủ tiền chuộc');
    p.cash -= amount;
    getProp(s, pos).mortgaged = false;
    c.ev.push({ t: 'unmortgage', playerId: p.id, pos, amount });
  } else {
    c.ev.push({ t: 'keepMortgage', playerId: p.id, pos });
  }
  s.mortgageChoices = s.mortgageChoices.filter((m) => m !== ch);
}

// ---------------------------------------------------------------------------
// Phá sản
// ---------------------------------------------------------------------------

function bankrupt(c: Ctx, p: PlayerState, to: Creditor): void {
  const { s } = c;
  const creditor = to === 'bank' ? null : getPlayer(s, to);
  if (creditor && creditor.bankrupt) to = 'bank';

  // Bán nhà/khách sạn về ngân hàng
  for (const i of OWNABLE_INDICES) {
    const st = s.properties[i]!;
    if (st.owner !== p.id || st.houses === 0) continue;
    if (st.houses === HOTEL_LEVEL) s.bank.hotels++;
    else s.bank.houses += st.houses;
    if (to !== 'bank') p.cash += st.houses * Math.floor(levelCost(s, i) / 2);
    st.houses = 0;
  }

  const owned = OWNABLE_INDICES.filter((i) => s.properties[i]!.owner === p.id);
  if (s.rules.bankruptcyMode === 'bankBuyout') {
    // Ngân hàng mua lại nhà (tiền đã cộng vào p.cash ở trên), trả hết cho chủ nợ; đất thành đất trống
    if (to !== 'bank') getPlayer(s, to).cash += Math.max(0, p.cash);
    for (const i of owned) {
      const st = s.properties[i]!;
      st.owner = null;
      st.mortgaged = false;
    }
    for (const d of p.jailCards) returnJailCard(s, d);
  } else if (to !== 'bank') {
    const cr = getPlayer(s, to);
    cr.cash += Math.max(0, p.cash);
    for (const i of owned) {
      const st = s.properties[i]!;
      st.owner = cr.id;
      if (st.mortgaged) {
        s.debts.push({
          from: cr.id,
          to: 'bank',
          amount: mortgageTransferFee(i),
          reason: 'mortgageFee',
        });
        s.mortgageChoices.push({ playerId: cr.id, pos: i });
      }
    }
    cr.jailCards.push(...p.jailCards);
  } else {
    for (const i of owned) {
      const st = s.properties[i]!;
      st.owner = null;
      st.mortgaged = false;
    }
    if (s.rules.auctions) s.auctionQueue.push(...owned);
    for (const d of p.jailCards) returnJailCard(s, d);
  }
  p.jailCards = [];
  p.cash = 0;
  p.bankrupt = true;
  p.inJail = false;
  s.bankruptCount++;
  p.bankruptOrder = s.bankruptCount;
  // Bỏ nợ của người phá sản, huỷ đề nghị giao dịch liên quan
  s.debts = s.debts.filter((d) => d.from !== p.id && d.to !== p.id);
  s.mortgageChoices = s.mortgageChoices.filter((m) => m.playerId !== p.id);
  for (const t of s.trades.filter((x) => x.from === p.id || x.to === p.id)) {
    c.ev.push({ t: 'tradeCancelled', tradeId: t.id, reason: 'bankrupt' });
  }
  s.trades = s.trades.filter((x) => x.from !== p.id && x.to !== p.id);
  // Khoản vay của / cho người phá sản bị xoá (người cho vay mất khoản đó)
  s.loans = s.loans.filter((l) => l.borrower !== p.id && l.lender !== p.id);
  for (const o of s.loanOffers.filter((x) => x.from === p.id || x.to === p.id)) {
    c.ev.push({ t: 'loanCancelled', id: o.id, reason: 'bankrupt' });
  }
  s.loanOffers = s.loanOffers.filter((x) => x.from !== p.id && x.to !== p.id);
  if (currentPlayer(s).id === p.id) s.resume = { kind: 'none' };
  c.ev.push({
    t: 'bankrupt',
    playerId: p.id,
    to,
    buyout: s.rules.bankruptcyMode === 'bankBuyout',
  });
}

/** Phá sản cưỡng bức về ngân hàng (bỏ cuộc / host xử lý người mất kết nối) */
function forceBankrupt(c: Ctx, p: PlayerState): void {
  const { s } = c;
  const wasCurrent = currentPlayer(s).id === p.id;
  if (s.phase.kind === 'auction' && s.auction) {
    const a = s.auction;
    a.bidders = a.bidders.filter((id) => id !== p.id);
    if (a.highBidder === p.id) {
      a.highBidder = null;
      a.highBid = 0;
      a.seq++;
    }
  }
  if ((s.phase.kind === 'awaitBuy' || s.phase.kind === 'cardChoice') && wasCurrent) setNeutral(s);
  bankrupt(c, p, 'bank');
  if (s.phase.kind === 'auction') {
    if (alivePlayers(s).length <= 1) endGame(c, 'lastStanding');
    return;
  }
  proceed(c);
}

function autoLiquidate(c: Ctx, id: PlayerId): void {
  const { s } = c;
  const p = getPlayer(s, id);
  const need = () => s.debts[0]?.amount ?? 0;
  // 1) bán nhà, nhóm rẻ nhất trước
  const streets = () =>
    OWNABLE_INDICES.filter((i) => {
      const st = s.properties[i]!;
      return st.owner === id && st.houses > 0;
    }).sort((a, b) => levelCost(s, a) - levelCost(s, b));
  for (let guard = 0; guard < 200 && p.cash < need(); guard++) {
    const candidates = streets().filter((i) => canSell(s, p, i) === null);
    if (candidates.length === 0) break;
    sellBuilding(c, p, candidates[0]!);
  }
  // 2) thế chấp, ô rẻ nhất trước
  const mortgageable = OWNABLE_INDICES.filter((i) => {
    const st = s.properties[i]!;
    return st.owner === id && !st.mortgaged && blockHasNoBuildings(s, i);
  }).sort((a, b) => ownable(a).price - ownable(b).price);
  for (const i of mortgageable) {
    if (p.cash >= need()) break;
    mortgage(c, p, i);
  }
  if (p.cash >= need()) {
    proceed(c);
    return;
  }
  bankrupt(c, p, s.debts[0]?.to ?? 'bank');
  setNeutral(s);
  proceed(c);
}

// ---------------------------------------------------------------------------
// Giao dịch
// ---------------------------------------------------------------------------

function validateSide(s: GameState, owner: PlayerState, side: TradeSide): string | null {
  if (!Number.isInteger(side.cash) || side.cash < 0) return 'Số tiền không hợp lệ';
  if (side.cash > owner.cash) return `${owner.name} không đủ tiền mặt`;
  if (!Number.isInteger(side.jailCards) || side.jailCards < 0) return 'Số thẻ không hợp lệ';
  if (side.jailCards > owner.jailCards.length) return `${owner.name} không đủ Thẻ Bảo Lãnh`;
  if (new Set(side.properties).size !== side.properties.length) return 'Ô bị trùng';
  for (const pos of side.properties) {
    const st = s.properties[pos];
    if (!st) return 'Ô không hợp lệ';
    if (st.owner !== owner.id) return `${square(pos).name} không còn thuộc ${owner.name}`;
    if (!blockHasNoBuildings(s, pos))
      return isFreestyle(s)
        ? `${square(pos).name} đang có nhà`
        : `Nhóm của ${square(pos).name} đang có nhà`;
  }
  return null;
}

function feesFor(s: GameState, props: number[]): number {
  return props
    .filter((i) => s.properties[i]!.mortgaged)
    .reduce((a, i) => a + mortgageTransferFee(i), 0);
}

export function validateTrade(s: GameState, t: Omit<Trade, 'id' | 'createdTurn'>): string | null {
  const a = s.players.find((p) => p.id === t.from);
  const b = s.players.find((p) => p.id === t.to);
  if (!a || !b || a.bankrupt || b.bankrupt) return 'Người chơi không hợp lệ';
  if (a.id === b.id) return 'Không thể giao dịch với chính mình';
  const empty =
    t.give.cash === 0 &&
    t.give.properties.length === 0 &&
    t.give.jailCards === 0 &&
    t.take.cash === 0 &&
    t.take.properties.length === 0 &&
    t.take.jailCards === 0;
  if (empty) return 'Đề nghị trống';
  const e1 = validateSide(s, a, t.give);
  if (e1) return e1;
  const e2 = validateSide(s, b, t.take);
  if (e2) return e2;
  // Mỗi bên phải đủ tiền mặt trả phí 10% cho ô thế chấp nhận về
  const aCashAfter = a.cash - t.give.cash + t.take.cash;
  const bCashAfter = b.cash - t.take.cash + t.give.cash;
  if (aCashAfter < feesFor(s, t.take.properties))
    return `${a.name} không đủ tiền trả phí 10% cho ô thế chấp`;
  if (bCashAfter < feesFor(s, t.give.properties))
    return `${b.name} không đủ tiền trả phí 10% cho ô thế chấp`;
  // Cờ Chủ tịch, 5 kỳ đầu: nhận ô qua giao dịch cũng tính lượt, không được vượt giới hạn kỳ
  const over = (p: PlayerState, got: number, gave: number) =>
    buysLeft(s, p) !== null &&
    got > gave &&
    Math.max(0, (p.periodBuys ?? 0) - gave) + got > XHCN.earlyBuyLimit;
  for (const [p, got, gave] of [
    [a, t.take.properties.length, t.give.properties.length],
    [b, t.give.properties.length, t.take.properties.length],
  ] as const)
    if (over(p, got, gave))
      return `${p.name} đã đủ ${XHCN.earlyBuyLimit}/${XHCN.earlyBuyLimit} ô trong kỳ này (5 kỳ đầu), không nhận thêm ô được`;
  return null;
}

function proposeTrade(
  c: Ctx,
  p: PlayerState,
  a: Extract<PlayerAction, { type: 'proposeTrade' }>,
): void {
  const { s } = c;
  if (a.counterOf) {
    const orig = s.trades.find((x) => x.id === a.counterOf);
    if (!orig || orig.to !== p.id) fail('Không tìm thấy đề nghị gốc');
    s.trades = s.trades.filter((x) => x.id !== orig.id);
    c.ev.push({ t: 'tradeRejected', tradeId: orig.id, by: p.id });
  }
  const draft = { from: p.id, to: a.to, give: a.give, take: a.take };
  const err = validateTrade(s, draft);
  if (err) fail(err);
  const old = s.trades.find((x) => x.from === p.id && x.to === a.to);
  if (old) {
    s.trades = s.trades.filter((x) => x !== old);
    c.ev.push({ t: 'tradeCancelled', tradeId: old.id, reason: 'replaced' });
  }
  const trade: Trade = {
    id: `T${s.nextTradeId++}`,
    ...structuredClone(draft),
    createdTurn: s.turn,
  };
  s.trades.push(trade);
  c.ev.push({ t: 'tradeProposed', trade });
}

function acceptTrade(c: Ctx, p: PlayerState, id: string): void {
  const { s } = c;
  const t = s.trades.find((x) => x.id === id);
  if (!t || t.to !== p.id) fail('Không tìm thấy đề nghị');
  if (s.phase.kind === 'auction') fail('Đợi đấu giá kết thúc rồi mới chấp nhận giao dịch');
  if (s.phase.kind === 'casino') fail('Đợi bàn cược Sòng Bạc xong rồi mới chấp nhận giao dịch');
  if (s.phase.kind === 'quiz') fail('Đợi Đấu Trí xong rồi mới chấp nhận giao dịch');
  s.trades = s.trades.filter((x) => x.id !== id);
  const err = validateTrade(s, t);
  if (err) {
    c.ev.push({ t: 'tradeCancelled', tradeId: id, reason: 'invalid' });
    return;
  }
  const a = getPlayer(s, t.from);
  const b = p;
  const transfer = (from: PlayerState, to: PlayerState, side: TradeSide) => {
    from.cash -= side.cash;
    to.cash += side.cash;
    // Cờ Chủ tịch: giao ô đi thì số ô trong kỳ giảm, nhận ô về thì tăng (mỗi ô 1 lượt)
    if (isXhcn(s) && side.properties.length > 0) {
      from.periodBuys = Math.max(0, (from.periodBuys ?? 0) - side.properties.length);
      to.periodBuys = (to.periodBuys ?? 0) + side.properties.length;
    }
    for (const pos of side.properties) {
      const st = s.properties[pos]!;
      st.owner = to.id;
      s.mortgageChoices = s.mortgageChoices.filter((m) => m.pos !== pos);
      if (st.mortgaged) {
        const fee = mortgageTransferFee(pos);
        to.cash -= fee;
        c.ev.push({ t: 'pay', from: to.id, to: 'bank', amount: fee, reason: 'mortgageFee', pos });
        s.mortgageChoices.push({ playerId: to.id, pos });
      }
    }
    for (let k = 0; k < side.jailCards; k++) {
      const d = from.jailCards.shift();
      if (d) to.jailCards.push(d);
    }
  };
  c.ev.push({ t: 'tradeAccepted', trade: t });
  transfer(a, b, t.give);
  transfer(b, a, t.take);
}

// ---------------------------------------------------------------------------
// Vay tiền
// ---------------------------------------------------------------------------

export function canBorrowFromBank(s: GameState, p: PlayerState): boolean {
  if (s.phase.kind === 'raiseFunds') return s.phase.debtor === p.id;
  return (
    currentPlayer(s).id === p.id &&
    (s.phase.kind === 'awaitRoll' || s.phase.kind === 'awaitBuy' || s.phase.kind === 'awaitEnd')
  );
}

/** Hạn mức vay ngân hàng: 500 tr; Freestyle = 1 tỷ × hệ số tiền phạt (×2 → 2 tỷ) */
export function bankLoanMax(s: GameState): number {
  return isFreestyle(s) ? Math.round(1000 * (s.rules.feeMult ?? 2)) : BANK_LOAN_MAX;
}

function takeBankLoan(c: Ctx, p: PlayerState, amount: number): void {
  const { s } = c;
  if (!canBorrowFromBank(s, p))
    fail('Chỉ vay ngân hàng trong lượt của mình hoặc khi đang gom tiền');
  if (!Number.isInteger(amount) || amount < 10) fail('Số tiền vay tối thiểu 10 tr');
  const left = bankLoanMax(s) - bankLoanPrincipal(s, p.id);
  if (amount > left) fail(`Ngân hàng chỉ cho vay thêm tối đa ${left} tr`);
  p.cash += amount;
  if (isXhcn(s)) {
    // Vốn vay ODA: trả gốc lúc nào cũng được, lãi tính ở mỗi kỳ quyết toán, kèm cam kết hạ tầng
    s.loans.push({
      id: `L${s.nextLoanId++}`,
      lender: 'bank',
      borrower: p.id,
      principal: amount,
      repay: amount,
      turnsLeft: 0,
      oda: {
        infraBase: activeAssetCount(s, p.id),
        deadline: (p.settlements ?? 0) + XHCN.odaCommitSettlements,
        met: false,
      },
    });
    c.ev.push({ t: 'loanTaken', lender: 'bank', borrower: p.id, amount, repay: amount, turns: 0 });
    return;
  }
  const repay = bankLoanRepay(amount);
  s.loans.push({
    id: `L${s.nextLoanId++}`,
    lender: 'bank',
    borrower: p.id,
    principal: amount,
    repay,
    turnsLeft: BANK_LOAN_TURNS,
  });
  c.ev.push({
    t: 'loanTaken',
    lender: 'bank',
    borrower: p.id,
    amount,
    repay,
    turns: BANK_LOAN_TURNS,
  });
}

function repayLoan(c: Ctx, p: PlayerState, id: string): void {
  const { s } = c;
  const l = s.loans.find((x) => x.id === id);
  if (!l || l.borrower !== p.id) fail('Không tìm thấy khoản vay');
  if (s.phase.kind === 'auction') fail('Đợi đấu giá kết thúc');
  if (p.cash < l.repay) fail('Không đủ tiền mặt để trả');
  p.cash -= l.repay;
  if (l.lender !== 'bank') getPlayer(s, l.lender).cash += l.repay;
  s.loans = s.loans.filter((x) => x !== l);
  c.ev.push({ t: 'loanRepaid', lender: l.lender, borrower: p.id, amount: l.repay });
}

export function validateLoanOffer(
  s: GameState,
  o: { lender: PlayerId; borrower: PlayerId; amount: number; repay: number; turns: number },
): string | null {
  const lender = s.players.find((x) => x.id === o.lender);
  const borrower = s.players.find((x) => x.id === o.borrower);
  if (!lender || !borrower || lender.bankrupt || borrower.bankrupt)
    return 'Người chơi không hợp lệ';
  if (lender.id === borrower.id) return 'Không thể tự vay chính mình';
  if (!Number.isInteger(o.amount) || o.amount < 10) return 'Số tiền vay tối thiểu 10 tr';
  if (!Number.isInteger(o.repay) || o.repay < o.amount) return 'Số tiền trả lại phải ≥ số tiền vay';
  if (o.repay > o.amount * 3) return 'Số tiền trả lại tối đa gấp 3 số tiền vay';
  if (!Number.isInteger(o.turns) || o.turns < 1 || o.turns > PLAYER_LOAN_MAX_TURNS)
    return `Thời hạn từ 1 đến ${PLAYER_LOAN_MAX_TURNS} lượt`;
  if (lender.cash < o.amount) return `${lender.name} không đủ tiền mặt để cho vay`;
  return null;
}

function proposeLoan(
  c: Ctx,
  p: PlayerState,
  a: Extract<PlayerAction, { type: 'proposeLoan' }>,
): void {
  const { s } = c;
  const lender = a.lend ? p.id : a.to;
  const borrower = a.lend ? a.to : p.id;
  const draft = { lender, borrower, amount: a.amount, repay: a.repay, turns: a.turns };
  const err = validateLoanOffer(s, draft);
  if (err) fail(err);
  const old = s.loanOffers.find((x) => x.from === p.id && x.to === a.to);
  if (old) {
    s.loanOffers = s.loanOffers.filter((x) => x !== old);
    c.ev.push({ t: 'loanCancelled', id: old.id, reason: 'replaced' });
  }
  const offer = { id: `V${s.nextLoanId++}`, from: p.id, to: a.to, ...draft };
  s.loanOffers.push(offer);
  c.ev.push({ t: 'loanOffered', offer });
}

function acceptLoan(c: Ctx, p: PlayerState, id: string): void {
  const { s } = c;
  const o = s.loanOffers.find((x) => x.id === id);
  if (!o || o.to !== p.id) fail('Không tìm thấy đề nghị vay');
  if (s.phase.kind === 'auction') fail('Đợi đấu giá kết thúc');
  s.loanOffers = s.loanOffers.filter((x) => x !== o);
  if (validateLoanOffer(s, o)) {
    c.ev.push({ t: 'loanCancelled', id: o.id, reason: 'invalid' });
    return;
  }
  getPlayer(s, o.lender).cash -= o.amount;
  getPlayer(s, o.borrower).cash += o.amount;
  s.loans.push({
    id: `L${s.nextLoanId++}`,
    lender: o.lender,
    borrower: o.borrower,
    principal: o.amount,
    repay: o.repay,
    turnsLeft: o.turns,
  });
  c.ev.push({
    t: 'loanTaken',
    lender: o.lender,
    borrower: o.borrower,
    amount: o.amount,
    repay: o.repay,
    turns: o.turns,
  });
}

// ---------------------------------------------------------------------------
// Hành động tự động khi hết giờ / mất kết nối
// ---------------------------------------------------------------------------

export interface TimeoutPlan {
  by: Actor;
  action: Action;
}

/** Hành động server tự làm khi hết giờ lượt (hoặc người chơi mất kết nối) */
export function timeoutAction(s: GameState): TimeoutPlan | null {
  const cur = currentPlayer(s);
  switch (s.phase.kind) {
    case 'awaitRoll':
      return { by: cur.id, action: { type: 'roll' } };
    case 'awaitBuy':
      return { by: cur.id, action: { type: 'decline' } };
    case 'awaitEnd':
      return { by: cur.id, action: { type: 'endTurn' } };
    case 'raiseFunds':
      return { by: 'system', action: { type: 'autoLiquidate' } };
    case 'auction':
      return { by: 'system', action: { type: 'auctionClose' } };
    case 'cardChoice':
      return { by: 'system', action: { type: 'autoChoose' } };
    case 'drawOrder':
      return { by: 'system', action: { type: 'autoDraw' } };
    case 'casino':
      return { by: 'system', action: { type: 'casinoTimeout' } };
    case 'quiz':
      return { by: 'system', action: { type: 'quizTimeout' } };
    case 'mercy':
      return { by: 'system', action: { type: 'mercyTimeout' } };
    default:
      return null;
  }
}

/** Người đang phải ra quyết định (để hiển thị & bấm giờ) */
export function actingPlayer(s: GameState): PlayerId | null {
  if (s.phase.kind === 'gameOver') return null;
  if (s.phase.kind === 'raiseFunds') return s.phase.debtor;
  if (s.phase.kind === 'mercy') return s.phase.owner;
  if (
    s.phase.kind === 'auction' ||
    s.phase.kind === 'drawOrder' ||
    s.phase.kind === 'casino' ||
    s.phase.kind === 'quiz'
  )
    return null;
  return currentPlayer(s).id;
}
