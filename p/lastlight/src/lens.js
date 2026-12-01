// Lenses: the world with one question answered. Chips stand over the things that matter, in screen space.
//   work      what is waiting to be done: blueprints, plots that need you, loose piles, the survivor's queue in order
//   security  how a stranger sees the place: locked and open doors, lit windows, alarms, things left out
//   garden    the ground washed by its soil (rich brown, poor ochre, wet blue), fields by their health, a glyph
//             for what ails each one (DAYTIME.md A5)
// (The power lens is the older overlay, drawn in render.js.)
import { TILE, GW, GH, WORLD } from './terrain.js';
import { soilAt } from './soil.js';
import { fieldsOf, CAUSES } from './food.js';
import { unkey, key } from './world.js';
import { iconImage } from './ui/icons.js';
import { resolveTarget, pawns } from './sim.js';
import { outsideLoot } from './strangers.js';
import { TYPES } from './types.js';

const COLORS = { ok: '#5d7f39', watch: '#b3801f', bad: '#a5452c', ink: '#2b2118', plain: '#efe3c2' };

function chip(ctx, s, name, tone = 'plain', n = null) {
  const r = 11, fill = tone === 'plain' ? COLORS.plain : COLORS[tone], stroke = COLORS.ink, glyph = tone === 'plain' ? COLORS.ink : '#f5ecd2';
  ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = stroke; ctx.stroke();
  const im = iconImage(name, glyph);
  if (im.complete && im.naturalWidth) ctx.drawImage(im, s.x - 8, s.y - 8, 16, 16);
  if (n != null) {
    ctx.beginPath(); ctx.arc(s.x + 9, s.y - 9, 7, 0, Math.PI * 2); ctx.fillStyle = COLORS.ink; ctx.fill();
    ctx.fillStyle = '#f5ecd2'; ctx.font = '600 10px Palatino, Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), s.x + 9, s.y - 8.5);
  }
}

// ---------- the garden lens ----------
let soilMap = null; // one pixel a tile, painted once (the soil never changes)
function soilCanvas() {
  if (soilMap || typeof document === 'undefined') return soilMap;
  const c = document.createElement('canvas');
  c.width = GW; c.height = GH;
  const g = c.getContext('2d'), img = g.createImageData(GW, GH);
  const poor = [216, 190, 128], rich = [74, 84, 36], wet = [70, 108, 150];
  for (let ty = 0; ty < GH; ty++) for (let tx = 0; tx < GW; tx++) {
    const s = soilAt(tx, ty), i = (ty * GW + tx) * 4, k = Math.max(0, Math.min(1, (s.fert - 0.2) / 0.7)), wk = Math.max(0, Math.min(1, (s.wet - 0.5) / 0.4)) * 0.75;
    for (let j = 0; j < 3; j++) img.data[i + j] = (poor[j] + (rich[j] - poor[j]) * k) * (1 - wk) + wet[j] * wk;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (soilMap = c);
}
const healthTone = (h) => (h >= 65 ? 'ok' : h >= 40 ? 'watch' : 'bad');
// on the ground plane (the camera's ground transform is set)
export function drawGardenGround(ctx, world) {
  const map = soilCanvas();
  if (!map) return;
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(map, 0, 0, WORLD.w, WORLD.h);
  ctx.globalAlpha = 0.5;
  for (const f of fieldsOf(world)) {
    ctx.fillStyle = f.health == null ? COLORS.plain : COLORS[healthTone(f.health)];
    for (const t of f.tiles) ctx.fillRect(t.tx * TILE + 1, t.ty * TILE + 1, TILE - 2, TILE - 2);
  }
  ctx.restore();
}

// a chip over each field: what ails it, or a hand when it is ready
function gardenChips(ctx, world, toScreen, dpr) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const f of fieldsOf(world)) {
    if (!f.sown) continue;
    const cx = f.tiles.reduce((a, t) => a + t.tx, 0) / f.tiles.length, cy = f.tiles.reduce((a, t) => a + t.ty, 0) / f.tiles.length;
    const s = toScreen((cx + 0.5) * TILE, (cy + 0.5) * TILE, 26);
    if (f.ready) chip(ctx, s, 'hand', 'ok', f.ready);
    else if (f.cause && f.health < 90) chip(ctx, s, CAUSES[f.cause].glyph, f.health < 45 ? 'bad' : 'watch'); // something wrong is never green
    else chip(ctx, s, 'leaf', 'ok');
  }
  ctx.restore();
}

export function drawLens(ctx, world, state, toScreen, dpr, view) {
  const mode = state.lens;
  if (mode === 'garden') return gardenChips(ctx, world, toScreen, dpr);
  if (mode !== 'work' && mode !== 'security') return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = 'rgba(28, 22, 14, 0.2)';
  ctx.fillRect(0, 0, innerWidth, innerHeight);
  const at = (x, y, z = 24) => toScreen(x, y, z);
  const inV = (x, y) => x > view.x - 60 && x < view.x + view.w + 60 && y > view.y - 60 && y < view.y + view.h + 60;
  if (mode === 'work') {
    for (const [k, c] of world.cells) { if (!c.bp) continue; const [tx, ty] = unkey(k); if (inV(tx * TILE, ty * TILE)) chip(ctx, at((tx + 0.5) * TILE, (ty + 0.5) * TILE, 30), 'hammer', 'watch'); }
    for (const [k, f] of world.floors) { if (!f.bp) continue; const [tx, ty] = unkey(k); if (inV(tx * TILE, ty * TILE)) chip(ctx, at((tx + 0.5) * TILE, (ty + 0.5) * TILE, 4), 'hammer', 'watch'); }
    for (const o of world.objects) {
      if (!inV(o.x, o.y)) continue;
      if (o.bp) chip(ctx, at(o.x, o.y, (TYPES[o.type].h || 20) + 14), 'hammer', 'watch');
      else if (o.fix) chip(ctx, at(o.x, o.y, (TYPES[o.type].h || 20) + 14), 'wrench', 'bad');
      else if (o.type === 'pile') chip(ctx, at(o.x, o.y, 16), 'crate');
    }
    if (world.soil) for (const [k, pl] of world.soil) {
      const [tx, ty] = unkey(k); if (!inV(tx * TILE, ty * TILE)) continue;
      const p = at((tx + 0.5) * TILE, (ty + 0.5) * TILE, 18);
      if (pl.state === 'sown' && pl.growth >= 1) chip(ctx, p, 'hand', 'ok');
      else if (pl.state === 'sown' && pl.water < 0.1) chip(ctx, p, 'water', 'watch');
      else if (pl.state !== 'sown') chip(ctx, p, 'shovel', 'watch');
    }
    for (const p of pawns(world)) {
      let n = 0;
      for (const j of [p.job, ...(p.queue || [])]) {
        if (!j || !j.target || j.kind === 'wander') continue;
        const t = resolveTarget(world, j.target);
        if (!t || !t.rect) continue;
        n++;
        chip(ctx, at(t.rect.x + t.rect.w / 2, t.rect.y + t.rect.h / 2, 46), 'pin', 'ok', n);
      }
    }
  } else {
    const dark = state.t < 6.5 || state.t >= 19.5, lit = world.power.wiredLamps > 0 && world.power.ratio > 0.05;
    for (const [k, c] of world.cells) {
      if (c.bp) continue;
      const [tx, ty] = unkey(k); if (!inV(tx * TILE, ty * TILE)) continue;
      const p = at((tx + 0.5) * TILE, (ty + 0.5) * TILE, 70);
      if (c.kind === 'door') chip(ctx, p, c.locked ? 'lock' : 'unlock', c.locked ? 'ok' : 'bad');
      else if (c.kind === 'window' && dark && lit) chip(ctx, p, 'lamp', 'watch');
    }
    for (const o of world.objects) {
      if (!inV(o.x, o.y) || o.bp) continue;
      if (o.type === 'bell' || o.type === 'gatebell') chip(ctx, at(o.x, o.y, 30), 'radio', 'ok');
      else if (o.type === 'gate') chip(ctx, at(o.x, o.y, 44), 'shield', 'plain');
    }
    for (const o of outsideLoot(world)) if (inV(o.x, o.y)) chip(ctx, at(o.x, o.y, 28), 'crate', 'bad');
  }
  ctx.restore();
}
