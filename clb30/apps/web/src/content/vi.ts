/**
 * Toàn bộ chữ hiển thị của app CLB30 (tiếng Việt). Logic không viết cứng tên ô đặc biệt.
 * Thêm tiếng Anh ở M3: tạo en.ts cùng khung.
 */
import type { CardId, GameEvent, TileKind, WinReason } from '@clb30/engine';

export const vi = {
  appName: 'Cờ Tỷ Phú CLB30',
  tagline: 'Gom đất, xây nhà, giành Cúp CLB30',

  tiles: {
    start: 'Điểm danh CLB',
    jail: 'Ngồi chờ ở quán',
    cup: 'Cúp CLB30',
    travel: 'Phượt',
    chance: 'Vận may',
    tax: 'Đóng quỹ',
    resort: 'Homestay',
  } satisfies Partial<Record<TileKind, string>>,
  festival: 'Tiệc',
  levels: ['Đất', 'Nhà 1', 'Nhà 2', 'Nhà 3', 'Hotel'],

  home: {
    yourName: 'Bạn tên gì?',
    namePlaceholder: 'Tên của bạn',
    seats: 'Người chơi',
    human: 'Người',
    bot: 'Bot',
    botLevels: { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' },
    addSeat: '+ Thêm ghế',
    removeSeat: 'Bớt',
    duration: 'Thời lượng ván',
    minutes: (n: number) => `${n} phút`,
    start: 'Bắt đầu',
    rulesTitle: 'Chơi nhanh 30 giây',
    quickRules: [
      'Tung 2 xúc xắc, đi theo tổng. Ra đôi thì tung tiếp, ra đôi 3 lần liền thì vào Ngồi chờ ở quán.',
      'Dừng ở ô trống: mua đất và xây luôn nhà (vòng đầu tối đa Nhà 2).',
      'Dừng ở ô người khác: trả thuê, rồi được mua lại ô đó giá gấp đôi.',
      'Thắng ngay khi giữ trọn một cạnh bàn, 3 nhóm màu hoặc 4 Homestay.',
      'Hết giờ thì ai nhiều tài sản nhất thắng.',
    ],
    offlineNote: 'Bản thử M1: chơi trên một máy, nhiều người chuyền tay nhau hoặc đấu với bot.',
  },

  game: {
    turnOf: (name: string) => `Lượt của ${name}`,
    yourTurn: 'Tới lượt bạn',
    roll: 'Tung xúc xắc',
    rollAgain: 'Ra đôi! Tung tiếp',
    payJail: (fee: string) => `Trả ${fee} để ra`,
    useJailCard: 'Dùng thẻ ra miễn phí',
    rollForDoubles: 'Tung tìm đôi',
    jailInfo: (tries: number) => `Đang ngồi chờ ở quán (đã tung trượt ${tries}/3)`,
    travelInfo: (fee: string) => `Phượt: chạm một ô trống hoặc ô của bạn để bay tới (phí ${fee})`,
    skipTravel: 'Không bay, tung luôn',
    buyTitle: (name: string) => `Mua ${name}`,
    buildTitle: (name: string) => `Xây thêm ở ${name}`,
    buy: 'Mua',
    build: 'Xây',
    pass: 'Bỏ qua',
    buybackTitle: (name: string, price: string) => `Mua lại ${name} với giá ${price}?`,
    buyback: 'Mua lại',
    startBonusTitle: 'Dừng đúng Điểm danh CLB: chọn thưởng',
    extraRoll: 'Tung thêm một lần',
    upgradeHint: 'hoặc chạm một thành phố của bạn để nâng 1 cấp',
    cupTitle: (fee: string, mult: number) =>
      `Cúp CLB30: trả ${fee} và chạm ô của bạn để đăng cai (thuê ×${mult})`,
    cardTitles: {
      quake: 'Động đất: chạm ô của đối thủ để hạ 1 cấp nhà',
      blackout: 'Cúp điện: chạm ô của đối thủ, ô đó không thu thuê 2 lượt',
      festival: 'Tiệc: chạm ô của bạn để mở Tiệc (thuê ×1,5)',
      moveAny: 'Đi tới ô bất kỳ: chạm ô muốn tới',
    } as Partial<Record<CardId, string>>,
    debtTitle: (need: string, cash: string) =>
      `Cần trả ${need}, đang có ${cash}. Chạm ô của bạn để bán.`,
    timeLeft: 'Còn',
    gameOver: 'Kết thúc ván',
    winReasons: {
      side: 'giữ trọn một cạnh bàn',
      groups: 'gom đủ 3 nhóm màu',
      resorts: 'giữ đủ 4 Homestay',
      lastStanding: 'là người cuối cùng còn lại',
      timeUp: 'có tổng tài sản cao nhất khi hết giờ',
    } satisfies Record<WinReason, string>,
    winner: (names: string) => `${names} thắng`,
    playAgain: 'Chơi lại',
    home: 'Về trang chủ',
    cash: 'Tiền',
    worth: 'Tài sản',
    bankrupt: 'Phá sản',
    inJail: 'Đang chờ',
    shield: 'Khiên',
    jailCard: 'Thẻ ra',
    tileInfo: {
      price: 'Giá đất',
      owner: 'Chủ',
      noOwner: 'Chưa có chủ',
      rent: 'Thuê',
      buildCost: 'Giá xây mỗi cấp',
      resortRent: (n: number) => `Thuê khi chủ giữ ${n} Homestay`,
      close: 'Đóng',
      cupHere: (m: number) => `Đang đăng cai Cúp ×${m}`,
      blackout: (n: number) => `Cúp điện còn ${n} lượt`,
    },
    menu: 'Menu',
    viewTitle: 'Đổi kiểu bàn: 3D đẹp / 2D nhẹ máy',
    rulesOfGame: 'Luật của ván này',
    leave: 'Rời ván',
    confirmLeave: 'Rời ván này?',
  },

  cards: {
    bonus100: 'Được thưởng 100k',
    bonus200: 'Được thưởng 200k',
    fine100: 'Bị phạt 100k',
    fine150: 'Bị phạt 150k',
    quake: 'Động đất',
    shield: 'Khiên: chặn 1 lần bị tấn công',
    blackout: 'Cúp điện',
    gift: 'Tặng quà 100k cho người ít tiền nhất',
    moveAny: 'Đi tới ô bất kỳ',
    toStart: 'Về Điểm danh CLB',
    toJail: 'Vào Ngồi chờ ở quán',
    jailFree: 'Thẻ ra quán miễn phí',
    festival: 'Mở Tiệc',
    tax: 'Đóng quỹ',
  } satisfies Record<CardId, string>,
};

export type Names = (id: string) => string;
export type TileName = (i: number) => string;

/** Một dòng nhật ký cho sự kiện; null = không ghi */
export function describe(
  ev: GameEvent,
  who: Names,
  tile: TileName,
  money: (n: number) => string,
): string | null {
  switch (ev.type) {
    case 'turn':
      return null;
    case 'roll':
      return `${who(ev.player)} tung ${ev.dice[0]} + ${ev.dice[1]}${ev.dice[0] === ev.dice[1] ? ' (đôi)' : ''}`;
    case 'move':
      return null;
    case 'teleport':
      return null;
    case 'salary':
      return `${who(ev.player)} qua ${vi.tiles.start}, nhận ${money(ev.amount)}`;
    case 'buy':
      return `${who(ev.player)} mua ${tile(ev.tile)} (${vi.levels[ev.level]}) giá ${money(ev.cost)}`;
    case 'build':
      return `${who(ev.player)} xây ${tile(ev.tile)} lên ${vi.levels[ev.level]} (${money(ev.cost)})`;
    case 'rent':
      return `${who(ev.from)} trả ${money(ev.amount)} tiền thuê ${tile(ev.tile)} cho ${who(ev.to)}`;
    case 'rentBlocked':
      return `${tile(ev.tile)} đang cúp điện, không thu thuê`;
    case 'buyback':
      return `${who(ev.player)} mua lại ${tile(ev.tile)} của ${who(ev.from)} giá ${money(ev.price)}`;
    case 'card':
      return `${who(ev.player)} rút ${vi.tiles.chance}: ${vi.cards[ev.card]}`;
    case 'shieldUsed':
      return `${who(ev.player)} dùng Khiên bảo vệ ${tile(ev.tile)}`;
    case 'quake':
      return `Động đất ở ${tile(ev.tile)}: còn ${vi.levels[ev.level]}`;
    case 'blackout':
      return `${tile(ev.tile)} bị cúp điện`;
    case 'festival':
      return `${who(ev.player)} mở ${vi.festival} ở ${tile(ev.tile)}`;
    case 'gift':
      return `${who(ev.from)} tặng ${who(ev.to)} ${money(ev.amount)}`;
    case 'pay': {
      const why = {
        fine: 'tiền phạt',
        tax: vi.tiles.tax,
        jail: 'để ra quán',
        travel: 'phí phượt',
        cup: 'phí đăng cai',
        upgrade: 'nâng cấp',
      }[ev.reason];
      return `${who(ev.player)} trả ${money(ev.amount)} ${why}`;
    }
    case 'bonus':
      return `${who(ev.player)} nhận ${money(ev.amount)}`;
    case 'jail':
      return ev.reason === 'doubles'
        ? `${who(ev.player)} ra đôi 3 lần, vào ${vi.tiles.jail}`
        : `${who(ev.player)} vào ${vi.tiles.jail}`;
    case 'leaveJail':
      return `${who(ev.player)} rời ${vi.tiles.jail}`;
    case 'travel':
      return `${who(ev.player)} phượt tới ${tile(ev.tile)}`;
    case 'cupHost':
      return `${tile(ev.tile)} đăng cai ${vi.tiles.cup}, thuê ×${ev.mult}`;
    case 'sell':
      return `${who(ev.player)} bán ${tile(ev.tile)}, nhận ${money(ev.amount)}`;
    case 'bankrupt':
      return `${who(ev.player)} phá sản`;
    case 'gameOver':
      return `${vi.game.winner(ev.winners.map(who).join(', '))}: ${vi.game.winReasons[ev.reason]}`;
  }
}
