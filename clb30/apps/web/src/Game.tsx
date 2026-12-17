import {
  ECONOMY,
  HOTEL,
  cupMult,
  currentPlayer,
  round10,
  mapOf,
  netWorth,
  nextCupMult,
  ownedTiles,
  standings,
  stepCost,
  tileDef,
  upgradeCost,
  type Action,
  type GameEvent,
  type GameState,
  type Level,
  type PlayerSetup,
} from '@clb30/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board, initial, tileName } from './Board';
import { Board3D } from './Board3D';
import { describe, vi } from './content/vi';
import { clock, money } from './format';
import { Die } from './ui';
import { useLocalGame } from './useLocalGame';

interface Props {
  players: PlayerSetup[];
  durationMinutes: number;
  onExit: () => void;
  onRestart: () => void;
}

export function Game({ players, durationMinutes, onExit, onRestart }: Props) {
  const rules = useMemo(() => ({ durationMinutes }), [durationMinutes]);
  const g = useLocalGame('saigon', players, rules);
  const { game, busy, dispatch } = g;
  const [info, setInfo] = useState<number | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [view, setView] = useState<'3d' | '2d'>(
    () => (localStorage.getItem('clb30.view') as '3d' | '2d' | null) ?? '3d',
  );
  const toggleView = () => {
    const v = view === '3d' ? '2d' : '3d';
    setView(v);
    localStorage.setItem('clb30.view', v);
  };

  const cur = currentPlayer(game);
  const human = !cur.bot && game.phase.kind !== 'gameOver';
  const canAct = human && !busy;
  const act = (a: Action) => canAct && void dispatch(cur.id, a);
  const ph = game.phase;

  const selectable: number[] = !canAct
    ? []
    : ph.kind === 'travel'
      ? ph.targets
      : ph.kind === 'startBonus'
        ? ph.upgradable
        : ph.kind === 'cupHost' || ph.kind === 'cardTarget'
          ? ph.targets
          : ph.kind === 'debt'
            ? ownedTiles(game, cur.id)
            : [];

  const onTile = (i: number) => {
    if (selectable.includes(i)) {
      if (ph.kind === 'travel') return act({ type: 'TRAVEL_TO', tile: i });
      if (ph.kind === 'startBonus') return act({ type: 'UPGRADE', tile: i });
      if (ph.kind === 'cupHost') return act({ type: 'HOST_CUP', tile: i });
      if (ph.kind === 'cardTarget') return act({ type: 'CHOOSE_TARGET', tile: i });
      if (ph.kind === 'debt') return act({ type: 'SELL', tile: i });
    }
    setInfo(i);
  };

  const names = useCallback(
    (id: string) => game.players.find((p) => p.id === id)?.name ?? id,
    [game.players],
  );
  const tname = useCallback((i: number) => tileName(tileDef(game, i)), [game]);
  const lines = g.log
    .map((ev: GameEvent) => describe(ev, names, tname, money))
    .filter((x): x is string => !!x)
    .slice(-5);
  const dice = (() => {
    const r = [...g.lastEvents].reverse().find((e) => e.type === 'roll');
    return r && r.type === 'roll' ? r.dice : game.lastDice;
  })();
  const toast = useToast(g.log, names, tname);

  const turnLeft = g.deadline ? g.deadline - g.now : null;
  const turnTotal =
    (['roll', 'jail', 'travel'].includes(ph.kind)
      ? game.rules.rollSeconds
      : game.rules.decideSeconds) * 1000;
  const gameLeft = g.endsAt ? g.endsAt - g.now : null;

  const center = (
    <div className="center-inner">
      <div className="center-logo">
        <span>CLB</span>
        <b>30</b>
      </div>
      <div className="turn" style={{ color: cur.color }}>
        {game.phase.kind === 'gameOver' ? vi.game.gameOver : vi.game.turnOf(cur.name)}
      </div>
      {dice && (
        <div className="dice">
          <Die value={dice[0]} rolling={busy} />
          <Die value={dice[1]} rolling={busy} />
        </div>
      )}
      {toast && (
        <div key={toast.id} className={`toast ${toast.tone}`}>
          {toast.text}
        </div>
      )}
      <ul className="log">
        {lines.slice(-3).map((l, k) => (
          <li key={`${g.log.length}-${k}`}>{l}</li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="game">
      <div className="topbar">
        <button className="ghost icon" onClick={() => confirm(vi.game.confirmLeave) && onExit()}>
          ←
        </button>
        <span className="clock">{gameLeft !== null && `⏱ ${clock(gameLeft)}`}</span>
        <span className="row">
          <button className="ghost" onClick={toggleView} title={vi.game.viewTitle}>
            {view === '3d' ? '2D' : '3D'}
          </button>
          <button className="ghost" onClick={() => setShowRules(true)}>
            {vi.game.rulesOfGame}
          </button>
        </span>
      </div>

      <div className="players">
        {game.players.map((p) => (
          <div
            key={p.id}
            className={['pchip', p.id === cur.id ? 'active' : '', p.bankrupt ? 'out' : ''].join(
              ' ',
            )}
            style={{ ['--pc' as string]: p.color }}
          >
            <span className="pavatar">{initial(p.name)}</span>
            <span className="pinfo">
              <span className="pname">
                {p.name}
                {p.inJail && ' ☕'}
                {p.shields > 0 && ` 🛡${p.shields > 1 ? p.shields : ''}`}
                {p.jailCards > 0 && ' 🎫'}
              </span>
              <span className="pmoney">{p.bankrupt ? vi.game.bankrupt : money(p.cash)}</span>
              {!p.bankrupt && (
                <span className="pworth">
                  {vi.game.worth} {money(netWorth(game, p.id))}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>

      {view === '3d' ? (
        <Board3D game={game} pos={g.pos} selectable={selectable} onTile={onTile} center={center} />
      ) : (
        <Board game={game} pos={g.pos} selectable={selectable} onTile={onTile} center={center} />
      )}

      <div className="actions">
        {human ? (
          <ActionPanel game={game} act={act} disabled={!canAct} />
        ) : (
          <div className="waiting">
            {game.phase.kind === 'gameOver' ? '' : `${vi.game.turnOf(cur.name)}…`}
          </div>
        )}
        {canAct && turnLeft !== null && (
          <div
            className="countdown"
            style={{ width: `${Math.max(0, Math.min(100, (turnLeft / turnTotal) * 100))}%` }}
          />
        )}
      </div>

      {info !== null && <TileInfo game={game} index={info} onClose={() => setInfo(null)} />}
      {showRules && <RulesModal game={game} onClose={() => setShowRules(false)} />}
      {game.phase.kind === 'gameOver' && !busy && (
        <GameOver game={game} onRestart={onRestart} onExit={onExit} />
      )}
    </div>
  );
}

interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
}

/** Thông báo nổi ở giữa bàn cho sự kiện quan trọng vừa xảy ra */
function useToast(log: GameEvent[], who: (id: string) => string, tile: (i: number) => string) {
  const [toast, setToast] = useState<Toast | null>(null);
  const seen = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const fresh = log.slice(seen.current);
    seen.current = log.length;
    let t: Omit<Toast, 'id'> | null = null;
    for (const ev of fresh) {
      if (ev.type === 'rent') t = { text: `${who(ev.from)} −${money(ev.amount)}`, tone: 'bad' };
      else if (ev.type === 'buy')
        t = { text: `${who(ev.player)} mua ${tile(ev.tile)}`, tone: 'good' };
      else if (ev.type === 'build')
        t = { text: `${tile(ev.tile)}: ${vi.levels[ev.level]}`, tone: 'good' };
      else if (ev.type === 'buyback')
        t = { text: `${who(ev.player)} mua lại ${tile(ev.tile)}!`, tone: 'bad' };
      else if (ev.type === 'cupHost') t = { text: `🏆 ${tile(ev.tile)} ×${ev.mult}`, tone: 'info' };
      else if (ev.type === 'card')
        t = { text: `${vi.tiles.chance}: ${vi.cards[ev.card]}`, tone: 'info' };
      else if (ev.type === 'jail') t = { text: `☕ ${who(ev.player)}`, tone: 'info' };
      else if (ev.type === 'bankrupt')
        t = { text: `${who(ev.player)} ${vi.game.bankrupt.toLowerCase()}`, tone: 'bad' };
      else if (ev.type === 'salary' && !t) t = { text: `+${money(ev.amount)}`, tone: 'good' };
    }
    if (!t) return;
    setToast({ ...t, id: Date.now() });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1800);
  }, [log]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return toast;
}

function ActionPanel({
  game,
  act,
  disabled,
}: {
  game: GameState;
  act: (a: Action) => void;
  disabled: boolean;
}) {
  const p = currentPlayer(game);
  const ph = game.phase;
  const G = vi.game;
  const btn = (label: string, a: Action, primary = false, enabled = true) => (
    <button
      className={primary ? 'primary big' : 'secondary'}
      disabled={disabled || !enabled}
      onClick={() => act(a)}
    >
      {label}
    </button>
  );

  switch (ph.kind) {
    case 'roll':
      return (
        <div className="row">
          {btn(game.rollAgain ? G.rollAgain : G.roll, { type: 'ROLL' }, true)}
        </div>
      );
    case 'jail':
      return (
        <>
          <p>{G.jailInfo(p.jailTries)}</p>
          <div className="row">
            {btn(G.rollForDoubles, { type: 'ROLL' }, true)}
            {p.jailCards > 0
              ? btn(G.useJailCard, { type: 'USE_JAIL_CARD' })
              : btn(
                  G.payJail(money(ECONOMY.jailFine)),
                  { type: 'PAY_JAIL' },
                  false,
                  p.cash >= ECONOMY.jailFine,
                )}
          </div>
        </>
      );
    case 'travel':
      return (
        <>
          <p>{G.travelInfo(money(ECONOMY.travelFee))}</p>
          <div className="row">{btn(G.skipTravel, { type: 'ROLL' })}</div>
        </>
      );
    case 'buy':
    case 'build':
      return (
        <BuyPanel
          key={`${game.turn}-${ph.tile}-${ph.kind}`}
          game={game}
          act={act}
          disabled={disabled}
        />
      );
    case 'buyback':
      return (
        <>
          <p className="ptitle">
            {G.buybackTitle(tileName(tileDef(game, ph.tile)), money(ph.price))}
          </p>
          <div className="row">
            {btn(G.buyback, { type: 'BUYBACK' }, true)}
            {btn(G.pass, { type: 'PASS' })}
          </div>
        </>
      );
    case 'startBonus':
      return (
        <>
          <p className="ptitle">{G.startBonusTitle}</p>
          {ph.upgradable.length > 0 && <p>{G.upgradeHint}</p>}
          <div className="row">
            {btn(G.extraRoll, { type: 'EXTRA_ROLL' }, true)}
            {btn(G.pass, { type: 'PASS' })}
          </div>
        </>
      );
    case 'cupHost':
      return (
        <>
          <p className="ptitle">{G.cupTitle(money(ECONOMY.cupFee), nextCupMult(game))}</p>
          <div className="row">{btn(G.pass, { type: 'PASS' })}</div>
        </>
      );
    case 'cardTarget':
      return (
        <>
          <p className="ptitle">{G.cardTitles[ph.card]}</p>
          <div className="row">{btn(G.pass, { type: 'PASS' })}</div>
        </>
      );
    case 'debt':
      return <p className="ptitle warn">{G.debtTitle(money(ph.amount), money(p.cash))}</p>;
    case 'gameOver':
      return null;
  }
}

function TileInfo({
  game,
  index,
  onClose,
}: {
  game: GameState;
  index: number;
  onClose: () => void;
}) {
  const def = tileDef(game, index);
  const t = game.tiles[index]!;
  const T = vi.game.tileInfo;
  const owner = game.players.find((p) => p.id === t.owner);
  return (
    <div className="modal" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ borderColor: mapOf(game).groups.find((x) => x.id === def.group)?.color }}>
          {tileName(def)}
        </h3>
        {def.kind === 'city' && (
          <>
            <p>
              {T.price}: {money(def.price ?? 0)} · {T.buildCost}:{' '}
              {[1, 2, 3, 4].map((l) => money(stepCost(def, l as Level))).join(' / ')}
            </p>
            <table>
              <tbody>
                {vi.levels.map((name, l) => (
                  <tr key={l} className={t.owner && t.level === l ? 'hl' : ''}>
                    <td>{name}</td>
                    <td>
                      {T.rent} {money(round10((def.price ?? 0) * ECONOMY.rentFactors[l]!))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {def.kind === 'resort' && (
          <>
            <p>
              {T.price}: {money(def.price ?? 0)}
            </p>
            <ul>
              {ECONOMY.resortRent.slice(0, 3).map((r, k) => (
                <li key={k}>
                  {T.resortRent(k + 1)}: {money(r)}
                </li>
              ))}
            </ul>
          </>
        )}
        {(def.kind === 'city' || def.kind === 'resort') && (
          <p>
            {T.owner}: {owner ? owner.name : T.noOwner}
            {t.level === HOTEL && ' · Hotel'}
          </p>
        )}
        {game.cup.tile === index && <p>🏆 {T.cupHere(cupMult(game))}</p>}
        {t.festival && <p>🎉 {vi.festival}</p>}
        {t.blackout > 0 && <p>⚡ {T.blackout(t.blackout)}</p>}
        <button className="secondary" onClick={onClose}>
          {T.close}
        </button>
      </div>
    </div>
  );
}

function RulesModal({ game, onClose }: { game: GameState; onClose: () => void }) {
  const r = game.rules;
  const on = (b: boolean) => (b ? 'bật' : 'tắt');
  return (
    <div className="modal" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>{vi.game.rulesOfGame}</h3>
        <ul>
          <li>Thời lượng: {r.durationMinutes ? `${r.durationMinutes} phút` : 'không giới hạn'}</li>
          <li>
            Tiền khởi đầu: {money(r.startingCash)} · Lương {vi.tiles.start}: {money(r.goSalary)}
          </li>
          <li>Vòng đầu xây tối đa: {vi.levels[r.firstLapMaxLevel]}</li>
          <li>
            Mua lại: {on(r.buyback)} (giá ×{ECONOMY.buybackMult} tổng đầu tư, không mua lại Hotel/
            {vi.tiles.resort})
          </li>
          <li>
            Thắng nhanh: một cạnh {on(r.winSide)}, 3 nhóm màu {on(r.winGroups)}, 4 {vi.tiles.resort}{' '}
            {on(r.winResorts)}
          </li>
          <li>
            {vi.tiles.jail}: trả {money(ECONOMY.jailFine)} hoặc tung đôi, tối đa{' '}
            {ECONOMY.jailMaxTries} lượt
          </li>
          <li>
            {vi.tiles.travel}: hết lượt ngay, lượt sau bay tới ô trống/ô của mình, phí{' '}
            {money(ECONOMY.travelFee)}
          </li>
          <li>
            {vi.tiles.cup}: phí {money(ECONOMY.cupFee)}, hệ số{' '}
            {ECONOMY.cupLadder.map((x) => `×${x}`).join(', ')}
          </li>
          <li>
            {vi.tiles.tax}: {ECONOMY.taxRate * 100}% tổng giá trị đất + nhà · {vi.festival}: thuê ×
            {ECONOMY.festivalMult}
          </li>
          <li>Thẻ tấn công: {on(r.attackCards)}</li>
          <li>
            Thời gian: tung {r.rollSeconds} giây, quyết định {r.decideSeconds} giây
          </li>
        </ul>
        <button className="secondary" onClick={onClose}>
          {vi.game.tileInfo.close}
        </button>
      </div>
    </div>
  );
}

function GameOver({
  game,
  onRestart,
  onExit,
}: {
  game: GameState;
  onRestart: () => void;
  onExit: () => void;
}) {
  const w = game.winner!;
  const name = (id: string) => game.players.find((p) => p.id === id)!.name;
  return (
    <div className="modal">
      <div className="sheet">
        <div className="trophy">🏆</div>
        <h2>{vi.game.winner(w.ids.map(name).join(', '))}</h2>
        <p>Lý do: {vi.game.winReasons[w.reason]}</p>
        <ol className="ranking">
          {standings(game).map((r) => (
            <li key={r.id}>
              <span>{name(r.id)}</span>
              <span>{r.worth ? money(r.worth) : vi.game.bankrupt}</span>
            </li>
          ))}
        </ol>
        <div className="row">
          <button className="primary big" onClick={onRestart}>
            {vi.game.playAgain}
          </button>
          <button className="secondary" onClick={onExit}>
            {vi.game.home}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Bảng mua / xây: tích các cấp muốn có, xem tổng tiền, bấm một lần */
function BuyPanel({
  game,
  act,
  disabled,
}: {
  game: GameState;
  act: (a: Action) => void;
  disabled: boolean;
}) {
  const ph = game.phase;
  const p = currentPlayer(game);
  const tile = ph.kind === 'buy' || ph.kind === 'build' ? ph.tile : 0;
  const def = tileDef(game, tile);
  const from = ph.kind === 'buy' ? -1 : game.tiles[tile]!.level;
  const max = ph.kind === 'buy' || ph.kind === 'build' ? ph.maxLevel : 0;
  const levels: Level[] = [];
  if (def.kind === 'resort') levels.push(0);
  else for (let l = Math.max(0, from + 1); l <= max; l++) levels.push(l as Level);
  const cost = (to: Level) =>
    def.kind === 'resort' ? (def.price ?? 0) : upgradeCost(def, from, to);
  // Mặc định: cấp cao nhất đủ tiền
  const affordable = levels.filter((l) => cost(l) <= p.cash);
  const [target, setTarget] = useState<Level | null>(affordable[affordable.length - 1] ?? null);
  const color = mapOf(game).groups.find((x) => x.id === def.group)?.color ?? 'var(--brand)';
  const G = vi.game;
  if (ph.kind !== 'buy' && ph.kind !== 'build') return null;
  const total = target === null ? 0 : cost(target);
  const action: Action | null =
    target === null
      ? null
      : ph.kind === 'buy'
        ? { type: 'BUY', level: target }
        : { type: 'BUILD', level: target };
  return (
    <div className="buy">
      <div className="buy-head" style={{ ['--gc' as string]: color }}>
        <b>{ph.kind === 'buy' ? G.buyTitle(tileName(def)) : G.buildTitle(tileName(def))}</b>
        <span>
          {G.cash}: {money(p.cash)}
        </span>
      </div>
      <div className="levels-grid">
        {levels.map((l) => {
          const on = target !== null && l <= target;
          const ok = cost(l) <= p.cash;
          return (
            <button
              key={l}
              className={on ? 'lvl on' : 'lvl'}
              disabled={disabled || !ok}
              onClick={() =>
                setTarget(target === l && l > Math.max(0, from + 1) ? ((l - 1) as Level) : l)
              }
            >
              <span className="check">{on ? '✓' : ''}</span>
              <b>{def.kind === 'resort' ? vi.tiles.resort : vi.levels[l]}</b>
              <span>+{money(def.kind === 'resort' ? (def.price ?? 0) : stepCost(def, l))}</span>
            </button>
          );
        })}
      </div>
      <div className="row">
        <button
          className="primary big"
          disabled={disabled || !action || total > p.cash}
          onClick={() => action && act(action)}
        >
          {ph.kind === 'buy' ? G.buy : G.build} · {money(total)}
        </button>
        <button className="secondary" disabled={disabled} onClick={() => act({ type: 'PASS' })}>
          {G.pass}
        </button>
      </div>
    </div>
  );
}
