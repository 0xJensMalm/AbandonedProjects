// Draws the world. Static-ish things are cached and rebuilt only when world.rev changes:
//   structure (floors, walls, doors, windows), roof, and one sprite per object type+variant.
import { INK, rng, makeLayer, grainCtx, shape, ellipsePts, rectPts, line } from './ink.js';
import { K, OUT, cs, planks, nail, speckle, tint, grain } from './craft.js';
import { TILE, WORLD, OX, OY } from './terrain.js';
import { buildGroundItems, drawGroundChunk, groundColor } from './ground.js';
import { TYPES } from './types.js';
import { ART } from './recipes.js';
import { itemCanvas, objectPicture } from './itemart.js';
import { ITEMS } from './items.js';
import { key, unkey, sizePx, rectOf, radOf, built } from './world.js';

export const S = 2; // cache resolution multiplier
const STAND_WALLS = true; // walls, doors and windows are 3D models (stand.js); the structure layer keeps the floors
const hash = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0);

// ---------- sprites ----------
const sprites = new Map();

// Trees and bushes share a handful of canonical sprites (variant × size bucket), drawn scaled,
// so a forest of a thousand trees costs ~60 sprites.
const PLANT_BUCKETS = { tree: [50, 66, 86], bush: [20, 28] };
function canonical(o) {
  const buckets = PLANT_BUCKETS[o.type];
  if (!buckets) return o;
  const r = buckets.reduce((a, b) => (Math.abs(b - o.r) < Math.abs(a - o.r) ? b : a));
  return { ...o, r, seed: (o.seed % 24) + 1 };
}
export function spriteFor(o) {
  const T = TYPES[o.type];
  const c = canonical(o);
  const k = T.free ? `${c.type}|${c.seed}|${c.r}|${c.berries ? 1 : 0}` : `${o.type}|${o.rot}|${o.v}|${T.look ? T.look(o) : ''}`;
  let sp = sprites.get(k);
  if (!sp) { sp = buildSprite(c); sp.r = c.r; sprites.set(k, sp); }
  return sp;
}

function buildSprite(o) {
  const T = TYPES[o.type], A = ART[o.type];
  let fw, fh, bw, bh;
  if (T.free) { fw = fh = bw = bh = radOf(o) * 2; } else {
    [fw, fh] = sizePx(o.type, o.rot);
    [bw, bh] = sizePx(o.type, 0);
  }
  const pad = typeof A.pad === 'function' ? A.pad(o) : A.pad ?? 6;
  const cw = fw + pad * 2, ch = fh + pad * 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(cw * S);
  c.height = Math.ceil(ch * S);
  const ctx = c.getContext('2d');
  ctx.scale(S, S);
  ctx.translate(cw / 2, ch / 2);
  if (o.rot) ctx.rotate((o.rot * Math.PI) / 2);
  A.draw(ctx, bw, bh, rng(o.seed * 131 + 7), o);
  ctx.setTransform(S, 0, 0, S, 0, 0);
  grainCtx(ctx, cw, ch, o.seed + 5, A.grain ?? 0.0028);
  return { c, cw, ch };
}

// a blueprint's place on the ground (its model stands above it, pale)
export function drawFootprint(ctx, o) {
  const R = rectOf(o);
  ctx.save();
  ctx.fillStyle = BP.fill; ctx.strokeStyle = BP.line; ctx.lineWidth = 1.4;
  ctx.fillRect(R.x, R.y, R.w, R.h); ctx.strokeRect(R.x + 0.5, R.y + 0.5, R.w - 1, R.h - 1);
  ctx.restore();
}
export function drawBlueprint(ctx, o) {
  drawObject(ctx, o, 0.35);
  const R = rectOf(o);
  ctx.save();
  ctx.fillStyle = BP.fill;
  ctx.strokeStyle = BP.line;
  ctx.lineWidth = 1.4;
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.strokeRect(R.x + 0.5, R.y + 0.5, R.w - 1, R.h - 1);
  ctx.restore();
}

export function drawObject(ctx, o, alpha = 1) {
  const sp = spriteFor(o);
  const k = PLANT_BUCKETS[o.type] ? o.r / sp.r : 1;
  if (alpha !== 1) { ctx.save(); ctx.globalAlpha = alpha; }
  ctx.drawImage(sp.c, o.x - (sp.cw * k) / 2, o.y - (sp.ch * k) / 2, sp.cw * k, sp.ch * k);
  if (alpha !== 1) ctx.restore();
}

// ---------- structure layer ----------
const WALLT = ['#8d6b45', '#7f6040', '#98754c', '#86653f'];
const withOrient = (ctx, tx, ty, vertical, fn) => {
  ctx.save();
  ctx.translate(tx * TILE + TILE / 2, ty * TILE + TILE / 2);
  if (vertical) ctx.rotate(Math.PI / 2);
  fn();
  ctx.restore();
};

function floorTile(ctx, tx, ty) {
  for (let j = 0; j < 2; j++) {
    const ry = ty * 2 + j, y = ty * TILE + j * 10, jo = (ry * 13) % 40;
    let x = tx * TILE;
    const xe = x + TILE;
    while (x < xe) {
      const idx = Math.floor((x - jo) / 40);
      const nx = Math.min(jo + (idx + 1) * 40, xe);
      ctx.fillStyle = K.floor[hash(ry, idx) % 4];
      ctx.fillRect(x, y, nx - x, 10);
      ctx.fillStyle = 'rgba(48,30,14,0.45)';
      ctx.fillRect(x, y, nx - x, 0.9);
      ctx.fillStyle = 'rgba(70,44,22,0.14)';
      ctx.fillRect(x, y + 3 + (hash(ry, idx) % 4), nx - x, 0.8);
      if ((x - jo) % 40 === 0) {
        ctx.fillStyle = 'rgba(48,30,14,0.55)';
        ctx.fillRect(x, y, 0.9, 10);
        nail(ctx, x + 2.5, y + 3);
        nail(ctx, x + 2.5, y + 7);
      }
      x = nx;
    }
  }
}

// A layer covering just the built area (cells + floors), so the big world stays cheap.
function builtLayer(world) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const k of [...world.cells.keys(), ...world.floors.keys()]) {
    const [x, y] = unkey(k);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  if (x0 > x1) { x0 = y0 = 0; x1 = y1 = 0; }
  const bx = (x0 - 2) * TILE, by = (y0 - 2) * TILE, bw = (x1 - x0 + 5) * TILE, bh = (y1 - y0 + 5) * TILE;
  const L = makeLayer(bw, bh, S);
  L.ctx.translate(-bx, -by);
  return Object.assign(L, { bx, by, bw, bh });
}

function drawStructure(world) {
  const L = builtLayer(world);
  const { ctx } = L;
  for (const [k, f] of world.floors) { if (f.bp) continue; const [x, y] = unkey(k); floorTile(ctx, x, y); }
  const has = (x, y) => built(world.cells.get(key(x, y)));
  const hasFloor = (k) => world.floors.has(k) && !world.floors.get(k).bp;
  // soft dark edge where walls meet the floor
  for (const [k, c0] of world.cells) {
    if (!built(c0)) continue;
    const [tx, ty] = unkey(k);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (has(nx, ny) || !hasFloor(key(nx, ny))) continue;
      const x = nx * TILE, y = ny * TILE;
      const g = dx
        ? ctx.createLinearGradient(dx > 0 ? x : x + TILE, 0, dx > 0 ? x + 8 : x + TILE - 8, 0)
        : ctx.createLinearGradient(0, dy > 0 ? y : y + TILE, 0, dy > 0 ? y + 8 : y + TILE - 8);
      g.addColorStop(0, 'rgba(28,14,4,0.4)');
      g.addColorStop(1, 'rgba(28,14,4,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, TILE, TILE);
    }
  }
  for (const [k, c] of world.cells) {
    const [tx, ty] = unkey(k);
    if (c.bp) continue;
    if (STAND_WALLS) { // floor runs under the wall, but only the quarters of the tile that face a floored room (never out past the logs)
      const quarters = [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([sx, sy]) => hasFloor(key(tx + sx, ty)) || hasFloor(key(tx, ty + sy)) || hasFloor(key(tx + sx, ty + sy)));
      if (!world.floors.has(k) && quarters.length) {
        ctx.save(); ctx.beginPath();
        for (const [sx, sy] of quarters) ctx.rect(tx * TILE + (sx < 0 ? 0 : TILE / 2), ty * TILE + (sy < 0 ? 0 : TILE / 2), TILE / 2, TILE / 2);
        ctx.clip(); floorTile(ctx, tx, ty); ctx.restore();
      }
      continue;
    } // walls stand up in stand.js
    const N = has(tx, ty - 1), Sd = has(tx, ty + 1), E = has(tx + 1, ty), W = has(tx - 1, ty);
    const horiz = (E || W) && !(N || Sd), vert = (N || Sd) && !(E || W);
    const post = !horiz && !vert;
    const r = rng(c.seed);
    const x = tx * TILE, y = ty * TILE;
    if (c.kind === 'door') {
      if (!world.floors.has(k)) floorTile(ctx, tx, ty);
      withOrient(ctx, tx, ty, vert, () => {
        ctx.fillStyle = '#6a4c2f';
        ctx.fillRect(-10, -9, 4, 18);
        ctx.fillRect(6, -9, 4, 18);
        planks(ctx, -6, -6, 12, 12, { n: 3, dir: 'v', tones: ['#a97f52', '#9b7348', '#b08655'], nails: false }, r);
        ctx.strokeStyle = 'rgba(25,14,6,0.8)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-6, -6, 12, 12);
        ctx.fillStyle = K.ironL;
        ctx.beginPath(); ctx.arc(3.5, 1, 1.5, 0, Math.PI * 2); ctx.fill();
        if(c.locked) { ctx.fillStyle='#c6a35d';ctx.fillRect(1,-3,5,6);ctx.fillStyle='#29251e';ctx.fillRect(3,-1,1,3); }
        ctx.strokeStyle = OUT; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.strokeStyle = 'rgba(25,14,6,0.8)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-10, -9, 20, 18);
      });
    } else if (post) {
      ctx.fillStyle = '#6c4e31';
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#7b5a3a';
      ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(30,18,8,0.55)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
      ctx.strokeRect(x + 6.5, y + 6.5, TILE - 13, TILE - 13);
      nail(ctx, x + TILE / 2, y + TILE / 2);
    } else {
      withOrient(ctx, tx, ty, vert, () => {
        planks(ctx, -10, -10, 20, 20, { n: 4, dir: 'h', tones: WALLT, nails: false, off: c.seed % 3 }, r);
        // wear: rust-brown streaks and a few dark nails
        speckle(ctx, -10, -10, 20, 20, 'rgba(50,30,14,0.7)', 5, r, 1);
        if (c.kind === 'window') {
          ctx.fillStyle = '#4a3622';
          ctx.fillRect(-9, -7, 18, 14);
          ctx.fillStyle = K.glass;
          ctx.fillRect(-7.5, -5.5, 15, 11);
          ctx.strokeStyle = 'rgba(245,250,245,0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(-5, 4); ctx.lineTo(0, -4.5); ctx.moveTo(-1, 4.5); ctx.lineTo(2.5, -1); ctx.stroke();
          ctx.strokeStyle = 'rgba(30,18,8,0.85)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-7.5, -5.5, 15, 11);
          ctx.beginPath(); ctx.moveTo(0, -5.5); ctx.lineTo(0, 5.5); ctx.stroke();
        }
      });
    }
    // crisp outline on exposed sides, light on the north/west, shade on the south/east
    const edge = (x0, y0, x1, y1, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    if (!N) { edge(x, y + 0.9, x + TILE, y + 0.9, OUT, 1.8); edge(x, y + 2.4, x + TILE, y + 2.4, 'rgba(255,236,190,0.3)', 1); }
    if (!Sd) { edge(x, y + TILE - 0.9, x + TILE, y + TILE - 0.9, OUT, 1.8); edge(x, y + TILE - 2.4, x + TILE, y + TILE - 2.4, 'rgba(20,10,4,0.3)', 1); }
    if (!W) { edge(x + 0.9, y, x + 0.9, y + TILE, OUT, 1.8); edge(x + 2.4, y, x + 2.4, y + TILE, 'rgba(255,236,190,0.3)', 1); }
    if (!E) { edge(x + TILE - 0.9, y, x + TILE - 0.9, y + TILE, OUT, 1.8); edge(x + TILE - 2.4, y, x + TILE - 2.4, y + TILE, 'rgba(20,10,4,0.3)', 1); }
    // joint between neighbouring sections: the modular seam
    if (W) edge(x, y + 1, x, y + TILE - 1, 'rgba(25,14,6,0.45)', 0.9);
    if (N) edge(x + 1, y, x + TILE - 1, y, 'rgba(25,14,6,0.45)', 0.9);
  }
  ctx.save();
  ctx.translate(L.bx, L.by);
  grainCtx(ctx, L.bw, L.bh, 21, 0.0016);
  ctx.restore();
  // blueprints: pale blue, RimWorld style
  for (const [k, f] of world.floors) { if (!f.bp) continue; const [x, y] = unkey(k); blueprintTile(ctx, x, y, 'floor'); }
  for (const [k, c] of world.cells) {
    const [x, y] = unkey(k);
    if (c.bp) blueprintTile(ctx, x, y, c.kind);
    else if (c.pending) blueprintTile(ctx, x, y, c.pending, true);
  }
  return L;
}

export const BP = { fill: 'rgba(110,170,230,0.28)', line: 'rgba(150,200,255,0.95)' };
function blueprintTile(ctx, tx, ty, kind, overlay) {
  const x = tx * TILE, y = ty * TILE;
  ctx.save();
  ctx.fillStyle = overlay ? 'rgba(110,170,230,0.2)' : BP.fill;
  ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = BP.line;
  ctx.lineWidth = 1.2;
  ctx.setLineDash(kind === 'floor' ? [3, 3] : []);
  ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
  ctx.setLineDash([]);
  if (kind === 'door') { ctx.beginPath(); ctx.arc(x + 4, y + TILE - 4, TILE - 8, -Math.PI / 2, 0); ctx.stroke(); }
  if (kind === 'window') { ctx.beginPath(); ctx.moveTo(x + 4, y + TILE / 2); ctx.lineTo(x + TILE - 4, y + TILE / 2); ctx.stroke(); }
  if (kind === 'wall') { ctx.beginPath(); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + TILE - 4, y + TILE - 4); ctx.stroke(); }
  ctx.restore();
}

// ---------- roof layer ----------
const hashRoof = (bx, by) => hash(bx + 3, by + 11) % 13;

function drawRoof(world) {
  const L = builtLayer(world);
  const { ctx } = L;
  const tiles = world.derived.roofTiles;
  const shadow = new Path2D();
  for (const region of world.derived.regions) {
    let minY = 1e9, maxY = -1e9;
    for (const k of region) { const [, y] = unkey(k); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const ridge = ((minY + maxY + 1) / 2) * TILE;
    for (const k of region) {
      const [tx, ty] = unkey(k);
      const x = tx * TILE, y = ty * TILE;
      shadow.rect(x, y, TILE, TILE);
      const above = Math.max(0, Math.min(TILE, ridge - y));
      ctx.fillStyle = '#94694e';
      if (above > 0) ctx.fillRect(x, y, TILE, above);
      ctx.fillStyle = '#70492f';
      if (above < TILE) ctx.fillRect(x, y + above, TILE, TILE - above);
      // patches: tarp or corrugated metal, in 2x2 blocks
      const hv = hashRoof(Math.floor(tx / 3), Math.floor(ty / 3));
      if (hv === 0) {
        ctx.fillStyle = '#566346';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = 'rgba(20,28,14,0.45)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 6 + (hash(tx, ty) % 6)); ctx.lineTo(x + TILE - 2, y + 12 + (hash(ty, tx) % 5));
        ctx.moveTo(x + 10, y + 1); ctx.lineTo(x + 6, y + TILE - 1);
        ctx.stroke();
        nail(ctx, x + 3, y + 3);
        nail(ctx, x + TILE - 3, y + TILE - 3);
      } else if (hv === 1) {
        ctx.fillStyle = '#7d7a72';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = 'rgba(40,36,30,0.5)';
        ctx.lineWidth = 0.9;
        for (let i = 2; i < TILE; i += 4) { ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + TILE); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(230,226,214,0.28)';
        for (let i = 3.4; i < TILE; i += 4) { ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + TILE); ctx.stroke(); }
        speckle(ctx, x, y, TILE, TILE, K.rust, 6, rng(hash(tx, ty)), 1.5);
      } else {
        // shingles: a seam every 6 px, joints at irregular intervals
        ctx.strokeStyle = 'rgba(28,14,6,0.3)';
        ctx.lineWidth = 0.9;
        for (let yy = Math.ceil(y / 6) * 6; yy < y + TILE; yy += 6) {
          ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + TILE, yy); ctx.stroke();
          const row = Math.floor(yy / 6);
          let xx = -(hash(row, 3) % 13), seg = 0;
          while (xx < x + TILE) {
            xx += 9 + (hash(row, seg++) % 13);
            if (xx > x && xx < x + TILE) { ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 6); ctx.stroke(); }
          }
        }
        ctx.fillStyle = 'rgba(255,230,190,0.07)';
        ctx.fillRect(x, y, TILE, 2);
      }
      // ridge board
      if (ridge > y - 3 && ridge < y + TILE + 3) {
        ctx.fillStyle = '#4e3622';
        ctx.fillRect(x, ridge - 3, TILE, 6);
        ctx.strokeStyle = 'rgba(15,8,2,0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(x, ridge - 3); ctx.lineTo(x + TILE, ridge - 3); ctx.moveTo(x, ridge + 3); ctx.lineTo(x + TILE, ridge + 3); ctx.stroke();
      }
      // eaves
      const has = (dx, dy) => tiles.has(key(tx + dx, ty + dy));
      const edge = (x0, y0, x1, y1) => { ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
      if (!has(0, -1)) edge(x, y + 1, x + TILE, y + 1);
      if (!has(0, 1)) edge(x, y + TILE - 1, x + TILE, y + TILE - 1);
      if (!has(-1, 0)) edge(x + 1, y, x + 1, y + TILE);
      if (!has(1, 0)) edge(x + TILE - 1, y, x + TILE - 1, y + TILE);
    }
  }
  ctx.save();
  ctx.translate(L.bx, L.by);
  grainCtx(ctx, L.bw, L.bh, 22, 0.003);
  ctx.restore();
  return { L, shadow };
}

// ---------- renderer ----------
const CHUNK = 400, CHUNK_S = 1.75, MAX_CHUNKS = 64, OVERVIEW_S = 0.8, PAD = 3; // chunks overlap by PAD to hide seams
export const drawLayer = (ctx, L) => ctx.drawImage(L.c, L.bx, L.by, L.bw, L.bh);

export function createRenderer() {
  const R = { rev: -1, structure: null, roof: null, roofShadow: null, enclosedPath: null };
  const items = buildGroundItems({ x: OX + 740, y: OY + 320, w: 440, h: 300 });
  const chunks = new Map(); // "cx,cy" -> { c, used }
  let overview = null;

  function makeChunk(cx, cy) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil((CHUNK + PAD * 2) * CHUNK_S);
    const g = c.getContext('2d');
    g.scale(CHUNK_S, CHUNK_S);
    g.translate(-cx * CHUNK + PAD, -cy * CHUNK + PAD);
    drawGroundChunk(g, items, cx * CHUNK - PAD, cy * CHUNK - PAD, CHUNK + PAD * 2);
    return { c, used: 0 };
  }
  // Low-res whole-world ground for zoomed-out views, built once, a few chunks per frame.
  let ovNext = 0;
  const ovCols = Math.ceil(WORLD.w / CHUNK), ovRows = Math.ceil(WORLD.h / CHUNK);
  function stepOverview(budgetMs) {
    if (!overview) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(WORLD.w * OVERVIEW_S);
      c.height = Math.ceil(WORLD.h * OVERVIEW_S);
      overview = { c, g: c.getContext('2d'), done: false };
      overview.g.scale(OVERVIEW_S, OVERVIEW_S);
    }
    const t0 = performance.now();
    while (ovNext < ovCols * ovRows && performance.now() - t0 < budgetMs) {
      const cx = ovNext % ovCols, cy = Math.floor(ovNext / ovCols);
      drawGroundChunk(overview.g, items, cx * CHUNK, cy * CHUNK, CHUNK);
      ovNext++;
    }
    overview.done = ovNext >= ovCols * ovRows;
  }

  // Draw the ground for the visible rect. Missing chunks are made within a time budget;
  // until then the overview (or plain paper) stands in.
  R.drawGround = (ctx, view, cam, frameNo) => {
    if (!overview || !overview.done) stepOverview(frameNo < 2 ? 1e9 : 6);
    const useOverview = cam.s * cam.dpr <= OVERVIEW_S && overview.done;
    if (useOverview) { ctx.drawImage(overview.c, 0, 0, WORLD.w, WORLD.h); return; }
    const x0 = Math.max(0, Math.floor(view.x / CHUNK)), y0 = Math.max(0, Math.floor(view.y / CHUNK));
    const x1 = Math.min(ovCols - 1, Math.floor((view.x + view.w) / CHUNK)), y1 = Math.min(ovRows - 1, Math.floor((view.y + view.h) / CHUNK));
    const t0 = performance.now();
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const k = `${cx},${cy}`;
        let ch = chunks.get(k);
        if (!ch && (frameNo < 2 || performance.now() - t0 < 10)) { ch = makeChunk(cx, cy); chunks.set(k, ch); }
        if (ch) { ch.used = frameNo; ctx.drawImage(ch.c, cx * CHUNK - PAD, cy * CHUNK - PAD, CHUNK + PAD * 2, CHUNK + PAD * 2); } else if (overview.done) {
          ctx.drawImage(overview.c, cx * CHUNK * OVERVIEW_S, cy * CHUNK * OVERVIEW_S, CHUNK * OVERVIEW_S, CHUNK * OVERVIEW_S, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
        } else { ctx.fillStyle = '#e6d9ba'; ctx.fillRect(cx * CHUNK, cy * CHUNK, CHUNK, CHUNK); }
      }
    }
    if (chunks.size > MAX_CHUNKS) {
      const old = [...chunks.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, chunks.size - MAX_CHUNKS);
      for (const [k] of old) chunks.delete(k);
    }
  };

  R.sync = (world) => {
    if (R.rev === world.rev) return;
    R.rev = world.rev;
    R.structure = drawStructure(world);
    const rf = drawRoof(world);
    R.roof = rf.L;
    R.roofShadow = rf.shadow;
    const p = new Path2D();
    for (const k of world.derived.enclosed) { const [x, y] = unkey(k); p.rect(x * TILE, y * TILE, TILE, TILE); }
    R.enclosedPath = p;
  };
  return R;
}

// ---------- per-frame passes ----------
// Footprints a stranger left: prints along the trail, fading over the day after.
const PRINT = 'rgba(64,44,26,';
export function drawTracks(ctx, world, view) {
  for (const o of world.objects) {
    if (o.type !== 'tracks') continue;
    const a = 0.6 * Math.max(0, 1 - (world.clock.min - o.made) / (30 * 60));
    if (a <= 0.02 || !o.pts.some(([x, y]) => x > view.x - 20 && x < view.x + view.w + 20 && y > view.y - 20 && y < view.y + view.h + 20)) continue;
    ctx.save();
    ctx.fillStyle = `${PRINT}${a})`;
    ctx.strokeStyle = `${PRINT}${a * 0.8})`;
    if (o.prints === 'tyres') {
      ctx.lineWidth = 1.6;
      for (const off of [-4, 4]) { ctx.beginPath(); o.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + off, y) : ctx.moveTo(x + off, y))); ctx.stroke(); }
      ctx.restore();
      continue;
    }
    for (let i = 1; i < o.pts.length; i++) {
      const [x0, y0] = o.pts[i - 1], [x1, y1] = o.pts[i];
      const ang = Math.atan2(y1 - y0, x1 - x0), side = i % 2 ? 1 : -1;
      const nx = -Math.sin(ang) * 3.5 * side, ny = Math.cos(ang) * 3.5 * side;
      const print = (px, py, w, h) => { ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
      if (o.prints === 'bare') print(x1 + nx, y1 + ny, 2.2, 1.3);
      else print(x1 + nx, y1 + ny, 3, 1.6); // boots
      if (o.prints === 'pair' && i % 2) print(x1 - nx * 2.4, y1 - ny * 2.4, 1.8, 1.1); // the boy beside her
      if (o.prints === 'paws' && i % 2) for (const [dx, dy] of [[0, 0], [2, 1.5], [-2, 1.5], [0, 3]]) { ctx.beginPath(); ctx.arc(x1 - nx * 3 + dx, y1 - ny * 3 + dy, 0.9, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }
}



// The overhead line in 3D: from the turbine's terminal, up to each pole top, and down to where it
// enters the wall. Drawn in screen space (identity transform, device px).
export function drawWire3d(ctx, wire, world, toScreen, dpr, { cut, time, showFlow }) {
  if (!wire) return;
  const poles = wire.poles.map((id) => world.objects.find((o) => o.id === id)).filter(Boolean);
  const nodes = [[wire.terminal.x, wire.terminal.y, 16], ...poles.map((p) => [p.x, p.y, 110])];
  if (wire.hasFuse) { const e = wire.pts[wire.outerEnd]; nodes.push([e.x, e.y, 54]); }
  if (nodes.length < 2) return;
  const S = (p) => { const s = toScreen(p[0], p[1], p[2]); return [s.x * dpr, s.y * dpr]; };
  const spanPt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * 9]; // it sags
  ctx.save();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.6 * dpr; ctx.lineCap = 'round';
  const cutAt = cut ? Math.min(1, nodes.length - 2) : -1;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1];
    if (i === cutAt) { // cut: two ends hanging down, sparking
      for (const [p, q] of [[a, b], [b, a]]) {
        const P = S(p), Q = S(spanPt(p, q, 0.25));
        const D = S([p[0] + (q[0] - p[0]) * 0.12, p[1] + (q[1] - p[1]) * 0.12, p[2] * 0.4]);
        ctx.beginPath(); ctx.moveTo(P[0], P[1]); ctx.quadraticCurveTo(Q[0], Q[1], D[0], D[1]); ctx.stroke();
        if (Math.sin(time * 18) > 0.2) { ctx.save(); ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 1.3 * dpr; for (let k = 0; k < 4; k++) { const an = (time * 7 + k * 1.6) % 6.283; ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(D[0] + Math.cos(an) * 6 * dpr, D[1] + Math.sin(an) * 6 * dpr); ctx.stroke(); } ctx.restore(); }
      }
      continue;
    }
    ctx.beginPath();
    for (let t = 0; t <= 1.0001; t += 0.1) { const P = S(spanPt(a, b, t)); t ? ctx.lineTo(P[0], P[1]) : ctx.moveTo(P[0], P[1]); }
    ctx.stroke();
    if (showFlow && (cutAt < 0 || i < cutAt)) {
      const off = (time * 0.9 + i * 0.3) % 1;
      for (const t of [off, (off + 0.5) % 1]) {
        const P = S(spanPt(a, b, t)), g = ctx.createRadialGradient(P[0], P[1], 0, P[0], P[1], 7 * dpr);
        g.addColorStop(0, 'rgba(255,236,160,0.95)'); g.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(P[0], P[1], 7 * dpr, 0, 6.283); ctx.fill();
      }
    }
  }
  if (wire.hasFuse) { const E = S(nodes[nodes.length - 1]); ctx.fillStyle = '#e4d9bd'; ctx.beginPath(); ctx.arc(E[0], E[1], 3.4 * dpr, 0, 6.283); ctx.fill(); ctx.lineWidth = 1.2 * dpr; ctx.stroke(); }
  ctx.restore();
}

// A person's name under their feet and a work bar over their head, in screen space (css px).
export function drawPersonLabel(ctx, p, head, feet) {
  ctx.save();
  if (p.progress != null && !p.asleep) {
    const bw = 30, bx = head.x - bw / 2, by = head.y - 12;
    ctx.fillStyle = 'rgba(25,24,22,0.8)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#d9c38a'; ctx.fillRect(bx, by, bw * p.progress, 4);
  }
  ctx.font = '600 10px Palatino, Georgia, serif';
  ctx.textAlign = 'center';
  const wdt = ctx.measureText(p.name).width + 8, y = feet.y + 14;
  ctx.fillStyle = 'rgba(30,28,26,0.72)'; ctx.fillRect(feet.x - wdt / 2, y - 9, wdt, 12);
  ctx.fillStyle = '#efe4c8'; ctx.fillText(p.name, feet.x, y);
  ctx.restore();
}




// Where the selected survivor is headed (and what is queued), as a dotted trail.
export function drawPawnPlan(ctx, p, targets) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,230,160,0.75)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([2, 4]);
  if (p.path && p.path.length) {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    for (const n of p.path) ctx.lineTo(n.x, n.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  targets.forEach((t, i) => {
    ctx.strokeStyle = i ? 'rgba(255,230,160,0.55)' : 'rgba(255,212,121,0.95)';
    ctx.strokeRect(t.x - 2, t.y - 2, t.w + 4, t.h + 4);
    if (i) { ctx.fillStyle = 'rgba(255,230,160,0.9)'; ctx.font = '600 9px Palatino, Georgia, serif'; ctx.fillText(String(i), t.x + t.w + 4, t.y + 8); }
  });
  ctx.restore();
}

// ---------- build menu thumbnails ----------
const thumbs = new Map();
// The build menu can show 3D models: main.js hands in a function (kind, type) → a picture canvas, or null.
let modelThumb = null;
export const setModelThumbs = (fn) => { modelThumb = fn; };
export function thumbnail(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  const [kind, type] = id.split(':');
  const c = document.createElement('canvas');
  c.width = c.height = 120;
  const g = c.getContext('2d');
  g.scale(2, 2);
  const fitDraw = (src, sx, sy, sw, sh) => { const k = Math.min(52 / sw, 52 / sh); g.drawImage(src, sx, sy, sw, sh, 30 - (sw * k) / 2, 30 - (sh * k) / 2, sw * k, sh * k); };
  const painted = kind === 'obj' && objectPicture(type), pic = !painted && modelThumb && modelThumb(kind, type);
  if (painted) g.drawImage(painted, 1, 1, 58, 58); // the painted icon, when there is one
  else if (pic) fitDraw(pic, 0, 0, pic.width, pic.height);
  else if (kind === 'obj') {
    const sp = spriteFor({ type, x: 0, y: 0, rot: 0, seed: 7, v: 1, r: 12 });
    fitDraw(sp.c, 0, 0, sp.c.width, sp.c.height);
  } else if (type === 'cable') {
    g.fillStyle = '#3a3a3e'; g.fillRect(6, 6, 48, 48);
    g.strokeStyle = '#f0a85a'; g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(10, 46); g.lineTo(30, 46); g.lineTo(30, 14); g.lineTo(50, 14); g.stroke();
    g.fillStyle = '#f0a85a'; for (const [x, y] of [[10, 46], [30, 46], [30, 14], [50, 14]]) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'plot') {
    const fake = { soil: new Map() };
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) fake.soil.set(key(x, y), { crop: type, state: type === 'field' ? 'tilled' : 'sown', growth: 0.4 + ((x + y) % 3) * 0.3, water: 0.6 });
    g.save(); g.translate(0, 0); g.scale(1, 1); drawPlots(g, fake, { x: -100, y: -100, w: 400, h: 400 }, 0); g.restore();
    } else if (type === 'erase') {
    g.strokeStyle = '#c98a5a'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(18, 18); g.lineTo(42, 42); g.moveTo(42, 18); g.lineTo(18, 42); g.stroke();
  } else {
    const fake = { cells: new Map(), floors: new Map() };
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (type === 'floor' || y !== 1) fake.floors.set(key(x, y), { seed: x * 7 + y });
    if (type !== 'floor') { fake.cells.set(key(0, 1), { kind: 'wall', seed: 3, cond: 90 }); fake.cells.set(key(2, 1), { kind: 'wall', seed: 4, cond: 90 }); fake.cells.set(key(1, 1), { kind: type, seed: 5, cond: 90 }); }
    const L = drawStructure(fake);
    fitDraw(L.c, (0 - L.bx) * S, (0 - L.by) * S, 60 * S, 60 * S);
  }
  thumbs.set(id, c);
  return c;
}

// A single tool lying on the ground: its inventory icon, turned on its side, with a shadow.
export function drawGroundItem(ctx, o, id) {
  const c = itemCanvas(id), [cw, ch] = ITEMS[id].size;
  const k = 0.62, w = cw * 30 * k, h = ch * 30 * k;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(-Math.PI / 2 + 0.25);
  ctx.fillStyle = 'rgba(30,26,40,0.22)';
  ctx.beginPath(); ctx.ellipse(3, 2, w * 0.45, h * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  ctx.drawImage(c, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// Flames in a lit fireplace (animated, drawn each frame over the hearth).
export function drawFlames(ctx, f, time, alpha) {
  if (alpha < 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + time * 0.7, rr = 5 + Math.sin(time * 9 + i) * 1.5;
    const x = f.x + Math.cos(a) * 3, y = f.y + Math.sin(a) * 3;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, 'rgba(255,240,170,0.95)');
    g.addColorStop(0.5, 'rgba(255,150,50,0.8)');
    g.addColorStop(1, 'rgba(200,60,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------- garden plots ----------
// Cache each tile's soil and foliage separately so soil never paints over neighbouring leaves.
const gardens = new WeakMap();
const PLOT_PAD = 5;
function cropLeaf(ctx, x, y, a, length, width, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * 0.2, -width, length * 0.8, -width, length, 0);
  ctx.bezierCurveTo(length * 0.7, width, length * 0.2, width, 0, 0);
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(35,52,22,0.65)'; ctx.lineWidth = 0.35; ctx.stroke();
  ctx.strokeStyle = 'rgba(196,210,127,0.5)'; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.moveTo(0.5, 0); ctx.lineTo(length * 0.82, 0); ctx.stroke();
  ctx.restore();
}
function plotSprite(tx, ty, p, edges) {
  const soil = makeLayer(TILE + PLOT_PAD * 2, TILE + PLOT_PAD * 2, S);
  const plants = makeLayer(TILE + PLOT_PAD * 2, TILE + PLOT_PAD * 2, S);
  const ctx = soil.ctx, r = rng(((tx * 73856093) ^ (ty * 19349663)) >>> 0);
  ctx.translate(PLOT_PAD, PLOT_PAD); plants.ctx.translate(PLOT_PAD, PLOT_PAD);
  // Only the outside of a bed has a broken edge. Interior tiles meet without a border.
  const corners = [[0, 0], [TILE, 0], [TILE, TILE], [0, TILE]];
  const path = new Path2D();
  for (let side = 0; side < 4; side++) {
    const [ax, ay] = corners[side], [bx, by] = corners[(side + 1) % 4];
    for (let j = 0; j < 5; j++) {
      const t = j / 5, inset = edges[side] ? 0.6 + r() * 1.8 : 0;
      const x = ax + (bx - ax) * t - (by - ay) / TILE * inset;
      const y = ay + (by - ay) * t + (bx - ax) / TILE * inset;
      side === 0 && j === 0 ? path.moveTo(x, y) : path.lineTo(x, y);
    }
  }
  path.closePath();
  const wet = Math.round(p.water * 8) / 8;
  // Translucent earthen wash lets the local grass colour show at the ragged margin.
  ctx.strokeStyle = 'rgba(114,92,52,0.17)'; ctx.lineWidth = 4; ctx.stroke(path);
  ctx.strokeStyle = 'rgba(114,92,52,0.24)'; ctx.lineWidth = 2; ctx.stroke(path);
  ctx.fillStyle = `rgb(${139 - wet * 34},${111 - wet * 32},${69 - wet * 24})`; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  // Two planting rows, with loose raised earth rather than a ruled square grid.
  for (const row of [5, 15]) {
    ctx.strokeStyle = 'rgba(50,36,21,0.25)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(row, 0); ctx.bezierCurveTo(row - 0.8, 7, row + 0.8, 13, row, TILE); ctx.stroke();
    ctx.strokeStyle = 'rgba(213,179,115,0.24)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(row - 1.7, 0); ctx.lineTo(row - 1.7, TILE); ctx.stroke();
  }
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(55,42,25,0.19)' : 'rgba(222,193,137,0.32)';
    ctx.beginPath(); ctx.ellipse(r() * TILE, r() * TILE, 0.25 + r() * 0.6, 0.2 + r() * 0.35, r() * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // A few blades encroach on exposed edges; no grassy seams inside a joined bed.
  const grass = groundColor(tx * TILE + 10, ty * TILE + 10);
  for (let side = 0; side < 4; side++) if (edges[side]) {
    const [ax, ay] = corners[side], [bx, by] = corners[(side + 1) % 4];
    for (let j = 0; j < 6; j++) {
      const t = (j + r()) / 6, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      ctx.strokeStyle = `rgba(${grass.map(v => Math.round(v * (0.8 + r() * 0.3))).join(',')},0.85)`;
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 1, y - 1, x + (r() - 0.5) * 4, y - 1.5 - r() * 2); ctx.stroke();
    }
  }
  if (p.state === 'sown') {
    const c = plants.ctx, g = Math.floor(p.growth * 16) / 16, dry = p.water < 0.1;
    const colors = dry ? ['#71703c', '#9a9454', '#b6a66a'] : p.crop === 'potato' ? ['#405c30', '#65823d', '#91a75a'] : ['#365e39', '#548349', '#8aaa62'];
    for (let i = 0; i < 4; i++) {
      const pr = rng(((tx * 73856093) ^ (ty * 19349663) ^ (i * 83492791)) >>> 0);
      const x = 5 + i % 2 * 10 + (pr() - 0.5) * 1.8, y = 5 + Math.floor(i / 2) * 10 + (pr() - 0.5) * 1.8;
      const size = (1.1 + g * 4.3) * (0.88 + pr() * 0.22), angle = pr() * Math.PI * 2;
      c.fillStyle = 'rgba(25,35,17,0.23)';
      c.beginPath(); c.ellipse(x + 0.7, y + 1, size, size * 0.72, 0, 0, Math.PI * 2); c.fill();
      const branches = g < 0.2 ? 2 : p.crop === 'potato' ? 5 : 3;
      for (let j = 0; j < branches; j++) {
        const a = angle + j * Math.PI * 2 / branches, length = size * (0.8 + pr() * 0.3);
        if (p.crop === 'potato' && g >= 0.2) {
          // Compound potato leaves: paired leaflets and a larger terminal leaf.
          for (const sign of [-1, 1]) cropLeaf(c, x + Math.cos(a) * length * 0.3, y + Math.sin(a) * length * 0.3,
            a + sign * 0.9, length * 0.62, length * 0.25, colors[(j + 1) % 3]);
        }
        cropLeaf(c, x, y, a, length, length * (p.crop === 'bean' ? 0.48 : 0.32), colors[j % 3]);
      }
      if (g >= 1) {
        if (p.crop === 'bean') {
          c.strokeStyle = dry ? '#b1a06a' : '#b4bd69'; c.lineWidth = 0.85; c.lineCap = 'round';
          for (let j = 0; j < 2; j++) { c.beginPath(); c.moveTo(x + j * 2, y); c.quadraticCurveTo(x + j * 2 + 1, y + 2, x + j * 2 - 0.5, y + 3); c.stroke(); }
        } else {
          for (let j = 0; j < 5; j++) {
            const a = j * Math.PI * 2 / 5;
            c.fillStyle = '#e6dfcf'; c.beginPath(); c.ellipse(x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8, 0.7, 0.45, a, 0, Math.PI * 2); c.fill();
          }
          c.fillStyle = '#c5a44f'; c.fillRect(x - 0.3, y - 0.3, 0.6, 0.6);
        }
      }
    }
  }
  return { soil: soil.c, plants: plants.c };
}
export function drawPlots(ctx, world, view, time) {
  if (!world.soil) return;
  let cache = gardens.get(world);
  if (!cache) { cache = new Map(); gardens.set(world, cache); }
  for (const k of cache.keys()) if (!world.soil.has(k)) cache.delete(k);
  const visible = [];
  for (const [k, p] of world.soil) {
    const [tx, ty] = unkey(k), x = tx * TILE, y = ty * TILE;
    if (x < view.x - 40 || x > view.x + view.w + 40 || y < view.y - 40 || y > view.y + view.h + 40) continue;
    if (p.state === 'bp') {
      ctx.fillStyle = 'rgba(110,170,230,0.22)'; ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(150,200,255,0.9)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.1; ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3); ctx.setLineDash([]);
      continue;
    }
    const edges = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
      const neighbour = world.soil.get(key(tx + dx, ty + dy));
      return !neighbour || neighbour.state === 'bp';
    });
    const signature = `${p.state}|${p.crop}|${Math.floor(p.growth * 16)}|${Math.round(p.water * 8)}|${p.water < 0.1}|${edges.join()}`;
    let sprite = cache.get(k);
    if (!sprite || sprite.signature !== signature) { sprite = { ...plotSprite(tx, ty, p, edges), signature }; cache.set(k, sprite); }
    ctx.drawImage(sprite.soil, x - PLOT_PAD, y - PLOT_PAD, TILE + PLOT_PAD * 2, TILE + PLOT_PAD * 2);
    visible.push({ sprite, x, y });
  }
  for (const { sprite, x, y } of visible) ctx.drawImage(sprite.plants, x - PLOT_PAD, y - PLOT_PAD, TILE + PLOT_PAD * 2, TILE + PLOT_PAD * 2);
}

// ---------- power overlay: cables, junction links, what is live ----------
export function drawPowerOverlay(ctx, world, time) {
  const d = world.derived.wire;
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,28,0.42)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  const net = new Set(d ? d.net : []);
  const cables = world.cables || new Map();
  const cx = (k) => { const [x, y] = unkey(k); return [x * TILE + TILE / 2, y * TILE + TILE / 2]; };
  ctx.lineCap = 'round';
  for (const [k, c] of cables) {
    const [x, y] = unkey(k), [px, py] = cx(k);
    const live = net.has(k);
    ctx.strokeStyle = c.bp ? 'rgba(150,200,255,0.9)' : live ? '#f0a85a' : '#8a6a50';
    ctx.lineWidth = live ? 3 : 2;
    ctx.setLineDash(c.bp ? [3, 3] : []);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const n = key(x + dx, y + dy);
      if (!cables.has(n)) continue;
      const [qx, qy] = cx(n);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke();
    }
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.arc(px, py, live ? 2.4 : 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.setLineDash([]);
  // live current running along the cable
  if (net.size) {
    ctx.fillStyle = 'rgba(255,236,160,0.95)';
    for (const k of net) { const [px, py] = cx(k); const ph = (time * 2 + (px + py) * 0.02) % 1; if (ph < 0.18) { ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); } }
  }
  const byId = new Map(world.objects.map((o) => [o.id, o]));
  // lamp hook-ups
  ctx.strokeStyle = 'rgba(255,220,140,0.75)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([2, 3]);
  for (const [a, b] of d ? d.links : []) { const s = byId.get(a), l = byId.get(b); if (!s || !l) continue; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(l.x, l.y); ctx.stroke(); }
  ctx.setLineDash([]);
  const lit = new Set(world.power.lit || []), wired = new Set(d ? d.lamps : []), live = new Set(d ? d.sources : []);
  const ring = (o, col, r = 12) => { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, Math.PI * 2); ctx.stroke(); };
  for (const o of world.objects) {
    if (o.bp) continue;
    if (o.type === 'lamp') {
      ring(o, lit.has(o.id) ? '#9fd27a' : wired.has(o.id) ? '#e0b44a' : '#e06a50');
      ctx.strokeStyle = 'rgba(255,220,140,0.18)'; ctx.setLineDash([1, 4]); ctx.beginPath(); ctx.arc(o.x, o.y, 4.5 * TILE, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    if (o.type === 'junction' || o.type === 'fusebox') ring(o, live.has(o.id) ? '#9fd27a' : '#e06a50', 9);
    if (o.type === 'switch') {
      ctx.font = '600 9px Palatino, Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,20,24,0.85)'; ctx.fillRect(o.x - 15, o.y - 20, 30, 11);
      const md = o.mode || 'auto';
      ctx.fillStyle = md === 'off' ? '#e06a50' : md === 'on' ? '#9fd27a' : '#e0d08a'; ctx.fillText(md.toUpperCase(), o.x, o.y - 11.5);
    }
  }
  ctx.restore();
}
