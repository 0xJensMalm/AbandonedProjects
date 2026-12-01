// The work page: everyone against every kind of work, as coloured dots (1 first … 4 last, empty never). Click a dot to change it.
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { WORKTYPES } from '../sim.js';

const WICON = { construct: 'hammer', repair: 'wrench', salvage: 'scrap', craft: 'build', haulwater: 'water', cutwood: 'axe', grow: 'shovel', gather: 'hand', haul: 'crate' };

export function createWork(app) {
  const el = $('workpage');
  let key = '';
  el.addEventListener('click', (e) => {
    const d = e.target.closest('[data-dot]');
    if (d) {
      const p = app.world.objects.find((o) => o.id === d.dataset.p);
      if (p) { const v = p.work[d.dataset.dot] || 0; p.work[d.dataset.dot] = v >= 4 ? 0 : v + 1; app.inspector.invalidate(); key = ''; update(); }
    } else if (e.target.closest('[data-close]')) close();
  });
  const isOpen = () => !el.hidden;
  function open() { app.closePages('work'); el.hidden = false; key = ''; update(); app.syncButtons(); }
  function close() { el.hidden = true; app.syncButtons(); }
  function update() {
    if (!isOpen()) return;
    const ps = app.world.objects.filter((o) => o.type === 'pawn'), k = ps.map((p) => `${p.id}${JSON.stringify(p.work)}`).join('|');
    if (k === key) return;
    key = k;
    el.innerHTML = `<div class="pghead"><div><h2>Work</h2><p class="tag">1 is done first, empty never. Same number: the left one first.</p></div><button class="x" data-close aria-label="Close">×</button></div>
<div class="pgbody"><table class="wgrid"><thead><tr><th></th>${WORKTYPES.map((w) => `<th>${icon(WICON[w.id] || 'hand')}${esc(w.label)}</th>`).join('')}</tr></thead>
<tbody>${ps.map((p) => `<tr><td class="who">${esc(p.name)}</td>${WORKTYPES.map((w) => { const v = p.work[w.id] || 0; return `<td><button class="dot ${v ? `p${v}` : ''}" data-dot="${w.id}" data-p="${p.id}" title="${esc(w.label)}: ${v || 'never'}">${v || ''}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table>
<p class="note">Tools in the backpack are picked up automatically for the job. Orders you give come before all of this.</p></div>`;
  }
  return { open, close, toggle() { if (isOpen()) close(); else open(); }, isOpen, update };
}
