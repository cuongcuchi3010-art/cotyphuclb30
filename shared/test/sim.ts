import {
  deckIndices,
  HOTEL_LEVEL,
  OWNABLE_INDICES,
  actingPlayer,
  applyAction,
  canBuild,
  candidateActions,
  casinoBetLimit,
  casinoStakeTargets,
  mercyDebt,
  FREESTYLE_STOCK,
  XHCN,
  XHCN_PROJECTS,
  botDecision,
  createGame,
  seededRng,
  shuffle,
  TOKENS,
  type Action,
  type Actor,
  type GameState,
  type Rng,
} from '../src/index.js';

const PROGRESS = new Set([
  'roll',
  'buy',
  'decline',
  'endTurn',
  'payDebt',
  'declareBankruptcy',
  'payBail',
  'useJailCard',
]);

function tryApply(s: GameState, by: Actor, a: Action, rng: Rng): GameState | null {
  try {
    return applyAction(s, by, a, rng).state;
  } catch (e) {
    if ((e as Error).name !== 'GameError') throw e;
    return null;
  }
}

function checkInvariants(s: GameState): void {
  let houses = 0;
  let hotels = 0;
  for (const i of OWNABLE_INDICES) {
    const st = s.properties[i]!;
    if (st.houses === HOTEL_LEVEL) hotels++;
    else houses += st.houses;
    if (st.owner) {
      const o = s.players.find((p) => p.id === st.owner);
      if (!o || o.bankrupt) throw new Error(`Ô ${i} thuộc người không hợp lệ`);
    }
    if (st.mortgaged && st.houses > 0) throw new Error(`Ô ${i} thế chấp mà có nhà`);
    if (!st.owner && (st.houses > 0 || st.mortgaged))
      throw new Error(`Ô ${i} của ngân hàng có trạng thái lạ`);
  }
  const xhcn = s.rules.mode === 'xhcn';
  const unlimited = s.rules.mode === 'freestyle' || xhcn;
  const H = unlimited ? FREESTYLE_STOCK : s.rules.houseStock;
  const K = unlimited ? FREESTYLE_STOCK : s.rules.hotelStock;
  if (xhcn)
    for (const i of OWNABLE_INDICES) {
      const st = s.properties[i]!;
      if (st.houses < 0 || st.houses > XHCN.maxLevel) throw new Error(`Ô ${i} cấp ${st.houses}`);
      if (st.houses > 0 && !XHCN_PROJECTS.includes(i)) throw new Error(`Ô ${i} không phải dự án`);
    }
  if (houses > H || hotels > K) throw new Error('Vượt giới hạn kho');
  if (houses + s.bank.houses !== H) throw new Error(`Lệch kho nhà ${houses}+${s.bank.houses}`);
  if (hotels + s.bank.hotels !== K) throw new Error('Lệch kho khách sạn');
  if (s.bank.houses < 0 || s.bank.hotels < 0) throw new Error('Kho âm');
  for (const p of s.players) {
    if (p.cash < 0) throw new Error(`${p.id} âm tiền ${p.cash} ở pha ${s.phase.kind}`);
  }
  for (const deck of ['chance', 'chest'] as const) {
    const held = s.players.reduce((a, p) => a + p.jailCards.filter((d) => d === deck).length, 0);
    if (
      s.decks[deck].length + held !==
      deckIndices(deck, s.rules.mode === 'freestyle', s.rules.devilCards, xhcn).length
    )
      throw new Error(`Bộ ${deck} lệch số thẻ`);
  }
}

function step(s: GameState, rng: Rng): GameState {
  const ph = s.phase;
  if (ph.kind === 'drawOrder') {
    // Người chưa bốc lần lượt bốc một lá còn trống; thỉnh thoảng hết giờ → máy bốc hộ
    if (rng.int(0, 4) === 0) return applyAction(s, 'system', { type: 'autoDraw' }, rng).state;
    const p = s.players.find((x) => !s.lots!.picks[x.id])!;
    const taken = new Set(Object.values(s.lots!.picks).map((x) => x.card));
    const free = s.players.map((_, k) => k).filter((k) => !taken.has(k));
    return applyAction(s, p.id, { type: 'drawLot', card: free[rng.int(0, free.length - 1)]! }, rng)
      .state;
  }
  if (ph.kind === 'mercy') {
    if (rng.int(0, 4) === 0) return applyAction(s, 'system', { type: 'mercyTimeout' }, rng).state;
    const choice = (['free', 'half', 'full'] as const)[rng.int(0, 2)]!;
    return applyAction(s, ph.owner, { type: 'mercyChoice', choice }, rng).state;
  }
  if (ph.kind === 'raiseFunds' && mercyDebt(s, ph.debtor) && rng.int(0, 1) === 0)
    return applyAction(s, ph.debtor, { type: 'mercyRequest' }, rng).state;
  if (ph.kind === 'quiz') {
    const q = s.quiz!;
    if (q.stage === 'join') {
      const p = q.eligible.find((id) => !q.joined.includes(id) && !q.passed.includes(id));
      if (!p || rng.int(0, 5) === 0)
        return applyAction(s, 'system', { type: 'quizTimeout' }, rng).state;
      const t = rng.int(0, 2) > 0 ? 'quizJoin' : 'quizPass';
      return applyAction(s, p, { type: t }, rng).state;
    }
    if (q.stage === 'ready' || rng.int(0, 4) === 0)
      return applyAction(s, 'system', { type: 'quizTimeout' }, rng).state;
    const p = q.joined.find((id) => !q.answered.includes(id));
    if (!p) return applyAction(s, 'system', { type: 'quizTimeout' }, rng).state;
    const pick = rng.int(0, 1) ? q.answer! : rng.int(0, q.question!.options.length - 1);
    return applyAction(s, p, { type: 'quizAnswer', value: pick }, rng).state;
  }
  if (ph.kind === 'casino') {
    const k = s.casino!;
    if (rng.int(0, 5) === 0) return applyAction(s, 'system', { type: 'casinoTimeout' }, rng).state;
    if (k.stage === 'roll') {
      const p = k.rollers.find((id) => !k.rolls[id])!;
      return applyAction(s, p, { type: 'casinoRoll' }, rng).state;
    }
    const p = k.eligible.find((id) => !(id in k.bets) && !k.passed.includes(id));
    if (!p) return applyAction(s, 'system', { type: 'casinoTimeout' }, rng).state;
    const cands: Action[] = [{ type: 'casinoPass' }];
    if (k.kind === 'cash') {
      const lim = casinoBetLimit(s, p);
      if (lim >= 10) cands.push({ type: 'casinoBet', amount: rng.int(10, lim) });
    } else {
      const t = casinoStakeTargets(s, p);
      if (t.length) cands.push({ type: 'casinoStake', pos: t[rng.int(0, t.length - 1)]! });
    }
    const ns = tryApply(s, p, cands[rng.int(0, cands.length - 1)]!, rng);
    return ns ?? applyAction(s, p, { type: 'casinoPass' }, rng).state;
  }
  if (ph.kind === 'auction') {
    if (rng.int(0, 2) > 0) {
      const alive = s.players.filter((p) => !p.bankrupt);
      const p = alive[rng.int(0, alive.length - 1)]!;
      const h = s.auction!.highBid;
      const amount = [Math.max(10, h + 10), h + 50, h + 100][rng.int(0, 2)]!;
      const ns = tryApply(s, p.id, { type: 'bid', amount }, rng);
      if (ns) return ns;
    }
    return applyAction(s, 'system', { type: 'auctionClose' }, rng).state;
  }
  // Thỉnh thoảng một người khác phản hồi giao dịch
  if (s.trades.length > 0 && rng.int(0, 3) === 0) {
    const t = s.trades[rng.int(0, s.trades.length - 1)]!;
    const a: Action = rng.int(0, 1)
      ? { type: 'acceptTrade', id: t.id }
      : { type: 'rejectTrade', id: t.id };
    const ns = tryApply(s, t.to, a, rng);
    if (ns) return ns;
  }
  if (ph.kind === 'raiseFunds' && rng.int(0, 4) === 0) {
    return applyAction(s, 'system', { type: 'autoLiquidate' }, rng).state;
  }
  const actor = actingPlayer(s)!;
  // Phần lớn thời gian chơi "tham" (mua hết, xây nhiều) để ván kết thúc thật
  if (rng.int(0, 9) < 8) {
    const greedy: Action[] = [];
    const me = s.players.find((p) => p.id === actor)!;
    if (ph.kind === 'awaitBuy') greedy.push({ type: 'buy' });
    if (ph.kind === 'awaitEnd' || ph.kind === 'awaitRoll') {
      for (const i of shuffle([...OWNABLE_INDICES], rng)) {
        if (s.properties[i]!.owner === actor && canBuild(s, me, i) === null)
          greedy.push({ type: 'build', pos: i });
      }
    }
    if (ph.kind === 'awaitRoll') greedy.push({ type: 'roll' });
    if (ph.kind === 'awaitEnd') greedy.push({ type: 'endTurn' });
    for (const a of greedy) {
      const ns = tryApply(s, actor, a, rng);
      if (ns) return ns;
    }
  }
  const cands = shuffle(candidateActions(s, actor, rng), rng);
  const progress = cands.filter((a) => PROGRESS.has(a.type));
  const other = cands.filter(
    (a) => !PROGRESS.has(a.type) && (a.type !== 'proposeTrade' || rng.int(0, 5) === 0),
  );
  const order = rng.int(0, 9) < 7 ? [...progress, ...other] : [...other, ...progress];
  for (const a of order) {
    const ns = tryApply(s, actor, a, rng);
    if (ns) return ns;
  }
  if (ph.kind === 'raiseFunds')
    return applyAction(s, 'system', { type: 'autoLiquidate' }, rng).state;
  throw new Error(`Kẹt: không có hành động hợp lệ ở pha ${ph.kind}`);
}

const XHCN_RULES = { mode: 'xhcn', auctions: false, bankruptcyMode: 'bankBuyout' } as const;

/** Cờ Chủ tịch, hành động ngẫu nhiên (kể cả giao dịch, vay, thế chấp): giữ invariant, mọi ván kết thúc */
export function runXhcnSimulation(
  from: number,
  count: number,
): { finished: number; capped: number } {
  let finished = 0;
  let capped = 0;
  for (let g = from; g < from + count; g++) {
    const rng = seededRng(5000 + g);
    const n = 2 + (g % 5);
    let { state: s } = createGame(
      Array.from({ length: n }, (_, i) => ({ id: `b${i}`, name: `Bot ${i}`, token: TOKENS[i]! })),
      { ...XHCN_RULES, auctions: g % 5 === 0, mercy: g % 3 !== 0 },
      rng,
    );
    let actions = 0;
    while (s.phase.kind !== 'gameOver' && s.turn < 2000) {
      s = step(s, rng);
      checkInvariants(s);
      if (++actions > 100_000) throw new Error(`Ván XHCN ${g}: quá nhiều hành động`);
    }
    if (s.phase.kind === 'gameOver') finished++;
    else capped++;
  }
  return { finished, capped };
}

/** Cờ Chủ tịch, mọi người là bot của game: trả về số vòng mỗi ván (lượt / số người) */
export function runXhcnBotGames(
  n: number,
  count: number,
  seed = 1,
): { rounds: number[]; firstOut: number[]; reformWins: number; wins: number } {
  const rounds: number[] = [];
  const firstOut: number[] = [];
  let reformWins = 0;
  let wins = 0;
  for (let g = 0; g < count; g++) {
    const rng = seededRng(seed * 100_000 + g);
    let { state: s } = createGame(
      Array.from({ length: n }, (_, i) => ({
        id: `g${g}b${i}`,
        name: `Bot ${i}`,
        token: TOKENS[i]!,
      })),
      { ...XHCN_RULES, mercy: false },
      rng,
      { drawOrder: false },
    );
    let firstTurn = 0;
    for (let k = 0; s.phase.kind !== 'gameOver' && k < 200_000; k++) {
      const actor = actingPlayer(s);
      const plan = actor ? botDecision(s, actor) : null;
      if (!plan && (s.phase.kind === 'quiz' || s.phase.kind === 'casino')) {
        // Bot đã quyết xong, chờ hết giờ như máy chủ
        const t = s.phase.kind === 'quiz' ? 'quizTimeout' : 'casinoTimeout';
        s = applyAction(s, 'system', { type: t } as Action, rng).state;
        checkInvariants(s);
        continue;
      }
      if (!plan) throw new Error(`Bot kẹt ở pha ${s.phase.kind}`);
      s = applyAction(s, plan.by, plan.action, rng).state;
      checkInvariants(s);
      if (!firstTurn && s.players.some((p) => p.bankrupt)) firstTurn = s.turn;
    }
    if (s.phase.kind !== 'gameOver') throw new Error('Ván bot không kết thúc');
    rounds.push(s.turn / n);
    firstOut.push(firstTurn / n);
    const w = s.players.find((p) => p.id === s.winner);
    if (w) {
      wins++;
      if (w.reformed) reformWins++;
    }
  }
  return { rounds, firstOut, reformWins, wins };
}

export function runSimulation(from: number, count: number): { finished: number; capped: number } {
  let finished = 0;
  let capped = 0;
  for (let g = from; g < from + count; g++) {
    const rng = seededRng(1000 + g);
    const n = 2 + (g % 5);
    let { state: s } = createGame(
      Array.from({ length: n }, (_, i) => ({ id: `b${i}`, name: `Bot ${i}`, token: TOKENS[i]! })),
      {
        jackpot: g % 3 === 0,
        doubleGo: g % 4 === 0,
        auctions: g % 7 !== 0,
        houseStock: [32, 12, 64][g % 3]!,
        hotelStock: [12, 3, 24][g % 3]!,
        buildRule: (['combined', 'color', 'landing'] as const)[g % 3]!,
        festivalSquare: g % 2 === 1,
        maxFestivals: 1 + (g % 5),
        mode: g % 3 === 2 ? 'freestyle' : 'classic',
        rentMult: [1, 1.5, 2, 3][g % 4]!,
        feeMult: [1, 2, 3][g % 3]!,
        goSalary: [200, 500][g % 2]!,
        firstBuildMax: g % 5,
        bankruptcyMode: g % 2 === 0 ? 'bankBuyout' : 'creditor',
        mercy: g % 4 !== 3,
        devilCards: g % 2 === 0,
      },
      rng,
    );
    let actions = 0;
    while (s.phase.kind !== 'gameOver' && s.turn < 2000) {
      s = step(s, rng);
      checkInvariants(s);
      if (++actions > 100_000) throw new Error(`Ván ${g}: quá nhiều hành động`);
    }
    if (s.phase.kind === 'gameOver') {
      finished++;
      if (s.players.filter((p) => !p.bankrupt).length !== 1)
        throw new Error(`Ván ${g}: kết thúc sai`);
    } else capped++;
  }
  return { finished, capped };
}
