/**
 * Engine luật CLB30: applyAction(state, by, action, rng) → { state, events }.
 * Thuần: không I/O, không đọc giờ hệ thống, RNG truyền vào. State cũ không bị sửa.
 */
import { buildDeck } from './cards.js';
import { DEFAULT_RULES, ECONOMY, round10 } from './economy.js';
import { getMap } from './maps/index.js';
import type {
  Action,
  ApplyResult,
  CardId,
  GameEvent,
  GameState,
  Level,
  MapDef,
  PayReason,
  PlayerId,
  PlayerSetup,
  PlayerState,
  Resume,
  Rng,
  Rules,
  SystemAction,
  TileDef,
  WinReason,
} from './types.js';

export class RuleError extends Error {}

function fail(msg: string): never {
  throw new RuleError(msg);
}

interface Ctx {
  s: GameState;
  ev: GameEvent[];
  rng: Rng;
}

// ---------------------------------------------------------------------------
// Truy vấn (dùng chung cho UI, bot, server)
// ---------------------------------------------------------------------------

export function mapOf(s: GameState): MapDef {
  return getMap(s.mapId);
}

export function tileDef(s: GameState, i: number): TileDef {
  const t = mapOf(s).tiles[i];
  if (!t) fail(`Không có ô ${i}`);
  return t;
}

export function isOwnable(def: TileDef): boolean {
  return def.kind === 'city' || def.kind === 'resort';
}

export function jailIndex(s: GameState): number {
  return mapOf(s).tiles.findIndex((t) => t.kind === 'jail');
}

export function getPlayer(s: GameState, id: PlayerId): PlayerState {
  const p = s.players.find((x) => x.id === id);
  if (!p) fail('Không có người chơi này');
  return p;
}

export function currentPlayer(s: GameState): PlayerState {
  return s.players[s.current]!;
}

export function alivePlayers(s: GameState): PlayerState[] {
  return s.players.filter((p) => !p.bankrupt);
}

/** Giá nâng từ cấp `level - 1` lên `level` */
export function stepCost(def: TileDef, level: Level): number {
  if (level === 0) return def.price ?? 0;
  return round10((def.price ?? 0) * ECONOMY.buildFactors[level - 1]!);
}

/** Tổng tiền để đi từ cấp `from` (−1 = chưa có đất) lên cấp `to` */
export function upgradeCost(def: TileDef, from: number, to: Level): number {
  let sum = 0;
  for (let l = from + 1; l <= to; l++) sum += stepCost(def, l as Level);
  return sum;
}

/** Giá trị ô = tổng đã đầu tư theo cấp hiện tại (đất + nhà) */
export function tileValue(s: GameState, i: number): number {
  const t = s.tiles[i]!;
  if (!t.owner) return 0;
  const def = tileDef(s, i);
  if (def.kind === 'resort') return def.price ?? 0;
  return upgradeCost(def, -1, t.level);
}

export function ownedTiles(s: GameState, pid: PlayerId): number[] {
  const out: number[] = [];
  s.tiles.forEach((t, i) => {
    if (t.owner === pid) out.push(i);
  });
  return out;
}

export function assetsOf(s: GameState, pid: PlayerId): number {
  return ownedTiles(s, pid).reduce((sum, i) => sum + tileValue(s, i), 0);
}

export function netWorth(s: GameState, pid: PlayerId): number {
  const p = getPlayer(s, pid);
  return p.bankrupt ? 0 : p.cash + assetsOf(s, pid);
}

export function groupTiles(s: GameState, group: string): number[] {
  return mapOf(s)
    .tiles.filter((t) => t.group === group)
    .map((t) => t.index);
}

export function ownsGroup(s: GameState, pid: PlayerId, group: string): boolean {
  return groupTiles(s, group).every((i) => s.tiles[i]!.owner === pid);
}

export function resortsOwned(s: GameState, pid: PlayerId): number {
  return mapOf(s).tiles.filter((t) => t.kind === 'resort' && s.tiles[t.index]!.owner === pid)
    .length;
}

export function cupMult(s: GameState): number {
  if (s.cup.tile === null || s.cup.step === 0) return 1;
  const ladder = ECONOMY.cupLadder;
  return ladder[Math.min(s.cup.step, ladder.length) - 1]!;
}

/** Hệ số Cúp nếu lần đăng cai tới */
export function nextCupMult(s: GameState): number {
  const ladder = ECONOMY.cupLadder;
  return ladder[Math.min(s.cup.step + 1, ladder.length) - 1]!;
}

/** Tiền thuê khi dừng ở ô `i` (chưa tính Cúp điện) */
export function rentOf(s: GameState, i: number): number {
  const t = s.tiles[i]!;
  if (!t.owner) return 0;
  const def = tileDef(s, i);
  let rent: number;
  if (def.kind === 'resort') {
    rent = ECONOMY.resortRent[resortsOwned(s, t.owner) - 1] ?? 0;
  } else {
    rent = (def.price ?? 0) * ECONOMY.rentFactors[t.level]!;
    if (def.group && ownsGroup(s, t.owner, def.group)) rent *= ECONOMY.groupMult;
  }
  if (t.festival) rent *= ECONOMY.festivalMult;
  if (s.cup.tile === i) rent *= cupMult(s);
  return round10(rent);
}

export function buybackPrice(s: GameState, i: number): number {
  return tileValue(s, i) * ECONOMY.buybackMult;
}

/** Cấp cao nhất người chơi được xây ở ô này trong lần dừng này */
export function maxBuildLevel(s: GameState, p: PlayerState, i: number): Level {
  const def = tileDef(s, i);
  if (def.kind !== 'city') return 0;
  const t = s.tiles[i]!;
  if (t.owner === p.id && t.level >= 3) return 4;
  return (p.laps === 0 ? s.rules.firstLapMaxLevel : 3) as Level;
}

export function taxOf(s: GameState, pid: PlayerId): number {
  return round10(assetsOf(s, pid) * ECONOMY.taxRate);
}

export function checkWin(s: GameState, pid: PlayerId): WinReason | null {
  const map = mapOf(s);
  const r = s.rules;
  if (r.winSide) {
    for (let side = 0; side < 4; side++) {
      const tiles = map.tiles.filter((t) => t.side === side && isOwnable(t));
      if (tiles.length && tiles.every((t) => s.tiles[t.index]!.owner === pid)) return 'side';
    }
  }
  if (r.winGroups && map.groups.filter((g) => ownsGroup(s, pid, g.id)).length >= 3) return 'groups';
  if (r.winResorts) {
    const total = map.tiles.filter((t) => t.kind === 'resort').length;
    if (total > 0 && resortsOwned(s, pid) === total) return 'resorts';
  }
  return null;
}

/** Xếp hạng: còn chơi theo tài sản giảm dần, rồi người bị loại sau xếp trên */
export function standings(s: GameState): { id: PlayerId; worth: number }[] {
  return [...s.players]
    .sort((a, b) => {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      if (a.bankrupt) return (b.outOrder ?? 0) - (a.outOrder ?? 0);
      return netWorth(s, b.id) - netWorth(s, a.id);
    })
    .map((p) => ({ id: p.id, worth: netWorth(s, p.id) }));
}

/** Ô bay được: không phải góc, không phải ô thuế, chưa có chủ hoặc của mình */
export function travelTargets(s: GameState, pid: PlayerId): number[] {
  return mapOf(s)
    .tiles.filter((t) => t.side >= 0 && t.kind !== 'tax')
    .filter((t) => {
      const o = s.tiles[t.index]!.owner;
      return o === null || o === pid;
    })
    .map((t) => t.index);
}

export function upgradableForBonus(s: GameState, p: PlayerState): number[] {
  return ownedTiles(s, p.id).filter((i) => {
    const def = tileDef(s, i);
    const t = s.tiles[i]!;
    return def.kind === 'city' && t.level < 3 && stepCost(def, (t.level + 1) as Level) <= p.cash;
  });
}

function opponentTiles(s: GameState, pid: PlayerId): number[] {
  return s.tiles.flatMap((t, i) => (t.owner && t.owner !== pid ? [i] : []));
}

export function cardTargets(s: GameState, p: PlayerState, card: CardId): number[] {
  switch (card) {
    case 'quake':
      return opponentTiles(s, p.id).filter((i) => s.tiles[i]!.level >= 1);
    case 'blackout':
      return opponentTiles(s, p.id).filter((i) => s.tiles[i]!.blackout === 0);
    case 'festival':
      return ownedTiles(s, p.id);
    case 'moveAny':
      return mapOf(s)
        .tiles.map((t) => t.index)
        .filter((i) => i !== p.pos);
    default:
      return [];
  }
}

/** Người phải ra quyết định lúc này (null khi ván đã xong) */
export function actorOf(s: GameState): PlayerId | null {
  if (s.phase.kind === 'gameOver') return null;
  return currentPlayer(s).id;
}

/** Hành động máy làm thay khi hết giờ */
export function timeoutAction(s: GameState): Action | null {
  const ph = s.phase;
  switch (ph.kind) {
    case 'roll':
    case 'jail':
    case 'travel':
      return { type: 'ROLL' };
    case 'debt': {
      const tiles = ownedTiles(s, currentPlayer(s).id);
      const cheapest = [...tiles].sort((a, b) => tileValue(s, a) - tileValue(s, b))[0];
      return cheapest === undefined ? { type: 'PASS' } : { type: 'SELL', tile: cheapest };
    }
    case 'gameOver':
      return null;
    default:
      return { type: 'PASS' };
  }
}

// ---------------------------------------------------------------------------
// Tạo ván
// ---------------------------------------------------------------------------

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function createGame(
  mapId: string,
  setups: PlayerSetup[],
  rules: Partial<Rules>,
  rng: Rng,
): ApplyResult {
  if (setups.length < 2 || setups.length > 4) fail('Cần 2–4 người chơi');
  const map = getMap(mapId);
  const fullRules: Rules = { ...DEFAULT_RULES, ...rules };
  const s: GameState = {
    mapId,
    rules: fullRules,
    players: setups.map((x) => ({
      ...x,
      cash: fullRules.startingCash,
      pos: 0,
      laps: 0,
      inJail: false,
      jailTries: 0,
      travelPending: false,
      shields: 0,
      jailCards: 0,
      bankrupt: false,
    })),
    tiles: map.tiles.map(() => ({ owner: null, level: 0, festival: false, blackout: 0 })),
    current: 0,
    doubles: 0,
    rollAgain: false,
    lastDice: null,
    cup: { tile: null, step: 0 },
    deck: shuffle(buildDeck(fullRules.attackCards), rng),
    phase: { kind: 'roll' },
    turn: 1,
    outCount: 0,
    winner: null,
  };
  const c: Ctx = { s, ev: [], rng };
  startTurn(c);
  return { state: s, events: c.ev };
}

// ---------------------------------------------------------------------------
// Áp dụng hành động
// ---------------------------------------------------------------------------

export function applyAction(
  state: GameState,
  by: PlayerId | 'system',
  action: Action | SystemAction,
  rng: Rng,
): ApplyResult {
  const s = JSON.parse(JSON.stringify(state)) as GameState;
  const c: Ctx = { s, ev: [], rng };
  if (s.phase.kind === 'gameOver') fail('Ván đã kết thúc');
  if (action.type === 'TIME_UP') {
    if (by !== 'system') fail('Chỉ hệ thống được báo hết giờ');
    timeUp(c);
    return { state: s, events: c.ev };
  }
  const p = currentPlayer(s);
  if (by !== 'system' && by !== p.id) fail('Chưa tới lượt bạn');
  applyPlayer(c, p, action);
  return { state: s, events: c.ev };
}

function applyPlayer(c: Ctx, p: PlayerState, a: Action): void {
  const s = c.s;
  const ph = s.phase;
  switch (ph.kind) {
    case 'roll':
      if (a.type !== 'ROLL') fail('Hãy tung xúc xắc');
      return rollAndMove(c, p);

    case 'jail':
      if (a.type === 'PAY_JAIL') {
        if (p.cash < ECONOMY.jailFine) fail('Không đủ tiền');
        p.cash -= ECONOMY.jailFine;
        c.ev.push({ type: 'pay', player: p.id, amount: ECONOMY.jailFine, reason: 'jail' });
        return leaveJail(c, p, 'paid');
      }
      if (a.type === 'USE_JAIL_CARD') {
        if (p.jailCards < 1) fail('Không có thẻ ra ô kẹt');
        p.jailCards--;
        return leaveJail(c, p, 'card');
      }
      if (a.type !== 'ROLL') fail('Hành động không hợp lệ');
      return jailRoll(c, p);

    case 'travel':
      if (a.type === 'ROLL' || a.type === 'PASS') {
        p.travelPending = false;
        s.phase = { kind: 'roll' };
        if (a.type === 'ROLL') rollAndMove(c, p);
        return;
      }
      if (a.type !== 'TRAVEL_TO') fail('Hãy chọn ô để bay');
      if (!ph.targets.includes(a.tile)) fail('Không bay tới ô này được');
      if (p.cash < ECONOMY.travelFee) fail('Không đủ tiền');
      p.cash -= ECONOMY.travelFee;
      c.ev.push({ type: 'pay', player: p.id, amount: ECONOMY.travelFee, reason: 'travel' });
      p.travelPending = false;
      c.ev.push({ type: 'travel', player: p.id, tile: a.tile });
      // Bay xong, xử lý ô rồi tung tiếp như bình thường
      s.rollAgain = true;
      s.doubles = 0;
      jumpForward(c, p, a.tile);
      return landOn(c, p);

    case 'buy': {
      if (a.type === 'PASS') return finishMove(c);
      if (a.type !== 'BUY') fail('Hãy chọn mua hoặc bỏ qua');
      if (a.level < 0 || a.level > ph.maxLevel) fail('Chưa được xây tới cấp này');
      const def = tileDef(s, ph.tile);
      const cost = def.kind === 'resort' ? (def.price ?? 0) : upgradeCost(def, -1, a.level);
      if (cost > p.cash) fail('Không đủ tiền');
      const t = s.tiles[ph.tile]!;
      p.cash -= cost;
      t.owner = p.id;
      t.level = def.kind === 'resort' ? 0 : a.level;
      c.ev.push({ type: 'buy', player: p.id, tile: ph.tile, level: t.level, cost });
      if (winIfAny(c, p)) return;
      return finishMove(c);
    }

    case 'build': {
      if (a.type === 'PASS') return finishMove(c);
      if (a.type !== 'BUILD') fail('Hãy chọn xây hoặc bỏ qua');
      const t = s.tiles[ph.tile]!;
      if (a.level <= t.level || a.level > ph.maxLevel) fail('Cấp xây không hợp lệ');
      const cost = upgradeCost(tileDef(s, ph.tile), t.level, a.level);
      if (cost > p.cash) fail('Không đủ tiền');
      p.cash -= cost;
      t.level = a.level;
      c.ev.push({ type: 'build', player: p.id, tile: ph.tile, level: a.level, cost });
      return finishMove(c);
    }

    case 'buyback': {
      if (a.type === 'PASS') return finishMove(c);
      if (a.type !== 'BUYBACK') fail('Hãy chọn mua lại hoặc bỏ qua');
      if (p.cash < ph.price) fail('Không đủ tiền');
      const t = s.tiles[ph.tile]!;
      const from = getPlayer(s, t.owner!);
      p.cash -= ph.price;
      from.cash += ph.price;
      t.owner = p.id;
      t.festival = false;
      t.blackout = 0;
      c.ev.push({ type: 'buyback', player: p.id, from: from.id, tile: ph.tile, price: ph.price });
      if (winIfAny(c, p)) return;
      return offerBuild(c, p, ph.tile);
    }

    case 'startBonus':
      if (a.type === 'PASS') return finishMove(c);
      if (a.type === 'EXTRA_ROLL') {
        s.rollAgain = true;
        return finishMove(c);
      }
      if (a.type !== 'UPGRADE') fail('Hãy chọn thưởng');
      if (!upgradableForBonus(s, p).includes(a.tile)) fail('Không nâng ô này được');
      {
        const t = s.tiles[a.tile]!;
        const level = (t.level + 1) as Level;
        const cost = stepCost(tileDef(s, a.tile), level);
        p.cash -= cost;
        t.level = level;
        c.ev.push({ type: 'build', player: p.id, tile: a.tile, level, cost });
      }
      return finishMove(c);

    case 'cupHost': {
      if (a.type === 'PASS') return finishMove(c);
      if (a.type !== 'HOST_CUP') fail('Hãy chọn nơi đăng cai');
      if (!ph.targets.includes(a.tile)) fail('Không đăng cai ở ô này được');
      if (p.cash < ECONOMY.cupFee) fail('Không đủ tiền');
      p.cash -= ECONOMY.cupFee;
      c.ev.push({ type: 'pay', player: p.id, amount: ECONOMY.cupFee, reason: 'cup' });
      s.cup = { tile: a.tile, step: s.cup.step + 1 };
      c.ev.push({ type: 'cupHost', player: p.id, tile: a.tile, mult: cupMult(s) });
      return finishMove(c);
    }

    case 'cardTarget':
      if (a.type === 'PASS') return finishMove(c);
      if (a.type !== 'CHOOSE_TARGET') fail('Hãy chọn ô');
      if (!ph.targets.includes(a.tile)) fail('Không chọn ô này được');
      return resolveCardTarget(c, p, ph.card, a.tile);

    case 'debt': {
      if (a.type !== 'SELL') fail('Hãy bán ô để trả nợ');
      const t = s.tiles[a.tile];
      if (!t || t.owner !== p.id) fail('Ô này không phải của bạn');
      sellTile(c, p, a.tile);
      if (p.cash >= ph.amount) {
        completePayment(c, p, ph.amount, ph.creditor, ph.reason, ph.tile);
        return resume(c, p, ph.resume);
      }
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Lượt, tung, di chuyển
// ---------------------------------------------------------------------------

function startTurn(c: Ctx): void {
  const s = c.s;
  const p = currentPlayer(s);
  c.ev.push({ type: 'turn', player: p.id });
  for (const t of s.tiles) if (t.owner === p.id && t.blackout > 0) t.blackout--;
  if (p.inJail) {
    s.phase = { kind: 'jail' };
    return;
  }
  if (p.travelPending) {
    const targets = travelTargets(s, p.id);
    if (targets.length && p.cash >= ECONOMY.travelFee) {
      s.phase = { kind: 'travel', targets };
      return;
    }
    p.travelPending = false;
  }
  s.phase = { kind: 'roll' };
}

function nextTurn(c: Ctx): void {
  const s = c.s;
  s.doubles = 0;
  s.rollAgain = false;
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const idx = (s.current + k) % n;
    if (!s.players[idx]!.bankrupt) {
      s.current = idx;
      break;
    }
  }
  s.turn++;
  startTurn(c);
}

function finishMove(c: Ctx): void {
  const s = c.s;
  if (s.phase.kind === 'gameOver') return;
  const p = currentPlayer(s);
  if (!p.bankrupt && s.rollAgain && !p.inJail && !p.travelPending) {
    s.phase = { kind: 'roll' };
    return;
  }
  nextTurn(c);
}

function rollDice(c: Ctx, p: PlayerState): [number, number] {
  const d: [number, number] = [1 + Math.floor(c.rng.next() * 6), 1 + Math.floor(c.rng.next() * 6)];
  c.s.lastDice = d;
  c.ev.push({ type: 'roll', player: p.id, dice: d });
  return d;
}

function rollAndMove(c: Ctx, p: PlayerState): void {
  const s = c.s;
  const [a, b] = rollDice(c, p);
  if (a === b) {
    s.doubles++;
    if (s.doubles >= 3) {
      sendToJail(c, p, 'doubles');
      return finishMove(c);
    }
    s.rollAgain = true;
  } else {
    s.rollAgain = false;
  }
  moveSteps(c, p, a + b);
  landOn(c, p);
}

function jailRoll(c: Ctx, p: PlayerState): void {
  const s = c.s;
  const [a, b] = rollDice(c, p);
  s.rollAgain = false;
  if (a === b) {
    p.inJail = false;
    p.jailTries = 0;
    c.ev.push({ type: 'leaveJail', player: p.id, how: 'doubles' });
  } else {
    p.jailTries++;
    if (p.jailTries < ECONOMY.jailMaxTries) return nextTurn(c);
    p.inJail = false;
    p.jailTries = 0;
    c.ev.push({ type: 'leaveJail', player: p.id, how: 'served' });
  }
  moveSteps(c, p, a + b);
  landOn(c, p);
}

function leaveJail(c: Ctx, p: PlayerState, how: 'paid' | 'card'): void {
  p.inJail = false;
  p.jailTries = 0;
  c.ev.push({ type: 'leaveJail', player: p.id, how });
  c.s.phase = { kind: 'roll' };
}

function sendToJail(c: Ctx, p: PlayerState, reason: 'tile' | 'doubles' | 'card'): void {
  const from = p.pos;
  p.pos = jailIndex(c.s);
  p.inJail = true;
  p.jailTries = 0;
  c.s.rollAgain = false;
  if (from !== p.pos) c.ev.push({ type: 'teleport', player: p.id, from, to: p.pos });
  c.ev.push({ type: 'jail', player: p.id, reason });
}

function paySalary(c: Ctx, p: PlayerState): void {
  p.laps++;
  p.cash += c.s.rules.goSalary;
  c.ev.push({ type: 'salary', player: p.id, amount: c.s.rules.goSalary });
}

function moveSteps(c: Ctx, p: PlayerState, steps: number): void {
  const n = c.s.tiles.length;
  const from = p.pos;
  const to = (from + steps) % n;
  p.pos = to;
  c.ev.push({ type: 'move', player: p.id, from, to, steps });
  if (from + steps >= n) paySalary(c, p);
}

/** Đi thẳng tới ô `to` theo chiều đi; qua Xuất phát vẫn nhận lương */
function jumpForward(c: Ctx, p: PlayerState, to: number): void {
  const from = p.pos;
  p.pos = to;
  c.ev.push({ type: 'teleport', player: p.id, from, to });
  if (to <= from) paySalary(c, p);
}

// ---------------------------------------------------------------------------
// Xử lý ô
// ---------------------------------------------------------------------------

function landOn(c: Ctx, p: PlayerState): void {
  const s = c.s;
  const i = p.pos;
  const def = tileDef(s, i);
  switch (def.kind) {
    case 'start':
      s.phase = { kind: 'startBonus', upgradable: upgradableForBonus(s, p) };
      return;
    case 'jail':
      sendToJail(c, p, 'tile');
      return finishMove(c);
    case 'travel':
      p.travelPending = true;
      s.rollAgain = false;
      return finishMove(c);
    case 'cup': {
      const targets = ownedTiles(s, p.id);
      if (targets.length && p.cash >= ECONOMY.cupFee) {
        s.phase = { kind: 'cupHost', targets };
        return;
      }
      return finishMove(c);
    }
    case 'chance':
      return drawCard(c, p);
    case 'tax':
      return chargeTax(c, p);
    case 'city':
    case 'resort': {
      const t = s.tiles[i]!;
      if (t.owner === null) {
        if (p.cash >= (def.price ?? 0)) {
          s.phase = { kind: 'buy', tile: i, maxLevel: maxBuildLevel(s, p, i) };
          return;
        }
        return finishMove(c);
      }
      if (t.owner === p.id) return offerBuild(c, p, i);
      if (t.blackout > 0) {
        c.ev.push({ type: 'rentBlocked', player: t.owner, tile: i });
        return offerBuyback(c, p, i);
      }
      return pay(c, p, rentOf(s, i), t.owner, 'rent', { kind: 'buybackOffer', tile: i }, i);
    }
  }
}

function offerBuild(c: Ctx, p: PlayerState, i: number): void {
  const s = c.s;
  const def = tileDef(s, i);
  const t = s.tiles[i]!;
  const max = maxBuildLevel(s, p, i);
  if (def.kind === 'city' && max > t.level && stepCost(def, (t.level + 1) as Level) <= p.cash) {
    s.phase = { kind: 'build', tile: i, maxLevel: max };
    return;
  }
  finishMove(c);
}

function offerBuyback(c: Ctx, p: PlayerState, i: number): void {
  const s = c.s;
  const def = tileDef(s, i);
  const t = s.tiles[i]!;
  if (
    s.rules.buyback &&
    !p.bankrupt &&
    def.kind === 'city' &&
    t.owner &&
    t.owner !== p.id &&
    t.level < 4
  ) {
    const price = buybackPrice(s, i);
    if (p.cash >= price) {
      s.phase = { kind: 'buyback', tile: i, price };
      return;
    }
  }
  finishMove(c);
}

function chargeTax(c: Ctx, p: PlayerState): void {
  const amount = taxOf(c.s, p.id);
  if (amount <= 0) return finishMove(c);
  pay(c, p, amount, null, 'tax', { kind: 'finish' });
}

// ---------------------------------------------------------------------------
// Thẻ Vận may
// ---------------------------------------------------------------------------

function drawCard(c: Ctx, p: PlayerState): void {
  const s = c.s;
  if (s.deck.length === 0) s.deck = shuffle(buildDeck(s.rules.attackCards), c.rng);
  const card = s.deck.shift()!;
  c.ev.push({ type: 'card', player: p.id, card });
  const money = ECONOMY.cards;
  switch (card) {
    case 'bonus100':
    case 'bonus200': {
      const amount = money[card];
      p.cash += amount;
      c.ev.push({ type: 'bonus', player: p.id, amount });
      return finishMove(c);
    }
    case 'fine100':
    case 'fine150':
      return pay(c, p, money[card], null, 'fine', { kind: 'finish' });
    case 'tax':
      return chargeTax(c, p);
    case 'shield':
      p.shields++;
      return finishMove(c);
    case 'jailFree':
      p.jailCards++;
      return finishMove(c);
    case 'toJail':
      sendToJail(c, p, 'card');
      return finishMove(c);
    case 'toStart':
      jumpForward(c, p, 0);
      return landOn(c, p);
    case 'gift': {
      const others = alivePlayers(s).filter((x) => x.id !== p.id);
      const to = others.sort((a, b) => a.cash - b.cash)[0];
      if (!to) return finishMove(c);
      return pay(c, p, money.gift, to.id, 'gift', { kind: 'finish' });
    }
    case 'quake':
    case 'blackout':
    case 'festival':
    case 'moveAny': {
      const targets = cardTargets(s, p, card);
      if (!targets.length) return finishMove(c);
      s.phase = { kind: 'cardTarget', card, targets };
      return;
    }
  }
}

function resolveCardTarget(c: Ctx, p: PlayerState, card: CardId, i: number): void {
  const s = c.s;
  const t = s.tiles[i]!;
  if (card === 'moveAny') {
    jumpForward(c, p, i);
    return landOn(c, p);
  }
  if (card === 'festival') {
    for (const other of s.tiles) if (other.owner === p.id) other.festival = false;
    t.festival = true;
    c.ev.push({ type: 'festival', player: p.id, tile: i });
    return finishMove(c);
  }
  // Thẻ tấn công: Khiên của chủ ô chặn
  const victim = getPlayer(s, t.owner!);
  if (victim.shields > 0) {
    victim.shields--;
    c.ev.push({ type: 'shieldUsed', player: victim.id, tile: i });
    return finishMove(c);
  }
  if (card === 'quake') {
    t.level = (t.level - 1) as Level;
    c.ev.push({ type: 'quake', player: p.id, tile: i, level: t.level });
  } else if (card === 'blackout') {
    t.blackout = ECONOMY.blackoutTurns;
    c.ev.push({ type: 'blackout', player: p.id, tile: i });
  }
  finishMove(c);
}

// ---------------------------------------------------------------------------
// Trả tiền, nợ, phá sản
// ---------------------------------------------------------------------------

function pay(
  c: Ctx,
  p: PlayerState,
  amount: number,
  creditor: PlayerId | null,
  reason: PayReason,
  next: Resume,
  tile?: number,
): void {
  if (amount <= 0) return resume(c, p, next);
  if (p.cash >= amount) {
    completePayment(c, p, amount, creditor, reason, tile);
    return resume(c, p, next);
  }
  if (p.cash + assetsOf(c.s, p.id) < amount) return bankrupt(c, p, amount, creditor);
  c.s.phase = { kind: 'debt', amount, creditor, reason, tile, resume: next };
}

function completePayment(
  c: Ctx,
  p: PlayerState,
  amount: number,
  creditor: PlayerId | null,
  reason: PayReason,
  tile?: number,
): void {
  p.cash -= amount;
  if (creditor) getPlayer(c.s, creditor).cash += amount;
  if (reason === 'rent')
    c.ev.push({ type: 'rent', from: p.id, to: creditor!, tile: tile!, amount });
  else if (reason === 'gift') c.ev.push({ type: 'gift', from: p.id, to: creditor!, amount });
  else c.ev.push({ type: 'pay', player: p.id, amount, reason });
}

function resume(c: Ctx, p: PlayerState, r: Resume): void {
  if (r.kind === 'buybackOffer') return offerBuyback(c, p, r.tile);
  finishMove(c);
}

function clearTile(s: GameState, i: number): void {
  s.tiles[i] = { owner: null, level: 0, festival: false, blackout: 0 };
  if (s.cup.tile === i) s.cup = { tile: null, step: s.cup.step };
}

function sellTile(c: Ctx, p: PlayerState, i: number): void {
  const amount = tileValue(c.s, i);
  p.cash += amount;
  clearTile(c.s, i);
  c.ev.push({ type: 'sell', player: p.id, tile: i, amount });
}

function bankrupt(c: Ctx, p: PlayerState, amount: number, creditor: PlayerId | null): void {
  const s = c.s;
  for (const i of ownedTiles(s, p.id)) sellTile(c, p, i);
  const paid = p.cash;
  if (creditor) getPlayer(s, creditor).cash += paid;
  p.cash = 0;
  p.bankrupt = true;
  p.inJail = false;
  p.travelPending = false;
  p.outOrder = ++s.outCount;
  c.ev.push({ type: 'bankrupt', player: p.id, creditor, amount: paid });
  void amount;
  const alive = alivePlayers(s);
  if (alive.length === 1) return endGame(c, [alive[0]!.id], 'lastStanding');
  finishMove(c);
}

// ---------------------------------------------------------------------------
// Kết thúc
// ---------------------------------------------------------------------------

function winIfAny(c: Ctx, p: PlayerState): boolean {
  const reason = checkWin(c.s, p.id);
  if (!reason) return false;
  endGame(c, [p.id], reason);
  return true;
}

function endGame(c: Ctx, winners: PlayerId[], reason: WinReason): void {
  c.s.phase = { kind: 'gameOver' };
  c.s.winner = { ids: winners, reason };
  c.ev.push({ type: 'gameOver', winners, reason });
}

function timeUp(c: Ctx): void {
  const s = c.s;
  const alive = alivePlayers(s);
  const best = Math.max(...alive.map((p) => netWorth(s, p.id)));
  endGame(
    c,
    alive.filter((p) => netWorth(s, p.id) === best).map((p) => p.id),
    'timeUp',
  );
}
