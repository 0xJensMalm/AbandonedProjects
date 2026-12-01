// What upright things are made of: each object type, wall cell, roof and person is a short recipe of
// simple 3D shapes (boxes, rings, cones, domes, slabs) in world px (1 m ≈ 40 px), centred on the
// object's position and facing +y ("south") before its own rotation. stand.js projects, shades and
// inks them for whatever tilt and turn the camera has. Headless: no DOM.
//
// A face is { pts: [[x, y, z]…], c: colour, pat: surface pattern, center: the shape's middle (for
// outward normals), soft: smooth-shaded and inked only at the outline (with group), flat: lies on
// the ground }.
import { TYPES } from './types.js';
import { TILE } from './terrain.js';

export const STOVE_PIPE = [3.5, -3]; // where the stovepipe leaves the stove (model space), so the roof can put its pipe right above
export const DOOR_W = 30; // px: a door is half again as wide as its tile; the wall logs either side step back to make room
export const WALL_FULL = 80, WALL_CUT = 34, ROOF_RISE = 0.55, EAVE = 4; // px: walls with the roof on / off, roof pitch, overhang

// ---------- colour ----------
export const C = {
  ink: '#2a2622', wood: '#a9784a', woodL: '#c99b63', woodD: '#7a5434', log: '#8f6a43', logTop: '#b48857', logEnd: '#d9b27a',
  stone: '#a3a197', stoneL: '#bdbbb1', iron: '#4a4849', ironL: '#8a8a86', rust: '#b5543c', copper: '#b8743f',
  spruce: '#3b6439', spruce2: '#4c7a45', pine: '#45663a', birch: '#71904a', birch2: '#83a055', bark: '#6b4a32', birchBark: '#e6e0d2',
  leaf: '#6f9a48', leafTop: '#86b057', juniper: '#4d7045', scrub: '#6b8a46', scrub2: '#7a9750', lingon: '#5a7b47', soil: '#5b3f2a', fabric: '#efe6d2', blanket: '#5b84b1', burlap: '#b49a68', glass: '#a9c9dc',
  skin: '#e2b38f', hair: '#3a2a22', denim: '#3e4f6e', coat: '#c0563d', pack: '#5d7a45', roof: '#6b4b37', roofL: '#7d5a42',
  mustard: '#d1a536', moss: '#5d7a45', water: '#4f7a96',
};
const hex = (c) => (c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).slice(0, 3).map(Number));
export const shade = (c, k) => { const [r, g, b] = hex(c); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(r)},${f(g)},${f(b)})`; };
export const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// ---------- shapes ----------
const face = (pts, c, pat, center, extra) => ({ pts, c, pat, center, ...extra });
export function box({ x = 0, y = 0, z = 0, w, d, h, c, top, pat, topPat, sides }) {
  const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2, z0 = z, z1 = z + h, ctr = [x, y, z + h / 2];
  return [
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top || c, topPat, ctr),
    face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], (sides && sides.s) || c, (sides && sides.sPat) || pat, ctr),
    face([[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]], (sides && sides.n) || c, (sides && sides.nPat) || pat, ctr),
    face([[x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]], (sides && sides.e) || c, (sides && sides.ePat) || pat, ctr),
    face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], (sides && sides.w) || c, (sides && sides.wPat) || pat, ctr),
  ];
}
// a ring prism: cylinders, lumpy rocks (jit), tapering tops (rTop)
export function cyl({ x = 0, y = 0, z = 0, r, h, n = 10, c, top, rTop = r, jit = 0, seed = 1, pat, topPat, noTop = false }) {
  const q = rng(seed), ring = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 1 + (q() - 0.5) * 2 * jit; ring.push([Math.cos(a) * k, Math.sin(a) * k]); }
  const ctr = [x, y, z + h / 2], out = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    out.push(face([[x + a[0] * r, y + a[1] * r, z], [x + b[0] * r, y + b[1] * r, z], [x + b[0] * rTop, y + b[1] * rTop, z + h], [x + a[0] * rTop, y + a[1] * rTop, z + h]], c, pat, ctr));
  }
  if (!noTop) out.push(face(ring.map(([u, v]) => [x + u * rTop, y + v * rTop, z + h]), top || c, topPat, ctr));
  return out;
}
// spiky: drooping tips and tucked-in notches, like a tier of spruce boughs
export function cone({ x = 0, y = 0, z = 0, r, h, n = 9, c, seed = 1, jit = 0.08, spiky = false }) {
  const q = rng(seed), out = [], apex = [x + (q() - 0.5) * r * 0.06, y + (q() - 0.5) * r * 0.06, z + h], ctr = [x, y, z + h / 3];
  const ring = [], m = spiky ? n * 2 : n;
  for (let i = 0; i < m; i++) {
    const tip = !spiky || i % 2 === 0, a = (i / m) * Math.PI * 2 + q() * (spiky ? 0.08 : 0.2);
    const k = r * (tip ? 1 + (q() - 0.5) * 2 * jit : 0.62 + q() * 0.08), dz = spiky ? (tip ? -0.16 * h : 0.06 * h) : (q() - 0.5) * h * 0.05;
    ring.push([x + Math.cos(a) * k, y + Math.sin(a) * k, z + dz]);
  }
  for (let i = 0; i < m; i++) out.push(face([ring[i], ring[(i + 1) % m], apex], c, null, ctr));
  out.push(face([...ring].reverse(), shade(c, 0.7), null, ctr));
  return out;
}
// round lumps (rocks, bushes, canopies): two stacked rings with the same wobble, smooth-shaded, one outline
let groupSeq = 0;
export function dome({ x = 0, y = 0, z = 0, r, h, n = 11, jit = 0.2, seed = 1, c, top }) {
  const lower = cyl({ x, y, z, r, h: h * 0.5, rTop: r * 0.88, n, jit, seed, c, noTop: true });
  const group = ++groupSeq;
  return [...lower, ...cyl({ x, y, z: z + h * 0.5, r: r * 0.88, h: h * 0.5, rTop: r * 0.42, n, jit, seed, c, top: top || c })].map((f) => ({ ...f, soft: true, group, center: [x, y, z + h * 0.3] }));
}
// a slab given its four top corners: top and edges
export function slab(top, t, c, pat) {
  const bot = top.map(([x, y, z]) => [x, y, z - t]);
  const ctr = top.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4 - t / 2], [0, 0, 0]);
  const out = [face(top, c, pat, ctr)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; out.push(face([bot[i], bot[j], top[j], top[i]], shade(c, 0.85), null, ctr)); }
  return out;
}
export const flat = (pts2, z, c, pat) => [face(pts2.map(([x, y]) => [x, y, z]), c, pat, [0, 0, z - 1], { flat: true })];
// a direction through a point mapping R (for a fitting's facing, see fitting())
const dirOf = (R, v) => { const a = R([0, 0, 0]), b = R(v); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
// Small fittings on a big face (hinges, a lock) lose the back-to-front sort to it; marked as fittings that face
// direction n, they are drawn over it whenever that side is in view, and sorted normally from behind.
export const fitting = (faces, n = [0, 1, 0], lift = 6) => faces.map((f) => ({ ...f, liftN: n, lift }));
// turn a set of faces about the x axis through (y0, z0) (wheel paddles)
export function rotX(faces, a, y0, z0) {
  const c = Math.cos(a), s = Math.sin(a), R = ([x, y, z]) => [x, y0 + (y - y0) * c - (z - z0) * s, z0 + (y - y0) * s + (z - z0) * c];
  return faces.map((f) => ({ ...f, pts: f.pts.map(R), center: R(f.center), ...(f.liftN ? { liftN: dirOf(R, f.liftN) } : {}) }));
}
// turn a set of faces about the y axis through (x0, z0) (a diagonal brace on a door leaf)
export function rotY(faces, a, x0 = 0, z0 = 0) {
  const c = Math.cos(a), s = Math.sin(a), R = ([x, y, z]) => [x0 + (x - x0) * c + (z - z0) * s, y, z0 - (x - x0) * s + (z - z0) * c];
  return faces.map((f) => ({ ...f, pts: f.pts.map(R), center: R(f.center), ...(f.liftN ? { liftN: dirOf(R, f.liftN) } : {}) }));
}
// turn a set of faces about the vertical axis (pieces lying at an angle)
export function rotZ(faces, a, x0 = 0, y0 = 0) {
  const c = Math.cos(a), s = Math.sin(a), R = ([x, y, z]) => [x0 + (x - x0) * c - (y - y0) * s, y0 + (x - x0) * s + (y - y0) * c, z];
  return faces.map((f) => ({ ...f, pts: f.pts.map(R), center: R(f.center), ...(f.liftN ? { liftN: dirOf(R, f.liftN) } : {}) }));
}

// ---------- surface patterns ----------
export const LOGS = { k: 'lines', dir: 'v', n: 3, a: 0.5 };
export const planksV = (n, a = 0.4) => ({ k: 'lines', dir: 'u', n, a });
export const planksH = (n, a = 0.4) => ({ k: 'lines', dir: 'v', n, a });

// ---------- object models (rot 0, centred, front towards +y) ----------
const foot = (type) => { const s = TYPES[type].size || [1, 1]; return [s[0] * TILE, s[1] * TILE]; };
const legs = (w, d, h, c, inset = 2, t = 3) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([sx, sy]) => box({ x: sx * (w / 2 - inset - t / 2), y: sy * (d / 2 - inset - t / 2), w: t, d: t, h, c }));
const fill = (o) => (o.inv?.items || []).reduce((n, s) => n + (s.id === 'wood' ? s.qty : 0), 0);

export const MODELS = {
  crate: (o) => { const [w, d] = foot('crate'); return box({ w: w - 4, d: d - 4, h: 22, c: C.wood, top: C.woodL, pat: { k: 'cross' }, topPat: planksH(4) }); },
  box: (o) => { const [w, d] = foot('box'); return box({ w: w - 3, d: d - 3, h: 12, c: C.wood, top: C.woodL, pat: planksH(2), topPat: planksV(2) }); },
  chest: (o) => { const [w, d] = foot('chest'); return [...box({ w: w - 3, d: d - 3, h: 16, c: C.woodD, pat: planksH(2) }), ...box({ z: 16, w: w - 2, d: d - 2, h: 5, c: C.wood, top: C.woodL, topPat: planksV(4) }), ...box({ x: -w / 4, y: d / 2 - 1, z: 4, w: 3, d: 1, h: 16, c: C.iron }), ...box({ x: w / 4, y: d / 2 - 1, z: 4, w: 3, d: 1, h: 16, c: C.iron })]; },
  barrel: () => cyl({ r: 15, h: 34, n: 12, c: C.wood, top: C.water, pat: { k: 'lines', dir: 'v', n: 2, a: 0.6 } }),
  keg: () => cyl({ r: 8, h: 14, n: 10, c: C.wood, top: C.woodL, pat: { k: 'lines', dir: 'v', n: 1, a: 0.6 } }),
  bed: () => [
    ...box({ w: 38, d: 78, h: 12, c: C.woodD, top: C.wood }),
    ...box({ z: 12, w: 33, d: 72, h: 5, c: C.fabric }),
    ...box({ y: 10, z: 17, w: 35, d: 50, h: 3, c: C.blanket, topPat: { k: 'lines', dir: 'v', n: 3, a: 0.35 } }),
    ...box({ y: -27, z: 17, w: 26, d: 13, h: 5, c: '#f8f3e8' }),
    ...box({ y: -38, w: 38, d: 3, h: 28, c: C.woodD, pat: planksV(3) }),
  ],
  shelf: (o) => {
    const [w, d] = foot('shelf'), f = [...box({ w: w - 4, d: d - 4, h: 52, c: C.wood, top: C.woodL, pat: { k: 'lines', dir: 'v', n: 3, a: 0.6 } })];
    const jars = ['#c0563d', '#d1a536', '#6d8a4e', '#8a3d2c'];
    for (let i = 0; i < 5; i++) f.push(...cyl({ y: -d / 2 + 14 + i * 22, z: 52, r: 4, h: 8, n: 8, c: jars[i % 4] }));
    return f;
  },
  sacks: (o) => { const q = rng(o.seed || 3); return [[-9, -8], [9, -7], [0, 9]].flatMap(([x, y]) => dome({ x, y, r: 10, h: 16, n: 10, jit: 0.12, seed: Math.floor(q() * 1e6), c: C.burlap, top: '#c7ae7c' })); },
  lamp: (o) => [...box({ z: 44, w: 1, d: 1, h: 18, c: C.ink }), ...cone({ z: 38, r: 6, h: 6, n: 8, c: o.lit ? '#ffe3a0' : '#9a9690' }), ...cyl({ z: 34, r: 2.5, h: 4, n: 6, c: o.lit ? '#fff3c8' : '#d8d2c0' })],
  fusebox: () => [...box({ x: -8, z: 24, w: 4, d: 12, h: 16, c: C.iron, sides: { e: '#5a5856' } }), ...box({ x: -6, z: 30, w: 1, d: 6, h: 6, c: '#c7c2b2' })],
  junction: () => box({ x: -8, z: 30, w: 3, d: 8, h: 8, c: C.ironL }),
  switch: () => box({ x: -8, z: 24, w: 2, d: 5, h: 7, c: '#d8ccaa' }),
  logs: (o) => { const [w, d] = foot('logs'); return box({ w: w - 4, d: d - 4, h: 24, c: C.log, top: C.logTop, sides: { sPat: { k: 'rings', nu: 4, nv: 3 }, nPat: { k: 'rings', nu: 4, nv: 3 } }, topPat: { k: 'lines', dir: 'u', n: 6, a: 0.35 } }); },
  woodrack: (o) => {
    const [w, d] = foot('woodrack'), n = Math.min(12, Math.ceil(fill(o) / 3)), f = [];
    for (const x of [-w / 2 + 3, w / 2 - 3]) f.push(...box({ x, w: 4, d: d - 2, h: 30, c: C.woodD }));
    f.push(...box({ z: 2, w: w - 4, d: d - 4, h: 2, c: C.woodD }));
    if (n) f.push(...box({ z: 4, w: w - 12, d: d - 6, h: Math.max(3, (n / 12) * 24), c: C.log, top: C.logTop, sides: { sPat: { k: 'rings', nu: 6, nv: Math.max(1, Math.round(n / 4)) } } }));
    return f;
  },
  generator: (o) => { // a small roofed engine house: posts and a gable roof, the alternator and a belt pulley under it
    const [w, d] = foot('generator'), hw = w / 2 - 2, hd = d / 2 - 2, ze = 42, zr = 54;
    const f = [...box({ w: w - 4, d: d - 4, h: 5, c: C.woodD, top: C.wood, topPat: planksH(4) })];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) f.push(...box({ x: sx * (hw - 2), y: sy * (hd - 2), z: 5, w: 4, d: 4, h: ze - 5, c: C.woodD, top: C.wood }));
    f.push(...box({ x: -4, z: 5, w: 22, d: 18, h: 11, c: C.iron, top: C.ironL })); // the crankcase
    f.push(...box({ x: -6, z: 16, w: 8, d: 9, h: 6, c: C.iron, top: C.ironL }));
    if (!o.fix) f.push(...cyl({ x: 14, z: 5, r: 9, h: 15, n: 12, c: C.iron, top: C.copper, topPat: { k: 'rings', nu: 1, nv: 1, big: true } })); // the alternator
    f.push(...cyl({ x: -hw + 7, z: 5, r: 2, h: 25, n: 6, c: C.ironL }), ...cyl({ x: -hw + 7, z: 26, r: 7, h: 5, n: 12, c: C.woodD, top: C.wood, topPat: { k: 'rings', nu: 1, nv: 1, big: true } })); // shaft and belt pulley
    const x0 = -w / 2 - 2, x1 = w / 2 + 2, y0 = -d / 2 - 3, y1 = d / 2 + 3, shingles = { k: 'lines', dir: 'v', n: 4, a: 0.45 };
    f.push(...slab([[x0, y0, ze], [x1, y0, ze], [x1, 0, zr], [x0, 0, zr]], 3, C.roof, shingles), ...slab([[x1, y1, ze], [x0, y1, ze], [x0, 0, zr], [x1, 0, zr]], 3, C.roofL, shingles));
    f.push({ pts: [[-hw, -hd, ze], [-hw, hd, ze], [-hw, 0, zr - 2]], c: C.log, pat: null, center: [0, 0, ze] }, { pts: [[hw, hd, ze], [hw, -hd, ze], [hw, 0, zr - 2]], c: C.log, pat: null, center: [0, 0, ze] });
    return f;
  },
  cairn: () => {
    const f = [...dome({ x: -8, y: 6, r: 12, h: 14, seed: 4, c: C.stone, top: C.stoneL }), ...dome({ x: 8, y: 2, r: 10, h: 12, seed: 7, c: C.stone, top: C.stoneL }), ...dome({ x: 0, y: -8, r: 8, h: 18, seed: 9, c: C.stone, top: C.stoneL })];
    f.push(...box({ x: 2, y: -4, z: 0, w: 4, d: 4, h: 46, c: C.woodD }), ...box({ x: 12, y: -4, z: 34, w: 24, d: 2, h: 8, c: C.woodL, pat: planksH(1) }));
    return f;
  },
  fireplace: () => {
    const f = [], q = rng(11);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; f.push(...dome({ x: Math.cos(a) * 13, y: Math.sin(a) * 13, r: 6, h: 8, n: 8, jit: 0.15, seed: Math.floor(q() * 1e6), c: '#9d9a8c', top: '#b3b0a2' })); }
    f.push(...flat([[-9, -9], [9, -9], [9, 9], [-9, 9]], 1, '#3d3832'));
    return f;
  },
  stove: (o) => {
    const iron = '#4a4845', ironD = '#363532', P = 4.2; // pipe radius
    return [
      ...legs(15, 13, 5, ironD, 1, 2.5),
      ...box({ z: 5, w: 15, d: 13, h: 17, c: iron, top: '#4a4947', sides: { s: ironD } }),
      ...box({ z: 22, w: 16.5, d: 14.5, h: 2, c: '#4a4947', top: '#55534f' }), // hotplate rim
      ...cyl({ x: -2.5, y: 1, z: 24, r: 3.4, h: 0.6, n: 10, c: '#2c2b2a' }), // the lid ring
      ...box({ y: 6.6, z: 8, w: 10, d: 0.8, h: 10, c: '#2f2e2c' }), // firedoor
      ...box({ y: 7.1, z: 10.5, w: 7, d: 0.4, h: 2.2, c: o.lit ? '#ef8a3f' : '#262523' }), // the glow slot, alight while it burns
      ...box({ x: 4, y: 7.3, z: 13, w: 1.2, d: 1.2, h: 2, c: C.ironL }), // latch
      ...cyl({ x: STOVE_PIPE[0], y: STOVE_PIPE[1], z: 24, r: P, h: 40, n: 8, c: '#5a5853', top: ironD }), // the pipe, up to where the roof takes over
      ...cyl({ x: STOVE_PIPE[0], y: STOVE_PIPE[1], z: 40, r: P + 0.8, h: 1.4, n: 8, c: ironD }), // a damper collar
    ];
  },
  cellar: (o) => [...dome({ r: 27, h: 18, n: 14, jit: 0.08, seed: o.seed || 2, c: '#8a7350', top: '#9b8460' }), ...slab([[-10, -8, 19], [10, -8, 19], [10, 8, 16], [-10, 8, 16]], 2, C.wood, planksV(3))],
  battery: (o) => { const [w, d] = foot('battery'); return [...box({ w: w - 4, d: d - 4, h: 10, c: C.wood, pat: planksH(1) }), ...[-11, 0, 11].flatMap((y) => box({ y, z: 10, w: w - 8, d: 9, h: 6, c: '#3c3d3f', top: '#2c2d2f' }))]; },
  pole: () => [...cyl({ r: 4, h: 116, n: 8, c: C.woodD }), ...box({ z: 104, w: 34, d: 4, h: 4, c: C.wood }), ...[-13, 13].flatMap((x) => cyl({ x, z: 108, r: 2, h: 4, n: 6, c: '#e4d9bd' }))],
  workbench: (o) => { const [w, d] = foot('workbench'); return [...legs(w - 4, d - 4, 30, C.woodD), ...box({ z: 30, w: w - 4, d: d - 4, h: 4, c: C.wood, topPat: planksH(4) }), ...box({ x: -w / 2 + 10, z: 34, w: 10, d: 8, h: 8, c: C.iron }), ...box({ x: 6, y: -4, z: 34, w: 22, d: 3, h: 1, c: '#b9b6ae' })]; },
  radio: () => { // the hunters' set on a small side table: speaker cloth, a lit dial window, two knobs, a handle, a wire aerial
    const T = 22, Z = T + 2, knob = (x, r) => rotX(cyl({ x, y: 4.5, z: Z + 4, r, h: 1.4, n: 8, c: '#3a2a1e', top: '#5a4330' }), -Math.PI / 2, 4.5, Z + 4);
    return [
      ...legs(18, 15, T, C.woodD, 1.5, 2.5), ...box({ z: T, w: 19, d: 16, h: 2, c: C.wood, top: C.woodL, topPat: planksH(2) }),
      ...box({ z: Z, w: 17, d: 9, h: 1.5, c: '#4e321d' }), // plinth
      ...box({ z: Z + 1.5, w: 16, d: 8.5, h: 9.5, c: '#7a4f2e', top: '#8d5f38', sides: { s: '#6e4628' }, topPat: planksH(1) }),
      ...box({ x: -3.6, y: 4.3, z: Z + 2.8, w: 6.6, d: 0.6, h: 7, c: C.burlap, pat: { k: 'cross' } }), // speaker cloth
      ...box({ x: 3.9, y: 4.3, z: Z + 6.6, w: 6.4, d: 0.6, h: 3, c: '#e9d49a' }), // dial window
      ...box({ x: 3.4, y: 4.6, z: Z + 6.8, w: 0.5, d: 0.3, h: 2.6, c: '#b0301e' }), // needle
      ...knob(2, 1.5), ...knob(5.8, 1.1),
      ...[-5, 5].flatMap((x) => box({ x, z: Z + 11, w: 1.2, d: 1.2, h: 2.2, c: C.iron })), ...box({ z: Z + 13.2, w: 11.2, d: 1.4, h: 1, c: '#3a2a1e' }), // carry handle
      ...rotX(box({ x: -6.5, y: -3.2, z: Z + 11, w: 0.8, d: 0.8, h: 18, c: C.ironL }), 0.38, -3.2, Z + 11), // aerial rod
    ];
  },
  wreck: (o) => {
    const left = o.salvage ? o.salvage.length : 0, f = [];
    if (left) for (const [x, y] of [[-15, -24], [15, -24], [-15, 24], [15, 24]]) f.push(...box({ x, y, z: 0, w: 5, d: 13, h: 12, c: '#2a2826' }));
    f.push(...box({ z: 5, w: 32, d: 76, h: 15, c: left ? '#8c5642' : '#7a4a38', top: left ? '#9a5e48' : '#80503d' }));
    f.push(...box({ y: 4, z: 20, w: 28, d: 34, h: 12, c: left >= 2 ? '#8c5642' : '#3a332c', sides: { s: left ? C.glass : '#3a332c', n: left ? C.glass : '#3a332c', e: left >= 2 ? '#a3c0cc' : '#3a332c', w: left >= 2 ? '#a3c0cc' : '#3a332c' } }));
    if (left < 3) f.push(...slab([[-14, -36, 34], [14, -36, 34], [14, -24, 22], [-14, -24, 22]], 2, '#8c5642')); // the bonnet, propped open
    return f;
  },
  rubble: (o) => {
    const left = o.salvage ? o.salvage.length : 0, q = rng(o.seed || 5), f = [];
    for (let i = 0; i < 4 + left * 4; i++) f.push(...rotZ(box({ x: (q() - 0.5) * 34, y: (q() - 0.5) * 34, z: q() * 8, w: 22 + q() * 22, d: 5, h: 3, c: q() < 0.5 ? C.wood : C.woodD }), q() * Math.PI));
    if (left >= 2) f.push(...rotZ(box({ z: 6, w: 52, d: 7, h: 6, c: C.woodD }), 0.5));
    return f;
  },
  fence: (o) => {
    const [w] = foot('fence'), f = [];
    for (const x of [-w / 2 + 2, w / 2 - 2]) f.push(...box({ x, w: 5, d: 5, h: 36, c: C.woodD, top: shade(C.woodD, 1.25) }));
    for (const z of [14, 28]) f.push(...box({ z, y: 2, w: w, d: 2.5, h: 4, c: C.wood }));
    return f;
  },
  gate: (o) => gateModel(o, false),
  gatebell: (o) => gateModel(o, true),
  hide: (o) => { // a woven rug: an oat border, a slate line, a clay field with a pale diamond, fringe at both ends
    const [w, d] = foot('hide'), hw = w / 2 - 3, hd = d / 2 - 5, R = (k, z, c) => flat([[-hw * k, -hd * k], [hw * k, -hd * k], [hw * k, hd * k], [-hw * k, hd * k]], z, c), f = [];
    const inset = (m, z, c) => flat([[-hw + m, -hd + m], [hw - m, -hd + m], [hw - m, hd - m], [-hw + m, hd - m]], z, c);
    f.push(...R(1, 0.6, '#c0ae8c'), ...inset(3, 0.7, '#8c6c5a'), ...inset(5.5, 0.8, '#6f8088'), ...inset(7, 0.9, '#9a7863'));
    f.push(...flat([[0, -hd * 0.45], [hw * 0.55, 0], [0, hd * 0.45], [-hw * 0.55, 0]], 1.0, '#b9a483'), ...flat([[0, -hd * 0.25], [hw * 0.3, 0], [0, hd * 0.25], [-hw * 0.3, 0]], 1.1, '#8c6c5a'));
    for (let i = 0; i < 9; i++) for (const sy of [-1, 1]) f.push(...box({ x: -hw + 3 + i * ((hw * 2 - 6) / 8), y: sy * (hd + 1.8), w: 1.2, d: 3, h: 0.4, c: '#d6c8a8' }));
    return f;
  },
  rope: () => [...cyl({ r: 7, h: 3, n: 12, c: '#b9a272', top: '#cdb886', topPat: { k: 'rings', nu: 1, nv: 1, big: true } })],
  bell: () => { // two stakes, the cord between them and a brass bell hanging in the middle
    const [w] = foot('bell'), f = [];
    for (const x of [-w / 2 + 4, w / 2 - 4]) f.push(...box({ x, w: 3, d: 3, h: 14, c: C.woodD }));
    f.push(...box({ z: 11, w: w - 8, d: 1, h: 1, c: '#d8c79b' }));
    f.push(...cone({ z: 4, r: 3.5, h: 6, n: 8, c: C.mustard }));
    return f;
  },
  fishtrap: () => [...dome({ r: 8, h: 7, n: 10, jit: 0.1, seed: 3, c: '#a58a57', top: '#b89c66' }), ...box({ x: -10, w: 2, d: 2, h: 10, c: C.woodD }), ...box({ x: 10, w: 2, d: 2, h: 10, c: C.woodD })],
  stump: (o) => cyl({ r: Math.max(6, (o.r || 10) * 0.5), h: 8, n: 10, c: C.bark, top: C.logEnd, topPat: { k: 'rings', nu: 1, nv: 1, big: true } }),
  tree: (o) => treeModel(o),
  bush: (o) => bushModel(o),
};
function gateModel(o, bell) {
  const [w] = foot('gate'), f = [];
  for (const x of [-w / 2 + 2, w / 2 - 2]) f.push(...box({ x, w: 5, d: 5, h: 40, c: C.woodD, top: shade(C.woodD, 1.25) }));
  const leaf = box({ x: -w / 2 + 4 + (w - 8) / 2, y: 0, z: 4, w: w - 8, d: 2.5, h: 30, c: C.wood, pat: planksV(5) });
  f.push(...(o.visualOpen ? rotZ(leaf, -1.25, -w / 2 + 4, 0) : leaf));
  if (bell) f.push(...cyl({ x: w / 2 - 2, y: 4, z: 30, r: 3, h: 5, n: 8, c: C.mustard, rTop: 1.5 }));
  return f;
}

// ---------- bushes: juniper, scrub and lingonberry, in the trees' hand ----------
// Low growth under the trees: a few rough clumps rather than one smooth ball, in the forest's own greens.
export function bushKind(o) { return ['juniper', 'lingonberry', 'scrub'][(o.seed || 1) % 3]; } // by seed only: picking the berries never changes the shape
function bushModel(o) {
  const r = o.r || 22, q = rng(o.seed || 5), kind = bushKind(o), f = [];
  const berries = (reach, z0, z1) => { for (let i = 0; i < 9; i++) { const a = q() * 6.28, rr = q() * r * reach; f.push(...cyl({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, z: r * (z0 + q() * (z1 - z0)), r: 1.6, h: 1.4, n: 6, c: '#b8323a' })); } }; // red dots in the green, where you can see them
  if (kind === 'juniper') { // two or three short spiky spires, like a spruce that never grew up
    const n = 2 + Math.floor(q() * 2);
    for (let i = 0; i < n; i++) {
      const a = q() * 6.28, d = i ? r * (0.3 + q() * 0.2) : 0;
      f.push(...cone({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: r * (0.6 - i * 0.08), h: r * (1.25 - i * 0.22), n: 6, spiky: true, jit: 0.2, c: i % 2 ? C.spruce2 : C.juniper, seed: Math.floor(q() * 1e6) }));
    }
    if (o.berries) berries(0.3, 0.3, 0.6);
    return f;
  }
  const lingon = kind === 'lingonberry', n = lingon ? 6 + Math.floor(q() * 3) : 3 + Math.floor(q() * 2), low = lingon ? 0.7 : 1; // loose clumps; lingonberry is a low, bumpy mat of many small ones
  for (let i = 0; i < n; i++) {
    const a = q() * 6.28, d = i ? r * (0.25 + q() * (lingon ? 0.45 : 0.35)) : 0, rr = r * (lingon ? (i ? 0.22 + q() * 0.1 : 0.34) : i ? 0.32 + q() * 0.16 : 0.5);
    const c = lingon ? C.lingon : i % 2 ? C.scrub : C.scrub2;
    const x = Math.cos(a) * d, y = Math.sin(a) * d, h = rr * (0.9 + q() * 0.4) * low * (i ? 1 : 1.25), seed = Math.floor(q() * 1e6);
    f.push(...(kind === 'scrub' // leafy mounds with ragged edges, like the spruce boughs; lingonberry stays a low rounded mat
      ? cone({ x, y, z: h * 0.15, r: rr * 1.15, h, n: 7, spiky: true, jit: 0.15, c, seed })
      : dome({ x, y, r: rr, h, n: 9, jit: 0.32, seed, c, top: shade(c, 1.12) })));
  }
  if (o.berries) { if (lingon) berries(0.6, 0.12, 0.22); else berries(0.5, 0.25, 0.5); }
  return f;
}

// ---------- trees: spruce, pine and birch, chosen by seed ----------
export function treeKind(o) { const k = (o.seed || 1) % 20; return k < 12 ? 'spruce' : k < 16 ? 'birch' : 'pine'; }
function treeModel(o) {
  const r = o.r || 60, q = rng(o.seed || 3), kind = treeKind(o), f = [];
  if (kind === 'spruce') {
    f.push(...cyl({ r: r * 0.09, h: r * 0.5, n: 7, c: C.bark }));
    const tiers = [[1, 1.25, 0.3], [0.78, 1.15, 0.95], [0.56, 1.0, 1.6], [0.32, 0.85, 2.2]];
    tiers.forEach(([rr, hh, zz], i) => f.push(...cone({ r: r * rr, h: r * hh, z: r * zz, n: 8, spiky: true, jit: 0.12, c: i % 2 ? C.spruce2 : C.spruce, seed: Math.floor(q() * 1e6) })));
  } else if (kind === 'pine') {
    f.push(...cyl({ r: r * 0.08, h: r * 1.7, n: 7, c: '#7a4e34', rTop: r * 0.05 }));
    for (let i = 0; i < 3; i++) { const a = q() * 6.28, d = r * (0.15 + q() * 0.25); f.push(...dome({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: r * (1.35 + i * 0.25), r: r * (0.55 - i * 0.1), h: r * 0.45, n: 10, jit: 0.25, seed: Math.floor(q() * 1e6), c: C.pine, top: shade(C.pine, 1.15) })); }
  } else {
    f.push(...cyl({ r: r * 0.07, h: r * 1.1, n: 7, c: C.birchBark, pat: { k: 'lines', dir: 'v', n: 4, a: 0.7 } }));
    for (let i = 0; i < 7; i++) { const a = q() * 6.28, d = r * (0.12 + q() * 0.38); f.push(...dome({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: r * (0.7 + q() * 0.6), r: r * (0.28 + q() * 0.14), h: r * 0.42, n: 9, jit: 0.38, seed: Math.floor(q() * 1e6), c: i % 3 ? C.birch : C.birch2, top: shade(i % 3 ? C.birch : C.birch2, 1.1) })); } // many small ragged clumps: a loose crown, not a ball
  }
  return f;
}

// ---------- wall cells ----------
// How tall a wall cell stands: full under a roof that is showing, otherwise cut low so you can see in;
// a wall in ruins (poor condition) stands at a broken, uneven height.
export function wallHeight(world, tx, ty, c, roofOn) {
  const roofed = world.derived.roofTiles, k = (x, y) => `${x},${y}`;
  if (roofOn && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => roofed.has(k(tx + dx, ty + dy)))) return WALL_FULL;
  if ((c.cond ?? 100) < 40) return 10 + ((c.seed || 0) % 23);
  return WALL_CUT;
}
// kind wall / door / window; along: the wall runs east–west (else north–south); h: wall height
// A wall piece that knows its neighbours (nb: {n, e, s, w}): faces against a neighbour are left out and
// the edges it shares with one are not inked, so a run of cells reads as one wall.
function wallBox({ x = 0, y = 0, z, w, d, h, c, top, pat, nb }) {
  const f = box({ x, y, z, w, d, h, c, top, pat });
  const [tp, s, n, e, wf] = f;
  // edges are numbered from each face's first point; see box()
  tp.skip = [nb.n ? 0 : -1, nb.e ? 1 : -1, nb.s ? 2 : -1, nb.w ? 3 : -1];
  s.skip = [nb.e ? 1 : -1, nb.w ? 3 : -1];
  n.skip = [nb.w ? 1 : -1, nb.e ? 3 : -1];
  e.skip = [nb.n ? 1 : -1, nb.s ? 3 : -1];
  wf.skip = [nb.s ? 1 : -1, nb.n ? 3 : -1];
  return [tp, ...(nb.s ? [] : [s]), ...(nb.n ? [] : [n]), ...(nb.e ? [] : [e]), ...(nb.w ? [] : [wf])];
}
export function cellModel(kind, along, h, { open = false, locked = false, bp = false, nb = {}, nd = {} } = {}) {
  const T = TILE, t = 9; // a log wall about 22 cm thick
  if (kind === 'door') { const f = doorModel(h, { open, locked, bp }); return along ? f : rotZ(f, Math.PI / 2); }
  const w = along ? T : t, d = along ? t : T;
  const c = bp ? '#7fb0dd' : C.log, top = bp ? '#a8cdeb' : C.logTop;
  // a straight run carries on through its neighbours; a corner or end post fills the whole tile so runs meet
  const corner = (nb.n || nb.s) && (nb.e || nb.w);
  // a door next door is wider than its tile: step this piece back on that side
  const cut = (DOOR_W - T) / 2, ce = nd.e ? cut : 0, cw = nd.w ? cut : 0, cs = nd.s ? cut : 0, cn = nd.n ? cut : 0;
  const W = (corner ? Math.max(w, t) : w) - (along && !corner ? ce + cw : 0), Dd = (corner ? Math.max(d, t) : d) - (!along && !corner ? cs + cn : 0);
  const ox = along && !corner ? (cw - ce) / 2 : 0, oy = !along && !corner ? (cn - cs) / 2 : 0;
  const log = (z, hh, cc = c) => wallBox({ x: ox, y: oy, z, w: corner ? t : W, d: corner ? t : Dd, h: hh, c: cc, top, pat: bp ? null : { k: 'lines', dir: 'v', n: Math.max(1, Math.round(hh / 11)), a: 0.5 }, nb: corner ? nb : along ? { e: nb.e && !nd.e, w: nb.w && !nd.w } : { n: nb.n && !nd.n, s: nb.s && !nd.s } }).concat(corner ? cornerArms(z, hh, cc, top, nb, t, nd) : []);
  if (kind === 'wall') return log(0, h);
  // window
  const sill = Math.min(h, 28), f = [...log(0, sill)];
  if (h > sill) { const top2 = Math.min(h, 62); f.push(...box({ x: ox, y: oy, z: sill, w: along ? W : 3, d: along ? 3 : Dd, h: top2 - sill, c: bp ? '#a8cdeb' : C.glass, top: '#cfe2ec' })); if (h > top2) f.push(...log(top2, h - top2)); }
  return f;
}

// A door, built facing south (an east–west wall): a casing of two posts that stand a little proud of the logs,
// a lintel at full height, a stone threshold, and a ledged-and-braced plank leaf on strap hinges with a ring
// pull. Locked, a hasp and a padlock hang on the latch side. Open, the leaf swings in on its hinge.
export function doorModel(h, { open = false, locked = false, bp = false } = {}) {
  const t = 9, DW = DOOR_W, fw = 4, cas = t + 3, f = [];
  const wood = bp ? '#a8cdeb' : C.woodL, dark = bp ? '#7fb0dd' : C.woodD, iron = bp ? '#7fb0dd' : '#3a3936';
  for (const sx of [-1, 1]) f.push(...box({ x: sx * (DW / 2 - fw / 2), w: fw, d: cas, h, c: dark, top: C.wood, pat: planksV(1) }));
  if (h >= 60) f.push(...box({ z: 62, w: DW, d: cas, h: 4, c: dark, top: C.wood }), ...(h > 66 ? box({ z: 66, w: DW - 2, d: t, h: h - 66, c: C.log, top: C.logTop, pat: { k: 'lines', dir: 'v', n: 1, a: 0.5 } }) : []));
  const LW = DW - 2 * fw, leafH = Math.min(h, 60), th = 4, ly = 1.5; // the leaf sits towards the outside face
  f.push(...box({ y: 0, w: LW + 1, d: cas + 1, h: 2, c: C.stoneL, top: '#cbc8bd' })); // threshold
  const fy = ly + th / 2; // the leaf's outside face
  let leaf = box({ y: ly, z: 2, w: LW, d: th, h: leafH - 2, c: wood, top: C.wood, pat: planksV(5) });
  const bz = [leafH * 0.2, leafH * 0.78];
  for (const z of bz) leaf.push(...fitting(box({ y: fy + 0.6, z, w: LW - 2, d: 1.2, h: 3.2, c: dark }), [0, 1, 0], 4)); // ledges
  const dx = LW - 6, dz = bz[1] - bz[0] - 3.2, len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
  leaf.push(...fitting(rotY(box({ y: fy + 0.6, z: (bz[0] + bz[1] + 3.2) / 2 - 1.4, w: len, d: 1.2, h: 2.8, c: dark }), -ang, 0, (bz[0] + bz[1] + 3.2) / 2), [0, 1, 0], 4)); // the brace, rising from the hinge side
  for (const z of bz) leaf.push(...fitting([...box({ x: -LW / 2 + 4.5, y: fy + 1.4, z: z + 0.6, w: 9, d: 0.6, h: 2, c: iron }), ...box({ x: -LW / 2 + 0.5, y: fy + 1, z: z - 0.5, w: 1.6, d: 1.4, h: 4.2, c: iron })])); // strap hinges and their knuckles
  const hx = LW / 2 - 3, hz = leafH * 0.48;
  leaf.push(...fitting([...box({ x: hx, y: fy + 1.2, z: hz, w: 2.2, d: 1, h: 2.2, c: iron }), ...rotX(cyl({ x: hx, y: fy + 1.7, z: hz - 1.6, r: 1.9, h: 0.6, n: 8, c: iron }), Math.PI / 2, fy + 1.7, hz - 1.6)])); // ring pull
  if (locked) {
    leaf.push(...fitting(box({ x: hx - 0.5, y: fy + 1.2, z: hz + 6, w: 6, d: 0.8, h: 2.2, c: iron }))); // the hasp, over onto the post
    f.push(...fitting(box({ x: DW / 2 - fw / 2, y: cas / 2 + 0.4, z: hz + 6, w: 2.2, d: 1, h: 2.2, c: iron }))); // staple
    f.push(...fitting(box({ x: DW / 2 - fw / 2, y: cas / 2 + 1.6, z: hz + 0.6, w: 5, d: 2.6, h: 5, c: bp ? '#7fb0dd' : C.mustard, top: '#e2bc55' }), [0, 1, 0], 8)); // padlock body
    f.push(...fitting(rotX(cyl({ x: DW / 2 - fw / 2, y: cas / 2 + 1.6, z: hz + 5.6, r: 1.8, h: 0.9, n: 8, c: C.ironL }), Math.PI / 2, cas / 2 + 1.6, hz + 5.6), [0, 1, 0], 8)); // shackle
  } else leaf.push(...fitting(box({ x: hx + 1.5, y: fy + 0.9, z: hz + 6, w: 4, d: 0.8, h: 1.4, c: dark }))); // a plain wooden latch bar
  if (open) leaf = rotZ(leaf, 1.35, -LW / 2, ly - th / 2); // swung in on its hinge
  f.push(...leaf);
  return f;
}

// a corner: the square post plus short arms out to each neighbour, so the logs run into it
function cornerArms(z, hh, c, top, nb, t, nd = {}) {
  const T = TILE, cut = (DOOR_W - T) / 2, arm = [], pat = { k: 'lines', dir: 'v', n: Math.max(1, Math.round(hh / 11)), a: 0.5 };
  const L0 = (T - t) / 2, Le = L0 - (nd.e ? cut : 0), Lw = L0 - (nd.w ? cut : 0), Ls = L0 - (nd.s ? cut : 0), Ln = L0 - (nd.n ? cut : 0);
  if (nb.e && Le > 0.3) arm.push(...wallBox({ x: t / 2 + Le / 2, z, w: Le, d: t, h: hh, c, top, pat, nb: { w: true, e: !nd.e } }));
  if (nb.w && Lw > 0.3) arm.push(...wallBox({ x: -t / 2 - Lw / 2, z, w: Lw, d: t, h: hh, c, top, pat, nb: { w: !nd.w, e: true } }));
  if (nb.s && Ls > 0.3) arm.push(...wallBox({ y: t / 2 + Ls / 2, z, w: t, d: Ls, h: hh, c, top, pat, nb: { n: true, s: !nd.s } }));
  if (nb.n && Ln > 0.3) arm.push(...wallBox({ y: -t / 2 - Ln / 2, z, w: t, d: Ln, h: hh, c, top, pat, nb: { n: !nd.n, s: true } }));
  return arm;
}

// ---------- roofs: a gable over a rectangle of tiles ----------
// rect in world px; the ridge runs along the longer side. Returns faces in world coordinates.
export function roofModel(R, eave = WALL_FULL) {
  const x0 = R.x - EAVE, x1 = R.x + R.w + EAVE, y0 = R.y - EAVE, y1 = R.y + R.h + EAVE;
  const alongX = R.w >= R.h, half = (alongX ? R.h : R.w) / 2 + EAVE, rise = half * ROOF_RISE, zr = eave + rise, ze = eave - 2;
  const shingles = { k: 'lines', dir: 'v', n: Math.max(3, Math.round(half / 9)), a: 0.45 };
  if (alongX) {
    const ym = R.y + R.h / 2;
    return [
      ...slab([[x0, y0, ze], [x1, y0, ze], [x1, ym, zr], [x0, ym, zr]], 3, C.roof, shingles),
      ...slab([[x1, y1, ze], [x0, y1, ze], [x0, ym, zr], [x1, ym, zr]], 3, C.roofL, shingles),
      { pts: [[R.x, R.y, eave], [R.x, R.y + R.h, eave], [R.x, ym, zr - 2]], c: C.log, pat: null, center: [R.x + R.w / 2, ym, eave] },
      { pts: [[R.x + R.w, R.y + R.h, eave], [R.x + R.w, R.y, eave], [R.x + R.w, ym, zr - 2]], c: C.log, pat: null, center: [R.x + R.w / 2, ym, eave] },
    ];
  }
  const xm = R.x + R.w / 2;
  return [
    ...slab([[x0, y1, ze], [x0, y0, ze], [xm, y0, zr], [xm, y1, zr]], 3, C.roof, shingles),
    ...slab([[x1, y0, ze], [x1, y1, ze], [xm, y1, zr], [xm, y0, zr]], 3, C.roofL, shingles),
    { pts: [[R.x + R.w, R.y, eave], [R.x, R.y, eave], [xm, R.y, zr - 2]], c: C.log, pat: null, center: [xm, R.y + R.h / 2, eave] },
    { pts: [[R.x, R.y + R.h, eave], [R.x + R.w, R.y + R.h, eave], [xm, R.y + R.h, zr - 2]], c: C.log, pat: null, center: [xm, R.y + R.h / 2, eave] },
  ];
}

// where the roof surface is over (x, y), and a stovepipe standing up through it there
export function roofZ(R, x, y, eave = WALL_FULL) {
  const alongX = R.w >= R.h, half = (alongX ? R.h : R.w) / 2 + EAVE, rise = half * ROOF_RISE, zr = eave + rise;
  const off = alongX ? Math.abs(y - (R.y + R.h / 2)) : Math.abs(x - (R.x + R.w / 2));
  return zr - (off / half) * (rise + 2);
}
export function roofPipe(R, x, y, eave = WALL_FULL) {
  const z = roofZ(R, x, y, eave) - 3, top = Math.max(z, eave + (R.w >= R.h ? R.h : R.w) / 2 * ROOF_RISE) + 22;
  return [
    ...cyl({ x, y, z: z - 1, r: 7.5, h: 3, n: 10, c: '#6d6a64', top: '#7d7a73' }), // flashing
    ...cyl({ x, y, z, r: 4.5, h: top - z, n: 9, c: '#5a5853', top: '#1f1e1d' }),
    ...cyl({ x, y, z: top - 6, r: 5.4, h: 1.6, n: 9, c: '#46443f' }), // a joint
    ...[-3.2, 3.2].flatMap((dx) => box({ x: x + dx, y, z: top, w: 1, d: 1, h: 3.5, c: '#2c2b2a' })), // cap stays
    ...cyl({ x, y, z: top + 3.5, r: 9, rTop: 1.5, h: 5, n: 10, c: '#6d6a64', top: '#6d6a64' }), // rain cap
  ];
}

// ---------- people ----------
// pose: { walk: phase 0..1 or null, asleep, tool: held item id, coat, pack }
export function personModel({ walk = null, asleep = false, tool = null, coat = C.coat, pack = true, hair = C.hair, hat = null, pants = C.denim, shoes = null } = {}) {
  if (asleep) return [ // lying on the bed: blanket, head on the pillow
    ...box({ y: 6, z: 18, w: 22, d: 46, h: 6, c: shade(coat, 0.9) }),
    ...cyl({ y: -24, z: 20, r: 6, h: 7, n: 9, c: C.skin }), ...cyl({ y: -26, z: 23, r: 6.3, h: 4, n: 9, c: hair }),
  ];
  const sw = walk == null ? 0 : Math.sin(walk * Math.PI * 2) * 5;
  const f = [
    ...box({ x: -4, y: sw, w: 6, d: 7, h: 30, c: pants }), ...box({ x: 4, y: -sw, w: 6, d: 7, h: 30, c: pants }),
    ...box({ z: 30, w: 18, d: 11, h: 25, c: coat }),
    ...box({ x: -11, y: -sw * 0.6, z: 34, w: 4.5, d: 5, h: 21, c: shade(coat, 0.9) }), ...box({ x: 11, y: sw * 0.6, z: 34, w: 4.5, d: 5, h: 21, c: shade(coat, 0.9) }),
    ...cyl({ z: 55, r: 5.5, h: 10, n: 9, c: C.skin }), ...(hat ? [...cyl({ z: 61, r: 6.5, h: 5, n: 9, c: hat, rTop: 5.6 }), ...cyl({ z: 65.5, r: 2, h: 2, n: 7, c: shade(hat, 1.25) })] : cyl({ y: -1, z: 63, r: 6, h: 4, n: 9, c: hair, rTop: 5 })),
  ];
  if (shoes) f.push(...box({ x: -4, y: sw + 1, z: 0, w: 7, d: 10, h: 5, c: shoes }), ...box({ x: 4, y: -sw + 1, z: 0, w: 7, d: 10, h: 5, c: shoes }));
  if (pack) f.push(...box({ y: -9, z: 33, w: 14, d: 7, h: 19, c: C.pack }));
  if (tool) f.push(...box({ x: 12, y: 6 + sw * 0.6, z: 30, w: 2, d: 14, h: 2, c: C.woodD }), ...box({ x: 12, y: 13 + sw * 0.6, z: 28, w: 5, d: 3, h: 5, c: '#8d8f93' }));
  return f;
}

// ---------- the turbine wheel (animated) ----------
export function wheelModel(o, angle) {
  const L = o.hw + 8, R = 25, f = [];
  for (const s of [-1, 1]) for (const y of [-9, 9]) f.push(...box({ x: s * (o.hw + 12), y, w: 8, d: 6, h: 32, c: C.woodD, top: C.wood })); // bearing posts on both banks
  f.push(...box({ z: 24, w: (L + 10) * 2, d: 4, h: 4, c: C.ink }), ...box({ x: o.hw + 24, z: 24, w: 14, d: 4, h: 4, c: C.ink })); // the axle runs out past the east post to the belt pulley
  const N = 8;
  for (let i = 0; i < N; i++) {
    if (o.fix && i % 3) continue; // smashed: only a few paddles left on the hub
    f.push(...rotX(box({ y: 0, z: 26 + R / 2 + 2, w: (L - 6) * 2, d: 3, h: R - 4, c: C.wood, pat: planksH(1) }), angle + (i / N) * Math.PI * 2, 0, 26));
  }
  // two rims of short curved segments with spokes, iron-banded, turning with the paddles
  for (let i = 0; i < 10; i++) f.push(...rotX(box({ x: o.hw + 25, y: 0, z: 26 + 5, w: 7, d: 3.4, h: 2, c: C.woodD, top: C.wood }), angle + (i / 10) * Math.PI * 2, 0, 26)); // belt pulley
  const M = 14, seg = (2 * Math.PI * R) / M + 1;
  for (const sx of [-1, 1]) {
    const x = sx * (L - 4);
    for (let i = 0; i < M; i++) f.push(...rotX(box({ x, y: 0, z: 26 + R, w: 5, d: seg, h: 3, c: C.woodD, top: C.iron }), angle + (i / M) * Math.PI * 2, 0, 26));
    for (let i = 0; i < 4; i++) f.push(...rotX(box({ x, y: 0, z: 26 + R / 2, w: 3, d: 3, h: R, c: C.woodD }), angle + (i / 4) * Math.PI * 2 + 0.4, 0, 26));
    f.push(...rotX(cyl({ x, z: 26 - 4, r: 4, h: 8, n: 8, c: C.ironL }), 0, 0, 26));
  }
  return f;
}

// ---------- the belt from the wheel's pulley to the turbine house (world coordinates, animated) ----------
// Two flat runs (out and back) with darker cleats that crawl along them as the wheel turns.
export function beltModel(a, b, phase) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, f = [];
  const n = Math.max(3, Math.round(len / 14));
  [[-1, 1], [1, -1]].forEach(([side, dir]) => {
    const rx = cx - Math.sin(ang) * side * 4, ry = cy + Math.cos(ang) * side * 4, run = box({ x: rx, y: ry, z: 29, w: len, d: 2.4, h: 1.6, c: '#3a342e', top: '#4a443b' });
    for (let i = 0; i < n; i++) { const t = (((i / n + dir * phase) % 1) + 1) % 1; run.push(...box({ x: rx + (t - 0.5) * len, y: ry, z: 30.6, w: 3, d: 3.2, h: 0.8, c: '#6b5a44' })); }
    f.push(...rotZ(run, ang, rx, ry));
  });
  return f;
}

// ---------- crops: a plant per plot tile, growing in a few stages ----------
// sick: 0 well, 1 struggling (paler, yellowing), 2 dying (brown and drooping) — the garden shows its health
const SICK = [null, '#c9ad48', '#8a6a3a'];
const mixHex = (a, b, k) => { const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0')).join('')}`; };
export function cropModel(crop, stage, seed, sick = 0) {
  const q = rng(seed), g = (stage + 1) / 5, f = [];
  const leaf = (c) => (sick ? mixHex(c, SICK[sick], sick === 1 ? 0.6 : 0.85) : c), droop = sick === 2 ? 0.7 : sick === 1 ? 0.9 : 1;
  if (crop === 'bean') { // a cane and a climbing plant
    f.push(...box({ w: 1.5, d: 1.5, h: 10 + 22 * g, c: C.woodD }));
    f.push(...cone({ r: 3 + 4 * g, h: (6 + 20 * g) * droop, n: 7, jit: 0.3, seed: Math.floor(q() * 1e6), c: leaf('#5a9a44') }));
  } else if (crop === 'turnip') { // a rosette of upright leaves, the root's shoulder showing when ready
    f.push(...dome({ r: 2.5 + 4 * g, h: (3 + 7 * g) * droop, n: 8, jit: 0.4, seed: Math.floor(q() * 1e6), c: leaf('#5c9a40'), top: leaf('#76b04e') }));
    if (stage >= 4) f.push(...cyl({ r: 3, h: 2.5, n: 8, c: '#d9cfe0' }));
  } else if (crop === 'cress') { // a low, dark, close mat
    f.push(...dome({ r: 3.5 + 5 * g, h: (1.5 + 3 * g) * droop, n: 9, jit: 0.35, seed: Math.floor(q() * 1e6), c: leaf('#3f7a36'), top: leaf('#5a9440') }));
  } else if (crop === 'flax') { // a few thin stalks, blue flowers on top late on
    const hh = (6 + 22 * g) * droop;
    f.push(...cone({ r: 2 + 2.5 * g, h: hh, n: 6, jit: 0.25, seed: Math.floor(q() * 1e6), c: leaf('#8aa456') }));
    if (stage >= 3) for (let i = 0; i < 3; i++) { const a = q() * 6.28; f.push(...cyl({ x: Math.cos(a) * 2, y: Math.sin(a) * 2, z: hh * 0.8, r: 1.4, h: 1, n: 5, c: sick === 2 ? '#8a7a5a' : '#7a9ad0' })); }
  } else { // potatoes: a low leafy mound
    f.push(...dome({ r: 3 + 5 * g, h: (3 + 8 * g) * droop, n: 9, jit: 0.25, seed: Math.floor(q() * 1e6), c: leaf('#5f9a44'), top: leaf('#78b552') }));
    if (stage >= 4 && sick < 2) for (let i = 0; i < 3; i++) { const a = q() * 6.28; f.push(...cyl({ x: Math.cos(a) * 3, y: Math.sin(a) * 3, z: 3 + 8 * g, r: 1, h: 1, n: 6, c: '#f1ece0' })); } // flowers
  }
  return f;
}

// Which object types stand up (get a 3D model); the rest lie flat and keep their top-down drawing.
export const hasModel = (type) => !!MODELS[type];
