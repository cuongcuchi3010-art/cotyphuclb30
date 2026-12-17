/**
 * Host chạy ngay trên trình duyệt (M1): giữ state, chạy bot, đồng hồ lượt, đồng hồ ván, animation quân đi.
 * M2 thay bằng kết nối tới server; giao diện vẫn dùng cùng kiểu dữ liệu.
 */
import {
  applyAction,
  BOARD_SIZE,
  botDecision,
  createGame,
  currentPlayer,
  seededRng,
  timeoutAction,
  type Action,
  type GameEvent,
  type GameState,
  type PlayerSetup,
  type Rules,
} from '@clb30/engine';
import { useCallback, useEffect, useRef, useState } from 'react';

const STEP_MS = 140;

export function useLocalGame(mapId: string, setups: PlayerSetup[], rules: Partial<Rules>) {
  const rngRef = useRef(seededRng(Date.now() & 0xffffffff));
  const [game, setGame] = useState<GameState>(
    () => createGame(mapId, setups, rules, rngRef.current).state,
  );
  const [log, setLog] = useState<GameEvent[]>([]);
  const [pos, setPos] = useState<Record<string, number>>(() =>
    Object.fromEntries(setups.map((p) => [p.id, 0])),
  );
  const [busy, setBusy] = useState(false);
  const [lastEvents, setLastEvents] = useState<GameEvent[]>([]);
  const [endsAt] = useState(() =>
    (rules.durationMinutes ?? 20) > 0 ? Date.now() + (rules.durationMinutes ?? 20) * 60_000 : null,
  );
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const gameRef = useRef(game);
  gameRef.current = game;

  const animate = useCallback(async (events: GameEvent[]) => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (const ev of events) {
      if (ev.type === 'move') {
        for (let k = 1; k <= ev.steps; k++) {
          const at = (ev.from + k) % BOARD_SIZE;
          setPos((p) => ({ ...p, [ev.player]: at }));
          await sleep(STEP_MS);
        }
      } else if (ev.type === 'teleport') {
        setPos((p) => ({ ...p, [ev.player]: ev.to }));
        await sleep(STEP_MS * 3);
      } else if (ev.type === 'roll') {
        await sleep(350);
      }
    }
  }, []);

  const dispatch = useCallback(
    async (by: string | 'system', action: Action | { type: 'TIME_UP' }) => {
      let res;
      try {
        res = applyAction(gameRef.current, by, action, rngRef.current);
      } catch (e) {
        console.warn(e);
        return;
      }
      setBusy(true);
      setLastEvents(res.events);
      await animate(res.events);
      gameRef.current = res.state;
      setGame(res.state);
      setLog((l) => [...l, ...res.events].slice(-200));
      // Đồng bộ vị trí cuối (phòng khi animation bỏ sót)
      setPos(Object.fromEntries(res.state.players.map((p) => [p.id, p.pos])));
      setBusy(false);
    },
    [animate],
  );

  // Đồng hồ hiển thị
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // Đặt hạn cho mỗi bước của người chơi thật
  useEffect(() => {
    if (busy || game.phase.kind === 'gameOver') return setDeadline(null);
    const p = currentPlayer(game);
    if (p.bot) return setDeadline(null);
    const quick = ['roll', 'jail', 'travel'].includes(game.phase.kind);
    setDeadline(Date.now() + (quick ? game.rules.rollSeconds : game.rules.decideSeconds) * 1000);
  }, [game, busy]);

  // Hết giờ lượt: máy đi thay
  useEffect(() => {
    if (!deadline || busy || now < deadline) return;
    const a = timeoutAction(gameRef.current);
    setDeadline(null);
    if (a) void dispatch(currentPlayer(gameRef.current).id, a);
  }, [now, deadline, busy, dispatch]);

  // Hết giờ ván
  useEffect(() => {
    if (!endsAt || busy || now < endsAt || gameRef.current.phase.kind === 'gameOver') return;
    void dispatch('system', { type: 'TIME_UP' });
  }, [now, endsAt, busy, dispatch]);

  // Bot
  useEffect(() => {
    if (busy || game.phase.kind === 'gameOver') return;
    const p = currentPlayer(game);
    if (!p.bot) return;
    const delay = 500 + Math.random() * 1000;
    const t = setTimeout(() => {
      const a =
        botDecision(gameRef.current, p.id, p.bot!, rngRef.current) ??
        timeoutAction(gameRef.current);
      if (a) void dispatch(p.id, a);
    }, delay);
    return () => clearTimeout(t);
  }, [game, busy, dispatch]);

  return { game, log, pos, busy, dispatch, deadline, endsAt, now, lastEvents };
}
