// Grid inventories (Diablo / Tarkov style). Each stack sits at a cell and covers its item's size.
// inv = { w, h, accept: [categories], items: [{ id, qty, x, y }], rev }
import { ITEMS, FOOD } from './items.js';

export const makeInv = (w, h, accept = null) => ({ w, h, accept, items: [], rev: 0 });
const sz = (id) => ITEMS[id].size;
export const accepts = (inv, id) => (!inv.acceptIds || inv.acceptIds.includes(id)) && (!inv.accept || inv.accept.includes(ITEMS[id].cat));

function occupied(inv, ignore = -1) {
  const g = new Int16Array(inv.w * inv.h).fill(-1);
  inv.items.forEach((s, i) => {
    if (i === ignore) return;
    const [w, h] = sz(s.id);
    for (let y = s.y; y < s.y + h; y++) for (let x = s.x; x < s.x + w; x++) g[y * inv.w + x] = i;
  });
  return g;
}
export function fits(inv, id, x, y, ignore = -1) {
  const [w, h] = sz(id);
  if (x < 0 || y < 0 || x + w > inv.w || y + h > inv.h) return false;
  const g = occupied(inv, ignore);
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (g[yy * inv.w + xx] !== -1) return false;
  return true;
}
function freeSpot(inv, id) {
  for (let y = 0; y < inv.h; y++) for (let x = 0; x < inv.w; x++) if (fits(inv, id, x, y)) return [x, y];
  return null;
}
// there is space for one more of it: a stack with room, or a free spot
export const hasRoom = (inv, id) => accepts(inv, id) && (inv.items.some((s) => s.id === id && s.qty < ITEMS[id].stack) || !!freeSpot(inv, id));
export const count = (inv, id) => inv.items.reduce((a, s) => a + (s.id === id ? s.qty : 0), 0);
export const usedCells = (inv) => inv.items.reduce((a, s) => a + sz(s.id)[0] * sz(s.id)[1], 0);
export const foodDays = (inv) => (inv ? inv.items.reduce((a, s) => a + (FOOD[s.id] ? s.qty * FOOD[s.id].day : 0), 0) : 0);
export const isEmpty = (inv) => !inv || inv.items.length === 0;

// Add qty of id: top up existing stacks, then open new ones. Returns what did not fit.
export function add(inv, id, qty, meta = {}) {
  if (!accepts(inv, id)) return qty;
  const max = ITEMS[id].stack;
  if (max === 1 && ITEMS[id].cond != null && meta.cond == null) meta = { ...meta, cond: ITEMS[id].cond };
  const fresh = ITEMS[id].cat === 'food' ? meta.fresh ?? 1 : null;
  for (const s of inv.items) {
    if (qty <= 0) break;
    if (s.id !== id || s.qty >= max) continue;
    const n = Math.min(qty, max - s.qty);
    if (fresh != null) s.fresh = ((s.fresh ?? 1) * s.qty + fresh * n) / (s.qty + n); // mixing old and new averages out
    s.qty = round(s.qty + n);
    qty = round(qty - n);
  }
  while (qty > 0) {
    const spot = freeSpot(inv, id);
    if (!spot) break;
    const n = Math.min(qty, max);
    inv.items.push({ ...meta, id, qty: n, x: spot[0], y: spot[1], ...(fresh != null ? { fresh } : {}) });
    qty = round(qty - n);
  }
  inv.rev++;
  return qty;
}
// Remove up to qty of id (smallest stacks first). Returns how much was removed.
export function remove(inv, id, qty) {
  let left = qty;
  const stacks = inv.items.filter((s) => s.id === id).sort((a, b) => a.qty - b.qty);
  for (const s of stacks) {
    if (left <= 0) break;
    const n = Math.min(left, s.qty);
    s.qty = round(s.qty - n);
    left = round(left - n);
  }
  inv.items = inv.items.filter((s) => s.qty > 0.0001);
  inv.rev++;
  return round(qty - left);
}
const round = (v) => Math.round(v * 1000) / 1000;

// Move stack i within the grid, merging into a same-item stack under the drop point if there is one.
export function moveWithin(inv, i, x, y) {
  const s = inv.items[i];
  const target = inv.items.findIndex((t, j) => j !== i && t.id === s.id && x >= t.x && y >= t.y && x < t.x + sz(t.id)[0] && y < t.y + sz(t.id)[1]);
  if (target >= 0) {
    const t = inv.items[target], n = Math.min(s.qty, ITEMS[s.id].stack - t.qty);
    if (s.fresh != null || t.fresh != null) t.fresh = ((t.fresh ?? 1) * t.qty + (s.fresh ?? 1) * n) / (t.qty + n);
    t.qty = round(t.qty + n);
    s.qty = round(s.qty - n);
    inv.items = inv.items.filter((q) => q.qty > 0.0001);
    inv.rev++;
    return true;
  }
  if (!fits(inv, s.id, x, y, i)) return false;
  s.x = x; s.y = y;
  inv.rev++;
  return true;
}

// Move stack i from src to dst (at x,y if given). Returns quantity moved.
export function transfer(src, i, dst, x, y) {
  const s = src.items[i];
  if (!s || !accepts(dst, s.id)) return 0;
  let moved = 0;
  if (ITEMS[s.id].stack === 1) { // single items move whole, keeping their condition
    const spot = x != null && fits(dst, s.id, x, y) ? [x, y] : freeSpot(dst, s.id);
    if (!spot) return 0;
    dst.items.push({ ...s, x: spot[0], y: spot[1] });
    dst.rev++;
    src.items.splice(i, 1);
    src.rev++;
    return 1;
  }
  if (x != null && fits(dst, s.id, x, y)) {
    dst.items.push({ ...s, x, y });
    dst.rev++;
    moved = s.qty;
  } else if (x != null) {
    const t = dst.items.find((q) => q.id === s.id && x >= q.x && y >= q.y && x < q.x + sz(q.id)[0] && y < q.y + sz(q.id)[1]);
    if (t) {
      moved = Math.min(s.qty, ITEMS[s.id].stack - t.qty);
      if (s.fresh != null || t.fresh != null) t.fresh = ((t.fresh ?? 1) * t.qty + (s.fresh ?? 1) * moved) / (t.qty + moved);
      t.qty = round(t.qty + moved);
      dst.rev++;
    } else moved = s.qty - add(dst, s.id, s.qty, { fresh: s.fresh });
  } else moved = s.qty - add(dst, s.id, s.qty, { fresh: s.fresh });
  s.qty = round(s.qty - moved);
  src.items = src.items.filter((q) => q.qty > 0.0001);
  src.rev++;
  return moved;
}

// The best tool of a kind in an inventory (highest condition), or null.
export function bestTool(inv, use) {
  let best = null;
  for (const s of inv ? inv.items : []) if (ITEMS[s.id].tool && ITEMS[s.id].tool.use === use && (!best || (s.cond ?? 0) > (best.cond ?? 0))) best = s;
  return best;
}
