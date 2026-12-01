// Ink toolkit: wobbly hand-inked lines, misregistered colour washes, hatching, stipple, scallops.
// All randomness goes through a seeded rng so every redraw is identical.

export const INK = '#2b2118';

export const C = {
  paper: '#e6d9ba',
  grass: '#a9b86a',
  grassLight: '#c4cf86',
  grassDark: '#7f9a52',
  dry: '#cdbb78',
  sand: '#d9c690',
  water: '#74a9ad',
  waterLight: '#9ccfca',
  waterDark: '#5d9096',
  wood: '#b58b57',
  woodLight: '#cfa972',
  woodDark: '#8a6a45',
  wall: '#9a7b58',
  rust: '#b5654a',
  rustLight: '#c9775a',
  rustDark: '#98503c',
  tarp: '#5f9ea0',
  mustard: '#d4a73f',
  cream: '#efe4c8',
  stone: '#a8a597',
  stoneDark: '#827f73',
  leaf: '#789f4f',
  leafLight: '#a7c468',
  leafDark: '#58803e',
  copper: '#c47a43',
  metal: '#7e8c96',
  lamp: '#ffc766',
};

import { rng } from './rng.js';
export { rng };

export const rectPts = (x, y, w, h) => [
  { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
];

export function ellipsePts(cx, cy, rx, ry, n = 14, r = null, wob = 0, rot = 0) {
  const pts = [];
  const cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = r ? 1 + (r() - 0.5) * 2 * wob : 1;
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    pts.push({ x: cx + x * cr - y * sr, y: cy + x * sr + y * cr });
  }
  return pts;
}

export function poly(ctx, pts, closed) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
}

// Smooth curve through midpoints (organic shapes).
export function smooth(ctx, pts, closed) {
  const n = pts.length;
  if (closed) {
    ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
  }
}

export function subdivide(pts, closed, step) {
  const out = [];
  const n = pts.length;
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  if (!closed) out.push({ ...pts[n - 1] });
  return out;
}

const jitterPts = (pts, amt, r) =>
  pts.map((p) => ({ x: p.x + (r() - 0.5) * 2 * amt, y: p.y + (r() - 0.5) * 2 * amt }));

// How rough the ink is. Higher jitter and gaps, thinner and more uneven lines.
export const ROUGH = { jit: 2.3, lw: 0.66, gap: 0.13, wash: 1.9 }; // nature: loose, scratchy
export const CRAFT = { jit: 0.3, lw: 1, gap: 0, wash: 0.6 }; // man-made: straight, deliberate

// Bake a tone-down (less saturated, slightly sepia) into a cached layer.
export function tone(layer, filter = 'saturate(0.72) sepia(0.18) contrast(1.06)') {
  const t = document.createElement('canvas');
  t.width = layer.c.width;
  t.height = layer.c.height;
  const tc = t.getContext('2d');
  tc.filter = filter;
  tc.drawImage(layer.c, 0, 0);
  const c = layer.c.getContext('2d');
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'copy';
  c.drawImage(t, 0, 0);
  c.restore();
}

// Pen stroke in short chunks: pressure varies per chunk, and the lighter passes skip some chunks.
function penStroke(ctx, pts, closed, lw, color, alpha, r, allowGaps, gapP = ROUGH.gap) {
  const n = pts.length;
  const total = closed ? n + 1 : n;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  let i = 0;
  while (i < total - 1) {
    const len = 3 + Math.floor(r() * 5);
    const end = Math.min(total - 1, i + len);
    const skip = allowGaps && r() < gapP;
    if (!skip) {
      ctx.lineWidth = lw * (0.6 + r() * 0.8);
      ctx.globalAlpha = alpha * (0.8 + r() * 0.2);
      ctx.beginPath();
      for (let j = i; j <= end; j++) {
        const p = pts[j % n];
        j === i ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    i = end;
  }
  ctx.restore();
}

// Filled wash (offset: misregistered print look) + rough pen strokes.
export function shape(ctx, pts, o, r) {
  const {
    fill, stroke = INK, lw = 2, jit = 1, step = 12, closed = true,
    smoothed = false, wash = 2, passes = 2, alpha = 1,
  } = o;
  const S = o.style || ROUGH;
  const J = jit * S.jit;
  const base = smoothed ? pts : subdivide(pts, closed, step * 0.8);
  const trace = smoothed ? smooth : poly;
  if (fill) {
    const f = jitterPts(base, J * 0.8, r).map((p) => ({ x: p.x + wash * S.wash, y: p.y + wash * S.wash * 0.7 }));
    ctx.save();
    ctx.globalAlpha = alpha * 0.94;
    ctx.fillStyle = fill;
    ctx.beginPath();
    trace(ctx, f, closed);
    ctx.fill();
    ctx.restore();
  }
  if (stroke) {
    const sa = o.strokeAlpha ?? 1;
    for (let k = 0; k < passes + 1; k++) {
      const s = jitterPts(base, k === 0 ? J : J * 1.5, r);
      const w = (k === 0 ? lw : lw * 0.45) * S.lw;
      const a = (k === 0 ? 0.95 : k === 1 ? 0.6 : 0.3) * sa;
      if (smoothed) {
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = w;
        ctx.globalAlpha = a;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        trace(ctx, s, closed);
        ctx.stroke();
        ctx.restore();
      } else {
        penStroke(ctx, s, closed, w, stroke, a, r, k > 0, S.gap);
      }
    }
  }
}

// Speckle only the pixels already drawn on a layer, so washes feel printed rather than flat.
export function grainOver(layer, seed, amount = 1) {
  grainCtx(layer.ctx, layer.w, layer.h, seed, (7000 * amount) / (1600 * 1000));
}
export function grainCtx(ctx, w, h, seed, perPx) {
  const r = rng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < w * h * perPx; i++) {
    const dark = r() < 0.62;
    ctx.fillStyle = dark ? `rgba(43,33,24,${0.1 + r() * 0.22})` : `rgba(255,247,225,${0.1 + r() * 0.2})`;
    ctx.fillRect(r() * w, r() * h, 0.6 + r() * 1.5, 0.6 + r() * 1.5);
  }
  ctx.restore();
}

export function line(ctx, a, b, o, r) {
  shape(ctx, [a, b], { fill: null, closed: false, step: 14, jit: 0.7, passes: 1, ...o }, r);
}

export function hatch(ctx, pts, o, r) {
  const { angle = Math.PI / 4, gap = 6, lw = 0.9, color = INK, alpha = 0.5 } = o;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, d = Math.hypot(x1 - x0, y1 - y0);
  ctx.save();
  ctx.beginPath();
  poly(ctx, pts, true);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  for (let y = -d / 2; y < d / 2; y += gap * (0.8 + r() * 0.4)) {
    ctx.beginPath();
    ctx.moveTo(-d / 2, y + (r() - 0.5));
    ctx.quadraticCurveTo(0, y + (r() - 0.5) * 2.5, d / 2, y + (r() - 0.5));
    ctx.stroke();
  }
  ctx.restore();
}

export function stipple(ctx, pts, o, r) {
  const { density = 0.002, color = INK, alpha = 0.55, size = 1.2 } = o;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const n = Math.round((x1 - x0) * (y1 - y0) * density);
  ctx.save();
  ctx.beginPath();
  poly(ctx, pts, true);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const s = size * (0.5 + r() * 0.9);
    ctx.beginPath();
    ctx.arc(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function scallopVerts(lobes, r) {
  const v = [];
  for (let i = 0; i < lobes; i++) {
    v.push({ a: (i / lobes) * Math.PI * 2 + (r() - 0.5) * 0.45, k: 0.8 + r() * 0.42 });
  }
  return v;
}

export function scallopPath(ctx, cx, cy, rad, verts, bulge, r, jit = 0) {
  const n = verts.length;
  const P = (a, k) => ({
    x: cx + Math.cos(a) * rad * k + (r ? (r() - 0.5) * jit : 0),
    y: cy + Math.sin(a) * rad * k + (r ? (r() - 0.5) * jit : 0),
  });
  const s = P(verts[0].a, verts[0].k);
  ctx.moveTo(s.x, s.y);
  for (let i = 0; i < n; i++) {
    const v0 = verts[i];
    const v1 = verts[(i + 1) % n];
    const a1 = i === n - 1 ? v1.a + Math.PI * 2 : v1.a;
    const am = (v0.a + a1) / 2;
    const c = P(am, ((v0.k + v1.k) / 2) * bulge);
    const e = P(a1, v1.k);
    ctx.quadraticCurveTo(c.x, c.y, e.x, e.y);
  }
  ctx.closePath();
}

export function scallopShape(ctx, cx, cy, rad, verts, o, r) {
  const { fill, lw = 2, bulge = 1.4, wash = 3, stroke = INK, alpha = 1 } = o;
  if (fill) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    scallopPath(ctx, cx + wash * 1.4, cy + wash, rad, verts, bulge, r, 2.4);
    ctx.fill();
    ctx.restore();
  }
  if (stroke) {
    for (let k = 0; k < 3; k++) {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = (k ? lw * 0.4 : lw) * ROUGH.lw;
      ctx.globalAlpha = [1, 0.6, 0.3][k];
      if (k) ctx.setLineDash([14 + r() * 10, 3 + r() * 6]);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      scallopPath(ctx, cx, cy, rad, verts, bulge, r, 2.8 + k);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function catmull(pts, per = 20) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  out.push({ x: pts[n - 1][0], y: pts[n - 1][1] });
  return out;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeLayer(w, h, scale) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  return { c, ctx, w, h };
}
