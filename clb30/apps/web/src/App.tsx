import { DEFAULT_RULES, type BotLevel, type PlayerSetup } from '@clb30/engine';
import { useState } from 'react';
import { vi } from './content/vi';
import { Game } from './Game';

const COLORS = ['#e4572e', '#2e86ab', '#7cb518', '#9b5de5'];
const BOT_NAMES = ['Bot Tèo', 'Bot Tí', 'Bot Sửu'];

interface Seat {
  kind: 'human' | BotLevel;
  name: string;
}

const STORE = 'clb30.setup';

function loadSetup(): { name: string; seats: Seat[]; duration: number } {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return JSON.parse(raw);
  } catch {
    /* bỏ qua */
  }
  return {
    name: '',
    seats: [
      { kind: 'medium', name: BOT_NAMES[0]! },
      { kind: 'medium', name: BOT_NAMES[1]! },
      { kind: 'medium', name: BOT_NAMES[2]! },
    ],
    duration: DEFAULT_RULES.durationMinutes,
  };
}

export function App() {
  const [setup, setSetup] = useState(loadSetup);
  const [playing, setPlaying] = useState<{ key: number; players: PlayerSetup[] } | null>(null);

  const save = (next: typeof setup) => {
    setSetup(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  };

  const start = () => {
    const players: PlayerSetup[] = [
      { id: 'p0', name: setup.name.trim() || 'Bạn', color: COLORS[0]! },
      ...setup.seats.map((s, i) => ({
        id: `p${i + 1}`,
        name: s.name.trim() || `Người ${i + 2}`,
        color: COLORS[i + 1]!,
        ...(s.kind === 'human' ? {} : { bot: s.kind }),
      })),
    ];
    setPlaying({ key: Date.now(), players });
  };

  if (playing)
    return (
      <Game
        key={playing.key}
        players={playing.players}
        durationMinutes={setup.duration}
        onExit={() => setPlaying(null)}
        onRestart={start}
      />
    );

  const h = vi.home;
  const setSeat = (i: number, patch: Partial<Seat>) =>
    save({ ...setup, seats: setup.seats.map((s, k) => (k === i ? { ...s, ...patch } : s)) });

  return (
    <main className="home">
      <header className="hero">
        <div className="logo">30</div>
        <h1>{vi.appName}</h1>
        <p>{vi.tagline}</p>
      </header>

      <section className="card">
        <label className="field">
          <span>{h.yourName}</span>
          <input
            value={setup.name}
            maxLength={16}
            placeholder={h.namePlaceholder}
            onChange={(e) => save({ ...setup, name: e.target.value })}
          />
        </label>

        <div className="field">
          <span>{h.seats}</span>
          {setup.seats.map((s, i) => (
            <div className="seat" key={i}>
              <span className="dot" style={{ background: COLORS[i + 1] }} />
              <input
                value={s.name}
                maxLength={16}
                onChange={(e) => setSeat(i, { name: e.target.value })}
              />
              <select
                value={s.kind}
                onChange={(e) => setSeat(i, { kind: e.target.value as Seat['kind'] })}
              >
                <option value="human">{h.human}</option>
                <option value="easy">{`${h.bot} ${h.botLevels.easy}`}</option>
                <option value="medium">{`${h.bot} ${h.botLevels.medium}`}</option>
                <option value="hard">{`${h.bot} ${h.botLevels.hard}`}</option>
              </select>
              {setup.seats.length > 1 && (
                <button
                  className="ghost"
                  onClick={() => save({ ...setup, seats: setup.seats.filter((_, k) => k !== i) })}
                >
                  {h.removeSeat}
                </button>
              )}
            </div>
          ))}
          {setup.seats.length < 3 && (
            <button
              className="ghost"
              onClick={() =>
                save({
                  ...setup,
                  seats: [
                    ...setup.seats,
                    { kind: 'medium', name: BOT_NAMES[setup.seats.length] ?? 'Bot' },
                  ],
                })
              }
            >
              {h.addSeat}
            </button>
          )}
        </div>

        <div className="field">
          <span>{h.duration}</span>
          <div className="chips">
            {[15, 20, 30].map((m) => (
              <button
                key={m}
                className={setup.duration === m ? 'chip on' : 'chip'}
                onClick={() => save({ ...setup, duration: m })}
              >
                {h.minutes(m)}
              </button>
            ))}
          </div>
        </div>

        <button className="primary big" onClick={start}>
          {h.start}
        </button>
        <p className="note">{h.offlineNote}</p>
      </section>

      <section className="card">
        <h2>{h.rulesTitle}</h2>
        <ol>
          {h.quickRules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </section>
    </main>
  );
}
