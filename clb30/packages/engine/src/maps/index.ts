import type { MapDef } from '../types.js';
import { SAIGON } from './saigon.js';

export const MAPS: Record<string, MapDef> = {
  [SAIGON.id]: SAIGON,
};

export function getMap(id: string): MapDef {
  const m = MAPS[id];
  if (!m) throw new Error(`Không có bản đồ ${id}`);
  return m;
}

export { BOARD_SIZE, SIDE_LAYOUT, buildMap } from './build.js';
