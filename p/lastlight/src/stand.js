// The stand-up layer: everything with height (objects, walls, roofs, people, the wheel), from the 3D
// models in models.js, projected for the camera's tilt and turn, shaded in three flat cel steps
// (smoothly for round things), inked, and sorted back to front each frame.
// Static models are drawn once into sprites per camera angle, sun bearing and zoom step and reused;
// people, the wheel and roofs are drawn straight from their faces. Also answers "what is under the
// pointer" for anything it drew.
import { TYPES } from './types.js';
import { ITEMS } from './items.js';
import { TILE } from './terrain.js';
import { key, unkey, built } from './world.js';
import { MODELS, cellModel, roofModel, roofPipe, STOVE_PIPE, personModel, wheelModel, beltModel, cropModel, wallHeight, WALL_FULL, shade, C } from './models.js';
import { createFigures, PX_PER_M } from './figure.js';
import { SPEEDS } from './clock.js';

// ---------- vectors ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const bilinear = (p, u, v) => lerp3(lerp3(p[0], p[1], u), lerp3(p[3], p[2], u), v);
export function hull(pts) {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of s) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of s.reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

// Turn local faces by a model's rotation and place them; give each an outward normal and a middle.
function place(faces, rot = 0, ox = 0, oy = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), T = ([x, y, z]) => [ox + x * c - y * s, oy + x * s + y * c, z];
  return faces.map((f) => {
    const pts = f.pts.map(T), ctr = T(f.center);
    const liftN = f.liftN && sub(T(f.liftN), T([0, 0, 0]));
    let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    const mid = pts.reduce((m, p) => [m[0] + p[0] / pts.length, m[1] + p[1] / pts.length, m[2] + p[2] / pts.length], [0, 0, 0]);
    if (f.flat) n = [0, 0, 1]; else if (dot(n, sub(mid, ctr)) < 0) n = [-n[0], -n[1], -n[2]];
    return { ...f, pts, n, mid, ...(liftN ? { liftN } : {}) };
  });
}

// ---------- light ----------
// bearing: the compass direction the light comes from (0 north, π/2 east); about 50° high
export const lightFrom = (bearing) => norm([Math.sin(bearing) * 0.8, -Math.cos(bearing) * 0.8, 0.95]);
// Made things are lit like a graphic novel (as the people in figure.js): lit or in shadow, nothing between; the shadow
// cool and hatched, and the faces turned furthest from the light gone almost black. Nature keeps the soft steps.
const cool = (c) => { const m = c.match(/\d+/g) || []; const h = c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : m.slice(0, 3).map(Number); return `rgb(${Math.round(h[0] * 0.56)},${Math.round(h[1] * 0.54)},${Math.round(h[2] * 0.67)})`; };
function toneGN(c, n, L, soft) {
  const k = dot(n, L);
  if (n[2] > 0.8) return { fill: shade(c, k > -0.2 ? 1.06 : 0.9), lvl: 0 }; // tops catch the light
  if (k > (soft ? 0.05 : 0.12)) return { fill: shade(c, 1.0), lvl: 0 };
  if (k < -0.62) return { fill: shade(cool(c), 0.5), lvl: 2 }; // spot black: only what faces right away from the light
  return { fill: cool(c), lvl: 1 };
}
const isMade = (mkey) => !/^(pic\|)?(tree|bush|crop|stump)\|/.test(mkey);
// hatching over a face in shadow: parallel strokes in screen space, clipped to the face
function hatch(g, pp, lw) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pp) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const step = Math.max(3, lw * 2.6);
  g.save(); pathOf(g, pp); g.clip();
  g.strokeStyle = 'rgba(42,38,34,0.38)'; g.lineWidth = Math.max(0.6, lw * 0.45); g.beginPath();
  for (let c = Math.floor((x0 + y0) / step) * step; c < x1 + y1; c += step) { g.moveTo(c - y0, y0); g.lineTo(c - y1, y1); }
  g.stroke(); g.restore();
}
function tone(c, n, L, soft) {
  const k = dot(n, L);
  if (soft) return shade(c, 0.74 + 0.36 * Math.max(0, k) + 0.12 * Math.max(0, n[2]));
  if (n[2] > 0.8) return shade(c, 1.08 + 0.06 * Math.max(0, k)); // tops catch the most light
  return k > 0.35 ? shade(c, 1.0) : k > -0.05 ? shade(c, 0.84) : shade(c, 0.7); // three cel steps
}

// ---------- painting faces ----------
function pathOf(g, pp) { g.beginPath(); pp.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); }
function drawPattern(g, P, f, pp, pr, lw) {
  if (!P || f.pts.length !== 4) return;
  g.save(); pathOf(g, pp); g.clip();
  g.strokeStyle = `rgba(42,38,34,${P.a ?? 0.45})`; g.lineWidth = lw * 0.6;
  if (P.k === 'lines') {
    for (let i = 1; i <= P.n; i++) {
      const t = i / (P.n + 1);
      const a = P.dir === 'v' ? lerp3(f.pts[0], f.pts[3], t) : lerp3(f.pts[0], f.pts[1], t), b = P.dir === 'v' ? lerp3(f.pts[1], f.pts[2], t) : lerp3(f.pts[3], f.pts[2], t);
      const A = pr(a), B = pr(b);
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    }
  } else if (P.k === 'cross') {
    g.lineWidth = lw * 0.8;
    for (const [u0, u1] of [[0.12, 0.88], [0.88, 0.12]]) { const A = pr(bilinear(f.pts, u0, 0.12)), B = pr(bilinear(f.pts, u1, 0.88)); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); }
  } else if (P.k === 'rings') {
    const r = P.big ? 0.4 : 0.42 / Math.max(P.nu, P.nv) * 1.1;
    for (let i = 0; i < P.nu; i++) for (let j = 0; j < P.nv; j++) {
      const u = (i + 0.5) / P.nu, v = (j + 0.5) / P.nv, ring = [];
      for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; ring.push(pr(bilinear(f.pts, u + Math.cos(a) * r / P.nu * (P.big ? P.nu : 1), v + Math.sin(a) * r / P.nv * (P.big ? P.nv : 1)))); }
      g.fillStyle = C.logEnd; pathOf(g, ring); g.fill(); g.stroke();
    }
  }
  g.restore();
}
// faces: placed in world (or local) coordinates; pr(p) → [x, y, depth] in the target's pixels
function paint(g, faces, pr, V, L, lw, gn = false) {
  const flats = [], vis = [];
  for (const f of faces) {
    if (f.flat) { flats.push(f); continue; }
    if (dot(f.n, V) <= 0.0001) continue;
    f._d = pr(f.mid)[2] + f.mid[2] * 0.6 + (f.n[2] > 0.8 ? 0.5 : 0); // height counts a little extra: a blanket above its mattress
    if (f.liftN && dot(f.liftN, V) > 0) f._d += f.lift; // a fitting on the side we see: over the face it sits on
    vis.push(f);
  }
  flats.sort((a, b) => a.pts[0][2] - b.pts[0][2]);
  vis.sort((a, b) => a._d - b._d);
  g.lineJoin = 'round';
  for (const f of flats) { const pp = f.pts.map(pr); g.fillStyle = f.c; pathOf(g, pp); g.fill(); drawPattern(g, f.pat, f, pp, pr, lw); g.strokeStyle = C.ink; g.lineWidth = lw; g.stroke(); }
  const groups = new Map();
  for (const f of vis) if (f.soft) { const grp = groups.get(f.group) || { left: 0, pts: [] }; grp.left++; groups.set(f.group, grp); }
  for (const f of vis) {
    const pp = f.pts.map(pr), gt = gn ? toneGN(f.c, f.n, L, f.soft) : null, base = gt ? gt.fill : tone(f.c, f.n, L, f.soft);
    if (!gn && f.n[2] < 0.6 && !f.soft) { // upright: lighter at the top, a little darker where it meets the ground
      let hi = f.pts[0], lo = f.pts[0];
      for (const p of f.pts) { if (p[2] > hi[2]) hi = p; if (p[2] < lo[2]) lo = p; }
      if (hi[2] - lo[2] > 2) {
        const a = pr([f.mid[0], f.mid[1], hi[2]]), b = pr([f.mid[0], f.mid[1], lo[2]]);
        const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]);
        gr.addColorStop(0, shade(base, 1.06)); gr.addColorStop(0.65, base); gr.addColorStop(1, shade(base, lo[2] < 2 ? 0.8 : 0.9));
        g.fillStyle = gr;
      } else g.fillStyle = base;
    } else g.fillStyle = base;
    pathOf(g, pp); g.fill();
    drawPattern(g, f.pat, f, pp, pr, lw);
    if (gt && gt.lvl === 1) hatch(g, pp, lw);
    if (f.soft) {
      g.strokeStyle = base; g.lineWidth = 1; pathOf(g, pp); g.stroke(); // hide the seams
      const grp = groups.get(f.group);
      grp.pts.push(...pp);
      if (--grp.left === 0) { g.strokeStyle = C.ink; g.lineWidth = lw * 1.1; pathOf(g, hull(grp.pts)); g.stroke(); }
    } else if (f.skip && f.skip.some((i) => i >= 0)) { // ink only the edges not shared with a neighbour
      g.strokeStyle = C.ink; g.lineWidth = lw; g.beginPath();
      for (let i = 0; i < pp.length; i++) if (!f.skip.includes(i)) { const a = pp[i], b = pp[(i + 1) % pp.length]; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
      g.stroke();
    } else { g.strokeStyle = C.ink; g.lineWidth = lw; pathOf(g, pp); g.stroke(); }
  }
}

// Thicken the outer ink line of a finished sprite: its shape, inked, set just behind it in a ring of offsets.
function silhouette(c, r) {
  if (r < 0.6) return;
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const g = t.getContext('2d');
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = C.ink; g.fillRect(0, 0, t.width, t.height);
  const out = c.getContext('2d');
  out.save(); out.globalCompositeOperation = 'destination-over';
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; out.drawImage(t, Math.cos(a) * r, Math.sin(a) * r); }
  out.restore();
}

// ---------- the layer ----------
const PLANT = { tree: [50, 66, 86], bush: [20, 28] };
const bucket = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
// what a model looks like for a given object: plants share a few shapes, everything else by its own state
function modelOf(o, extra = {}) {
  const T = TYPES[o.type];
  if (PLANT[o.type]) { const c = { ...o, r: bucket(PLANT[o.type], o.r || PLANT[o.type][1]), seed: ((o.seed || 1) % 24) + 1 }; return { c, key: `${o.type}|${c.r}|${c.seed}|${o.berries ? 1 : 0}`, rot: 0 }; }
  const look = T.look ? T.look({ ...o, ...extra }) : '';
  return { c: { ...o, ...extra }, key: `${o.type}|${o.rot || 0}|${o.v || 0}|${look}|${extra.lit ? 1 : 0}|${o.salvage ? o.salvage.length : ''}`, rot: T.free ? 0 : ((o.rot || 0) * Math.PI) / 2 };
}

// the colour of what a survivor wears in a slot (or a fallback for bare)
const clothColor = (p, slot, none) => { const s = p.worn && p.worn[slot]; return s ? ITEMS[s.id].wear.color : none; };

// What a person is doing, as an animation for figure.js: walking (or carrying), working with the tool in hand, or idle.
function animOf(p) {
  if (p.path && p.path.length) return p.carry ? 'carry' : 'walk';
  const toil = p.job && p.job.toils && p.job.toils[p.job.i];
  if (toil && toil.t === 'work' && toil.min >= 2) {
    const use = p.equipped && ITEMS[p.equipped] && ITEMS[p.equipped].tool && ITEMS[p.equipped].tool.use;
    if (use === 'chop' || use === 'dig' || use === 'fish') return use === 'chop' ? 'chop' : use;
    return use === 'build' ? 'hammer' : 'work'; // 'work': the hammer's motion, empty-handed
  }
  return 'idle';
}

export function createStand() {
  const sprites = new Map();
  let figures; // created on first use (WebGL 2); null where it can't be
  let drawn = [], frame = 0;

  function look(cam) {
    const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    return { sp, cp, cy, sy, V: [sy * cp, cy * cp, sp] };
  }
  // local or world point → pixels at scale k (relative to an origin)
  const projector = (lk, k, ox = 0, oy = 0, X0 = 0, Y0 = 0) => (p) => {
    const dx = p[0] - ox, dy = p[1] - oy, xr = dx * lk.cy - dy * lk.sy, yr = dx * lk.sy + dy * lk.cy;
    return [X0 + xr * k, Y0 + (yr * lk.sp - p[2] * lk.cp) * k, yr * lk.cp + p[2] * lk.sp];
  };

  // Sprites are kept per model, tilt, light, zoom step and a bucket of turn (3°). While the view turns, a sprite that
  // is not drawn yet for the new bucket is rebuilt only while there is time left in this frame's budget; until then the
  // nearest bucket already drawn stands in (a few degrees off), so turning stays smooth. Anything never drawn is built at once.
  const YAW_STEP = 0.05;
  let count = 0, spriteDeadline = Infinity, pending = 0;
  function sprite(mkey, build, rot, cam, L, sunKey) {
    const dk = cam.s * cam.dpr, k = Math.pow(2, Math.round(Math.log2(dk) * 3) / 3);
    const yb = Math.round(cam.yaw / YAW_STEP), nb = Math.round((Math.PI * 2) / YAW_STEP);
    const stem = `${mkey}|${Math.round(cam.pitch * 1000)}|${sunKey}|${k.toFixed(3)}`;
    let byYaw = sprites.get(stem);
    if (!byYaw) sprites.set(stem, (byYaw = new Map()));
    let sp = byYaw.get(yb);
    if (!sp) {
      if (byYaw.size && performance.now() > spriteDeadline) { // out of time: borrow the nearest turn already drawn
        let best = null, bd = 1e9;
        for (const [b, q] of byYaw) { const d = Math.min(Math.abs(b - yb), nb - Math.abs(b - yb)); if (d < bd) { bd = d; best = q; } }
        pending++;
        best.used = frame;
        return best;
      }
      const lk = look({ ...cam, yaw: yb * YAW_STEP }), faces = place(build(), rot), pr = projector(lk, k);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const f of faces) for (const p of f.pts) { const q = pr(p); if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1]; }
      const lw = Math.max(1, Math.min(2.4, (k / cam.dpr) * 1.4)) * cam.dpr, pad = Math.ceil(lw * 2 + 2);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(x1 - x0 + pad * 2)); c.height = Math.max(1, Math.ceil(y1 - y0 + pad * 2));
      const g = c.getContext('2d');
      paint(g, faces, projector(lk, k, 0, 0, -x0 + pad, -y0 + pad), lk.V, L, lw, isMade(mkey));
      if (!mkey.startsWith('cell|')) silhouette(c, lw * 0.55); // a bolder outline round the whole thing (not wall cells: they join up)
      sp = { c, ax: -x0 + pad, ay: -y0 + pad, k };
      byYaw.set(yb, sp);
      count++;
    }
    sp.used = frame;
    return sp;
  }

  function draw(ctx, { world, cam, view, toScreen, depth, roofAlpha, time, state, bearing }) {
    frame++;
    pending = 0;
    spriteDeadline = performance.now() + 7; // ms to spend drawing new sprites this frame
    const lk = look(cam), L = lightFrom(bearing), sunKey = Math.round(bearing * 100);
    const dk = cam.s * cam.dpr, lwDirect = Math.max(1, Math.min(2.4, cam.s * 1.4)) * cam.dpr;
    const inView = (x, y, m = 140) => x > view.x - m && x < view.x + view.w + m && y > view.y - m && y < view.y + view.h + m;
    const items = [];
    const addSprite = (entity, x, y, mkey, build, rot, alpha = 1, z = 0) => items.push({ entity, d: depth(x, y, z), x, y, mkey, build, rot, alpha });
    const addDirect = (entity, d, faces, alpha = 1) => items.push({ entity, d, faces, alpha });

    // objects with a model
    const near = (o, r) => world.objects.some((p) => (p.type === 'pawn' || p.type === 'stranger' || p.type === 'trader') && Math.hypot(p.x - o.x, p.y - o.y) < r);
    for (const o of world.objects) {
      const T = TYPES[o.type];
      if (!MODELS[o.type] || T.dynamic || !inView(o.x, o.y)) continue;
      const extra = T.gate ? { visualOpen: near(o, 34) } : o.type === 'lamp' ? { lit: (world.power.lit || []).includes(o.id) } : {};
      const m = modelOf(o, extra);
      addSprite(`obj:${o.id}`, o.x, o.y, m.key, () => MODELS[o.type](m.c), m.rot, o.bp ? 0.45 : o === state.moving ? 0.3 : 1);
      if (T.layer === 'floor') items[items.length - 1].d -= 1e6; // things lying flat go under everything standing on them
    }
    // crops standing in their plots
    if (world.soil) for (const [k, pl] of world.soil) {
      if (pl.state !== 'sown' || pl.growth < 0.05) continue;
      const [tx, ty] = unkey(k), x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      if (!inView(x, y)) continue;
      const stage = Math.min(4, Math.floor(pl.growth * 5)), seed = (tx * 7 + ty * 13) % 4;
      const sick = (pl.health ?? 100) >= 65 ? 0 : (pl.health ?? 100) >= 40 ? 1 : 2; // a struggling field shows it
      addSprite(`plot:${k}`, x, y, `crop|${pl.crop}|${stage}|${seed}|${sick}`, () => cropModel(pl.crop, stage, seed + 1, sick), 0);
    }
    // walls, doors and windows: full height under a roof you can see; otherwise cut down low so you can
    // see in; walls in ruins stand at broken, uneven heights
    const has = (x, y) => world.cells.has(key(x, y)), heightOf = (tx, ty, c) => wallHeight(world, tx, ty, c, roofAlpha >= 0.5);
    for (const [k, c] of world.cells) {
      const [tx, ty] = unkey(k), x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      if (!inView(x, y)) continue;
      if (!built(c) && !c.bp) continue;
      const nb = { n: has(tx, ty - 1), e: has(tx + 1, ty), s: has(tx, ty + 1), w: has(tx - 1, ty) };
      const along = nb.e || nb.w || !(nb.n || nb.s);
      const open = c.kind === 'door' && near({ x, y }, 30), bp = !!c.bp;
      const isDoor = (x2, y2) => world.cells.get(key(x2, y2))?.kind === 'door';
      const nd = c.kind === 'door' ? {} : { n: isDoor(tx, ty - 1), e: isDoor(tx + 1, ty), s: isDoor(tx, ty + 1), w: isDoor(tx - 1, ty) };
      const nbk = `${+nb.n}${+nb.e}${+nb.s}${+nb.w}${+!!nd.n}${+!!nd.e}${+!!nd.s}${+!!nd.w}`, H = heightOf(tx, ty, c);
      addSprite(`cell:${k}`, x, y, `cell|${c.kind}|${along ? 1 : 0}|${H}|${open ? 1 : 0}|${c.locked ? 1 : 0}|${bp ? 1 : 0}|${nbk}`, () => cellModel(c.kind, along, H, { open, locked: c.locked, bp, nb, nd }), 0, bp ? 0.5 : 1);
    }
    // roofs: a gable over each roofed block of tiles, drawn after what is under it
    if (roofAlpha > 0.02) {
      for (const region of world.derived.regions) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const kk of region) { const [x, y] = unkey(kk); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        const R = { x: x0 * TILE, y: y0 * TILE, w: (x1 - x0 + 1) * TILE, h: (y1 - y0 + 1) * TILE }; // the region already includes its wall tiles
        const corners = [[R.x, R.y], [R.x + R.w, R.y], [R.x, R.y + R.h], [R.x + R.w, R.y + R.h]];
        const pipes = world.objects.filter((o) => o.type === 'stove' && region.includes(key(Math.floor(o.x / TILE), Math.floor(o.y / TILE)))).flatMap((o) => { // through the roof right above the stove's own pipe
          const r = ((o.rot || 0) * Math.PI) / 2, c = Math.cos(r), sn = Math.sin(r), [px, py] = STOVE_PIPE;
          return roofPipe(R, o.x + px * c - py * sn, o.y + px * sn + py * c, WALL_FULL);
        });
        addDirect(null, Math.max(...corners.map(([x, y]) => depth(x, y, WALL_FULL))), place([...roofModel(R, WALL_FULL), ...pipes]), roofAlpha);
      }
    }
    // people: walking, holding a tool, asleep in bed; inside a roofed house they show through, faintly
    for (const p of world.objects) {
      const visitor = p.type === 'stranger' || p.type === 'trader';
      if ((p.type !== 'pawn' && !visitor) || !inView(p.x, p.y)) continue;
      const moving = p.path && p.path.length, walk = moving ? (time * 1.6 + (p.x + p.y) * 0.01) % 1 : null;
      const under = roofAlpha > 0.5 && world.derived.roofTiles.has(key(Math.floor(p.x / TILE), Math.floor(p.y / TILE)));
      const coat = visitor ? p.coat || '#4a4c52' : clothColor(p, 'torso', '#b8ad92'), hat = p.type === 'pawn' ? clothColor(p, 'head', null) : null;
      const pants = p.type === 'pawn' ? clothColor(p, 'legs', '#6e6a60') : C.denim, shoes = p.type === 'pawn' ? clothColor(p, 'feet', null) : null;
      if (figures === undefined) figures = createFigures();
      if (figures && !p.asleep) { // the graphic-novel figure (figure.js)
        const anim = animOf(p), sp = SPEEDS[state.speed] || 1, off = (p.x * 0.013 + p.y * 0.007) % 7;
        items.push({ entity: `obj:${p.id}`, d: under ? Infinity : depth(p.x, p.y, 0) + 0.5, alpha: under ? 0.5 : 1, figure: {
          x: p.x, y: p.y, facing: p.facing || 0, anim, t: (time + off) * sp * (anim === 'walk' || anim === 'carry' ? 1.9 : 1), pack: p.type === 'pawn', hat: !!hat, noTool: anim === 'work',
          colors: { coat, trousers: pants, boots: shoes || '#4b3628', skin: C.skin, hat: hat || C.hair, pack: C.pack },
        } });
        continue;
      }
      const faces = place(personModel({ walk, asleep: p.asleep, tool: p.equipped, coat, pack: p.type === 'pawn', hat, pants, shoes }), p.asleep ? 0 : (p.facing || 0) - Math.PI / 2, p.x, p.y);
      addDirect(`obj:${p.id}`, under ? Infinity : depth(p.x, p.y, 0) + 0.5, faces, under ? 0.5 : 1);
    }
    const wheel = world.objects.find((o) => o.type === 'wheel');
    if (wheel && inView(wheel.x, wheel.y)) addDirect(`obj:${wheel.id}`, depth(wheel.x, wheel.y, 0), place(wheelModel(wheel, wheel.fix ? 0.55 : state.wheelAngle), 0, wheel.x, wheel.y));
    const gen = world.objects.find((o) => o.type === 'generator' && !o.bp);
    if (wheel && gen && !wheel.fix && !gen.fix && (inView(gen.x, gen.y) || inView(wheel.x, wheel.y))) { // the belt from the wheel's pulley to the engine house's
      const a = [wheel.x + wheel.hw + 25, wheel.y], r = ((gen.rot || 0) * Math.PI) / 2, lx = -(TYPES.generator.size[0] * TILE) / 2 + 9, b = [gen.x + Math.cos(r) * lx, gen.y + Math.sin(r) * lx];
      addDirect('belt', depth((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), place(beltModel(a, b, state.wheelAngle / (Math.PI * 2) * 0.6)));
    }

    items.sort((a, b) => a.d - b.d);
    drawn = [];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const worldPr = (p) => { const s = toScreen(p[0], p[1], p[2]); return [s.x * cam.dpr, s.y * cam.dpr, depth(p[0], p[1], p[2])]; };
    for (const it of items) {
      ctx.globalAlpha = it.alpha;
      if (it.figure) {
        const fg = it.figure, r = figures.render(fg, cam, L, lwDirect), s = toScreen(fg.x, fg.y, r.cz), W = r.w * r.f, H = r.h * r.f;
        const X = s.x * cam.dpr - W / 2, Y = s.y * cam.dpr - H / 2;
        ctx.drawImage(r.canvas, r.sx, r.sy, r.w, r.h, X, Y, W, H);
        const feet = toScreen(fg.x, fg.y, 0), top = toScreen(fg.x, fg.y, 1.9 * PX_PER_M), half = 0.4 * PX_PER_M * cam.s * cam.dpr;
        drawn.push({ entity: it.entity, box: [feet.x * cam.dpr - half, top.y * cam.dpr, feet.x * cam.dpr + half, feet.y * cam.dpr + half * 0.5] });
        continue;
      }
      if (it.faces) {
        paint(ctx, it.faces, worldPr, lk.V, L, lwDirect, true);
        if (it.entity) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const f of it.faces) for (const p of f.pts) { const q = worldPr(p); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } drawn.push({ entity: it.entity, box: [x0, y0, x1, y1] }); }
        continue;
      }
      const sp = sprite(it.mkey, it.build, it.rot, cam, L, sunKey), f = dk / sp.k, s = toScreen(it.x, it.y, 0);
      const X = s.x * cam.dpr - sp.ax * f, Y = s.y * cam.dpr - sp.ay * f;
      ctx.drawImage(sp.c, X, Y, sp.c.width * f, sp.c.height * f);
      drawn.push({ entity: it.entity, box: [X, Y, X + sp.c.width * f, Y + sp.c.height * f], sp, f });
    }
    ctx.restore();
    spriteDeadline = Infinity;
    if (count > 2500) { // forget the sprites not used for longest
      const all = [];
      for (const [stem, m] of sprites) for (const [b, q] of m) all.push([stem, b, q.used]);
      all.sort((a, b) => a[2] - b[2]);
      for (const [stem, b] of all.slice(0, count - 2000)) { const m = sprites.get(stem); m.delete(b); if (!m.size) sprites.delete(stem); count--; }
    }
  }

  // What stands under a screen point (css px), front first: an entity key, or null.
  function pick(X, Y, dpr) {
    const x = X * dpr, y = Y * dpr;
    for (let i = drawn.length - 1; i >= 0; i--) {
      const d = drawn[i], b = d.box;
      if (!d.entity || x < b[0] || y < b[1] || x > b[2] || y > b[3]) continue;
      if (!d.sp) return d.entity;
      const px = Math.floor((x - b[0]) / d.f), py = Math.floor((y - b[1]) / d.f);
      try { if (d.sp.c.getContext('2d').getImageData(px, py, 1, 1).data[3] > 40) return d.entity; } catch (e) { return d.entity; }
    }
    return null;
  }
  // a model as a small picture, seen from a fixed three-quarter angle (build menu thumbnails)
  function picture(mkey, build, { yaw = -0.6, pitch = 0.9, s = 2, bearing = 5.5 } = {}) {
    return sprite(`pic|${mkey}`, build, 0, { yaw, pitch, s, dpr: 1 }, lightFrom(bearing), Math.round(bearing * 100));
  }
  // one object, drawn where it would stand (the ghost while placing or moving something)
  function drawOne(ctx, o, { cam, toScreen, bearing, alpha = 0.7 }) {
    if (!MODELS[o.type]) return;
    const m = modelOf(o), sp = sprite(m.key, () => MODELS[o.type](m.c), m.rot, cam, lightFrom(bearing), Math.round(bearing * 100));
    const f = (cam.s * cam.dpr) / sp.k, s = toScreen(o.x, o.y, 0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha;
    ctx.drawImage(sp.c, s.x * cam.dpr - sp.ax * f, s.y * cam.dpr - sp.ay * f, sp.c.width * f, sp.c.height * f);
    ctx.restore();
  }
  return { draw, pick, picture, drawOne, clear: () => { sprites.clear(); count = 0; }, pending: () => pending };
}
