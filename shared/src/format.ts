/**
 * Đơn vị hiển thị tiền. Engine luôn giữ số nguyên; chỉ cách hiển thị khác nhau:
 * - 'trieu' (Cổ điển, Freestyle): số là triệu đồng.
 * - 'ty' (Cờ Chủ tịch): số là tỷ đồng, hiển thị "1.500 tỷ".
 * Client gọi setMoneyUnit theo chế độ của ván đang xem.
 */
export type MoneyUnit = 'trieu' | 'ty';

let unit: MoneyUnit = 'trieu';

export function setMoneyUnit(u: MoneyUnit): void {
  unit = u;
}

export function moneyUnit(): MoneyUnit {
  return unit;
}

/** Cờ Chủ tịch: 1500 → "1.500 tỷ" */
export function formatTy(ty: number): string {
  const neg = ty < 0;
  const v = String(Math.round(Math.abs(ty))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${v} tỷ`;
}

/** Định dạng tiền (đơn vị triệu đồng): 850 → "850 tr", 1500 → "1,5 tỷ", 2350 → "2,35 tỷ" */
export function formatMoney(trieu: number): string {
  if (unit === 'ty') return formatTy(trieu);
  const neg = trieu < 0;
  const v = Math.abs(trieu);
  let out: string;
  if (v < 1000) {
    out = `${Math.round(v)} tr`;
  } else {
    const ty = Math.round((v / 1000) * 100) / 100;
    out = `${ty
      .toFixed(2)
      .replace(/\.?0+$/, '')
      .replace('.', ',')} tỷ`;
  }
  return neg ? `-${out}` : out;
}
