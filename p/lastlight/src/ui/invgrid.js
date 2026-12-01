// Grid inventory widgets. Click an item for its details; drag it to move it (within a grid, or between
// the survivor's backpack and a container); Shift+click moves a whole stack to the other grid.
import { ITEMS } from '../items.js';
import { itemIcon, CELL } from '../itemart.js';
import { esc } from './dom.js';
import { fits } from '../inventory.js';
import { isWearable } from '../wear.js';

let press = null; // pointer down on an item, not yet a drag
let drag = null; // { srcKey, i, ghost, offX, offY, it }
let lastClick = null; // for double-click: put clothes on

// Transfers the survivors have been asked to do: a ghost where things will land, and the source marked as spoken for.
function pendingFor(app, key) {
  const ghosts = [], reserved = [];
  for (const p of app.world.objects.filter((o) => o.type === 'pawn')) {
    for (const j of [p.job, ...(p.queue || [])]) {
      const pd = j && j.pending;
      if (!pd) continue;
      const box = `obj:${pd.box}`, pack = `obj:${p.id}`;
      const [src, dst] = pd.dir === 'take' ? [box, pack] : [pack, box];
      if (dst === key) ghosts.push({ ...pd, who: p.name });
      if (src === key) reserved.push({ ...pd, who: p.name });
    }
  }
  return { ghosts, reserved };
}

function render(el, inv, key, equipped, pend) {
  el.style.width = `${inv.w * CELL}px`;
  el.style.height = `${inv.h * CELL}px`;
  el.style.backgroundSize = `${CELL}px ${CELL}px`;
  el.innerHTML = inv.items.map((s, i) => {
    const d = ITEMS[s.id], [w, h] = d.size;
    const q = d.stack > 1 ? `<b>${Math.round(s.qty * 10) / 10}</b>` : s.cond != null ? `<b class="c">${Math.round(s.cond)}%</b>` : '';
    const eq = equipped === s ? ' eq' : '';
    const fr = d.cat === 'food' ? `<i class="fr" style="width:${Math.round((s.fresh ?? 1) * 100)}%;background:${(s.fresh ?? 1) > 0.6 ? '#8fae62' : (s.fresh ?? 1) > 0.3 ? '#d4a73f' : '#b5654a'}"></i>` : '';
    return `<div class="item${eq}" data-i="${i}" title="${esc(d.name)}" style="left:${s.x * CELL}px;top:${s.y * CELL}px;width:${w * CELL}px;height:${h * CELL}px"><img src="${itemIcon(s.id)}" alt="" draggable="false">${q}${fr}</div>`;
  }).join('') + pend.ghosts.map((p) => {
    const d = ITEMS[p.id], [w, h] = d.size;
    let x = p.x, y = p.y;
    if (x == null || !fits(inv, p.id, x, y)) {
      x = null;
      outer: for (let yy = 0; yy < inv.h; yy++) for (let xx = 0; xx < inv.w; xx++) if (fits(inv, p.id, xx, yy)) { x = xx; y = yy; break outer; }
    }
    if (x == null) return '';
    return `<div class="item pending" title="${esc(`${p.who} will bring the ${d.name.toLowerCase()} here`)}" style="left:${x * CELL}px;top:${y * CELL}px;width:${w * CELL}px;height:${h * CELL}px"><img src="${itemIcon(p.id)}" alt="" draggable="false"><span class="pt2">⇢</span></div>`;
  }).join('');
  for (const rsv of pend.reserved) {
    const i = inv.items.findIndex((s) => s.id === rsv.id);
    const it = i >= 0 && el.querySelector(`.item[data-i="${i}"]`);
    if (it) { it.classList.add('reserved'); it.title = `${rsv.who} will take this`; }
  }
}

export function mountGrids(root, app) {
  const grids = [...root.querySelectorAll('[data-inv]')].map((el) => ({ el, key: el.dataset.inv, rev: -1, eq: null }));
  for (const g of grids) {
    g.el.addEventListener('pointerdown', (e) => {
      const it = e.target.closest('.item');
      if (!it || e.button !== 0 || it.classList.contains('pending')) return;
      e.preventDefault();
      const i = +it.dataset.i;
      if (e.shiftKey) {
        const other = grids.find((o) => o !== g);
        if (other) app.H.moveItem(g.key, i, other.key, null, null);
        return;
      }
      const r = it.getBoundingClientRect();
      press = { g, i, it, x0: e.clientX, y0: e.clientY, offX: e.clientX - r.left, offY: e.clientY - r.top, r };
    });
  }
  return {
    refresh() {
      if (drag) return;
      for (const g of grids) {
        const ent = app.entity(g.key);
        const o = ent && ent.ref, inv = o && o.inv;
        if (!inv) continue;
        const eq = o.type === 'pawn' && o.equipped ? inv.items.find((s) => s.id === o.equipped) : null;
        const pend = pendingFor(app, g.key), sig = JSON.stringify(pend);
        if (inv.rev !== g.rev || eq !== g.eq || sig !== g.sig) { render(g.el, inv, g.key, eq, pend); g.rev = inv.rev; g.eq = eq; g.sig = sig; }
      }
    },
  };
}

export const dragging = () => !!(press || drag); // a panel holds still while an item is in the hand

export function attachDrop(app) {
  addEventListener('pointermove', (e) => {
    if (press && !drag && Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > 4) {
      const ghost = press.it.cloneNode(true);
      ghost.classList.add('ghost');
      const k = press.r.width / parseFloat(press.it.style.width); // the panel may be drawn larger than 1:1 (the HUD scale)
      ghost.style.transformOrigin = '0 0'; ghost.style.transform = `scale(${k})`;
      document.body.appendChild(ghost);
      press.it.classList.add('lifted');
      drag = { srcKey: press.g.key, i: press.i, ghost, offX: press.offX, offY: press.offY, it: press.it };
      app.itemInfo.hide();
    }
    if (!drag) return;
    drag.ghost.style.left = `${e.clientX - drag.offX}px`;
    drag.ghost.style.top = `${e.clientY - drag.offY}px`;
  });
  addEventListener('pointerup', (e) => {
    if (press && !drag) {
      const owner = app.entity(press.g.key)?.ref, st = owner && owner.inv.items[press.i], now = performance.now();
      if (st && owner.type === 'pawn' && isWearable(st.id) && lastClick && lastClick.key === press.g.key && lastClick.i === press.i && now - lastClick.t < 450) { app.H.wearItem(press.g.key, press.i); app.itemInfo.hide(); lastClick = null; press = null; return; }
      lastClick = { key: press.g.key, i: press.i, t: now };
      app.itemInfo.show(press.g.key, press.i, press.r); press = null; return;
    }
    press = null;
    if (!drag) return;
    const d = drag;
    drag = null;
    d.ghost.remove();
    d.it.classList.remove('lifted');
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const slot = under && under.closest('[data-slot]');
    if (slot) { app.H.wearItem(d.srcKey, d.i); return; }
    const grid = under && under.closest('[data-inv]');
    if (!grid) return;
    const r = grid.getBoundingClientRect(), cell = CELL * (r.width / parseFloat(grid.style.width)); // a cell as drawn, at the HUD scale
    const x = Math.round((e.clientX - d.offX - r.left) / cell), y = Math.round((e.clientY - d.offY - r.top) / cell);
    app.H.moveItem(d.srcKey, d.i, grid.dataset.inv, x, y);
  });
}
