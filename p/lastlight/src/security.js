// Door locks affect access, not a percentage roll. Elias keeps the key.
import { GW, GH, PATHS, WORLD } from './terrain.js';
import { holders, roomAt, tileOf, rectOf } from './world.js';
import { costGrid, ringAround } from './path.js';
import { isEmpty } from './inventory.js';

export const LOCK_COST = { scrap: 3, wire: 1 };
export const ROAD = [...PATHS.east].reverse().find((p) => p.x < WORLD.w - 40);

// Only take goods from the same room: standing outside a wall is not access.
export function lootGoals(w, o) {
  const room = roomAt(w, ...tileOf(o.x, o.y));
  const cost = costGrid(w, true);
  return ringAround(rectOf(o)).filter(([x, y]) =>
    x >= 0 && y >= 0 && x < GW && y < GH && cost[y * GW + x] && roomAt(w, x, y) === room);
}

// Four-way flood fill gives the same connected regions as movement without corner cutting.
export function reachable(w, from = ROAD) {
  const cost = costGrid(w, true), seen = new Uint8Array(GW * GH);
  const [sx, sy] = tileOf(from.x, from.y), start = sy * GW + sx;
  const queue = [start];
  seen[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i], x = k % GW, y = Math.floor(k / GW);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx;
      if (cost[n] && !seen[n]) { seen[n] = 1; queue.push(n); }
    }
  }
  return seen;
}

export const accessible = (w, o, reach) => lootGoals(w, o).some(([x, y]) => reach[y * GW + x]);

export function doorSecure(w) {
  const reach = reachable(w);
  const stores = holders(w).filter((o) => o.type !== 'pawn' && !isEmpty(o.inv));
  const inside = stores.filter((o) => roomAt(w, ...tileOf(o.x, o.y)));
  const exposed = inside.filter((o) => accessible(w, o, reach));
  const locks = [...w.cells.values()].filter((c) => c.kind === 'door' && !c.bp && c.locked).length;
  const ready = locks > 0 && inside.length > 0 && exposed.length === 0;
  return { ready, locks, exposed: exposed.length, outside: stores.length - inside.length };
}
