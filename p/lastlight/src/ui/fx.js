// Small things that happen on screen (FEEL.md A4, B2, B4): the chalk ring where an order points, a word over
// Elias's head, a gain rising where it happened, and a few ink strokes at each beat of a long job.
// Reads the sim's presentation events (w.fx, never saved); randomness here is its own, never w.rand.
import { ITEMS } from '../items.js';
import { rng } from '../rng.js';

const INK = '#2b2118', PAPER = '#f3e8cc';
const LIFE = { order: 1.5, bark: 2.2, gain: 1.7, beat: 0.7, cast: 1.1, fell: 1.2 };
// what a beat throws up, by job: chips, grit, soil, a splash
const BITS = {
  chop: { n: 7, color: '#8a6a3e', up: 34 }, salvage: { n: 6, color: '#3d3a36', up: 22 }, construct: { n: 5, color: '#9a7a4a', up: 20 },
  repair: { n: 5, color: '#9a7a4a', up: 20 }, fix: { n: 6, color: '#3d3a36', up: 22 }, till: { n: 6, color: '#5a4430', up: 16 },
  dig: { n: 6, color: '#5a4430', up: 16 }, weed: { n: 5, color: '#5d7f39', up: 14 }, lock: { n: 4, color: '#3d3a36', up: 18 },
};

const gainText = (id, n) => {
  const it = ITEMS[id];
  if (!it) return `+${n}`;
  if (it.stack > 1) return `+${Math.round(n * 10) / 10} ${it.unit || it.name.toLowerCase()}`;
  return `+ ${it.name}`;
};

export function createFx() {
  const live = [];
  const r = rng(9091);
  return {
    take(events, now) {
      for (const e of events) {
        if (e.kind === 'bark') for (let i = live.length - 1; i >= 0; i--) if (live[i].kind === 'bark' && live[i].id === e.id) live.splice(i, 1); // one word at a time
        if (e.kind === 'gain') e.stack = live.filter((q) => q.kind === 'gain' && now - q.t0 < 0.5).length; // several at once rise in a column
        live.push({ ...e, t0: now, seed: Math.floor(r() * 1e6) });
      }
      for (let i = live.length - 1; i >= 0; i--) if (now - live[i].t0 > (LIFE[live[i].kind] || 1)) live.splice(i, 1);
    },
    // on the ground plane (the camera's ground transform is set): the chalk ring
    drawGround(ctx, now) {
      for (const e of live) {
        if (e.kind !== 'order') continue;
        const k = (now - e.t0) / LIFE.order, rad = e.r + 8 + k * 6;
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = PAPER;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        const q = rng(e.seed);
        for (let pass = 0; pass < 2; pass++) { // two rough chalk strokes, not a clean circle
          ctx.beginPath();
          const a0 = q() * 6.28, span = 5.6 + q() * 0.5;
          for (let i = 0; i <= 24; i++) {
            const a = a0 + (span * i) / 24, wob = 1 + (q() - 0.5) * 0.08;
            const x = e.x + Math.cos(a) * rad * wob, y = e.y + Math.sin(a) * rad * wob;
            if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    },
    // in screen space: words, gains and the strokes of work
    drawScreen(ctx, world, toScreen, now) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const e of live) {
        const k = (now - e.t0) / (LIFE[e.kind] || 1);
        if (e.kind === 'bark') {
          const p = world.objects.find((o) => o.id === e.id);
          if (!p) continue;
          const s = toScreen(p.x, p.y, 104);
          const pop = Math.min(1, (now - e.t0) / 0.12);
          ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
          ctx.font = 'italic 600 14px Palatino, Georgia, serif';
          const wdt = ctx.measureText(e.text).width + 16;
          const y = s.y - 6 * pop;
          ctx.fillStyle = e.bad ? '#f1d9c8' : PAPER;
          ctx.strokeStyle = e.bad ? '#a5452c' : INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(s.x - wdt / 2, y - 12, wdt, 24, 9);
          ctx.moveTo(s.x - 5, y + 12); ctx.lineTo(s.x, y + 19); ctx.lineTo(s.x + 5, y + 12);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = e.bad ? '#7a2e1c' : INK;
          ctx.fillText(e.text, s.x, y + 1);
        } else if (e.kind === 'gain') {
          const s = toScreen(e.x, e.y, 60);
          const y = s.y - 12 - k * 46 - (e.stack || 0) * 18;
          ctx.globalAlpha = k < 0.15 ? k / 0.15 : k > 0.7 ? (1 - k) / 0.3 : 1;
          ctx.font = '700 15px Palatino, Georgia, serif';
          ctx.lineWidth = 4;
          ctx.strokeStyle = PAPER;
          ctx.strokeText(gainText(e.id, e.n), s.x, y);
          ctx.fillStyle = '#3f5a24';
          ctx.fillText(gainText(e.id, e.n), s.x, y);
        } else if (e.kind === 'beat' && BITS[e.job]) {
          const b = BITS[e.job], s = toScreen(e.x + Math.cos(e.facing || 0) * 14, e.y + Math.sin(e.facing || 0) * 14, 24), q = rng(e.seed);
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          for (let i = 0; i < b.n; i++) {
            const a = -Math.PI / 2 + (q() - 0.5) * 2.4, sp = 14 + q() * b.up;
            const x = s.x + Math.cos(a) * sp * k * 1.6, y = s.y + Math.sin(a) * sp * k * 1.6 + 40 * k * k; // up, then falling
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a + 1) * 3, y + Math.sin(a + 1) * 3); ctx.stroke();
          }
        } else if (e.kind === 'cast') {
          const s = toScreen(e.x + Math.cos(e.facing || 0) * 46, e.y + Math.sin(e.facing || 0) * 46, 0);
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = 'rgba(235,245,250,0.95)';
          ctx.lineWidth = 1.4;
          for (const d of [0, 0.25]) { const kk = Math.max(0, k - d); if (kk > 0) { ctx.beginPath(); ctx.ellipse(s.x, s.y, 3 + kk * 16, 1.5 + kk * 7, 0, 0, Math.PI * 2); ctx.stroke(); } }
        } else if (e.kind === 'fell') {
          const s = toScreen(e.x, e.y, 50), q = rng(e.seed);
          ctx.globalAlpha = 1 - k;
          for (let i = 0; i < 14; i++) { // leaves drifting down
            const x = s.x + (q() - 0.5) * 90 + Math.sin(now * 3 + i) * 6, y = s.y + (q() - 0.5) * 40 + k * 60;
            ctx.fillStyle = i % 3 ? '#5f7a34' : '#8a9a3c';
            ctx.beginPath(); ctx.ellipse(x, y, 3, 1.6, i, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      ctx.restore();
    },
  };
}
