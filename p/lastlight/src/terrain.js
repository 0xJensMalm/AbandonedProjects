// The land as geometry: a forest with the compound in a central clearing, a stream running
// north–south, a path west to the turbine and east to a second clearing (the way out).
// Headless data; how the ground looks is drawn in ground.js.
import { catmull } from './ink.js';

export const WORLD = { w: 3200, h: 2200 };
export const TILE = 20;
export const GW = WORLD.w / TILE;
export const GH = WORLD.h / TILE;
// The original 1600×1000 layout sits at this offset (px / tiles) in the bigger world.
export const OX = 800, OY = 600;
export const OT = { x: OX / TILE, y: OY / TILE };

export const CLEARING = { x: 1620, y: 1090, rx: 590, ry: 460 }; // the compound clearing (ellipse)
export const EAST = { x: 2960, y: 1150, r: 220 }; // the clearing where expeditions start

export const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- stream ----------
const SP = [[1060, -80], [1120, 180], [1080, 400], [1100, 560], [1140, 730], [1100, 920], [1090, 1070], [1090, 1160], [1090, 1240], [1150, 1390], [1135, 1530], [1160, 1660], [1210, 1850], [1170, 2050], [1210, 2290]];
const hwAt = (u) => 44 + 9 * Math.sin(u * 19 + 1);

export const stream = (() => {
  const c = catmull(SP, 26);
  const n = c.length;
  return c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)];
    const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const tx = (b.x - a.x) / tl, ty = (b.y - a.y) / tl;
    return { x: p.x, y: p.y, nx: -ty, ny: tx, hw: hwAt(i / (n - 1)) };
  });
})();
export const streamCum = stream.reduce((acc, s, i) => { acc.push(i ? acc[i - 1] + Math.hypot(s.x - stream[i - 1].x, s.y - stream[i - 1].y) : 0); return acc; }, []);
// stream y is monotonic, so a binary search finds the nearest sample
export function nearestByY(y) {
  let lo = 0, hi = stream.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; stream[m].y < y ? (lo = m) : (hi = m); }
  return Math.abs(stream[lo].y - y) < Math.abs(stream[hi].y - y) ? stream[lo] : stream[hi];
}
export const inWater = (x, y, m = 0) => { const s = nearestByY(y); return Math.abs(x - s.x) < s.hw + m; };

export const TURB = (() => { const s = nearestByY(1140); return { cx: s.x, cy: 1140, hw: s.hw, R: 25 }; })();

// ---------- paths ----------
const densePath = (pts) => catmull(pts, 14);
export const PATHS = {
  turbine: densePath([[1650, 1212], [1648, 1290], [1570, 1348], [1410, 1328], [1280, 1265], [1230, 1212], [1218, 1180]]),
  east: densePath([[1648, 1290], [1800, 1335], [2050, 1305], [2350, 1245], [2650, 1192], [2850, 1160], [2960, 1150], [3100, 1140], [3260, 1130]]),
};
function distToPolyline(x, y, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}
export const pathDist = (x, y) => Math.min(distToPolyline(x, y, PATHS.turbine), distToPolyline(x, y, PATHS.east));

// ---------- forest ----------
// 0 = open ground, 1 = thick woods. Clearings and paths are open, borders are dense.
export function forestDensity(x, y) {
  // a ragged ellipse: low-frequency wobble on the edge
  const wob = 0.1 * Math.sin(x * 0.0041 + 1.3) * Math.cos(y * 0.0053 + 0.4) + 0.06 * Math.sin((x + y) * 0.011);
  const e = Math.hypot((x - CLEARING.x) / CLEARING.rx, (y - CLEARING.y) / CLEARING.ry) + wob;
  // scattered trees just past the clearing edge, filling in steadily towards the borders
  let p = smoothstep(0.95, 1.1, e) * (0.12 + 0.78 * smoothstep(1.1, 2.4, e));
  const edge = Math.min(x, y, WORLD.w - x, WORLD.h - y);
  p = Math.max(p, 1 - smoothstep(160, 520, edge));
  p *= smoothstep(EAST.r, EAST.r + 140, Math.hypot(x - EAST.x, y - EAST.y));
  p *= smoothstep(32, 85, pathDist(x, y));
  if (inWater(x, y, 26)) p = 0;
  return p;
}

export function streamPolygon() {
  return [
    ...stream.map((s) => ({ x: s.x + s.nx * s.hw, y: s.y + s.ny * s.hw })),
    ...stream.map((s) => ({ x: s.x - s.nx * s.hw, y: s.y - s.ny * s.hw })).reverse(),
  ];
}
