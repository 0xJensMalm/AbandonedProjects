// The trade page (DIALOGUE.md, V4): Elias's stores on the left, the trader's cart on the right, and the
// table between them: what he gives, what he gets, a balance that tips, and her book (the slate).
// Click a tile to put one on the table (Shift: five), click it on the table to take it back.
// Opens when w.tradeOpen names a trader ("Let us trade"); Done says goodbye (farewell). The rules are
// in traders.js; this page only builds the offer and calls quote() and trade().
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { ITEMS } from '../items.js';
import { itemIcon } from '../itemart.js';
import { stored } from '../world.js';
import { TRADERS, quote, trade, sellPrice, buyPrice, traderHere, farewell, traderState } from '../traders.js';
import { say } from '../dialogue.js';

const fmt = (v) => (Math.round(v * 10) / 10).toString();

export function createTrade(app) {
  const el = $('tradepage');
  let tid = null, give = {}, take = {}, resume = null, key = '', note = '';

  const mine = (w) => Object.keys(ITEMS).filter((id) => ITEMS[id].worth && !['tool', 'wear'].includes(ITEMS[id].cat) && Math.floor(stored(w, id)) > 0);
  const have = (w, id) => Math.floor(stored(w, id));

  function tile(side, id, qty, price, extra = '') {
    const d = ITEMS[id];
    return `<button class="g" data-side="${side}" data-id="${id}" title="${esc(d.name)}: ${esc(d.desc || '')}"><img src="${itemIcon(id)}" alt="" draggable="false"><b>${fmt(qty)}</b><span class="pr">${fmt(price)}</span>${extra}</button>`;
  }
  function scale(bal) { // a beam that tips towards the heavier side
    const a = Math.max(-14, Math.min(14, -bal * 1.2));
    return `<svg class="scale" viewBox="0 0 160 70" aria-hidden="true"><path d="M80 18 L80 62 M60 66 H100" stroke="#2b2118" stroke-width="3" fill="none"/>
<g transform="rotate(${a} 80 18)"><path d="M22 18 H138" stroke="#2b2118" stroke-width="3"/><path d="M22 18 L12 38 H32 Z M138 18 L128 38 H148 Z" fill="#c9b78f" stroke="#2b2118" stroke-width="2"/></g><circle cx="80" cy="18" r="4" fill="#2b2118"/></svg>`;
  }

  function html(w) {
    const T = TRADERS[tid], t = traderHere(w, tid), st = traderState(w, tid);
    const q = quote(w, tid, give, take);
    const left = mine(w).filter((id) => have(w, id) - (give[id] || 0) > 0)
      .map((id) => tile('mine', id, have(w, id) - (give[id] || 0), buyPrice(tid, id), T.wants.includes(id) ? '<i class="want">wanted</i>' : '')).join('') || '<p class="none">Nothing she would take.</p>';
    const right = Object.entries(t.stock).filter(([id, n]) => n - (take[id] || 0) > 0)
      .map(([id, n]) => tile('cart', id, n - (take[id] || 0), sellPrice(tid, id), T.stock.some(([s, , once]) => s === id && once) ? '<i class="once">one only</i>' : '')).join('') || '<p class="none">The cart is bare.</p>';
    const tbl = (o, side, price) => Object.entries(o).map(([id, n]) => tile(side, id, n, price(tid, id) * n)).join('') || '<p class="none">—</p>';
    const ok = q.balance >= 0 && (Object.keys(give).length || Object.keys(take).length);
    return `<div class="rhead"><h2>${icon('crate')} ${esc(T.title)}</h2><span class="sub">She asks a little over worth and pays a little under, but full worth for ${esc(T.wants.map((id) => ITEMS[id].name.toLowerCase()).join(', '))}.</span><span class="sp"></span><button class="done" data-done>Done</button></div>
<div class="tbody">
  <section class="side"><h3>Your stores <small>what she pays</small></h3><div class="goods">${left}</div></section>
  <section class="mid">
    <div class="tbl"><h4>You give</h4><div class="goods small">${tbl(give, 'give', buyPrice)}</div></div>
    ${scale(q.balance)}
    <dl class="sums"><dt>You give</dt><dd>${fmt(q.gives)}</dd><dt>In her book</dt><dd>${fmt(st.slate)}</dd><dt>You get</dt><dd>${fmt(q.takes)}</dd>
      <dt class="tot">${q.balance >= 0 ? 'Left over, into her book' : 'Short'}</dt><dd class="tot ${q.balance < 0 ? 'bad' : ''}">${fmt(Math.abs(q.balance))}</dd></dl>
    <button class="deal" data-deal ${ok ? '' : 'disabled'}>${q.balance < 0 ? `${fmt(-q.balance)} short` : 'Shake on it'}</button>
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
    <div class="tbl"><h4>You get</h4><div class="goods small">${tbl(take, 'take', sellPrice)}</div></div>
  </section>
  <section class="side"><h3>Her cart <small>what she asks</small></h3><div class="goods">${right}</div></section>
</div>`;
  }

  function render() {
    const w = app.world;
    if (!tid || !traderHere(w, tid)) return;
    const k = JSON.stringify([give, take, note, traderState(w, tid).slate, traderHere(w, tid).stock, mine(w).map((id) => have(w, id))]);
    if (k === key) return;
    key = k;
    el.innerHTML = html(w);
  }
  function open(id) {
    tid = id; give = {}; take = {}; note = ''; key = '';
    app.closePages('trade');
    el.hidden = false;
    if (resume == null) { resume = app.state.speed || app.state.lastSpeed || 1; app.setSpeed(0); }
    render();
  }
  function close(sayBye = true) {
    const w = app.world, was = tid;
    tid = null;
    el.hidden = true;
    if (was && w.tradeOpen === was) {
      if (sayBye && traderHere(w, was)) say(w, { kind: 'person', lines: [{ who: was, text: TRADERS[was].bye }] });
      farewell(w, was);
    }
    if (resume != null) { app.setSpeed(resume); resume = null; }
  }
  const bump = (o, id, by, max) => { const n = Math.max(0, Math.min(max, (o[id] || 0) + by)); if (n) o[id] = n; else delete o[id]; };

  el.addEventListener('click', (e) => {
    const w = app.world, b = e.target.closest('button');
    if (!b || !tid) return;
    if (b.dataset.done != null) return close();
    if (b.dataset.deal != null) {
      const r = trade(w, tid, give, take);
      note = r.ok ? `Done. ${r.slate > 0 ? `She owes you ${fmt(r.slate)}.` : 'Square.'}` : r.reason;
      if (r.ok) { give = {}; take = {}; }
      return render();
    }
    const id = b.dataset.id, n = e.shiftKey ? 5 : 1;
    note = '';
    if (b.dataset.side === 'mine') bump(give, id, n, have(w, id));
    else if (b.dataset.side === 'cart') bump(take, id, n, traderHere(w, tid).stock[id] || 0);
    else if (b.dataset.side === 'give') bump(give, id, -n, Infinity);
    else if (b.dataset.side === 'take') bump(take, id, -n, Infinity);
    render();
  });

  return {
    isOpen: () => !!tid,
    close,
    update() {
      const w = app.world;
      if (w.tradeOpen && w.tradeOpen !== tid && traderHere(w, w.tradeOpen)) open(w.tradeOpen);
      else if (tid && (w.tradeOpen !== tid || !traderHere(w, tid))) close(false); // she had to go
      else if (tid) render();
    },
  };
}
