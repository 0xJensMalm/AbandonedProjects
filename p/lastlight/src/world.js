// The single source of truth. Everything you can see is a row in here, so everything can be changed:
//   cells    walls, doors, windows on a tile grid (the house is built from these)
//   floors   floor tiles
//   objects  furniture, trees, poles... anything with a type, a position and a seed
// Roof, rooms, windows and the wire route are derived from the above (lazily, on first read after a change).
// Runs headless: no DOM, no drawing. All randomness comes from world.rand (seeded).
import { TILE, GW, GH, inWater, TURB, WORLD, OT, OX, OY, EAST, CLEARING, forestDensity, pathDist } from './terrain.js';
import { TYPES, CELL_COST } from './types.js';
import { ITEMS, FOOD, MATERIALS } from './items.js';
import { makeInv, add as invAdd, remove as invRemove, count as invCount, foodDays, isEmpty } from './inventory.js';
export { ITEMS };

// A cell counts as built only once someone has built it; blueprints are placeholders.
export const built = (c) => !!c && !c.bp;
import { rng } from './rng.js';
import { SCENARIOS } from './scenarios.js';

export const key = (x, y) => `${x},${y}`;
export const unkey = (k) => k.split(',').map(Number);
const DIRS = [[-1, 0], [0, -1], [1, 0], [0, 1]]; // wall side for fuse box rot 0..3: W, N, E, S

// A new world from a start scenario (scenarios.js): 'rags' is the run as a player meets it,
// 'homestead' and 'night' are later states for testing without playing the opening.
export function createWorld(seed = 1, start = 'rags') {
  const S = SCENARIOS[start] || SCENARIOS.rags;
  const w = shell(seed);
  w.start = SCENARIOS[start] ? start : 'rags';
  S.build(w);
  return w;
}

// The world object without any content: data plus the lazy 'derived' getter and touch().
function shell(seed) {
  const w = {
    seed, rand: rng(seed), cells: new Map(), floors: new Map(), objects: [],
    nextId: 1, rev: 0,
    clock: { min: 7 * 60 }, // game minutes since the start of day 1
    weather: { kind: 'clear', rain: 0, cloud: 0.25, wet: 0, until: 11 * 60 },
    power: { supply: 0, load: 0, ratio: 1, stored: 0, cap: 0, dark: false, lamps: 0, lit: [] }, // updated by the sim each tick
    night: { planned: 0, tonight: null, rep: 0, record: null, report: null, wake: null, encounter: null }, // strangers, waking, the morning report
    lineCut: false,
    settings: { instantBuild: false, woodTarget: 80 },
    log: [], // { min, text, kind } — the morning report reads this
  };
  let cache = null, dirty = true;
  Object.defineProperty(w, 'derived', { get() { if (dirty) { dirty = false; cache = derive(w); } return cache; }, enumerable: false });
  Object.defineProperty(w, 'touch', { value: () => { dirty = true; w.rev++; }, enumerable: false });
  return w;
}

// ---------- save / load ----------
// Everything is plain data except jobs (they hold functions): survivors simply re-think after a load.
export function saveWorld(w) {
  const objects = w.objects.map((o) => {
    const c = { ...o };
    if (o.type === 'pawn') Object.assign(c, { job: null, queue: [], path: null, progress: null, asleep: false, activity: 'Idle' });
    if (o.type === 'stranger' || o.type === 'trader') Object.assign(c, { target: null, path: null });
    return c;
  });
  const data = { v: 1, ...w, rand: w.rand.state(), cells: [...w.cells], floors: [...w.floors], soil: w.soil ? [...w.soil] : [], cables: w.cables ? [...w.cables] : [], objects, notices: [], fx: undefined, alert: null, flow: MODEL.flow };
  return JSON.stringify(data);
}
export function loadWorld(json) {
  const d = typeof json === 'string' ? JSON.parse(json) : json;
  const w = shell(d.seed);
  const { v, rand, cells, floors, soil, cables, objects, flow, ...rest } = d;
  if (flow != null) MODEL.flow = flow;
  Object.assign(w, rest, { rand: rng(rand), cells: new Map(cells), floors: new Map(floors), soil: new Map(soil || []), cables: new Map(cables || []), objects });
  for (const o of w.objects) if (o.type === 'pawn' && o.name === 'Ada') o.name = 'Elias'; // saves from before the protagonist changed
  w.objects = w.objects.filter((o) => o.type !== 'thief'); // saves from before strangers had names
  w.touch();
  return w;
}
export const newSeed = (w) => Math.floor(w.rand() * 1e6);

// ---------- geometry ----------
export function sizePx(type, rot) {
  const [tw, th] = TYPES[type].size;
  return rot % 2 ? [th * TILE, tw * TILE] : [tw * TILE, th * TILE];
}
export const radOf = (o) => (TYPES[o.type].rad ? TYPES[o.type].rad(o) : o.r);
export function rectOf(o) {
  const T = TYPES[o.type];
  if (o.type === 'wheel') return { x: o.x - o.hw - 26, y: o.y - 32, w: (o.hw + 26) * 2, h: 64 };
  if (T.free) { const r = radOf(o); return { x: o.x - r, y: o.y - r, w: r * 2, h: r * 2 }; }
  const [fw, fh] = sizePx(o.type, o.rot);
  return { x: o.x - fw / 2, y: o.y - fh / 2, w: fw, h: fh };
}
export const tileOf = (px, py) => [Math.floor(px / TILE), Math.floor(py / TILE)];
export const tileCenter = (tx, ty) => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });

export function snapCenter(type, rot, px, py) {
  if (TYPES[type].free) return { x: Math.round(px / 5) * 5, y: Math.round(py / 5) * 5 };
  const [fw, fh] = sizePx(type, rot);
  return { x: Math.round((px - fw / 2) / TILE) * TILE + fw / 2, y: Math.round((py - fh / 2) / TILE) * TILE + fh / 2 };
}

// ---------- mutation ----------
export function addObject(w, type, x, y, extra = {}) {
  const T = TYPES[type];
  const o = { id: `${type}-${w.nextId++}`, type, x, y, rot: 0, seed: newSeed(w), cond: 55 + Math.floor(w.rand() * 40), ...extra };
  o.v = o.seed % 3;
  if (T.water && o.water == null) o.water = 30 + (o.seed % 50);
  if (type === 'logs' && o.logs == null) o.logs = 12;
  if (T.storage && !o.inv) o.inv = makeInv(...T.storage.grid, T.storage.accept || null);
  if (T.storage?.acceptIds && o.inv) o.inv.acceptIds = [...T.storage.acceptIds];
  if (T.backpack && !o.inv) o.inv = makeInv(...T.backpack);
  w.objects.push(o);
  w.touch();
  return o;
}
export function addAtTile(w, type, tx, ty, rot = 0, extra = {}) {
  const [fw, fh] = sizePx(type, rot);
  return addObject(w, type, tx * TILE + fw / 2, ty * TILE + fh / 2, { rot, ...extra });
}
export function removeObject(w, o) {
  w.objects = w.objects.filter((q) => q !== o);
  w.touch();
}
export function moveObject(w, o, x, y, rot) {
  o.x = x;
  o.y = y;
  if (rot != null) o.rot = rot;
  w.touch();
}
export function setCell(w, tx, ty, kind) {
  const prev = w.cells.get(key(tx, ty));
  w.cells.set(key(tx, ty), { kind, seed: prev ? prev.seed : newSeed(w), cond: prev ? prev.cond : 90 });
  w.touch();
}
export function delCell(w, tx, ty) { w.cells.delete(key(tx, ty)); w.touch(); }
export function setFloor(w, tx, ty) { w.floors.set(key(tx, ty), { seed: newSeed(w) }); w.touch(); }
export function delFloor(w, tx, ty) { w.floors.delete(key(tx, ty)); w.touch(); }

export function fell(w, o, bonus = 0) {
  const T = TYPES[o.type];
  const n = (T.yieldWood ? T.yieldWood(o) : 0) + bonus;
  removeObject(w, o);
  if (o.type === 'tree') addObject(w, 'stump', o.x, o.y, { r: Math.max(7, Math.round(o.r * 0.2)) });
  if (n) dropItems(w, 'wood', n, o.x, o.y + o.r * 0.4);
  return n;
}

// Taking a container apart drops what it held as a loose pile on the same spot.
export function dismantle(w, o) {
  refund(w, TYPES[o.type].cost, o);
  removeObject(w, o);
  if (!isEmpty(o.inv)) {
    let pile = null;
    for (const s of o.inv.items) pile = dropItems(w, s.id, s.qty, o.x, o.y, s.cond != null ? { cond: s.cond } : {});
    return pile;
  }
  return null;
}

// Items on the ground: added to a loose pile at that tile (one is made if needed).
export function dropItems(w, id, qty, x, y, meta = {}) {
  const [tx, ty] = tileOf(x, y);
  let pile = w.objects.find((o) => o.type === 'pile' && tileOf(o.x, o.y)[0] === tx && tileOf(o.x, o.y)[1] === ty);
  if (!pile) pile = addAtTile(w, 'pile', tx, ty);
  const left = invAdd(pile.inv, id, qty, meta);
  if (left > 0) return dropItems(w, id, left, x + TILE, y, meta);
  w.touch();
  return pile;
}

// Presentation events for the screen (ui/fx.js): a chalk ring, a bark, a gain rising. Never saved; headless
// runs have no queue (w.fx is set by the screen), so the sim pushes and forgets.
export const fx = (w, e) => { if (w.fx) w.fx.push(e); };

export function logEvent(w, text, kind = 'info') {
  w.log.push({ min: w.clock.min, text, kind });
  if (w.log.length > 400) w.log.shift();
}

// ---------- costs ----------
// Materials live in inventories: containers, loose piles and what survivors carry.
// What counts as stock: containers, piles and packs (not a stranger's bag, not wood stacked by a fire)
export const holders = (w) => w.objects.filter((o) => o.inv && !o.bp && o.type !== 'stranger' && !TYPES[o.type].storage?.fuel);
export const stored = (w, id) => holders(w).reduce((a, o) => a + invCount(o.inv, id), 0);
export const canAfford = (w, cost = {}) => Object.entries(cost).every(([k, v]) => stored(w, k) >= v);
// Take from wherever it is (instant build, dev tools). Survivors' packs first, then piles, then containers.
export function spend(w, cost = {}) {
  const order = holders(w).sort((a, b) => (a.type === 'pawn' ? -2 : a.type === 'pile' ? -1 : 0) - (b.type === 'pawn' ? -2 : b.type === 'pile' ? -1 : 0));
  for (const [k, v] of Object.entries(cost)) {
    let left = v;
    for (const o of order) { if (left <= 0) break; left -= invRemove(o.inv, k, left); }
  }
}
// Put items into the nearest storage that takes them; whatever does not fit lands on the ground.
export function storeItems(w, id, qty, at) {
  const boxes = w.objects.filter((o) => o.inv && !o.bp && TYPES[o.type].storage && !TYPES[o.type].storage.loose && !TYPES[o.type].storage.fuel)
    .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
  let left = qty;
  for (const o of boxes) { if (left <= 0) break; left = invAdd(o.inv, id, left); }
  if (left > 0) dropItems(w, id, left, at.x, at.y);
}
export function refund(w, cost = {}, at) {
  const p = at || { x: OX + 960, y: OY + 650 };
  for (const [k, v] of Object.entries(cost)) if (Math.floor(v / 2) > 0) dropItems(w, k, Math.floor(v / 2), p.x, p.y);
}
export const costOf = (tool) => (CELL_COST[tool] ? CELL_COST[tool] : TYPES[tool]?.cost || {});
export const costText = (cost) => Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${k}`).join(', ') || 'free';

// ---------- placement rules ----------
const rectHitsRect = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function rectHitsCircle(r, cx, cy, rad) {
  const nx = Math.max(r.x, Math.min(cx, r.x + r.w)), ny = Math.max(r.y, Math.min(cy, r.y + r.h));
  return Math.hypot(cx - nx, cy - ny) < rad;
}
const isSolid = (o) => TYPES[o.type].solid !== false;
const isPlant = (o) => !!TYPES[o.type].solidR;

// What in the world blocks rectangle R? Returns a reason or null.
function blockedBy(w, R, { ignoreId, replaceId, plantsOnly = false } = {}) {
  for (const q of w.objects) {
    if (q.id === ignoreId || q.id === replaceId || !isSolid(q) || TYPES[q.type].dynamic) continue;
    const QT = TYPES[q.type];
    if (isPlant(q)) { if (rectHitsCircle(R, q.x, q.y, q.r * QT.solidR)) return 'A plant is in the way'; continue; }
    if (plantsOnly) continue;
    if (QT.free ? rectHitsCircle(R, q.x, q.y, radOf(q)) : rectHitsRect(R, rectOf(q))) return 'Something is in the way';
  }
  if (plantsOnly) return null;
  const wheel = w.objects.find((q) => q.type === 'wheel');
  if (wheel && Math.abs(R.x + R.w / 2 - wheel.x) < wheel.hw + 70 && Math.abs(R.y + R.h / 2 - wheel.y) < 50) return 'Too close to the wheel';
  return null;
}

// Gate tools snap to the fence under the pointer, including its axis.
export function objectPlacement(w,type,px,py,rot,ignoreId) {
  const fence = !ignoreId && TYPES[type].gate && w.objects.find(o=>{
    if(o.type!=='fence'||o.bp)return false;
    const r=rectOf(o);return px>=r.x && px<r.x+r.w && py>=r.y && py<r.y+r.h;
  });
  const c=fence ? fence : snapCenter(type,rot,px,py);
  const direction=fence && rot%2!==fence.rot%2 ? fence.rot : rot;
  return {x:c.x,y:c.y,...canPlace(w,type,c.x,c.y,direction,ignoreId)};
}
function replacementFence(w,type,cx,cy,rot) {
  return TYPES[type].gate && w.objects.find(o=>o.type==='fence' && !o.bp &&
    o.x===cx && o.y===cy && o.rot%2===rot%2);
}
export function finishObjectBuild(w,o) {
  const fence=w.objects.find(q=>q.id===o.replaces);
  if(fence && replacementFence(w,o.type,o.x,o.y,o.rot)===fence) removeObject(w,fence);
  delete o.replaces;delete o.bp;w.touch();
}
export function placeObject(w,type,cx,cy,rot) {
  const chk=canPlace(w,type,cx,cy,rot);
  if(!chk.ok)return chk;
  const cost=TYPES[type].cost || {};
  if(w.settings.instantBuild && !canAfford(w,cost))return {ok:false,reason:`Need ${costText(cost)}`};
  const o=addObject(w,type,cx,cy,{rot:chk.rot,bp:true,...(chk.replaces?{replaces:chk.replaces}:{})});
  if(w.settings.instantBuild){spend(w,cost);finishObjectBuild(w,o);}
  return {ok:true,object:o};
}

export function canPlace(w, type, cx, cy, rot, ignoreId) {
  const T = TYPES[type];
  const replacement = !ignoreId && replacementFence(w,type,cx,cy,rot);
  const R = rectOf({ type, x: cx, y: cy, rot, r: 12 });
  if (R.x < 0 || R.y < 0 || R.x + R.w > WORLD.w || R.y + R.h > WORLD.h) return { ok: false, reason: 'Out of bounds' };
  const t0 = tileOf(R.x + 1, R.y + 1), t1 = tileOf(R.x + R.w - 1, R.y + R.h - 1);
  for (let ty = t0[1]; ty <= t1[1]; ty++) {
    for (let tx = t0[0]; tx <= t1[0]; tx++) {
      if (w.cells.has(key(tx, ty))) return { ok: false, reason: 'A wall is in the way' };
      const c = tileCenter(tx, ty);
      if (T.inWater) { if (!inWater(c.x, c.y, -4)) return { ok: false, reason: 'Must go in the stream' }; } else if (inWater(c.x, c.y, 8)) return { ok: false, reason: 'In the water' };
    }
  }
  if (T.solid !== false) { const why = blockedBy(w, R, { ignoreId, replaceId:replacement?.id }); if (why) return { ok: false, reason: why }; }
  let outRot = rot;
  if (T.needsWall) {
    const [tx, ty] = tileOf(cx, cy);
    outRot = [rot, 0, 1, 2, 3].find((r) => { const d = DIRS[r]; const c = w.cells.get(key(tx + d[0], ty + d[1])); return built(c) && c.kind === 'wall'; });
    if (outRot == null) return { ok: false, reason: 'Needs a wall to mount on' };
  }
  if (T.needsRoof && !w.derived.roofTiles.has(key(...tileOf(cx, cy)))) return { ok: false, reason: 'Needs a roof overhead' };
  return { ok: true, rot: outRot, ...(replacement?{replaces:replacement.id}:{}) };
}

export function objectAtTile(w, tx, ty) {
  const { x: px, y: py } = tileCenter(tx, ty);
  let best = null;
  for (const o of w.objects) {
    if (TYPES[o.type].free) { if (Math.hypot(px - o.x, py - o.y) < radOf(o)) best = o; continue; }
    const R = rectOf(o);
    if (px >= R.x && px <= R.x + R.w && py >= R.y && py <= R.y + R.h) best = o;
  }
  return best;
}

export function canPlaceCell(w, tool, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) return { ok: false, reason: 'Out of bounds' };
  const k = key(tx, ty);
  const cell = w.cells.get(k);
  if (tool === 'erase') {
    const hit = objectAtTile(w, tx, ty);
    if (cell || w.floors.has(k) || (w.soil && w.soil.has(k)) || (w.cables && w.cables.has(k)) || (hit && TYPES[hit.type].removable)) return { ok: true };
    return { ok: false, reason: 'Nothing to remove' };
  }
  const c = tileCenter(tx, ty);
  if (inWater(c.x, c.y, 8)) return { ok: false, reason: 'In the water' };
  if (tool === 'cable') return w.cables && w.cables.has(k) ? { ok: false, reason: 'Already cabled' } : { ok: true }; // through walls, under floors, anywhere dry
  const R = { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE };
  // floors go under furniture but not under plants; walls need the tile clear
  const why = blockedBy(w, R, { plantsOnly: tool === 'floor' });
  if (why) return { ok: false, reason: why };
  if (tool === 'floor') {
    if (cell) return { ok: false, reason: 'A wall is here' };
    if (w.floors.has(k)) return { ok: false, reason: 'Already floored' };
    return { ok: true };
  }
  if (cell && (cell.kind === tool || cell.pending === tool)) return { ok: false, reason: `Already a ${tool}` };
  if (cell && cell.bp) return { ok: false, reason: 'A blueprint is already here' };
  return { ok: true };
}

export function applyCellTool(w, tool, tx, ty) {
  const chk = canPlaceCell(w, tool, tx, ty);
  if (!chk.ok) return chk;
  const k = key(tx, ty);
  if (tool === 'erase') {
    const hit = objectAtTile(w, tx, ty);
    if (hit && hit.bp && !w.cells.has(k)) { removeObject(w, hit); return { ok: true }; }
    if (hit && TYPES[hit.type].removable && !w.cells.has(k)) { dismantle(w, hit); return { ok: true }; }
    if (w.cables && w.cables.has(k) && !(hit && TYPES[hit.type].removable)) { const cb = w.cables.get(k); if (!cb.bp) refund(w, CELL_COST.cable, tileCenter(tx, ty)); w.cables.delete(k); w.touch(); return { ok: true }; }
    const c = w.cells.get(k);
    if (c && c.pending) { delete c.pending; w.touch(); return { ok: true }; }
    if (c) { if (!c.bp) refund(w, CELL_COST[c.kind], tileCenter(tx, ty)); delCell(w, tx, ty); return { ok: true }; }
    if (w.soil && w.soil.has(k)) { w.soil.delete(k); w.touch(); return { ok: true }; }
    if (w.floors.has(k)) { if (!w.floors.get(k).bp) refund(w, CELL_COST.floor, tileCenter(tx, ty)); delFloor(w, tx, ty); return { ok: true }; }
    return { ok: false, reason: 'Nothing to remove' };
  }
  const cost = CELL_COST[tool];
  if (w.settings.instantBuild) {
    if (!canAfford(w, cost)) return { ok: false, reason: `Need ${costText(cost)}` };
    spend(w, cost);
    if (tool === 'floor') setFloor(w, tx, ty);
    else if (tool === 'cable') { (w.cables ||= new Map()).set(k, {}); w.touch(); } else setCell(w, tx, ty, tool);
    return { ok: true };
  }
  // a blueprint: someone has to fetch the materials and build it
  const cell = w.cells.get(k);
  if (tool === 'floor') { w.floors.set(k, { seed: newSeed(w), bp: true }); w.touch(); return { ok: true }; }
  if (tool === 'cable') { (w.cables ||= new Map()).set(k, { bp: true }); w.touch(); return { ok: true }; }
  if (built(cell)) { cell.pending = tool; w.touch(); return { ok: true }; } // convert wall → door/window
  w.cells.set(k, { kind: tool, seed: newSeed(w), cond: 100, bp: true });
  w.touch();
  return { ok: true };
}

// ---------- derived data ----------
function derive(w) {
  const outside = new Uint8Array(GW * GH);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= GW || y >= GH || outside[y * GW + x] || built(w.cells.get(key(x, y)))) return;
    outside[y * GW + x] = 1;
    stack.push([x, y]);
  };
  for (let x = 0; x < GW; x++) { push(x, 0); push(x, GH - 1); }
  for (let y = 0; y < GH; y++) { push(0, y); push(GW - 1, y); }
  while (stack.length) { const [x, y] = stack.pop(); push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  const enclosed = new Set();
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (!outside[y * GW + x] && !built(w.cells.get(key(x, y)))) enclosed.add(key(x, y));

  const roofTiles = new Set(enclosed);
  for (const [k, c] of w.cells) {
    if (!built(c)) continue;
    const [x, y] = unkey(k);
    outer: for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (enclosed.has(key(x + dx, y + dy))) { roofTiles.add(k); break outer; }
  }
  const regions = components(roofTiles, true);
  const regionOf = new Map();
  regions.forEach((r, i) => r.forEach((k) => regionOf.set(k, i)));
  const rooms = components(enclosed, false).map((tiles) => ({ id: `room:${tiles[0]}`, tiles: new Set(tiles) }));

  const windows = [];
  for (const [k, c] of w.cells) {
    if (c.kind !== 'window' || !built(c)) continue;
    const [x, y] = unkey(k);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && outside[ny * GW + nx] && !built(w.cells.get(key(nx, ny)))) {
        windows.push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2, dx, dy });
        break;
      }
    }
  }
  const d = { outside, enclosed, roofTiles, regions, regionOf, rooms, windows };
  for (const r of rooms) r.name = roomName(w, r);
  d.indoorPlants = w.objects.filter((o) => isPlant(o) && enclosed.has(key(...tileOf(o.x, o.y))));
  d.wire = deriveWire(w, d);
  return d;
}

function components(set, diag) {
  const seen = new Set(), out = [];
  const nb = diag ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const k of [...set].sort()) {
    if (seen.has(k)) continue;
    const comp = [], st = [k];
    seen.add(k);
    while (st.length) {
      const c = st.pop();
      comp.push(c);
      const [x, y] = unkey(c);
      for (const [dx, dy] of nb) { const n = key(x + dx, y + dy); if (set.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } }
    }
    out.push(comp);
  }
  return out;
}

function roomName(w, room) {
  let beds = 0, store = 0;
  for (const o of w.objects) {
    if (o.bp || !room.tiles.has(key(...tileOf(o.x, o.y)))) continue;
    if (o.type === 'bed') beds++;
    if (['crate', 'barrel', 'shelf', 'sacks', 'box', 'keg'].includes(o.type)) store++;
  }
  return beds ? 'Bedroom' : store >= 2 ? 'Storage room' : 'Room';
}

export const roomAt = (w, tx, ty) => w.derived.rooms.find((r) => r.tiles.has(key(tx, ty)));
export const roofRegionAt = (w, tx, ty) => { const i = w.derived.regionOf.get(key(tx, ty)); return i == null ? null : w.derived.regions[i]; };

// ---------- wire ----------
// Generator → poles (nearest-neighbour chain) → the fuse box nearest the last pole → lamps under the same roof.
function deriveWire(w, d) {
  const gen = w.objects.find((o) => o.type === 'generator' && !o.bp);
  if (!gen) return null;
  const gr = rectOf(gen);
  const T = { x: gr.x + gr.w + 3, y: gen.y + 6 };
  // the line hops from pole to pole, a span at a time: a pole too far from the last one is not on the line
  const pool = w.objects.filter((o) => o.type === 'pole' && !o.bp);
  const poles = [];
  let cur = T;
  while (pool.length) {
    let bi = 0;
    pool.forEach((p, i) => { if (Math.hypot(p.x - cur.x, p.y - cur.y) < Math.hypot(pool[bi].x - cur.x, pool[bi].y - cur.y)) bi = i; });
    if (Math.hypot(pool[bi].x - cur.x, pool[bi].y - cur.y) > SPAN * TILE) break;
    cur = pool.splice(bi, 1)[0];
    poles.push(cur);
  }
  const boxes = w.objects.filter((o) => o.type === 'fusebox' && !o.bp);
  const nearFb = boxes.length ? boxes.reduce((a, b) => (Math.hypot(b.x - cur.x, b.y - cur.y) < Math.hypot(a.x - cur.x, a.y - cur.y) ? b : a)) : null;
  const fb = nearFb && Math.hypot(nearFb.x - cur.x, nearFb.y - cur.y) <= (SPAN + 1) * TILE ? nearFb : null;

  const nodes = [[T.x, T.y]];
  const via = (x, y, sag) => { const p = nodes[nodes.length - 1]; nodes.push([(p[0] + x) / 2, (p[1] + y) / 2 + sag], [x, y]); };
  for (const p of poles) via(p.x, p.y - 2, 5);
  let entry = null;
  if (fb) { const dd = DIRS[fb.rot]; entry = { x: fb.x + dd[0] * TILE, y: fb.y + dd[1] * TILE }; via(entry.x, entry.y, 4); }
  const pts = catmullPts(nodes, 10).map((p) => ({ ...p, inside: false }));

  // Inside: laid cable carries power from the fuse box to junction boxes; a ceiling lamp hooks up to the
  // fuse box or a live junction box within reach, under the same roof.
  let lamps = [], radios = [], batteries = [], net = new Set(), sources = [], links = [];
  if (fb) {
    const region = d.regionOf.get(key(...tileOf(fb.x, fb.y)));
    const sameRoof = (o) => region != null && d.regionOf.get(key(...tileOf(o.x, o.y))) === region;
    const cable = (k) => w.cables && w.cables.has(k) && !w.cables.get(k).bp;
    const around = (o) => { const [tx, ty] = tileOf(o.x, o.y); return [[tx, ty], [tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]].map(([x, y]) => key(x, y)); };
    const stack = around(fb).filter(cable);
    for (const k of stack) net.add(k);
    while (stack.length) {
      const [x, y] = unkey(stack.pop());
      for (const n of [key(x + 1, y), key(x - 1, y), key(x, y + 1), key(x, y - 1)]) if (!net.has(n) && cable(n)) { net.add(n); stack.push(n); }
    }
    sources = [fb, ...w.objects.filter((o) => o.type === 'junction' && !o.bp && around(o).some((k) => net.has(k)))];
    // lamps and the radio hook up the same way
    for (const l of w.objects.filter((o) => (o.type === 'lamp' || o.type === 'radio') && !o.bp && sameRoof(o))) {
      const src = sources.filter((s) => Math.hypot(s.x - l.x, s.y - l.y) <= LAMP_REACH * TILE).sort((a, b) => Math.hypot(a.x - l.x, a.y - l.y) - Math.hypot(b.x - l.x, b.y - l.y))[0];
      if (src) { (l.type === 'lamp' ? lamps : radios).push(l.id); links.push([src.id, l.id]); }
    }
    // batteries in the same building charge through the fuse box
    batteries = w.objects.filter((o) => o.type === 'battery' && !o.bp && sameRoof(o)).map((o) => o.id);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const firstIn = pts.findIndex((p) => p.inside);
  const outerEnd = firstIn < 0 ? pts.length - 1 : firstIn;
  let cutI = Math.floor(outerEnd / 2);
  if (poles.length > 1) {
    const mid = poles[1];
    cutI = 0;
    pts.forEach((p, i) => { if (!p.inside && Math.hypot(p.x - mid.x, p.y - mid.y) < Math.hypot(pts[cutI].x - mid.x, pts[cutI].y - mid.y)) cutI = i; });
  }
  return { pts, cum, total: cum[cum.length - 1], cutI, outerEnd, lamps, radios, batteries, net: [...net], sources: sources.map((s) => s.id), links, fuseId: fb ? fb.id : null, hasFuse: !!fb, terminal: T, poles: poles.map((p) => p.id) };
}

function catmullPts(nodes, per) {
  const out = [], n = nodes.length;
  if (n < 2) return n ? [{ x: nodes[0][0], y: nodes[0][1] }] : [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = nodes[Math.max(0, i - 1)], p1 = nodes[i], p2 = nodes[i + 1], p3 = nodes[Math.min(n - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  out.push({ x: nodes[n - 1][0], y: nodes[n - 1][1] });
  return out;
}

// ---------- inventory ----------
// Food is whatever is stored in containers in the world (and loose piles). Move or take apart
// a container and the totals follow it.
export function inventory(w) {
  const sources = [];
  const totals = Object.fromEntries(Object.keys(FOOD).map((k) => [k, 0]));
  for (const o of holders(w)) {
    const days = foodDays(o.inv);
    for (const k of Object.keys(totals)) totals[k] += invCount(o.inv, k);
    if (days <= 0) continue;
    const room = roomAt(w, ...tileOf(o.x, o.y));
    const where = o.type === 'pawn' ? 'carried' : room ? room.name : 'Outdoors';
    sources.push({ id: o.id, name: o.type === 'pawn' ? o.name : TYPES[o.type].name, where, days, loose: !!TYPES[o.type].storage?.loose });
  }
  const items = Object.entries(FOOD).map(([id, f]) => ({ id, name: f.name, qty: Math.round(totals[id] * 10) / 10, unit: f.unit, days: totals[id] * f.day }));
  const barrels = w.objects.filter((o) => TYPES[o.type].water && !o.bp);
  const logs = w.objects.filter((o) => o.type === 'logs');
  return {
    materials: MATERIALS.map((id) => ({ id, name: ITEMS[id].name.split(' ')[0], qty: stored(w, id) })),
    food: { days: items.reduce((a, i) => a + i.days, 0), items, sources },
    other: [
      { name: 'Water', qty: Math.round(barrels.reduce((a, o) => a + (o.water || 0), 0)), unit: `L of ${barrels.length * 100}` },
      { name: 'Firewood', qty: logs.reduce((a, o) => a + (o.logs || 0), 0), unit: 'logs' },
    ],
  };
}

// ---------- power ----------
export const MODEL = { flow: 1.2 };
export const LAMP_REACH = 4.5; // tiles from a fuse box or junction box
export const SPAN = 8; // tiles an overhead line can reach between poles
const condK = (o) => (o ? 0.5 + (0.5 * (o.cond ?? 100)) / 100 : 0);
export function power(w, cut) {
  const wheel = w.objects.find((o) => o.type === 'wheel'), gen = w.objects.find((o) => o.type === 'generator' && !o.bp);
  // a broken wheel or a turbine without its alternator makes nothing until it is fixed
  const wheelW = wheel && !wheel.fix ? Math.round(MODEL.flow * 300 * condK(wheel)) : 0;
  const genW = gen && !gen.fix ? Math.round(wheelW * 0.85 * condK(gen)) : 0;
  const d = w.derived.wire;
  const lamps = d && d.hasFuse && !cut ? d.lamps.length : 0;
  const radios = d && d.hasFuse && !cut ? d.radios.length : 0;
  const loadW = lamps * TYPES.lamp.power + radios * TYPES.radio.power;
  return { wheelW, genW, lamps, radios, loadW, surplus: cut ? 0 : genW - loadW, connected: !!(d && d.hasFuse) };
}

// ---------- the forest ----------
// Trees thicken away from the clearing and close in at the borders; bushes gather at the edges.
export function plantForest(w) {
  const house = { x: (OT.x + 36) * TILE, y: (OT.y + 15) * TILE, w: 26 * TILE, h: 17 * TILE };
  const built = w.objects.map(rectOf);
  const clear = (x, y, rad) => {
    if (x > house.x - rad && x < house.x + house.w + rad && y > house.y - rad && y < house.y + house.h + rad) return false;
    return !built.some((b) => x > b.x - rad && x < b.x + b.w + rad && y > b.y - rad && y < b.y + b.h + rad);
  };
  const STEP = 54;
  for (let y = 0; y < WORLD.h; y += STEP) {
    for (let x = 0; x < WORLD.w; x += STEP) {
      const cx = x + w.rand() * STEP, cy = y + w.rand() * STEP, roll = w.rand();
      const d = forestDensity(cx, cy);
      if (roll < d) {
        const r = Math.round(40 + w.rand() * 26 + d * 26);
        if (clear(cx, cy, r * 0.6)) addObject(w, 'tree', cx, cy, { r });
      } else if (roll < d + 1.1 * d * (1 - d) && d > 0.05) {
        const r = Math.round(17 + w.rand() * 13);
        if (clear(cx, cy, r)) addObject(w, 'bush', cx, cy, { r, berries: w.rand() < 0.25 });
      }
    }
  }
  // a few bushes inside the clearing so it is not a lawn
  for (let i = 0; i < 14; i++) {
    const a = w.rand() * Math.PI * 2, k = 0.55 + w.rand() * 0.4;
    const x = CLEARING.x + Math.cos(a) * CLEARING.rx * k, y = CLEARING.y + Math.sin(a) * CLEARING.ry * k;
    const r = Math.round(18 + w.rand() * 12);
    if (!inWater(x, y, 30) && pathDist(x, y) > 40 && clear(x, y, r + 10)) addObject(w, 'bush', x, y, { r, berries: w.rand() < 0.3 });
  }
}
