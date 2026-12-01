// Man-made things: straight, deliberate, primitive. Think RimWorld: believable materials,
// dark crisp outline, top-left light and bottom-right shade, no cartoon colour.
import { shape, rectPts, ellipsePts, CRAFT } from './ink.js';

export const OUT = '#2a1f16';

export const K = {
  wood: ['#a58156', '#977349', '#b08b5d', '#8e6b44', '#9f7b50'],
  woodDark: '#5e432a',
  floor: ['#b99668', '#b08e61', '#c0a073', '#a98759'],
  grain: 'rgba(66,42,22,0.34)',
  iron: '#5f5c57',
  ironL: '#838077',
  rust: '#97583a',
  rustDark: '#6a3a26',
  copper: '#b0703f',
  burlap: '#a99468',
  straw: '#c9b173',
  wool: '#7b6a57',
  woolRed: '#8c4e40',
  hide: '#9a7863',
  hideDark: '#654a30',
  rope: '#b9a272',
  glass: 'rgba(148,186,184,0.6)',
};

export function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}
export function tint(c, k) {
  const [r, g, b] = hex(c);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

export const cs = (o) => ({ style: CRAFT, stroke: OUT, passes: 1, jit: 1, wash: 0.5, lw: 1.5, ...o });

export function outline(ctx, x, y, w, h, r, lw = 1.7) {
  shape(ctx, rectPts(x, y, w, h), cs({ fill: null, lw, step: 18 }), r);
}

export function bevel(ctx, x, y, w, h, a = 1) {
  ctx.save();
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = `rgba(255,238,196,${0.42 * a})`;
  ctx.beginPath();
  ctx.moveTo(x + 1.5, y + h - 1.5);
  ctx.lineTo(x + 1.5, y + 1.5);
  ctx.lineTo(x + w - 1.5, y + 1.5);
  ctx.stroke();
  ctx.strokeStyle = `rgba(24,12,4,${0.4 * a})`;
  ctx.beginPath();
  ctx.moveTo(x + 1.5, y + h - 1.5);
  ctx.lineTo(x + w - 1.5, y + h - 1.5);
  ctx.lineTo(x + w - 1.5, y + 1.5);
  ctx.stroke();
  ctx.restore();
}

export function grain(ctx, x, y, w, h, horiz, r, count = 2) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = K.grain;
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5 + (r() - 0.5) * 0.6) / count;
    ctx.beginPath();
    if (horiz) {
      const yy = y + h * t, a = (r() - 0.5) * 1.6;
      ctx.moveTo(x, yy);
      ctx.quadraticCurveTo(x + w / 2, yy + a, x + w, yy + (r() - 0.5) * 0.8);
    } else {
      const xx = x + w * t, a = (r() - 0.5) * 1.6;
      ctx.moveTo(xx, y);
      ctx.quadraticCurveTo(xx + a, y + h / 2, xx + (r() - 0.5) * 0.8, y + h);
    }
    ctx.stroke();
  }
  if (r() < 0.45) {
    ctx.fillStyle = 'rgba(60,38,20,0.45)';
    ctx.beginPath();
    ctx.ellipse(x + w * (0.2 + r() * 0.6), y + h * (0.2 + r() * 0.6), 1.6, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function nail(ctx, x, y) {
  ctx.fillStyle = 'rgba(30,22,16,0.8)';
  ctx.beginPath();
  ctx.arc(x, y, 0.9, 0, Math.PI * 2);
  ctx.fill();
}

// A run of boards: dir 'v' = boards stand side by side and run top to bottom.
export function planks(ctx, x, y, w, h, o, r) {
  const { n = 4, dir = 'v', tones = K.wood, nails = true, off = 0 } = o;
  const horiz = dir === 'h';
  const span = horiz ? h : w;
  let pos = 0;
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? span - pos : (span / n) * (0.92 + r() * 0.16);
    const px = horiz ? x : x + pos, py = horiz ? y + pos : y;
    const pw = horiz ? w : t, ph = horiz ? t : h;
    ctx.fillStyle = tones[(i + off) % tones.length];
    ctx.fillRect(px, py, pw, ph);
    grain(ctx, px, py, pw, ph, horiz, r, Math.max(1, Math.round(t / 5)));
    if (i) {
      ctx.strokeStyle = 'rgba(30,18,8,0.7)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      if (horiz) { ctx.moveTo(px, py); ctx.lineTo(px + pw, py); } else { ctx.moveTo(px, py); ctx.lineTo(px, py + ph); }
      ctx.stroke();
    }
    if (nails) {
      if (horiz) { nail(ctx, px + 3, py + ph / 2); nail(ctx, px + pw - 3, py + ph / 2); } else { nail(ctx, px + pw / 2, py + 3); nail(ctx, px + pw / 2, py + ph - 3); }
    }
    pos += t;
  }
}

export function speckle(ctx, x, y, w, h, color, n, r, size = 1.2) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = 0.25 + r() * 0.5;
    ctx.fillRect(x + r() * w, y + r() * h, size * (0.5 + r()), size * (0.5 + r()));
  }
  ctx.restore();
}

export function disc(ctx, cx, cy, rad, fill, r, lw = 1.5, n = 20) {
  shape(ctx, ellipsePts(cx, cy, rad, rad, n, r, 0.015), cs({ fill, lw, step: 12 }), r);
}

export function ring(ctx, cx, cy, rad, color, lw) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Fine hatch hairs inside a polygon path set by the caller's clip.
export function hairs(ctx, x, y, w, h, r, n, color = 'rgba(40,26,14,0.5)', len = 3.5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = x + r() * w, py = y + r() * h, a = -0.9 + (r() - 0.5) * 0.7;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}
