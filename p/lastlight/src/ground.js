// How the ground looks. Drawn once into cached chunks (render.js), so nothing here runs per frame
// except the stream's flow lines.
//   1. a soft colour field: lush and dry grass from noise, darker forest floor under the trees,
//      worn earth along the tracks, in the yard and at the trailhead (fields sampled on a coarse grid)
//   2. texture: short grass strokes, flowers in open grass, needles and leaves under trees,
//      generated per 100 px cell from its own seed, so every chunk matches its neighbours
//   3. items on top: cart tracks with ruts, the stream and its banks, tufts, stones, reeds, rocks
// Presentation only. Geometry (stream, paths, forest density) lives in terrain.js.
import { INK, C, rng, ellipsePts, poly, shape, hatch, stipple } from './ink.js';
import {
  WORLD, OX, OY, EAST, TURB, PATHS, stream, streamCum, inWater, forestDensity, pathDist, smoothstep,
} from './terrain.js';
import { fbm } from './noise.js';

// ---------- palette ----------
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const PAL = {
  lush: hex('#8aa756'), grass: hex('#a3b662'), dry: hex('#c4b66c'),
  forest: hex('#62803f'), dirt: hex('#d2b483'),
};
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (c, k = 1, a = 1) => `rgba(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)},${a})`;

// ---------- fields: forest density and wear on a coarse grid ----------
const YARD = { x: OX + 960, y: OY + 500, rx: 300, ry: 210 }; // trodden ground around the cabin
const FG = 20;
let fields = null;
function buildFields() {
  const cols = Math.ceil(WORLD.w / FG) + 1, rows = Math.ceil(WORLD.h / FG) + 1;
  const dens = new Float32Array(cols * rows), wear = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * FG, y = j * FG, k = j * cols + i;
      dens[k] = forestDensity(x, y);
      const track = 1 - smoothstep(8, 28, pathDist(x, y));
      const yard = 0.75 * (1 - smoothstep(0.55, 1.05, Math.hypot((x - YARD.x) / YARD.rx, (y - YARD.y) / YARD.ry)));
      const trail = 0.7 * (1 - smoothstep(0.4, 1, Math.hypot(x - EAST.x, y - EAST.y) / EAST.r));
      wear[k] = Math.max(track, yard, trail);
    }
  }
  fields = { cols, rows, dens, wear };
}
function sample(name, x, y) {
  if (!fields) buildFields();
  const { cols, rows } = fields, arr = fields[name];
  const fx = Math.max(0, Math.min(cols - 1.001, x / FG)), fy = Math.max(0, Math.min(rows - 1.001, y / FG));
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * cols + i;
  return arr[k] * (1 - u) * (1 - v) + arr[k + 1] * u * (1 - v) + arr[k + cols] * (1 - u) * v + arr[k + cols + 1] * u * v;
}
const densAt = (x, y) => sample('dens', x, y);
const wearAt = (x, y) => sample('wear', x, y);
const lushAt = (x, y) => fbm(x * 0.0035, y * 0.0035, 7); // 0 = lush, 1 = dry

export function groundColor(x, y) {
  const d = densAt(x, y), wr = wearAt(x, y) * (0.8 + 0.4 * fbm(x * 0.03, y * 0.03, 3)); // worn ground breaks up at the edges
  let c = mixc(PAL.lush, PAL.dry, smoothstep(0.42, 0.72, lushAt(x, y)));
  c = mixc(c, PAL.grass, 0.3);
  c = mixc(c, PAL.forest, Math.min(1, d * 0.85));
  c = mixc(c, PAL.dirt, smoothstep(0.2, 0.8, wr));
  const k = 0.9 + 0.2 * fbm(x * 0.012, y * 0.012, 11);
  return [c[0] * k, c[1] * k, c[2] * k];
}

// ---------- drawing helpers ----------
function blob(cx, cy, rx, ry, r, n = 10, wob = 0.25) { return ellipsePts(cx, cy, rx, ry, n, r, wob, r() * Math.PI); }
function fillSmooth(ctx, pts, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  poly(ctx, pts, true);
  ctx.fill();
  ctx.restore();
}
const bandPoly = (samples, a, b) => [
  ...samples.map((s) => ({ x: s.x + s.nx * a(s), y: s.y + s.ny * a(s) })),
  ...samples.map((s) => ({ x: s.x + s.nx * b(s), y: s.y + s.ny * b(s) })).reverse(),
];
const bboxOf = (pts, pad = 0) => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
};
function drawRock(ctx, x, y, s, r) {
  const pts = blob(x, y, s, s * 0.75, r, 8, 0.22);
  shape(ctx, pts, { fill: C.stone, lw: 1.8, jit: 0.6, smoothed: true, wash: 1.5 }, r);
  hatch(ctx, pts, { angle: 0.8, gap: 4, alpha: 0.35 }, r);
}
function drawReeds(ctx, x, y, r) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const bx = x + (r() - 0.5) * 14, lean = (r() - 0.5) * 10, h = 14 + r() * 12;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + lean * 0.4, y - h * 0.5, bx + lean, y - h);
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.fillStyle = '#7a5a38';
      ctx.beginPath();
      ctx.ellipse(bx + lean, y - h - 2, 1.8, 4, lean * 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
function pathBand(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x, y: p.y, nx: -(b.y - a.y) / l, ny: (b.x - a.x) / l, hw: 17 + 3 * Math.sin(p.x * 0.05) };
  });
}
// a soft-edged line along a band of samples, offset sideways
function along(ctx, nrm, off, width, color, q, jit = 1) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  nrm.forEach((s, i) => { const x = s.x + s.nx * off + (q() - 0.5) * jit, y = s.y + s.ny * off + (q() - 0.5) * jit; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
  ctx.restore();
}

// ---------- texture, per 100 px cell ----------
const CELL = 100;
const FLOWERS = ['#f1ead2', '#e9cf5a', '#b79ad0', '#e7e1f0'];
function drawCellTexture(ctx, cx, cy) {
  const q = rng(cx * 7919 + cy * 104729 + 13);
  const x0 = cx * CELL, y0 = cy * CELL;
  // grass strokes in the ground's own colour, a shade darker or lighter
  ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = x0 + q() * CELL, y = y0 + q() * CELL;
    if (inWater(x, y, 6)) continue;
    const wr = wearAt(x, y);
    if (wr > 0.55 && q() < 0.85) continue;
    const c = groundColor(x, y), dark = q() < 0.6;
    ctx.strokeStyle = rgb(c, dark ? 0.78 : 1.12, 0.55);
    ctx.lineWidth = 1 + q() * 0.6;
    const l = 3 + q() * 4, a = -Math.PI / 2 + (q() - 0.5) * 0.9;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  const mx = x0 + CELL / 2, my = y0 + CELL / 2, d = densAt(mx, my), wr = wearAt(mx, my), lush = lushAt(mx, my);
  // flowers in open, lush grass
  if (d < 0.35 && wr < 0.2 && !inWater(mx, my, 20) && q() < 0.55 - lush * 0.4) {
    const fx = x0 + q() * CELL, fy = y0 + q() * CELL, col = FLOWERS[Math.floor(q() * FLOWERS.length)];
    for (let k = 0; k < 4 + q() * 6; k++) {
      const x = fx + (q() - 0.5) * 18, y = fy + (q() - 0.5) * 12;
      ctx.fillStyle = 'rgba(70,96,46,0.6)'; ctx.fillRect(x - 0.5, y, 1, 3);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 1.4 + q() * 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // needles and fallen leaves under the trees
  if (d > 0.3) {
    for (let k = 0; k < 40 * d; k++) {
      const x = x0 + q() * CELL, y = y0 + q() * CELL, a = q() * Math.PI;
      ctx.strokeStyle = q() < 0.5 ? 'rgba(120,92,58,0.45)' : 'rgba(150,120,64,0.4)';
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); ctx.stroke();
    }
  }
  // grit on worn ground
  if (wr > 0.4) {
    for (let k = 0; k < 30 * wr; k++) {
      const x = x0 + q() * CELL, y = y0 + q() * CELL;
      if (wearAt(x, y) < 0.4) continue;
      ctx.fillStyle = q() < 0.5 ? 'rgba(110,84,52,0.35)' : 'rgba(240,226,190,0.35)';
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }
}

// ---------- items on top ----------
// Each item: { bb: [x0,y0,x1,y1], draw(ctx) }. draw() reseeds its own rng, so it is identical every call.
export function buildGroundItems(avoid) {
  const items = [];
  const r = rng(101);
  const add = (bb, seed, fn) => items.push({ bb, draw: (ctx) => fn(ctx, rng(seed)) });
  const near = (x, y, m) => x > avoid.x - m && x < avoid.x + avoid.w + m && y > avoid.y - m && y < avoid.y + avoid.h + m;
  const area = (WORLD.w * WORLD.h) / (1600 * 1000);

  // cart tracks: two ruts with grass between, faint ink at the edges
  for (const [name, pts] of Object.entries(PATHS)) {
    const nrm = pathBand(pts);
    const poly2 = bandPoly(nrm, (s) => s.hw, (s) => -s.hw);
    add(bboxOf(poly2, 6), name.length * 991, (ctx, q) => {
      for (const sgn of [1, -1]) along(ctx, nrm, sgn * 7, 4.5, 'rgba(120,88,54,0.28)', q, 1.4);
      along(ctx, nrm, 0, 3.5, rgb(PAL.grass, 0.92, 0.35), q, 1.6);
      stipple(ctx, poly2, { density: 0.003, alpha: 0.35, size: 1 }, q);
      ctx.save();
      ctx.setLineDash([26, 14, 7, 22]);
      for (const sgn of [1, -1]) along(ctx, nrm, sgn * nrm[0].hw, 1, 'rgba(43,33,24,0.28)', q, 1.2);
      ctx.restore();
    });
  }

  // stream, in vertical slabs so a chunk only draws what it needs
  const SLAB = 40;
  for (let i = 0; i < stream.length - 1; i += SLAB) {
    const seg = stream.slice(i, Math.min(stream.length, i + SLAB + 1));
    const sand = bandPoly(seg, (s) => s.hw + 17, (s) => -(s.hw + 17));
    const damp = bandPoly(seg, (s) => s.hw + 30, (s) => -(s.hw + 30));
    add(bboxOf(damp, 8), 300 + i, (ctx, q) => {
      fillSmooth(ctx, damp, C.grassDark, 0.22); // lush, darker grass along the banks
      fillSmooth(ctx, sand, C.sand, 0.9);
      stipple(ctx, sand, { density: 0.005, alpha: 0.45, size: 1.1 }, q);
      const water = bandPoly(seg, (s) => s.hw, (s) => -s.hw);
      ctx.fillStyle = C.water;
      ctx.beginPath(); poly(ctx, water, true); ctx.fill();
      fillSmooth(ctx, bandPoly(seg, (s) => s.hw * 0.5, (s) => -s.hw * 0.5), C.waterLight, 0.55);
      for (const sgn of [1, -1]) {
        const edge = bandPoly(seg, (s) => s.hw * sgn, (s) => (s.hw - 10) * sgn);
        fillSmooth(ctx, edge, C.waterDark, 0.5);
        hatch(ctx, edge, { angle: 1.2, gap: 5, alpha: 0.28 }, q);
        shape(ctx, seg.map((s) => ({ x: s.x + s.nx * s.hw * sgn, y: s.y + s.ny * s.hw * sgn })), { closed: false, lw: 2.2, jit: 1.3, step: 16 }, q);
      }
    });
  }

  // tufts: green blades with a touch of ink (sparser deep in the woods and on worn ground)
  for (let i = 0; i < 400 * area; i++) {
    const x = r() * WORLD.w, y = r() * WORLD.h, seed = Math.floor(r() * 1e9);
    if (inWater(x, y, 26) || near(x, y, 20) || forestDensity(x, y) > 0.8 * r() + 0.4) continue;
    add([x - 9, y - 13, x + 9, y + 2], seed, (ctx) => {
      const c = groundColor(x, y);
      ctx.save();
      ctx.lineCap = 'round';
      for (const [col, lw, a] of [[rgb(c, 0.62), 2, 0.8], ['#2b2118', 0.8, 0.28]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.globalAlpha = a;
        const q2 = rng(seed);
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(x + k * 2.2, y);
          ctx.quadraticCurveTo(x + k * 3.5, y - 4, x + k * 5.2 + (q2() - 0.5) * 2, y - 7 - q2() * 3);
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  }
  for (let i = 0; i < 90 * area; i++) {
    const x = r() * WORLD.w, y = r() * WORLD.h, seed = Math.floor(r() * 1e9);
    if (inWater(x, y, -4) || near(x, y, 10)) continue;
    add([x - 8, y - 8, x + 8, y + 8], seed, (ctx, q) => {
      shape(ctx, ellipsePts(x, y, 2.5 + q() * 3, 2 + q() * 2, 7, q, 0.2), { fill: C.stone, lw: 1, jit: 0.3, wash: 1, passes: 1 }, q);
    });
  }
  // reeds and rocks along the banks (none at the wheel)
  const r2 = rng(808);
  for (let i = 0; i < 24 * 2.4; i++) {
    const s = stream[Math.floor(r2() * stream.length)], side = r2() < 0.5 ? 1 : -1, seed = Math.floor(r2() * 1e9);
    if (Math.abs(s.y - TURB.cy) < 60) continue;
    const x = s.x + s.nx * (s.hw + 3) * side, y = s.y + s.ny * (s.hw + 3) * side;
    add([x - 20, y - 34, x + 20, y + 4], seed, (ctx, q) => drawReeds(ctx, x, y, q));
  }
  for (let i = 0; i < 14 * 2.4; i++) {
    const s = stream[Math.floor(r2() * stream.length)], side = r2() < 0.5 ? 1 : -1, seed = Math.floor(r2() * 1e9);
    if (Math.abs(s.y - TURB.cy) < 60) continue;
    const off = s.hw + 8 + r2() * 12, sz = 5 + r2() * 8;
    const x = s.x + s.nx * off * side, y = s.y + s.ny * off * side;
    add([x - 20, y - 20, x + 20, y + 20], seed, (ctx, q) => drawRock(ctx, x, y, sz, q));
  }
  for (const [dx, dy, sz] of [[-TURB.hw - 24, 70, 11], [-TURB.hw - 14, 96, 7], [TURB.hw + 30, -70, 9], [4, 150, 12], [-18, -190, 10]]) {
    const x = TURB.cx + dx, y = TURB.cy + dy;
    add([x - 20, y - 20, x + 20, y + 20], Math.floor(x * 7 + y), (ctx, q) => drawRock(ctx, x, y, sz, q));
  }
  return items;
}

// ---------- a chunk ----------
const FIELD_PX = 4; // the colour field is sampled every 4 px and smoothed up
let grainPattern = null;
export function drawGroundChunk(ctx, items, x0, y0, size) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, size, size);
  ctx.clip();
  // 1. the colour field
  const n = Math.ceil(size / FIELD_PX) + 1;
  const fc = document.createElement('canvas');
  fc.width = fc.height = n;
  const fx = fc.getContext('2d'), img = fx.createImageData(n, n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const c = groundColor(x0 + i * FIELD_PX, y0 + j * FIELD_PX), k = (j * n + i) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
  }
  fx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fc, x0 - FIELD_PX / 2, y0 - FIELD_PX / 2, n * FIELD_PX, n * FIELD_PX);
  // 2. texture, cell by cell
  for (let cy = Math.floor(y0 / CELL); cy <= Math.floor((y0 + size) / CELL); cy++) {
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor((x0 + size) / CELL); cx++) drawCellTexture(ctx, cx, cy);
  }
  // 3. items
  const x1 = x0 + size, y1 = y0 + size;
  for (const it of items) {
    const b = it.bb;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
    it.draw(ctx);
  }
  // paper grain over everything
  if (!grainPattern) {
    const g = document.createElement('canvas');
    g.width = g.height = 160;
    const gc = g.getContext('2d');
    const gr = rng(7);
    for (let i = 0; i < 1400; i++) {
      gc.fillStyle = `rgba(${gr() < 0.5 ? '90,70,40' : '255,250,235'},${0.05 + gr() * 0.08})`;
      gc.fillRect(gr() * 160, gr() * 160, 1 + gr() * 1.5, 1 + gr() * 1.5);
    }
    grainPattern = ctx.createPattern(g, 'repeat');
  }
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = grainPattern;
  ctx.fillRect(x0, y0, size, size);
  ctx.restore();
}

// ---------- the stream's flow lines (per frame) ----------
export function drawFlow(ctx, time, view) {
  ctx.save();
  ctx.lineCap = 'round';
  const lanes = [-0.78, -0.5, -0.2, 0.15, 0.45, 0.76];
  // only the part of the stream on screen
  let i0 = 0, i1 = stream.length - 1;
  if (view) {
    while (i0 < i1 && stream[i0].y < view.y - 60) i0++;
    while (i1 > i0 && stream[i1].y > view.y + view.h + 60) i1--;
    i0 = Math.max(0, i0 - 1);
  }
  lanes.forEach((u, li) => {
    for (const pass of [0, 1]) {
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) {
        const s = stream[i];
        const wob = Math.sin(i * 0.35 + li * 2) * 2.2;
        const x = s.x + s.nx * (s.hw * u + wob), y = s.y + s.ny * (s.hw * u + wob);
        i === i0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      const sp = 26 * (1 - 0.4 * Math.abs(u));
      ctx.setLineDash(pass ? [10, 46, 4, 38] : [22, 36, 8, 44]);
      ctx.lineDashOffset = -(time * sp + li * 17 + pass * 30) + streamCum[i0];
      ctx.strokeStyle = pass ? 'rgba(40,86,96,0.55)' : 'rgba(255,255,255,0.7)';
      ctx.lineWidth = pass ? 0.9 : 1.6;
      ctx.stroke();
    }
  });
  ctx.restore();
}
