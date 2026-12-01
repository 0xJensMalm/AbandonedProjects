// Pointer input: select and pan by default; with a tool active, place objects or paint tiles.
import { TILE } from '../terrain.js';
import { TYPES, CELL_COST } from '../types.js';
import {
  placeObject, objectPlacement, moveObject, canPlaceCell, applyCellTool, tileOf, rectOf, canAfford, costText, SPAN,
} from '../world.js';
import { pick } from '../inspect.js';
import { canPlot, addField, plotAt, advancePlantStage } from '../food.js';
import { drawObject } from '../render.js';
import { hasModel } from '../models.js';

export function attachInput(app, canvas) {
  const { state } = app;
  let drag = null, painting = null, field = null; // field: the area being dragged out, tile corners

  function updateGhost(e) {
    const { world } = app;
    const w = app.toWorld(e);
    const [tx, ty] = tileOf(w.x, w.y);
    const type = state.moving ? state.moving.type : state.tool && state.tool.kind === 'obj' ? state.tool.type : null;
    if (type) {
      const chk = objectPlacement(world,type,w.x,w.y,state.rot,state.moving?.id);
      const c = chk;
      let ok = chk.ok, reason = chk.reason;
      if (ok && !state.moving && world.settings.instantBuild && !canAfford(world, TYPES[type].cost)) { ok = false; reason = `Need ${costText(TYPES[type].cost)}`; }
      state.ghost = { type, x: c.x, y: c.y, rot: chk.ok ? chk.rot : state.rot, ok, reason };
    } else if (state.tool && state.tool.kind === 'plot') {
      if (field) { field.x1 = tx; field.y1 = ty; }
      const r = field || { x0: tx, y0: ty, x1: tx, y1: ty };
      const tiles = [];
      for (let y = Math.min(r.y0, r.y1); y <= Math.max(r.y0, r.y1); y++) for (let x = Math.min(r.x0, r.x1); x <= Math.max(r.x0, r.x1); x++) tiles.push({ tx: x, ty: y, ok: canPlot(world, x, y).ok });
      const chk = canPlot(world, tx, ty);
      state.ghost = { field: tiles, tx, ty, ok: tiles.some((t) => t.ok), reason: tiles.length === 1 ? chk.reason : `${tiles.filter((t) => t.ok).length} beds` };
    } else if (state.tool && state.tool.kind === 'cell') {
      const chk = canPlaceCell(world, state.tool.type, tx, ty);
      const cost = state.tool.type === 'erase' ? {} : CELL_COST[state.tool.type];
      const afford = !world.settings.instantBuild || canAfford(world, cost);
      state.ghost = { cell: true, tx, ty, ok: chk.ok && afford, reason: chk.ok ? `Need ${costText(cost)}` : chk.reason };
    } else state.ghost = null;
  }
  function paintAt(tx, ty) {
    const k = `${tx},${ty}`;
    if (painting.has(k)) return;
    painting.add(k);
    const r = applyCellTool(app.world, state.tool.type, tx, ty);
    if (!r.ok && painting.size === 1) app.toast(r.reason);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const building = state.tool || state.moving;
    if (e.button === 2 || !building) { drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, button: e.button }; return; }
    updateGhost(e);
    const g = state.ghost;
    if (!g) return;
    if (state.moving) {
      if (!g.ok) return app.toast(g.reason);
      moveObject(app.world, state.moving, g.x, g.y, g.rot);
      const k = `obj:${state.moving.id}`;
      state.moving = null;
      app.setTool(null);
      app.select(k);
    } else if (state.tool.kind === 'obj') {
      if (!g.ok) return app.toast(g.reason);
      const placed=placeObject(app.world,g.type,g.x,g.y,g.rot);
      if(!placed.ok)app.toast(placed.reason);
    } else if (state.tool.kind === 'plot') {
      field = { x0: g.tx, y0: g.ty, x1: g.tx, y1: g.ty }; // a field: drag out its area, it is made on release
    } else {
      painting = new Set();
      paintAt(g.tx, g.ty);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; canvas.classList.add('drag'); }
      if (drag.moved) { app.panBy(e.clientX - drag.lx, e.clientY - drag.ly); drag.lx = e.clientX; drag.ly = e.clientY; }
      return;
    }
    if (state.tool || state.moving) {
      updateGhost(e);
      if (painting && state.ghost && state.ghost.cell) paintAt(state.ghost.tx, state.ghost.ty);
      canvas.style.cursor = 'crosshair';
      return;
    }
    const w = app.toWorld(e);
    const stood = app.pickAt(e); // something standing up under the pointer, else what lies on the ground there
    const hit = stood ? { key: stood } : pick(app.world, state, w.x, w.y);
    state.hover = hit ? hit.key : null;
    canvas.style.cursor = hit ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerup', (e) => {
    const wasClick = drag && !drag.moved && drag.button === 0;
    const wasRightClick = drag && !drag.moved && drag.button === 2;
    drag = null;
    painting = null;
    if (field) {
      const f = field;
      field = null;
      const made = addField(app.world, f.x0, f.y0, f.x1, f.y1, app.world.settings.instantBuild);
      if (!made) app.toast(canPlot(app.world, f.x0, f.y0).reason || 'No room for a field there');
      else {
        const first = [...app.world.soil].find(([, p]) => p.field === made.id)[0];
        app.setTool(null); // straight to the field's card: choose what it grows
        app.select(`plot:${first}`);
        if (made.skipped) app.toast(`${made.beds} beds marked; ${made.skipped} spots were in the way`);
      }
      return;
    }
    canvas.classList.remove('drag');
    if (wasRightClick && (state.tool || state.moving)) app.cancelBuild();
    else if (wasRightClick) {
      const sel = state.sel && app.entity(state.sel);
      if (sel && sel.kind === 'obj' && sel.ref.type === 'pawn') app.orders.open(sel.ref, e.clientX, e.clientY, app.toWorld(e), e.shiftKey);
    }
    if (wasClick && !state.tool && !state.moving) {
      const w = app.toWorld(e);
      const [tx,ty]=tileOf(w.x,w.y);
      if(state.greenFingers && plotAt(app.world,tx,ty)?.state==='sown') {
        const grew=advancePlantStage(app.world,tx,ty);
        const plant=plotAt(app.world,tx,ty);
        app.toast(grew ? `Growth: ${Math.round(plant.growth*100)}%${plant.growth>=1?' — ready to harvest':''}` : 'Already ready to harvest');
        return;
      }
      const stood = app.pickAt(e);
      const hit = stood ? { key: stood } : pick(app.world, state, w.x, w.y);
      app.select(hit ? hit.key : null);
      state.selAt = w;
    }
  });
  canvas.addEventListener('pointerleave', () => { state.hover = null; state.ghost = null; });
  canvas.addEventListener('dblclick', () => { if (!state.tool && !state.moving && !state.greenFingers) app.fit(); });
  return { dragging: () => !!drag };
}

// While placing a pole: where the wire would run. To the nearest point already on the line (the turbine
// or a connected pole) if it is within a span, and on to a fuse box if one is in reach.
function drawGhostWire(ctx, g, state, world) {
  const d = world.derived.wire;
  if (!d) return;
  const moving = state.moving && state.moving.id;
  const anchors = [d.terminal, ...d.poles.filter((id) => id !== moving).map((id) => world.objects.find((o) => o.id === id)).filter(Boolean)];
  const a = anchors.reduce((b, q) => (Math.hypot(q.x - g.x, q.y - g.y) < Math.hypot(b.x - g.x, b.y - g.y) ? q : b));
  const span = Math.hypot(a.x - g.x, a.y - g.y) / TILE;
  const sag = (p, q, ok) => {
    ctx.strokeStyle = ok ? 'rgba(150,220,130,0.95)' : 'rgba(225,100,80,0.9)';
    ctx.lineWidth = 1.8; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 2); ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 + 8, q.x, q.y - 2); ctx.stroke();
    ctx.setLineDash([]);
  };
  const ok = span <= SPAN;
  sag(a, g, ok);
  const fb = world.objects.filter((o) => o.type === 'fusebox' && !o.bp).sort((p, q) => Math.hypot(p.x - g.x, p.y - g.y) - Math.hypot(q.x - g.x, q.y - g.y))[0];
  const reachFb = ok && fb && !d.hasFuse && Math.hypot(fb.x - g.x, fb.y - g.y) <= (SPAN + 1) * TILE;
  if (reachFb) sag(g, fb, true);
  const label = !ok ? `Too far from the line: ${Math.round(span)} tiles (a span reaches ${SPAN})` : reachFb ? 'Reaches the fuse box: the cabin gets power' : `${Math.round(span)} of ${SPAN} tiles`;
  ctx.font = '600 11px Palatino, Georgia, serif';
  ctx.fillStyle = ok ? '#e4f0d6' : '#f1d9d2';
  ctx.strokeStyle = 'rgba(20,16,10,0.85)'; ctx.lineWidth = 3;
  ctx.strokeText(label, g.x + 14, g.y + 24); ctx.fillText(label, g.x + 14, g.y + 24);
}

export function drawGhost(ctx, state, world) {
  const g = state.ghost;
  if (!g) return;
  ctx.save();
  if (world && g.type === 'pole') drawGhostWire(ctx, g, state, world);
  const col = g.ok ? '120,200,110' : '210,90,70';
  if (g.field) {
    for (const t of g.field) {
      const c = t.ok ? '120,200,110' : '210,90,70';
      ctx.fillStyle = `rgba(${c},0.26)`;
      ctx.fillRect(t.tx * TILE, t.ty * TILE, TILE, TILE);
    }
    const xs = g.field.map((t) => t.tx), ys = g.field.map((t) => t.ty);
    ctx.strokeStyle = `rgba(${col},0.95)`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(Math.min(...xs) * TILE + 1, Math.min(...ys) * TILE + 1, (Math.max(...xs) - Math.min(...xs) + 1) * TILE - 2, (Math.max(...ys) - Math.min(...ys) + 1) * TILE - 2);
    ctx.setLineDash([]);
    if (g.field.length > 1) {
      ctx.font = '600 12px Palatino, Georgia, serif';
      ctx.fillStyle = '#f3e8cc'; ctx.strokeStyle = 'rgba(40,30,10,0.85)'; ctx.lineWidth = 3;
      const tx = (Math.max(...xs) + 1) * TILE + 6, ty = Math.min(...ys) * TILE + 12;
      ctx.strokeText(g.reason, tx, ty); ctx.fillText(g.reason, tx, ty);
    }
    ctx.restore();
    return;
  }
  if (g.cell) {
    const x = g.tx * TILE, y = g.ty * TILE;
    ctx.fillStyle = `rgba(${col},0.28)`;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = `rgba(${col},0.9)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
  } else {
    const o = { type: g.type, x: g.x, y: g.y, rot: g.rot, seed: state.moving ? state.moving.seed : 11, v: state.moving ? state.moving.v : 0, r: 12 };
    if (!hasModel(o.type)) drawObject(ctx, o, g.ok ? 0.75 : 0.45); // standing things are drawn as models by main.js
    const r = rectOf(o);
    ctx.fillStyle = `rgba(${col},0.22)`;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = `rgba(${col},0.95)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  if (!g.ok && g.reason) {
    ctx.font = '600 11px Palatino, Georgia, serif';
    ctx.fillStyle = '#f1d9d2';
    ctx.strokeStyle = 'rgba(40,10,6,0.85)';
    ctx.lineWidth = 3;
    const tx = g.cell ? g.tx * TILE + TILE + 6 : g.x + 10, ty = g.cell ? g.ty * TILE + 4 : g.y - 12;
    ctx.strokeText(g.reason, tx, ty);
    ctx.fillText(g.reason, tx, ty);
  }
  ctx.restore();
}
