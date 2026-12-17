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
import { useMemo, useState } from 'react';
import { Board, tileName } from './Board';
import { describe, vi } from './content/vi';
import { clock, money } from './format';
import { useLocalGame } from './useLocalGame';

interface Props {
  players: PlayerSetup[];
  durationMinutes: number;
  onExit: () => void;
  onRestart: () => void;
}

const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export function Game({ players, durationMinutes, onExit, onRestart }: Props) {
  const rules = useMemo(() => ({ durationMinutes }), [durationMinutes]);
  const g = useLocalGame('saigon', players, rules);
  const { game, busy, dispatch } = g;
  const [info, setInfo] = useState<number | null>(null);
  const [showRules, setShowRules] = useState(false);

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

  const names = (id: string) => game.players.find((p) => p.id === id)?.name ?? id;
  const tname = (i: number) => tileName(tileDef(game, i));
  const lines = g.log
    .map((ev: GameEvent) => describe(ev, names, tname, money))
    .filter((x): x is string => !!x)
    .slice(-5);
  const dice = (() => {
    const r = [...g.lastEvents].reverse().find((e) => e.type === 'roll');
    return r && r.type === 'roll' ? r.dice : game.lastDice;
  })();

  const turnLeft = g.deadline ? g.deadline - g.now : null;
  const gameLeft = g.endsAt ? g.endsAt - g.now : null;

  const center = (
    <div className="center-inner">
      <div className="center-title">{vi.appName}</div>
      <div className="turn" style={{ color: cur.color }}>
        {game.phase.kind === 'gameOver' ? vi.game.gameOver : vi.game.turnOf(cur.name)}
      </div>
      {dice && (
        <div className={busy ? 'dice rolling' : 'dice'}>
          <span>{DICE[dice[0]]}</span>
          <span>{DICE[dice[1]]}</span>
        </div>
      )}
      <ul className="log">
        {lines.map((l, k) => (
          <li key={`${g.log.length}-${k}`}>{l}</li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="game">
      <div className="topbar">
        <button className="ghost" onClick={() => confirm(vi.game.confirmLeave) && onExit()}>
          ←
        </button>
        <span className="clock">
          {gameLeft !== null && `${vi.game.timeLeft} ${clock(gameLeft)}`}
        </span>
        <button className="ghost" onClick={() => setShowRules(true)}>
          {vi.game.rulesOfGame}
        </button>
      </div>

      <Board game={game} pos={g.pos} selectable={selectable} onTile={onTile} center={center} />

      <div className="actions">
        {human ? (
          <ActionPanel game={game} act={act} disabled={!canAct} />
        ) : (
          <div className="waiting">
            {game.phase.kind === 'gameOver' ? '' : vi.game.turnOf(cur.name)}…
          </div>
        )}
        {canAct && turnLeft !== null && (
          <div
            className="countdown"
            style={{ width: `${Math.max(0, Math.min(100, (turnLeft / 20000) * 100))}%` }}
          />
        )}
      </div>

      <div className="players">
        {game.players.map((p) => (
          <div
            key={p.id}
            className={['pcard', p.id === cur.id ? 'active' : '', p.bankrupt ? 'out' : ''].join(
              ' ',
            )}
            style={{ borderColor: p.color }}
          >
            <div className="pname">
              <span className="dot" style={{ background: p.color }} />
              {p.name}
              {p.bot && <small> · {vi.home.botLevels[p.bot]}</small>}
            </div>
            {p.bankrupt ? (
              <div className="pmoney">{vi.game.bankrupt}</div>
            ) : (
              <>
                <div className="pmoney">{money(p.cash)}</div>
                <div className="pworth">
                  {vi.game.worth}: {money(netWorth(game, p.id))}
                  {p.inJail && ` · ${vi.game.inJail}`}
                  {p.shields > 0 && ` · 🛡${p.shields}`}
                  {p.jailCards > 0 && ` · 🎫`}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {info !== null && <TileInfo game={game} index={info} onClose={() => setInfo(null)} />}
      {showRules && <RulesModal game={game} onClose={() => setShowRules(false)} />}
      {game.phase.kind === 'gameOver' && !busy && (
        <GameOver game={game} onRestart={onRestart} onExit={onExit} />
      )}
    </div>
  );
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
    case 'build': {
      const def = tileDef(game, ph.tile);
      const from = ph.kind === 'buy' ? -1 : game.tiles[ph.tile]!.level;
      const title = ph.kind === 'buy' ? G.buyTitle(tileName(def)) : G.buildTitle(tileName(def));
      const levels: Level[] = [];
      if (def.kind === 'resort') levels.push(0);
      else for (let l = from + 1; l <= ph.maxLevel; l++) levels.push(l as Level);
      return (
        <>
          <p className="ptitle">{title}</p>
          <div className="levels-grid">
            {levels.map((l) => {
              const cost = def.kind === 'resort' ? (def.price ?? 0) : upgradeCost(def, from, l);
              const a: Action =
                ph.kind === 'buy' ? { type: 'BUY', level: l } : { type: 'BUILD', level: l };
              return (
                <button
                  key={l}
                  className="lvl"
                  disabled={disabled || cost > p.cash}
                  onClick={() => act(a)}
                >
                  <b>{def.kind === 'resort' ? vi.tiles.resort : vi.levels[l]}</b>
                  <span>{money(cost)}</span>
                </button>
              );
            })}
          </div>
          <div className="row">{btn(G.pass, { type: 'PASS' })}</div>
        </>
      );
    }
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
