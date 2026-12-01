// Sun shadows. Every caster has a height and a shape in its type data (types.js: h, cast); its shadow
// starts at its base and stretches away from the sun, longer as the sun gets low. Walls and the roof
// cast too (CELL_H, ROOF_H).
//
// All shadows are filled as one solid shape into a half-resolution layer, which is blurred and
// multiplied over the ground once: overlaps never double-darken and edges stay soft. A second, fainter
// pass adds contact shadows (a dark rim at each base) so things sit on the ground even at noon or
// under cloud. Presentation only: reads the world, never changes it.
import { TYPES } from './types.js';
import { WALL_FULL, wallHeight } from './models.js';
import { TILE } from './terrain.js';
import { rectOf, radOf, sizePx, unkey, built } from './world.js';
import { sunElev } from './lighting.js';

const COLOR = '#4a5788'; // a cool blue-violet: multiplied, it reads as shade rather than grey
const CONTACT_ALPHA = 0.3;
const SUN_STEP = 0.125; // hours: the static shadow shapes are rebuilt when the sun has moved this far
const PAD = 300; // world px around the view that the cached shapes cover

// The sun as the shadows need it: which way and how far per unit of height, and how strong. It rises in the east
// (06:00), stands south at 12:30 and sets in the west (19:00), so shadows fall west, then north, then east; they are
// long when the sun is low and short but never gone at midday (a northern sun never climbs high). Map axes: x east, y south.
export function sunAt(t, cloud = 0.25) {
  const elev = sunElev(t);
  const az = ((90 + (180 * (t - 6)) / 13) * Math.PI) / 180; // compass bearing of the sun, from north, clockwise
  const high = ((6 + 49 * elev) * Math.PI) / 180; // its height above the horizon
  const k = Math.min(3.4, Math.max(0.65, 1 / Math.tan(high))); // shadow length per unit of height
  return {
    x: -Math.sin(az) * k, y: Math.cos(az) * k, az,
    alpha: 0.55 * Math.min(1, elev / 0.12) * (1 - 0.7 * cloud), // fades in at dawn, out at dusk, faint when overcast
    blur: 1.2 + 2.8 * (1 - elev), // softer as the sun gets low
  };
}

// ---------- shapes (all wound the same way, clockwise on screen, so one fill unions them) ----------
function capsule(p, ax, ay, ra, bx, by, rb) {
  const dx = bx - ax, dy = by - ay;
  if (Math.hypot(dx, dy) < 0.5) { p.moveTo(ax + ra, ay); p.arc(ax, ay, Math.max(ra, rb), 0, Math.PI * 2); return; }
  const n = Math.atan2(dy, dx) + Math.PI / 2;
  p.moveTo(ax - Math.cos(n) * ra, ay - Math.sin(n) * ra);
  p.arc(bx, by, rb, n - Math.PI, n);
  p.arc(ax, ay, ra, n, n + Math.PI);
  p.closePath();
}
function hull(pts) {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of s) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of s.reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const h = [...lo.slice(0, -1), ...hi.slice(0, -1)];
  let area = 0;
  for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; area += a[0] * b[1] - b[0] * a[1]; }
  return area < 0 ? h.reverse() : h;
}
// a box (footprint R) pushed up to height h: its shadow is the footprint swept along the sun
function prism(p, R, vx, vy) {
  const c = [[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]];
  const h = hull([...c, ...c.map(([x, y]) => [x + vx, y + vy])]);
  p.moveTo(...h[0]);
  for (let i = 1; i < h.length; i++) p.lineTo(...h[i]);
  p.closePath();
}
const roundRad = (o) => (TYPES[o.type].free ? radOf(o) : sizePx(o.type, 0)[0] / 2);

// The shadow one object casts.
function cast(p, o, sun) {
  const T = TYPES[o.type], h = typeof T.h === 'function' ? T.h(o) : T.h, vx = sun.x * h, vy = sun.y * h; // as tall as its model stands
  switch (T.cast) {
    case 'canopy': capsule(p, o.x, o.y, o.r * 0.5, o.x + vx, o.y + vy, o.r * 0.95); break; // a crown on a trunk
    case 'post': capsule(p, o.x, o.y, T.castR || 3, o.x + vx, o.y + vy, T.castR || 3); break;
    case 'round': { const r = roundRad(o); capsule(p, o.x, o.y, r, o.x + vx, o.y + vy, r); break; }
    case 'box': prism(p, rectOf(o), vx, vy); break;
    default:
  }
}
// The dark rim right where it meets the ground.
function contact(p, o) {
  const T = TYPES[o.type];
  if (T.cast === 'box') { const R = rectOf(o); p.rect(R.x - 2, R.y - 1, R.w + 4, R.h + 4); } else if (T.cast === 'round' || T.cast === 'post') { const r = T.cast === 'post' ? (T.castR || 3) + 2 : roundRad(o) + 2; p.moveTo(o.x + r, o.y + 1); p.arc(o.x, o.y + 1, r, 0, Math.PI * 2); } else if (T.cast === 'canopy' && o.type !== 'tree') { p.moveTo(o.x + o.r * 0.85, o.y + 2); p.ellipse(o.x, o.y + 2, o.r * 0.85, o.r * 0.7, 0, 0, Math.PI * 2); }
}

const inBox = (o, B, m) => o.x > B.x - m && o.x < B.x + B.w + m && o.y > B.y - m && o.y < B.y + B.h + m;

export function createShadows() {
  const layer = document.createElement('canvas');
  const lx = layer.getContext('2d');
  let cache = { key: '', cast: null, contact: null, walls: null };

  // Static shapes (things that don't move) for the area around the view, rebuilt when the sun steps,
  // the world changes or the view moves out of the cached area.
  function statics(world, sun, view, t, roofAlpha, roofPath) {
    const bx = Math.floor((view.x - PAD) / PAD) * PAD, by = Math.floor((view.y - PAD) / PAD) * PAD;
    const W = Math.ceil(view.w / PAD) * PAD, H = Math.ceil(view.h / PAD) * PAD; // in whole steps, so turning the view does not rebuild every frame
    const B = { x: bx, y: by, w: W + PAD * 3, h: H + PAD * 3 };
    const key = `${Math.round(t / SUN_STEP)}|${world.rev}|${bx},${by},${W},${H}|${roofAlpha > 0.5}`;
    if (key === cache.key) return cache;
    const castP = new Path2D(), contactP = new Path2D(), walls = new Path2D();
    for (const o of world.objects) {
      const T = TYPES[o.type];
      if (!T.cast || T.dynamic || o.bp || !inBox(o, B, (o.r || 40) + 120)) continue;
      cast(castP, o, sun);
      contact(contactP, o);
    }
    // walls, doors and windows stand up out of the ground
    for (const [k, c] of world.cells) {
      if (!built(c)) continue;
      const [tx, ty] = unkey(k), x = tx * TILE, y = ty * TILE;
      if (x < B.x || x > B.x + B.w || y < B.y || y > B.y + B.h) continue;
      const wallH = wallHeight(world, tx, ty, c, roofAlpha > 0.5); // as tall as the wall stands
      prism(castP, { x, y, w: TILE, h: TILE }, sun.x * wallH, sun.y * wallH);
      walls.rect(x, y, TILE, TILE);
    }
    // with the roof on, the whole house casts up to the ridge
    if (roofAlpha > 0.5 && roofPath) for (let i = 1; i <= 6; i++) castP.addPath(roofPath, new DOMMatrix().translate((sun.x * (WALL_FULL + 40) * i) / 6, (sun.y * (WALL_FULL + 40) * i) / 6));
    cache = { key, cast: castP, contact: contactP, walls };
    return cache;
  }

  function composite(ctx, alpha, blur) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = alpha;
    ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(layer, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }

  return {
    resize(w, h) { layer.width = Math.max(1, Math.round(w / 2)); layer.height = Math.max(1, Math.round(h / 2)); },
    // ctx is in world transform; leaves it that way. Draw after the ground and floors, before objects.
    draw(ctx, { world, cam, view, t, cloud, roofAlpha, roofPath }) {
      if (!layer.width || !ctx.canvas.width) return;
      const sun = sunAt(t, cloud);
      if (sun.alpha <= 0.01) return;
      const S = statics(world, sun, view, t, roofAlpha, roofPath);
      const k = cam.dpr * 0.5;
      const begin = () => { lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, layer.width, layer.height); lx.setTransform(...cam.m.map((v) => v * k)); lx.fillStyle = COLOR; };
      // cast shadows: the static shapes plus whatever moves (people)
      begin();
      const moving = new Path2D();
      for (const o of world.objects) if (TYPES[o.type].cast && TYPES[o.type].dynamic && inBox(o, view, 80)) cast(moving, o, sun);
      lx.fill(S.cast);
      lx.fill(moving);
      lx.globalCompositeOperation = 'destination-out'; // a wall's own top is in the sun
      lx.fill(S.walls);
      lx.globalCompositeOperation = 'source-over';
      composite(ctx, sun.alpha, sun.blur * cam.dpr);
      // contact shadows: always there, faint
      begin();
      lx.fill(S.contact);
      composite(ctx, CONTACT_ALPHA * (0.6 + 0.4 * Math.min(1, sun.alpha / 0.4)), 1.2 * cam.dpr);
    },
  };
}
