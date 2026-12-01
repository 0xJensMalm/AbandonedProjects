// Life in the scene: cloud shadows drifting over the land, rain, and birds crossing.
// Pure presentation. Weather itself (rain, cloud cover) is simulated in sim.js; this only draws it.
import { WORLD, stream, CLEARING, PATHS, inWater } from './terrain.js';
import { rng } from './rng.js';

const WIND = { x: 22, y: 7 }; // px per second of ambient time
const smooth01 = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

// Low spots where water stands after rain: some on the paths, some in the clearing. Fixed for the map.
function makePuddles() {
  const r = rng(9091), out = [];
  const add = (x, y, size) => {
    if (inWater(x, y, 30)) return;
    const n = 9 + Math.floor(r() * 4);
    const shape = Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2; return [Math.cos(a), Math.sin(a), 0.75 + r() * 0.4]; });
    out.push({ x, y, r: size, at: 0.12 + r() * 0.5, ph: r() * 5, seed: Math.floor(r() * 1e6), shape });
  };
  for (const pts of Object.values(PATHS)) for (let i = 3; i < pts.length; i += 7 + Math.floor(r() * 6)) add(pts[i].x + (r() - 0.5) * 14, pts[i].y + (r() - 0.5) * 10, 14 + r() * 18);
  for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.9; add(CLEARING.x + Math.cos(a) * CLEARING.rx * d, CLEARING.y + Math.sin(a) * CLEARING.ry * d, 12 + r() * 22); }
  return out;
}

export function createAmbient() {
  const r = rng(4242);
  const clouds = Array.from({ length: 11 }, () => ({
    x: r() * (WORLD.w + 1600) - 800, y: r() * (WORLD.h + 800) - 400, s: 160 + r() * 260,
    lobes: Array.from({ length: 4 + Math.floor(r() * 3) }, () => ({ dx: (r() - 0.5) * 1.4, dy: (r() - 0.5) * 0.7, k: 0.45 + r() * 0.5 })),
  }));
  const flocks = [];
  let t = 0, nextFlock = 6, flash = 0;
  const rr = rng(777), fr = rng(1313);
  const puddles = makePuddles();

  function spawnFlock(view) {
    const side = Math.floor(rr() * 4), n = 3 + Math.floor(rr() * 5);
    const cx = view.x + view.w / 2, cy = view.y + view.h / 2, m = 120;
    const start = [
      { x: view.x - m, y: view.y + rr() * view.h }, { x: view.x + view.w + m, y: view.y + rr() * view.h },
      { x: view.x + rr() * view.w, y: view.y - m }, { x: view.x + rr() * view.w, y: view.y + view.h + m },
    ][side];
    const tx = cx + (rr() - 0.5) * view.w * 0.6, ty = cy + (rr() - 0.5) * view.h * 0.6;
    const d = Math.hypot(tx - start.x, ty - start.y) || 1, sp = 95 + rr() * 60;
    const vx = ((tx - start.x) / d) * sp, vy = ((ty - start.y) / d) * sp;
    const crow = rr() < 0.3;
    const birds = Array.from({ length: crow ? 1 + Math.floor(rr() * 2) : n }, (_, i) => ({
      ox: -i * 16 * (vx / sp) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 12 * (vy / sp), oy: -i * 16 * (vy / sp) - (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 12 * (vx / sp),
      ph: rr() * 6, size: crow ? 9 : 6 + rr() * 2,
    }));
    flocks.push({ x: start.x, y: start.y, vx, vy, birds, crow, life: 0 });
  }

  return {
    spawnFlock, // dev/debug
    update(dt, view, daylight, rain) {
      t += dt;
      nextFlock -= dt;
      if (nextFlock <= 0) {
        nextFlock = 18 + rr() * 40;
        if (daylight > 0.5 && rain < 0.5) spawnFlock(view);
      }
      for (const f of flocks) { f.x += f.vx * dt; f.y += f.vy * dt; f.life += dt; }
      for (let i = flocks.length - 1; i >= 0; i--) if (flocks[i].life > 60) flocks.splice(i, 1);
    },

    // soft blue-grey shadows of clouds passing over (multiply)
    drawClouds(ctx, view, cover, sun) {
      if (cover < 0.02 || sun < 0.05) return;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const spanX = WORLD.w + 1600, spanY = WORLD.h + 800;
      for (const c of clouds) {
        const x = ((((c.x + WIND.x * t) % spanX) + spanX) % spanX) - 800, y = ((((c.y + WIND.y * t) % spanY) + spanY) % spanY) - 400;
        if (x + c.s * 1.6 < view.x || x - c.s * 1.6 > view.x + view.w || y + c.s < view.y || y - c.s > view.y + view.h) continue;
        for (const l of c.lobes) {
          const lx = x + l.dx * c.s, ly = y + l.dy * c.s, rad = c.s * l.k;
          const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad);
          const a = 0.13 * cover * Math.min(1, sun * 2);
          g.addColorStop(0, `rgba(92,108,140,${a})`);
          g.addColorStop(0.6, `rgba(92,108,140,${a * 0.6})`);
          g.addColorStop(1, 'rgba(92,108,140,0)');
          ctx.fillStyle = g;
          ctx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
        }
      }
      ctx.restore();
    },

    drawBirds(ctx) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const f of flocks) {
        const ang = Math.atan2(f.vy, f.vx);
        for (const b of f.birds) {
          const x = f.x + b.ox, y = f.y + b.oy;
          const flap = Math.sin(t * (f.crow ? 7 : 11) + b.ph);
          const glide = Math.sin(t * 0.7 + b.ph) > 0.6 ? 0.25 : 1;
          const wing = b.size * (0.55 + 0.45 * flap * glide);
          // shadow far below on the ground
          ctx.save();
          ctx.translate(x + 38, y + 58);
          ctx.rotate(ang + Math.PI / 2);
          ctx.strokeStyle = 'rgba(40,46,70,0.22)';
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(-b.size, wing * 0.4); ctx.quadraticCurveTo(-b.size * 0.4, -wing * 0.3, 0, 0); ctx.quadraticCurveTo(b.size * 0.4, -wing * 0.3, b.size, wing * 0.4); ctx.stroke();
          ctx.restore();
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang + Math.PI / 2);
          ctx.strokeStyle = f.crow ? '#1d1a17' : '#2b2118';
          ctx.lineWidth = f.crow ? 2.4 : 1.7;
          ctx.beginPath(); ctx.moveTo(-b.size, wing * 0.5); ctx.quadraticCurveTo(-b.size * 0.45, -wing * 0.35, 0, 0); ctx.quadraticCurveTo(b.size * 0.45, -wing * 0.35, b.size, wing * 0.5); ctx.stroke();
          ctx.fillStyle = ctx.strokeStyle;
          ctx.beginPath(); ctx.ellipse(0, 1, 1.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    },

    // rings on the water where drops land (world space)
    drawRipples(ctx, view, rain) {
      if (rain < 0.05) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(235,245,250,0.55)';
      ctx.lineWidth = 0.8;
      const n = Math.round(60 * rain + 140 * smooth01((rain - 0.5) / 0.4)); // a downpour boils the stream
      for (let i = 0; i < n; i++) {
        const seed = Math.floor(t * 1.6 + i * 0.37);
        const q = rng(seed * 131 + i * 7919);
        const s = stream[Math.floor(q() * stream.length)];
        if (s.y < view.y - 40 || s.y > view.y + view.h + 40) continue;
        const u = (q() - 0.5) * 1.6, x = s.x + s.nx * s.hw * u, y = s.y + s.ny * s.hw * u;
        const age = (t * 1.6 + i * 0.37) % 1;
        ctx.globalAlpha = 1 - age;
        ctx.beginPath(); ctx.ellipse(x, y, 1 + age * 6, 0.6 + age * 3.6, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    },

    // Rain over the whole screen (screen space). rain 0.45 is light rain, 1 a downpour (sim.js RAIN_OF):
    // light is a fine, slow drizzle under a soft grey veil; heavy is dense, long, slanted streaks, a few big ones
    // close to the eye, and a blue-grey haze. lit: how much daylight there is (rain is darker at night).
    drawRain(ctx, w, h, rain, lit = 1) {
      if (rain < 0.03) return;
      const heavy = smooth01((rain - 0.5) / 0.4), fade = Math.min(1, rain / 0.3);
      ctx.save();
      ctx.fillStyle = `rgba(${Math.round(118 - 30 * heavy)},${Math.round(128 - 22 * heavy)},${Math.round(142 - 6 * heavy)},${(0.1 + 0.2 * heavy) * fade})`;
      ctx.fillRect(0, 0, w, h);
      const slant = 0.12 + 0.3 * heavy, len = 7 + 13 * heavy, speed = 360 + 520 * heavy;
      const n = Math.round((240 + 560 * heavy) * fade), tint = Math.round(205 + 35 * lit), dim = 0.5 + 0.5 * lit;
      ctx.strokeStyle = `rgb(${tint - 6},${tint + 2},${Math.min(255, tint + 14)})`;
      for (const [far, a, lw] of [[true, 0.3, 0.8], [false, 0.55 - 0.15 * heavy, 1 + 0.3 * heavy]]) { // far drops faint and slow, near ones brighter
        ctx.lineWidth = lw;
        ctx.globalAlpha = a * dim;
        ctx.beginPath();
        for (let i = far ? 0 : 1; i < n; i += 2) {
          const q = rng(i * 7349 + 11);
          const sp = (far ? 0.7 : 1) * (0.85 + q() * 0.4), L = len * (far ? 0.7 : 1);
          const x = (q() * w + t * speed * slant * sp) % (w + 60) - 30, y = (q() * h + t * speed * sp) % (h + 60) - 30;
          ctx.moveTo(x, y); ctx.lineTo(x - L * slant, y - L);
        }
        ctx.stroke();
      }
      if (heavy > 0.05) { // a few big streaks right in front of the eye
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.3 * heavy * (0.4 + 0.6 * lit);
        ctx.beginPath();
        for (let i = 0; i < Math.round(20 * heavy); i++) {
          const q = rng(i * 911 + 5);
          const x = (q() * w + t * 1500 * slant) % (w + 120) - 60, y = (q() * h + t * 1500) % (h + 120) - 60, L = 40 + q() * 30;
          ctx.moveTo(x, y); ctx.lineTo(x - L * slant, y - L);
        }
        ctx.stroke();
      }
      ctx.restore();
    },

    // drops landing on the ground: little ink crowns where they hit (world space)
    drawSplashes(ctx, view, rain) {
      if (rain < 0.05) return;
      const heavy = smooth01((rain - 0.5) / 0.4), n = Math.round(30 + 190 * heavy);
      ctx.save();
      ctx.strokeStyle = 'rgba(226,234,242,0.75)';
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const ph = t * 3 + i * 0.618, cyc = Math.floor(ph), age = ph - cyc;
        const q = rng(cyc * 977 + i * 7919);
        const x = view.x + q() * view.w, y = view.y + q() * view.h;
        if (inWater(x, y, 2)) continue;
        const s = (1.5 + q() * 2 * (0.5 + heavy)) * (0.6 + age);
        ctx.globalAlpha = (1 - age) * (0.35 + 0.5 * heavy);
        ctx.beginPath();
        ctx.moveTo(x - s, y - s * 0.9); ctx.lineTo(x - s * 0.3, y);
        ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x, y - s * 0.2);
        ctx.moveTo(x + s, y - s * 0.9); ctx.lineTo(x + s * 0.3, y);
        ctx.stroke();
      }
      ctx.restore();
    },

    // wet ground: a dark wash over the land, and puddles at the low spots that grow as it soaks and shrink as it dries
    drawWet(ctx, view, wet, rain) {
      if (wet < 0.02) return;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(${Math.round(255 - 70 * wet)},${Math.round(255 - 60 * wet)},${Math.round(255 - 45 * wet)},1)`;
      ctx.fillRect(view.x - 40, view.y - 40, view.w + 80, view.h + 80);
      ctx.restore();
      ctx.save();
      for (const pd of puddles) {
        const k = smooth01((wet - pd.at) / 0.3);
        if (k <= 0.02 || pd.x < view.x - 60 || pd.x > view.x + view.w + 60 || pd.y < view.y - 60 || pd.y > view.y + view.h + 60) continue;
        const rx = pd.r * k, ry = pd.r * 0.62 * k;
        ctx.beginPath();
        pd.shape.forEach(([c, sn, f], j) => { const px = pd.x + c * rx * f, py = pd.y + sn * ry * f; j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        ctx.closePath();
        ctx.fillStyle = `rgba(70,90,108,${0.7 * Math.min(1, k * 1.5)})`;
        ctx.fill();
        ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(43,33,24,0.35)'; ctx.stroke();
        // the sky in it: a pale stroke along the far edge
        ctx.beginPath(); ctx.ellipse(pd.x - rx * 0.15, pd.y - ry * 0.25, rx * 0.55, ry * 0.35, 0, Math.PI * 1.1, Math.PI * 1.85);
        ctx.strokeStyle = `rgba(214,226,236,${0.45 * k})`; ctx.lineWidth = 1.4; ctx.stroke();
        if (rain > 0.05) { // rings where the drops land
          ctx.strokeStyle = 'rgba(232,240,246,0.6)'; ctx.lineWidth = 0.7;
          for (let i = 0; i < 1 + Math.round(4 * rain); i++) {
            const ph = t * 1.7 + i * 0.37 + pd.ph, cyc = Math.floor(ph), age = ph - cyc, q = rng(cyc * 31 + i * 17 + pd.seed);
            const a = q() * Math.PI * 2, d = Math.sqrt(q()) * 0.6;
            ctx.globalAlpha = 1 - age;
            ctx.beginPath(); ctx.ellipse(pd.x + Math.cos(a) * rx * d, pd.y + Math.sin(a) * ry * d, 1 + age * 5, 0.6 + age * 3, 0, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    },

    // a downpour now and then lights the sky; returns true on the frame a flash begins (for the thunder)
    updateFlash(dt, rain) {
      flash = Math.max(0, flash - dt * 2.6);
      if (rain < 0.85) return false;
      if (fr() < dt / 45) { flash = 1; return true; }
      return false;
    },
    drawFlash(ctx, w, h) {
      if (flash <= 0) return;
      const f = flash > 0.7 ? 1 : flash > 0.55 ? 0.3 : flash; // a bright stroke, a flicker, then it fades
      ctx.save();
      ctx.fillStyle = `rgba(236,240,250,${0.38 * f})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    },
  };
}
