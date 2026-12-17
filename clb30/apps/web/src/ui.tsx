/** Hình vẽ tự làm cho CLB30 (SVG/CSS): xúc xắc, quân cờ, nhà, hotel. */

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
};

export function Die({ value, rolling }: { value: number; rolling?: boolean }) {
  return (
    <div className={rolling ? 'die rolling' : 'die'}>
      {(PIPS[value] ?? []).map(([r, c], k) => (
        <span key={k} className="pip" style={{ gridRow: r + 1, gridColumn: c + 1 }} />
      ))}
    </div>
  );
}

/** Quân cờ hình chiếc cúp nhỏ, mang màu người chơi */
export function Pawn({ color, label }: { color: string; label: string }) {
  return (
    <svg viewBox="0 0 24 30" className="pawn" aria-label={label}>
      <ellipse cx="12" cy="27" rx="9" ry="2.6" fill="rgb(0 0 0 / 0.25)" />
      <path
        d="M12 2a5 5 0 0 1 3.2 8.8L17 19h2.5a1.5 1.5 0 0 1 0 3H17l1.6 3H5.4L7 22H4.5a1.5 1.5 0 0 1 0-3H7l1.8-8.2A5 5 0 0 1 12 2z"
        fill={color}
        stroke="#fff"
        strokeWidth="1.6"
      />
      <text x="12" y="9.5" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#fff">
        {label}
      </text>
    </svg>
  );
}

function House({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 10 10" className="house">
      <path d="M1 5 5 1.2 9 5v4H1z" fill={color} stroke="#fff" strokeWidth="0.9" />
    </svg>
  );
}

function Hotel({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 16 12" className="hotel">
      <rect
        x="1"
        y="2"
        width="14"
        height="9.5"
        rx="1.5"
        fill={color}
        stroke="#fff"
        strokeWidth="1"
      />
      <text x="8" y="9.4" textAnchor="middle" fontSize="7" fontWeight="900" fill="#fff">
        H
      </text>
    </svg>
  );
}

/** Nhà / hotel trên ô, theo màu chủ */
export function Buildings({ level, color }: { level: number; color: string }) {
  if (level >= 4)
    return (
      <span className="buildings">
        <Hotel color={color} />
      </span>
    );
  if (level <= 0) return <span className="buildings flag" style={{ background: color }} />;
  return (
    <span className="buildings">
      {Array.from({ length: level }, (_, k) => (
        <House key={k} color={color} />
      ))}
    </span>
  );
}
