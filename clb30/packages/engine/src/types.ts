/**
 * Kiểu dữ liệu của engine CLB30. Engine thuần: không I/O, không UI, không mạng.
 * Tiền là số nguyên, đơn vị k (nghìn).
 */

export type PlayerId = string;

export type TileKind = 'start' | 'jail' | 'cup' | 'travel' | 'city' | 'resort' | 'chance' | 'tax';

export interface TileDef {
  index: number;
  kind: TileKind;
  /** Tên hiển thị (chỉ ô thành phố / resort; ô đặc biệt lấy tên từ file chữ của giao diện) */
  name?: string;
  /** Nhóm màu (chỉ ô thành phố) */
  group?: string;
  /** Giá đất (thành phố) hoặc giá mua (resort) */
  price?: number;
  /** Cạnh bàn 0–3; ô góc là -1 */
  side: number;
}

export interface GroupDef {
  id: string;
  color: string;
}

export interface MapDef {
  id: string;
  name: string;
  tiles: TileDef[];
  groups: GroupDef[];
}

/** Cấp: 0 Đất, 1 Nhà 1, 2 Nhà 2, 3 Nhà 3, 4 Hotel */
export type Level = 0 | 1 | 2 | 3 | 4;
export const HOTEL: Level = 4;

export type BotLevel = 'easy' | 'medium' | 'hard';

export interface Rules {
  startingCash: number;
  goSalary: number;
  /** Thời lượng ván (phút); 0 = không giới hạn. Đồng hồ do host giữ, engine nhận hành động TIME_UP */
  durationMinutes: number;
  winSide: boolean;
  winGroups: boolean;
  winResorts: boolean;
  buyback: boolean;
  /** Cấp nhà tối đa khi xây ở vòng đầu */
  firstLapMaxLevel: 1 | 2 | 3;
  rollSeconds: number;
  decideSeconds: number;
  attackCards: boolean;
}

export interface PlayerSetup {
  id: PlayerId;
  name: string;
  color: string;
  bot?: BotLevel;
}

export interface PlayerState extends PlayerSetup {
  cash: number;
  pos: number;
  /** Số lần đã qua / dừng Xuất phát (vòng đầu = 0) */
  laps: number;
  inJail: boolean;
  /** Số lần tung trượt khi đang kẹt */
  jailTries: number;
  /** Dừng ở ô bay: lượt sau được bay */
  travelPending: boolean;
  shields: number;
  jailCards: number;
  bankrupt: boolean;
  /** Thứ tự bị loại (1 = loại đầu tiên) */
  outOrder?: number;
}

export interface TileState {
  owner: PlayerId | null;
  level: Level;
  festival: boolean;
  /** Cúp điện: số lượt của chủ ô còn lại không thu thuê */
  blackout: number;
}

export type CardId =
  | 'bonus100'
  | 'bonus200'
  | 'fine100'
  | 'fine150'
  | 'quake'
  | 'shield'
  | 'blackout'
  | 'gift'
  | 'moveAny'
  | 'toStart'
  | 'toJail'
  | 'jailFree'
  | 'festival'
  | 'tax';

export type PayReason = 'rent' | 'fine' | 'tax' | 'gift';

/** Việc sẽ làm tiếp sau khi trả xong một khoản nợ */
export type Resume = { kind: 'buybackOffer'; tile: number } | { kind: 'finish' };

export type Phase =
  /** Chờ người hiện tại tung (hoặc trả tiền ra ô kẹt / bay) */
  | { kind: 'roll' }
  /** Đầu lượt đang kẹt: trả 200k, dùng thẻ hoặc tung tìm đôi */
  | { kind: 'jail' }
  /** Đầu lượt sau khi dừng ô bay */
  | { kind: 'travel'; targets: number[] }
  | { kind: 'buy'; tile: number; maxLevel: Level }
  | { kind: 'build'; tile: number; maxLevel: Level }
  | { kind: 'buyback'; tile: number; price: number }
  | { kind: 'startBonus'; upgradable: number[] }
  | { kind: 'cupHost'; targets: number[] }
  | { kind: 'cardTarget'; card: CardId; targets: number[] }
  | {
      kind: 'debt';
      amount: number;
      creditor: PlayerId | null;
      reason: PayReason;
      tile?: number;
      resume: Resume;
    }
  | { kind: 'gameOver' };

export type WinReason = 'side' | 'groups' | 'resorts' | 'lastStanding' | 'timeUp';

export interface GameState {
  mapId: string;
  rules: Rules;
  players: PlayerState[];
  tiles: TileState[];
  current: number;
  /** Số lần ra đôi liên tiếp trong lượt này */
  doubles: number;
  /** Lượt này được tung tiếp (ra đôi, hoặc chọn thưởng tung thêm) */
  rollAgain: boolean;
  lastDice: [number, number] | null;
  cup: { tile: number | null; step: number };
  deck: CardId[];
  phase: Phase;
  turn: number;
  outCount: number;
  winner: { ids: PlayerId[]; reason: WinReason; detail?: number } | null;
}

export type Action =
  | { type: 'ROLL' }
  | { type: 'PAY_JAIL' }
  | { type: 'USE_JAIL_CARD' }
  | { type: 'TRAVEL_TO'; tile: number }
  | { type: 'BUY'; level: Level }
  | { type: 'BUILD'; level: Level }
  | { type: 'BUYBACK' }
  | { type: 'EXTRA_ROLL' }
  | { type: 'UPGRADE'; tile: number }
  | { type: 'HOST_CUP'; tile: number }
  | { type: 'CHOOSE_TARGET'; tile: number }
  | { type: 'SELL'; tile: number }
  | { type: 'PASS' };

/** Hành động hệ thống (host gửi): hết giờ ván */
export type SystemAction = { type: 'TIME_UP' };

export type GameEvent =
  | { type: 'turn'; player: PlayerId }
  | { type: 'roll'; player: PlayerId; dice: [number, number] }
  | { type: 'move'; player: PlayerId; from: number; to: number; steps: number }
  | { type: 'teleport'; player: PlayerId; from: number; to: number }
  | { type: 'salary'; player: PlayerId; amount: number }
  | { type: 'buy'; player: PlayerId; tile: number; level: Level; cost: number }
  | { type: 'build'; player: PlayerId; tile: number; level: Level; cost: number }
  | { type: 'rent'; from: PlayerId; to: PlayerId; tile: number; amount: number }
  | { type: 'rentBlocked'; player: PlayerId; tile: number }
  | { type: 'buyback'; player: PlayerId; from: PlayerId; tile: number; price: number }
  | { type: 'card'; player: PlayerId; card: CardId }
  | { type: 'shieldUsed'; player: PlayerId; tile: number }
  | { type: 'quake'; player: PlayerId; tile: number; level: Level }
  | { type: 'blackout'; player: PlayerId; tile: number }
  | { type: 'festival'; player: PlayerId; tile: number }
  | { type: 'gift'; from: PlayerId; to: PlayerId; amount: number }
  | {
      type: 'pay';
      player: PlayerId;
      amount: number;
      reason: 'fine' | 'tax' | 'jail' | 'travel' | 'cup' | 'upgrade';
    }
  | { type: 'bonus'; player: PlayerId; amount: number }
  | { type: 'jail'; player: PlayerId; reason: 'tile' | 'doubles' | 'card' }
  | { type: 'leaveJail'; player: PlayerId; how: 'paid' | 'card' | 'doubles' | 'served' }
  | { type: 'travel'; player: PlayerId; tile: number }
  | { type: 'cupHost'; player: PlayerId; tile: number; mult: number }
  | { type: 'sell'; player: PlayerId; tile: number; amount: number }
  | { type: 'bankrupt'; player: PlayerId; creditor: PlayerId | null; amount: number }
  | { type: 'gameOver'; winners: PlayerId[]; reason: WinReason };

export interface Rng {
  /** Số thực trong [0, 1) */
  next(): number;
}

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}
