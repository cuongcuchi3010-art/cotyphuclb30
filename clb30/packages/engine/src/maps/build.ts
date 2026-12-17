/**
 * Khung bàn 32 ô dùng chung cho mọi bản đồ CLB30: 4 góc + 7 ô mỗi cạnh.
 * Bản đồ chỉ khai báo tên, nhóm màu và giá theo đúng thứ tự khung.
 */
import type { GroupDef, MapDef, TileDef, TileKind } from '../types.js';

/** Khung 7 ô mỗi cạnh: 'g0' = nhóm thứ nhất của cạnh, 'g1' = nhóm thứ hai */
type Slot = 'g0' | 'g1' | 'resort' | 'chance' | 'tax';

export const SIDE_LAYOUT: readonly (readonly Slot[])[] = [
  ['g0', 'g0', 'chance', 'g1', 'g1', 'resort', 'g1'],
  ['g0', 'chance', 'g0', 'resort', 'g1', 'g1', 'g1'],
  ['g0', 'g0', 'resort', 'chance', 'g1', 'g1', 'g1'],
  ['g0', 'g0', 'resort', 'g1', 'tax', 'g1', 'g1'],
];

export const CORNERS: readonly TileKind[] = ['start', 'jail', 'cup', 'travel'];

export const BOARD_SIZE = 32;

export interface SideSpec {
  /** [tên, giá] các ô của nhóm thứ nhất (2 ô) và nhóm thứ hai (3 ô) */
  groups: [GroupDef & { cities: [string, number][] }, GroupDef & { cities: [string, number][] }];
  resort: [string, number];
}

export function buildMap(
  id: string,
  name: string,
  sides: [SideSpec, SideSpec, SideSpec, SideSpec],
): MapDef {
  const tiles: TileDef[] = [];
  const groups: GroupDef[] = [];
  sides.forEach((spec, side) => {
    tiles.push({ index: tiles.length, kind: CORNERS[side]!, side: -1 });
    const cursor = [0, 0];
    for (const g of spec.groups) groups.push({ id: g.id, color: g.color });
    for (const slot of SIDE_LAYOUT[side]!) {
      const index = tiles.length;
      if (slot === 'g0' || slot === 'g1') {
        const gi = slot === 'g0' ? 0 : 1;
        const g = spec.groups[gi];
        const city = g.cities[cursor[gi]!++];
        if (!city) throw new Error(`Bản đồ ${id}: thiếu ô cho nhóm ${g.id}`);
        tiles.push({ index, kind: 'city', name: city[0], price: city[1], group: g.id, side });
      } else if (slot === 'resort') {
        tiles.push({ index, kind: 'resort', name: spec.resort[0], price: spec.resort[1], side });
      } else {
        tiles.push({ index, kind: slot, side });
      }
    }
    spec.groups.forEach((g, gi) => {
      if (cursor[gi] !== g.cities.length) throw new Error(`Bản đồ ${id}: nhóm ${g.id} thừa ô`);
    });
  });
  return { id, name, tiles, groups };
}
