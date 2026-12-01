// Right-click orders for the selected survivor: a ring of icon buttons around the cursor (RimWorld's float menu, as a ring).
// The wording of the hovered order shows under the centre; Shift queues it.
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { availableOrders, order } from '../sim.js';
import { pick } from '../inspect.js';

const ORDER_ICON = [
  [/^go here/i, 'pin'], [/fell|chop/i, 'axe'], [/salvage/i, 'scrap'], [/water the|waters|haul water|fill/i, 'water'], [/drink/i, 'water'], [/eat/i, 'bread'], [/sleep/i, 'bed'],
  [/firewood|fire/i, 'fire'], [/lock/i, 'lock'], [/build|construct|repair|rebuild|fit |fix|make/i, 'hammer'], [/dig|till|sow|plot|harvest|plant/i, 'shovel'],
  [/haul|put|take|stash|pick up|carry/i, 'crate'], [/fish|berr|gather/i, 'hand'], [/investigate|look/i, 'eye'],
];
export const iconFor = (label) => (ORDER_ICON.find(([re]) => re.test(label)) || [0, 'hand'])[1];

export function createOrders(app) {
  const el = $('ctx');
  let opts = [], pawn = null, queue = false;
  const close = () => { el.hidden = true; el.innerHTML = ''; opts = []; };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b || b.disabled) return;
    const o = opts[+b.dataset.i];
    order(app.world, pawn, o.make(), { queue: queue || e.shiftKey });
    app.inspector.invalidate();
    close();
  });
  el.addEventListener('pointerover', (e) => {
    const b = e.target.closest('button[data-i]');
    const rl = el.querySelector('.rl');
    if (!rl) return;
    if (!b) { rl.hidden = true; return; }
    const o = opts[+b.dataset.i];
    rl.innerHTML = `${esc(o.label)}${o.disabled ? `<i>${esc(o.disabled)}</i>` : ''}`;
    rl.hidden = false;
  });
  document.addEventListener('pointerdown', (e) => { if (!el.hidden && !e.target.closest('#ctx')) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  return {
    close,
    // Opens at the cursor for whatever is under it. Returns false if nothing to offer.
    open(p, clientX, clientY, worldPt, shift) {
      pawn = p;
      queue = shift;
      const ent = pick(app.world, app.state, worldPt.x, worldPt.y);
      opts = availableOrders(app.world, p, ent && !(ent.kind === 'obj' && ent.ref === p) ? ent : null, worldPt);
      if (!opts.length) { close(); return false; }
      const n = opts.length, R = n <= 6 ? 60 : n <= 10 ? 78 : 96, m = R + 40;
      const cx = Math.max(m, Math.min(innerWidth - m, clientX)), cy = Math.max(m + 50, Math.min(innerHeight - m - 60, clientY));
      el.style.left = `${cx}px`; el.style.top = `${cy}px`;
      el.innerHTML = `<div class="ch">${esc(p.name)}${shift ? ' · queue' : ''}</div>${opts.map((o, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        return `<button class="rb" data-i="${i}" ${o.disabled ? 'disabled' : ''} style="--x:${Math.round(Math.cos(a) * R)}px;--y:${Math.round(Math.sin(a) * R)}px;animation-delay:${i * 15}ms" title="${esc(o.label)}">${icon(iconFor(o.label))}</button>`;
      }).join('')}<div class="rl" hidden></div>`;
      el.hidden = false;
      return true;
    },
  };
}
