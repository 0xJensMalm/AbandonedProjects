// Pathfinding on the tile grid (A*, 8 directions, no corner cutting).
// Walls and windows block, doors cost a little, trees and bushes slow you down, water blocks.
import { GW, GH, TILE, inWater } from './terrain.js';
import { TYPES } from './types.js';
import { built, rectOf, tileOf } from './world.js';

const BLOCK = 0;
const caches = [{}, {}];

export function costGrid(w, outsider = false) {
  const cache = caches[Number(outsider)];
  if (cache.w === w && cache.rev === w.rev) return cache.cost;
  const cost = new Uint8Array(GW * GH).fill(10);
  const set = (x, y, v, onlyRaise) => {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const i = y * GW + x;
    if (cost[i] === BLOCK) return;
    if (v === BLOCK || !onlyRaise || v > cost[i]) cost[i] = v;
  };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (inWater(x * TILE + TILE / 2, y * TILE + TILE / 2, 0)) cost[y * GW + x] = BLOCK;
  for (const [k, c] of w.cells) {
    if (!built(c)) continue;
    const [x, y] = k.split(',').map(Number);
    set(x, y, c.kind === 'door' && !(outsider && c.locked) ? 14 : BLOCK);
  }
  for (const o of w.objects) {
    const T = TYPES[o.type];
    if (o.type === 'pawn' || o.type === 'stranger' || o.type === 'trader' || o.type === 'tracks' || o.bp) continue;
    if (T.solidR) { // plants: slow, not blocking
      const [tx, ty] = tileOf(o.x, o.y), rr = Math.ceil((o.r * T.solidR) / TILE);
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) set(tx + dx, ty + dy, o.type === 'tree' ? 28 : 18, true);
      continue;
    }
    if (T.solid === false || T.walkable) continue;
    const R = rectOf(o);
    const [x0, y0] = tileOf(R.x + 1, R.y + 1), [x1, y1] = tileOf(R.x + R.w - 1, R.y + R.h - 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, BLOCK);
  }
  caches[Number(outsider)] = { w, rev: w.rev, cost };
  return cost;
}

export const passable = (w, tx, ty) => tx >= 0 && ty >= 0 && tx < GW && ty < GH && costGrid(w)[ty * GW + tx] !== BLOCK;

// goals: array of [tx, ty]. Goal tiles may be blocked (a bed, a barrel) — you can step onto a goal.
export function findPath(w, sx, sy, goals, maxNodes = 60000, outsider = false) {
  const cost = costGrid(w, outsider);
  const [stx, sty] = tileOf(sx, sy);
  const start = sty * GW + stx;
  const goalSet = new Set(goals.filter(([x, y]) => x >= 0 && y >= 0 && x < GW && y < GH && !(outsider && w.cells.get(`${x},${y}`)?.locked)).map(([x, y]) => y * GW + x));
  if (!goalSet.size) return null;
  if (goalSet.has(start)) return [];
  const gl = [...goalSet].map((i) => [i % GW, Math.floor(i / GW)]);
  const h = (i) => {
    const x = i % GW, y = (i / GW) | 0;
    let best = 1e9;
    for (const [gx, gy] of gl) { const dx = Math.abs(gx - x), dy = Math.abs(gy - y); best = Math.min(best, 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy)); }
    return best;
  };
  const g = new Map([[start, 0]]), came = new Map();
  const heap = [[h(start), start]];
  const push = (n) => { heap.push(n); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
    }
    return top;
  };
  const closed = new Set();
  let n = 0;
  while (heap.length && n++ < maxNodes) {
    const [, cur] = pop();
    if (closed.has(cur)) continue;
    if (goalSet.has(cur)) {
      const out = [];
      for (let c = cur; c !== start; c = came.get(c)) out.push({ x: (c % GW) * TILE + TILE / 2, y: Math.floor(c / GW) * TILE + TILE / 2 });
      return out.reverse();
    }
    closed.add(cur);
    const cx = cur % GW, cy = (cur / GW) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx;
        const c = cost[ni];
        if (c === BLOCK && !goalSet.has(ni)) continue;
        if (dx && dy && (cost[cy * GW + nx] === BLOCK || cost[ny * GW + cx] === BLOCK)) continue; // no corner cutting
        const step = (dx && dy ? 1.414 : 1) * (c === BLOCK ? 10 : c);
        const ng = g.get(cur) + step;
        if (ng < (g.get(ni) ?? Infinity)) { g.set(ni, ng); came.set(ni, cur); push([ng + h(ni), ni]); }
      }
    }
  }
  return null;
}

// The tiles around a rectangle (one-tile ring), for "stand next to it" goals.
export function ringAround(R, pad = 1) {
  const [x0, y0] = tileOf(R.x + 1, R.y + 1), [x1, y1] = tileOf(R.x + R.w - 1, R.y + R.h - 1);
  const out = [];
  for (let y = y0 - pad; y <= y1 + pad; y++) for (let x = x0 - pad; x <= x1 + pad; x++) if (x < x0 || x > x1 || y < y0 || y > y1) out.push([x, y]);
  return out;
}
