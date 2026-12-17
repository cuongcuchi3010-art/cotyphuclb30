import { cupMult, mapOf, rentOf, type GameState, type TileDef } from '@clb30/engine';
import type { ReactNode } from 'react';
import { vi } from './content/vi';
import { money } from './format';
import { Buildings, Pawn } from './ui';

/** Bàn 9 × 9 ô lưới: Xuất phát góc dưới phải, đi ngược chiều kim đồng hồ */
export function gridPos(i: number): { row: number; col: number } {
  if (i <= 8) return { row: 8, col: 8 - i };
  if (i <= 16) return { row: 16 - i, col: 0 };
  if (i <= 24) return { row: 0, col: i - 16 };
  return { row: i - 24, col: 8 };
}

const SIDE_CLASS = ['side-bottom', 'side-left', 'side-top', 'side-right'];

export function tileName(def: TileDef): string {
  if (def.name) return def.name;
  return vi.tiles[def.kind as keyof typeof vi.tiles] ?? def.kind;
}

const CORNER_ICON: Record<string, string> = { start: '➜', jail: '☕', cup: '🏆', travel: '✈' };

interface Props {
  game: GameState;
  pos: Record<string, number>;
  selectable: number[];
  onTile: (i: number) => void;
  center: ReactNode;
}

export function Board({ game, pos, selectable, onTile, center }: Props) {
  const map = mapOf(game);
  const colorOf = (id: string | null) => game.players.find((p) => p.id === id)?.color;
  const groupColor = (g?: string) => map.groups.find((x) => x.id === g)?.color;

  return (
    <div className="board">
      {map.tiles.map((def) => {
        const t = game.tiles[def.index]!;
        const { row, col } = gridPos(def.index);
        const owner = colorOf(t.owner);
        const sel = selectable.includes(def.index);
        const corner = def.side < 0;
        return (
          <button
            key={def.index}
            className={[
              'tile',
              corner ? 'corner' : SIDE_CLASS[def.side],
              `kind-${def.kind}`,
              sel ? 'selectable' : '',
              t.owner ? 'owned' : '',
              selectable.length && !sel ? 'dim' : '',
            ].join(' ')}
            style={{
              gridRow: row + 1,
              gridColumn: col + 1,
              ['--group' as string]: groupColor(def.group) ?? 'transparent',
              ['--owner' as string]: owner ?? 'transparent',
            }}
            onClick={() => onTile(def.index)}
          >
            {def.kind === 'city' && <span className="band" />}
            {corner && <span className="corner-icon">{CORNER_ICON[def.kind]}</span>}
            {def.kind === 'chance' && <span className="corner-icon small">?</span>}
            {def.kind === 'resort' && <span className="corner-icon small">⌂</span>}
            <span className="tname">{tileName(def)}</span>
            {(def.kind === 'city' || def.kind === 'resort') && (
              <span className="tprice">
                {t.owner ? money(rentOf(game, def.index)) : money(def.price ?? 0)}
              </span>
            )}
            {t.owner && <Buildings level={def.kind === 'city' ? t.level : 0} color={owner!} />}
            {t.festival && <span className="badge fest">🎉</span>}
            {game.cup.tile === def.index && <span className="badge cup">×{cupMult(game)}</span>}
            {t.blackout > 0 && <span className="badge dark">⚡</span>}
          </button>
        );
      })}
      <div className="center">{center}</div>
      {game.players
        .filter((p) => !p.bankrupt)
        .map((p, k) => {
          const { row, col } = gridPos(pos[p.id] ?? p.pos);
          const dx = (k % 2) * 2 - 1;
          const dy = k < 2 ? -1 : 1;
          return (
            <span
              key={p.id}
              className={p.id === game.players[game.current]?.id ? 'token current' : 'token'}
              style={{
                left: `calc(${((col + 0.5) / 9) * 100}% + ${dx * 6}px)`,
                top: `calc(${((row + 0.5) / 9) * 100}% + ${dy * 5}px)`,
              }}
              title={p.name}
            >
              <Pawn color={p.color} label={initial(p.name)} />
            </span>
          );
        })}
    </div>
  );
}

/** Chữ cái đầu của từ cuối trong tên: "Bot Tèo" → "T" */
export function initial(name: string): string {
  const last = name.trim().split(/\s+/).pop() ?? '?';
  return last.slice(0, 1).toUpperCase();
}
