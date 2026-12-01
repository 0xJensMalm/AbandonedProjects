// Time of day and the light pass: an ambient-coloured buffer, lamps added on top, multiplied
// over the scene, then a little bloom. Power is the light: only powered lamps glow.
import { TYPES } from './types.js';

const KEYS = [
  [0, [78, 92, 156]], [5, [86, 100, 166]], [6.4, [255, 214, 186]], [8, [255, 246, 232]],
  [12, [255, 255, 255]], [16.5, [255, 250, 236]], [18.8, [255, 208, 176]], [20.4, [136, 122, 176]], [22, [84, 96, 160]], [24, [78, 92, 156]],
];
export function ambientAt(t) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [t0, c0] = KEYS[i], [t1, c1] = KEYS[i + 1];
    if (t >= t0 && t <= t1) { const k = (t - t0) / (t1 - t0); return c0.map((v, j) => v + (c1[j] - v) * k); }
  }
  return KEYS[0][1];
}
export const darkness = (amb) => 1 - (0.3 * amb[0] + 0.59 * amb[1] + 0.11 * amb[2]) / 255;
export const sunElev = (t) => Math.max(0, Math.sin((Math.PI * (t - 6)) / 13));
export const phaseName = (t) => (t < 5 ? 'Night' : t < 7 ? 'Dawn' : t < 12 ? 'Morning' : t < 17 ? 'Afternoon' : t < 20.5 ? 'Evening' : 'Night');
export const fmt = (t) => `${String(Math.floor(t) % 24).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;

function glow(c, x, y, rad, rgb, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.45, `rgba(${rgb},${a * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, rad, 0, Math.PI * 2);
  c.fill();
}

// Screen-space colour grade by day: a warm glow from the sun's side (left in the morning, right in the
// evening, strongest when the sun is low) and a cool shade in the opposite corner. Fades with cloud.
export function sunGrade(ctx, t, w, h, cloud = 0.25) {
  const e = sunElev(t);
  if (e <= 0) return;
  const fade = Math.min(1, e / 0.1) * (1 - 0.6 * cloud), low = 1 - e;
  const sx = t < 12.5 ? -0.1 * w : 1.1 * w, sy = -0.15 * h;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let g = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 1.15);
  g.addColorStop(0, `rgba(255,206,140,${(0.28 + 0.3 * low) * fade})`);
  g.addColorStop(0.55, `rgba(255,220,170,${0.08 * fade})`);
  g.addColorStop(1, 'rgba(255,230,190,0)');
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const ox = w - sx, oy = h * 1.1;
  g = ctx.createRadialGradient(ox, oy, 0, ox, oy, Math.max(w, h) * 0.9);
  g.addColorStop(0, `rgba(96,112,170,${0.14 * fade})`);
  g.addColorStop(1, 'rgba(96,112,170,0)');
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function createLighting() {
  const lc = document.createElement('canvas');
  const lctx = lc.getContext('2d');
  return {
    resize(w, h) { lc.width = Math.round(w / 2); lc.height = Math.round(h / 2); },
    // ctx is in world transform; leaves it that way.
    apply(ctx, { cam, world, state, R, amb }) {
      if (!lc.width || !lc.height || !ctx.canvas.width) return; // a hidden or zero-size window
      const dark = darkness(amb);
      const lit = new Set(world.power.lit || []);
      const lamps = world.objects.filter((o) => o.type === 'lamp' && lit.has(o.id));
      const gen = world.objects.find((o) => o.type === 'generator' && !o.fix); // an empty housing gives no glow
      const k = cam.dpr * 0.5;
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = `rgb(${amb.map(Math.round).join(',')})`;
      lctx.fillRect(0, 0, lc.width, lc.height);
      lctx.setTransform(...cam.m.map((v) => v * k)); // the ground plane, at half resolution
      lctx.globalCompositeOperation = 'lighter';
      const L = state.lamp * (0.94 + 0.06 * Math.sin(state.anim * 31) * Math.sin(state.anim * 7.3));
      if (L > 0.01) {
        lctx.save();
        lctx.clip(R.enclosedPath);
        for (const l of lamps) glow(lctx, l.x, l.y, 205, '255,196,110', 0.95 * L * (1 - state.roofAlpha));
        lctx.restore();
        for (const w of world.derived.windows) glow(lctx, w.x + w.dx * 20, w.y + w.dy * 20, 78, '255,196,110', 0.5 * L);
      }
      const fires = world.objects.filter((o) => TYPES[o.type]?.fire && o.lit);
      if (fires.length) {
        const fl = 0.85 + 0.15 * Math.sin(state.anim * 13) * Math.sin(state.anim * 5.1);
        lctx.save();
        lctx.clip(R.enclosedPath);
        for (const f of fires) glow(lctx, f.x, f.y, TYPES[f.type].fire.glow, '255,150,70', 0.8 * fl * (1 - state.roofAlpha));
        lctx.restore();
      }
      if (gen) glow(lctx, gen.x + 6, gen.y - 14, 30, '140,255,170', 0.45);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(lc, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (L > 0.02 && dark > 0.12) {
        if (state.roofAlpha < 0.98) for (const l of lamps) glow(ctx, l.x, l.y, 62, '255,205,120', 0.34 * L * dark * (1 - state.roofAlpha));
        for (const w of world.derived.windows) glow(ctx, w.x + w.dx * 4, w.y + w.dy * 4, 24, '255,215,140', 0.55 * L * dark);
      }
      if (gen) glow(ctx, gen.x + 6, gen.y - 14, 9, '150,255,180', 0.55 * (0.5 + dark));
      for (const f of world.objects) if (TYPES[f.type]?.fire && f.lit && dark > 0.15) glow(ctx, f.x, f.y, TYPES[f.type].fire.open ? 40 : 22, '255,160,80', 0.35 * dark * (1 - state.roofAlpha));
      ctx.restore();
    },
  };
}
