import type { DeckId } from './data/cards.vi.js';
import type {
  CardChoiceKind,
  CasinoKind,
  BankQuestion,
  QuizQuestion,
  TaxLevel,
  Creditor,
  DebtReason,
  LoanOffer,
  PlayerId,
  Trade,
  TradeSide,
} from './types.js';

export type PlayerAction =
  /** power 1–100: lực tung (nhấn giữ); không có = tung ngẫu nhiên */
  | { type: 'roll'; power?: number }
  | { type: 'payBail' }
  | { type: 'useJailCard' }
  | { type: 'buy' }
  | { type: 'decline' }
  | { type: 'bid'; amount: number }
  /** count: xây liền nhiều cấp (mặc định 1) */
  | { type: 'build'; pos: number; count?: number }
  | { type: 'sell'; pos: number }
  | { type: 'mortgage'; pos: number }
  | { type: 'unmortgage'; pos: number }
  | { type: 'mortgageChoice'; pos: number; redeem: boolean }
  | { type: 'endTurn' }
  | { type: 'payDebt' }
  | { type: 'declareBankruptcy' }
  | {
      type: 'proposeTrade';
      to: PlayerId;
      give: TradeSide;
      take: TradeSide;
      counterOf?: string;
    }
  | { type: 'acceptTrade'; id: string }
  | { type: 'rejectTrade'; id: string }
  | { type: 'cancelTrade'; id: string }
  | { type: 'resign' }
  | { type: 'drawLot'; card: number }
  | { type: 'chooseDemolish'; pos: number }
  | { type: 'chooseGift'; pos: number; to: PlayerId }
  | { type: 'chooseFestival'; pos: number }
  | { type: 'chooseSwap'; to: PlayerId }
  | { type: 'chooseTeleport'; pos: number }
  | { type: 'bankLoan'; amount: number }
  /** Cờ Chủ tịch: chọn mức thuế cho kỳ sau */
  | { type: 'setTax'; level: TaxLevel }
  /** Cờ Chủ tịch: bán lại dự án / hạ tầng cho Trung Ương */
  | { type: 'sellProject'; pos: number }
  | { type: 'repayLoan'; id: string }
  | {
      type: 'proposeLoan';
      to: PlayerId;
      /** true = mình cho người kia vay; false = mình xin vay */
      lend: boolean;
      amount: number;
      repay: number;
      turns: number;
    }
  | { type: 'acceptLoan'; id: string }
  | { type: 'rejectLoan'; id: string }
  | { type: 'cancelLoan'; id: string }
  | { type: 'casinoBet'; amount: number }
  | { type: 'casinoStake'; pos: number }
  | { type: 'casinoPass' }
  | { type: 'casinoRoll' }
  | { type: 'quizJoin' }
  | { type: 'quizPass' }
  | { type: 'quizAnswer'; value: number }
  /** Người thiếu tiền trả thuê (đang Gom tiền) xin chủ ô ban ân huệ */
  | { type: 'mercyRequest' }
  /** Chủ ô: free = giảm 100%, half = giảm 50%, full = từ chối */
  | { type: 'mercyChoice'; choice: MercyChoice }
  /** Cờ Chủ tịch: Tự Chủ Tài Chính (trước khi tung, một chiều) */
  | { type: 'reform' };

export type SystemAction =
  | { type: 'auctionClose' }
  | { type: 'autoLiquidate' }
  | { type: 'forceBankrupt'; playerId: PlayerId }
  | { type: 'timeUp' }
  | { type: 'autoChoose' }
  | { type: 'autoDraw' }
  | { type: 'casinoTimeout' }
  /** Máy chủ kèm câu hỏi ngân hàng khi hết giờ chuẩn bị (không có thì ra phép tính nhẩm) */
  | { type: 'quizTimeout'; question?: BankQuestion }
  | { type: 'mercyTimeout' };

export type MercyChoice = 'free' | 'half' | 'full';

export type Action = PlayerAction | SystemAction;
export type Actor = PlayerId | 'system';

export type GameEvent =
  | {
      t: 'orderRolls';
      rolls: { playerId: PlayerId; dice: [number, number] }[];
      order: PlayerId[];
    }
  | { t: 'turnStart'; playerId: PlayerId; turn: number }
  | { t: 'drawStart'; count: number }
  | { t: 'lotDrawn'; playerId: PlayerId; card: number; number: number }
  | { t: 'orderDrawn'; order: PlayerId[] }
  | {
      t: 'roll';
      playerId: PlayerId;
      dice: [number, number];
      doubles: boolean;
      purpose: 'move' | 'jail' | 'utility';
      /** Lực tung khi nhấn giữ (1–100) */
      power?: number;
    }
  | {
      t: 'move';
      playerId: PlayerId;
      from: number;
      to: number;
      /** Số bước đi (âm = đi lùi). 0 = dịch chuyển thẳng (vào tạm giữ) */
      steps: number;
    }
  | { t: 'passGo'; playerId: PlayerId; amount: number }
  | { t: 'land'; playerId: PlayerId; pos: number }
  | { t: 'offer'; playerId: PlayerId; pos: number }
  | { t: 'buy'; playerId: PlayerId; pos: number; price: number }
  | { t: 'decline'; playerId: PlayerId; pos: number }
  | {
      t: 'pay';
      from: PlayerId;
      to: Creditor | 'jackpot';
      amount: number;
      reason: DebtReason;
      pos?: number;
    }
  | {
      t: 'collect';
      playerId: PlayerId;
      amount: number;
      /** emulation: Cờ Chủ tịch, thưởng Hội Nghị Thi Đua */
      reason: 'card' | 'jackpot' | 'emulation';
    }
  /** Cờ Chủ tịch: quyết toán kỳ `k` ở Kho Bạc */
  | {
      t: 'settlement';
      playerId: PlayerId;
      k: number;
      projectIncome: number;
      infraIncome: number;
      subsidy: number;
      welfare: number;
      /** Hệ số an sinh (quy mô) */
      welfareFactor?: number;
      /** Hệ số kỳ (theo số người chơi) */
      periodFactor?: number;
      /** Mức thuế kỳ này; dân bất bình (thuế cao kỳ thứ 2 liên tiếp) */
      tax?: TaxLevel;
      unrest?: boolean;
      /** Lãi vốn vay ODA */
      odaInterest?: number;
      balanced: boolean;
      reformed: boolean;
      net: number;
    }
  /** Cờ Chủ tịch: cam kết ODA đạt (có thêm hạ tầng) / bị thu hồi (quá hạn) */
  | { t: 'odaCommitMet'; playerId: PlayerId }
  /** Cờ Chủ tịch: đã mua đủ số ô cho phép trong kỳ (5 kỳ đầu) */
  | { t: 'buyLimit'; playerId: PlayerId; pos: number; limit: number }
  | { t: 'projectSold'; playerId: PlayerId; pos: number; amount: number }
  | { t: 'taxSet'; playerId: PlayerId; level: TaxLevel }
  | { t: 'odaRecalled'; playerId: PlayerId; amount: number }
  /** Cờ Chủ tịch: Tự Chủ Tài Chính */
  | { t: 'reform'; playerId: PlayerId; cost: number }
  | { t: 'card'; playerId: PlayerId; deck: DeckId; cardId: string }
  | { t: 'getJailCard'; playerId: PlayerId; deck: DeckId }
  | { t: 'jail'; playerId: PlayerId; reason: 'square' | 'card' | 'doubles' }
  | { t: 'leaveJail'; playerId: PlayerId; how: 'paid' | 'card' | 'doubles' | 'forced' }
  | { t: 'jailStay'; playerId: PlayerId; attempts: number }
  | { t: 'auctionStart'; pos: number }
  | { t: 'bid'; playerId: PlayerId; amount: number }
  | { t: 'auctionWon'; playerId: PlayerId; pos: number; amount: number }
  | { t: 'auctionNoBids'; pos: number }
  | { t: 'buildChance'; playerId: PlayerId; pos: number }
  | {
      t: 'houseLost';
      playerId: PlayerId;
      pos: number;
      level: number;
      reason: 'fire' | 'demolish' | 'thunder';
      by?: PlayerId;
    }
  | { t: 'propertyGifted'; from: PlayerId; to: PlayerId; pos: number }
  | { t: 'propertyWon'; playerId: PlayerId; pos: number }
  | { t: 'cardNoEffect'; playerId: PlayerId }
  | { t: 'mercyRequested'; owner: PlayerId; payer: PlayerId; amount: number }
  | {
      t: 'mercy';
      owner: PlayerId;
      payer: PlayerId;
      pos: number;
      choice: MercyChoice;
      amount: number;
    }
  | { t: 'casinoOpen'; kind: CasinoKind; pos: number; opener: PlayerId; cap: number }
  | { t: 'casinoSkip'; kind: CasinoKind; opener: PlayerId; reason: 'noPlayers' | 'noCash' }
  | { t: 'casinoBet'; playerId: PlayerId; amount: number }
  | { t: 'casinoStake'; playerId: PlayerId; pos: number }
  | { t: 'casinoPass'; playerId: PlayerId }
  | { t: 'casinoCancel'; kind: CasinoKind }
  | { t: 'casinoRolling'; kind: CasinoKind; rollers: PlayerId[]; round: number }
  | { t: 'casinoRoll'; playerId: PlayerId; dice: [number, number] }
  | { t: 'casinoTie'; players: PlayerId[]; total: number }
  | { t: 'quizOpen'; pos: number; opener: PlayerId; stake: number }
  | { t: 'quizSkip'; opener: PlayerId; stake: number }
  | { t: 'quizJoin'; playerId: PlayerId; stake: number }
  | { t: 'quizPass'; playerId: PlayerId }
  | { t: 'quizCancel' }
  | { t: 'quizReady'; players: PlayerId[]; pot: number }
  | { t: 'quizQuestion'; question: QuizQuestion }
  | { t: 'quizAnswer'; playerId: PlayerId; ok: boolean }
  | {
      t: 'quizResult';
      /** Đáp án đúng (chữ) */
      answer: string;
      pot: number;
      first: PlayerId | null;
      second: PlayerId | null;
      prize1: number;
      prize2: number;
      /** Không ai đúng: hoàn tiền */
      refunded: boolean;
    }
  | {
      t: 'casinoResult';
      kind: 'cash';
      opener: PlayerId;
      openerDice: [number, number];
      results: {
        playerId: PlayerId;
        bet: number;
        dice: [number, number];
        outcome: 'win' | 'lose' | 'push';
      }[];
    }
  | {
      t: 'casinoResult';
      kind: 'land';
      winner: PlayerId;
      dice: [number, number];
      won: { pos: number; from: PlayerId }[];
      /** Người đã đặt ô và xí ngầu ở vòng cuối */
      players?: PlayerId[];
      rolls?: Record<PlayerId, [number, number]>;
    }
  | { t: 'choosing'; playerId: PlayerId; choice: CardChoiceKind }
  | { t: 'assetsSwapped'; a: PlayerId; b: PlayerId }
  | { t: 'frozen'; playerId: PlayerId; until: number }
  | { t: 'frozenRent'; playerId: PlayerId; pos: number }
  | { t: 'thunder'; playerId: PlayerId; hits: { pos: number; owner: PlayerId; houses: number }[] }
  | { t: 'teleport'; playerId: PlayerId; pos: number }
  | { t: 'festival'; playerId: PlayerId; pos: number; mult?: number; ended?: number[] }
  | { t: 'build'; playerId: PlayerId; pos: number; level: number; cost: number }
  | { t: 'sell'; playerId: PlayerId; pos: number; level: number; refund: number }
  | { t: 'mortgage'; playerId: PlayerId; pos: number; amount: number }
  | { t: 'unmortgage'; playerId: PlayerId; pos: number; amount: number }
  | { t: 'keepMortgage'; playerId: PlayerId; pos: number }
  | { t: 'tradeProposed'; trade: Trade }
  | { t: 'tradeAccepted'; trade: Trade }
  | { t: 'tradeRejected'; tradeId: string; by: PlayerId }
  | {
      t: 'tradeCancelled';
      tradeId: string;
      reason: 'withdrawn' | 'invalid' | 'bankrupt' | 'replaced';
    }
  | {
      t: 'loanTaken';
      lender: Creditor;
      borrower: PlayerId;
      amount: number;
      repay: number;
      turns: number;
    }
  | { t: 'loanRepaid'; lender: Creditor; borrower: PlayerId; amount: number }
  | { t: 'loanDue'; lender: Creditor; borrower: PlayerId; amount: number }
  | { t: 'loanOffered'; offer: LoanOffer }
  | { t: 'loanRejected'; id: string; by: PlayerId }
  | { t: 'loanCancelled'; id: string; reason: 'withdrawn' | 'invalid' | 'bankrupt' | 'replaced' }
  | { t: 'raiseFunds'; playerId: PlayerId; owed: number; to: Creditor }
  | { t: 'bankrupt'; playerId: PlayerId; to: Creditor; buyout?: boolean }
  | {
      t: 'gameOver';
      winner: PlayerId | null;
      reason: 'lastStanding' | 'timeUp';
      ranking: PlayerId[];
    };
