// Details for one item: what it is, its condition, and what it does as a tool.
import { $, esc } from './dom.js';
import { ITEMS } from '../items.js';
import { itemIcon } from '../itemart.js';
import { spoilDays, tempAt } from '../climate.js';
import { SLOT_NAME, wearLine } from '../wear.js';

const CAT = { material: 'Building material', food: 'Food', seed: 'Seeds', tool: 'Tool', wear: 'Clothing', part: 'Part', misc: 'Odds and ends' };
const condColor = (v) => (v >= 70 ? '#8fae62' : v >= 40 ? '#d4a73f' : '#b5654a');

export function createItemInfo(app) {
  const el = $('iteminfo');
  const hide = () => { el.hidden = true; };
  document.addEventListener('pointerdown', (e) => { if (!el.hidden && !e.target.closest('#iteminfo') && !e.target.closest('.item')) hide(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) hide(); });
  let cur = null; // what the panel shows: { key, i } in a grid, or { pawn, slot } worn
  el.addEventListener('click', (e) => {
    if (!cur) return;
    if (e.target.closest('[data-wear]')) { app.H.wearItem(cur.key, cur.i); hide(); }
    if (e.target.closest('[data-takeoff]')) { app.H.takeOff(cur.pawn, cur.slot); hide(); }
  });
  function render(s, owner, anchor, ref) {
    cur = ref;
      const d = ITEMS[s.id], t = d.tool;
      const pawn = owner.type === 'pawn' ? owner : null;
      const rows = [];
      if (d.stack > 1) rows.push(['Quantity', `${Math.round(s.qty * 10) / 10}${d.unit ? ` ${d.unit}` : ''} (stacks to ${d.stack})`]);
      if (d.day) rows.push(['Food value', `${(Math.round(s.qty * d.day * 10) / 10).toFixed(1)} days`]);
      if (d.cat === 'food') {
        const f = Math.round((s.fresh ?? 1) * 100), days = spoilDays(app.world, owner, s), t = Math.round(tempAt(app.world, owner));
        rows.push(['Freshness', `<span class="bar"><i style="width:${f}%;background:${condColor(f)}"></i></span>${f}%`, true]);
        rows.push(['Keeps here', days === Infinity ? `Frozen (${t} °C): it will not spoil` : `About ${days < 2 ? `${Math.round(days * 24)} hours` : `${Math.round(days)} days`} at ${t} °C`]);
      }
      if (s.cond != null) rows.push(['Condition', `<span class="bar"><i style="width:${Math.round(s.cond)}%;background:${condColor(s.cond)}"></i></span>${Math.round(s.cond)}%`, true]);
      if (t) {
        rows.push(['Used for', esc(t.for)], ['Damage', `${t.damage}`], ['Bonus', esc(t.bonus)], ['Wear', esc(t.drawback)]);
        if (pawn) rows.push(['Status', pawn.equipped === s.id ? 'Equipped now' : 'In the backpack: equipped automatically when needed']);
        else rows.push(['Status', 'Not carried. Select the survivor and right-click this to pick it up.']);
      }
      if (d.wear) {
        rows.push(['Worn on', SLOT_NAME[d.wear.slot]], ['Effect', esc(wearLine(s.id))]);
        if (pawn) rows.push(['Status', ref.slot ? 'Worn now' : 'In the backpack. Double-click it, or drag it to its slot.']);
      }
      rows.push(['Size', `${d.size[0]} × ${d.size[1]} slots`]);
      el.innerHTML = `<div class="ih"><img src="${itemIcon(s.id)}" alt=""><div><h4>${esc(d.name)}</h4><p class="tag">${CAT[d.cat]}</p></div><button class="x" data-close aria-label="Close">×</button></div>
<p class="desc">${esc(d.desc || '')}</p>${rows.map(([l, v, raw]) => `<div class="row"><span>${esc(l)}</span><b>${raw ? v : esc(v)}</b></div>`).join('')}${d.wear && pawn ? (ref.slot ? '<button class="act ghostbtn" data-takeoff>Take it off</button>' : '<button class="act ghostbtn" data-wear>Put it on</button>') : ''}`;
      el.hidden = false;
      const r = el.getBoundingClientRect();
      // beside the panel the item lives in, not on top of it
      const panel = document.getElementById('inspector');
      const pr = panel && !panel.hidden ? panel.getBoundingClientRect() : anchor;
      let x = pr.right + 10, y = anchor.top;
      if (x + r.width > innerWidth - 8) x = pr.left - r.width - 10;
      if (x + r.width > innerWidth - 8) x = anchor.left - r.width - 10;
      if (x < 8) x = 8;
      if (y + r.height > innerHeight - 8) y = innerHeight - r.height - 8;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
  }
  return {
    hide,
    show(key, i, anchor) {
      const owner = app.entity(key)?.ref;
      const s = owner && owner.inv.items[i];
      if (!s) return hide();
      render(s, owner, anchor, { key, i });
    },
    showWorn(pawn, slot, anchor) {
      const s = pawn.worn && pawn.worn[slot];
      if (!s) return hide();
      render(s, pawn, anchor, { pawn, slot });
    },
  };
}
