/** 300 → "300k", 1250 → "1.250k" */
export function money(k: number): string {
  const neg = k < 0;
  const v = String(Math.round(Math.abs(k))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '−' : ''}${v}k`;
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
