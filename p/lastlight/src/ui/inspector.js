// The info panel: whatever you picked, always in the same place, bottom left. A picture (the painted portrait,
// or the thing's own model), its name and what it is doing; tabs for the rest (tabsFor in inspect.js says which);
// the actions along the foot. Rebuilt only when the selection, the tab or the world changes.
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { describe, isActive, centerOf, tabsFor, TAB_NAME } from '../inspect.js';
import { mountGrids, dragging } from './invgrid.js';
import { gauge, doingIcon } from './hud.js';
import { iconFor } from './orders.js';
import { ART, partArt, partStat } from './radio.js';
import { thumbnail } from '../render.js';
import { itemIcon, objectPicture } from '../itemart.js';
import { ITEMS } from '../items.js';
import { SLOTS, SLOT_NAME, warmthOf, speedOf } from '../wear.js';
import { availableOrders, order } from '../sim.js';
import { kitOf, part, signalAt, reachKm, radioOn, SLOT_NAMES } from '../radio.js';
import { away } from '../trips.js';
import { SKILLS, levelOf, progressOf, MAX_LEVEL } from '../skills.js';
import { CROPS, CROP_IDS, CAUSES, STAGES, fitWord, fitWhy, healthWord } from '../food.js';
import { fertWord, SOIL_WORDS } from '../soil.js';

const condColor = (v) => (v >= 70 ? '#5d7f39' : v >= 50 ? '#b3801f' : '#a5452c');
const BAR_ICON = { Rest: 'bed', Food: 'bread', Thirst: 'water', Health: 'heart' };
const PEOPLE = new Set(['pawn', 'trader', 'stranger']);
const GLYPH = { room: 'home', roof: 'home', wire: 'bolt', 'wire-in': 'bolt', stream: 'water' };
const GRADE = { clear: 'Clear', fair: 'Fair', weak: 'Weak', none: 'Nothing' };
const bar = (v, color) => `<span class="bar wide"><i style="width:${Math.round(v)}%;background:${color}"></i></span>`;
const rowsHtml = (rows) => (rows.length ? `<div class="rows">${rows.map(([l, v]) => `<div class="row"><span>${esc(l)}</span><b>${v}</b></div>`).join('')}</div>` : '');

// ---------- tab bodies ----------
function pawnStatus(m, p) {
  const warm = warmthOf(p), quick = Math.round((speedOf(p) - 1) * 100);
  const rows = m.rows.filter(([l]) => l !== 'Doing').map(([l, v]) => [l, esc(v)]);
  rows.push(['Warmth', `+${Math.round(warm * 10) / 10} °C from clothes${quick > 0 ? ` · ${quick}% faster on foot` : ''}`]);
  return `<div class="gauges">${m.bars.map((b) => `<span>${gauge(BAR_ICON[b.label] || 'heart', b.v, b.label)}<small>${b.label} ${Math.round(b.v * 100)}%</small></span>`).join('')}</div>${rowsHtml(rows)}`;
}
function gearHtml(p) {
  const doll = SLOTS.map((k) => { const s = p.worn && p.worn[k]; return s
    ? `<button class="slot full" data-slot="${k}" title="${esc(ITEMS[s.id].name)}"><img src="${itemIcon(s.id)}" alt="" draggable="false"><i style="width:${Math.round(s.cond ?? 100)}%"></i><span>${SLOT_NAME[k]}</span></button>`
    : `<button class="slot" data-slot="${k}" title="${SLOT_NAME[k]}: nothing. Drag clothes here."><span>${SLOT_NAME[k]}</span></button>`; }).join('');
  return `<div class="gear"><div class="doll">${doll}</div><div><div class="invgrid" data-inv="obj:${p.id}"></div></div></div><p class="note">Double-click clothes to put them on. Drag between the slots and the backpack.</p>`;
}
function ordersHtml(m) {
  const qn = m.queue.filter((q) => q.i >= 0).length;
  const queue = m.queue.length ? m.queue.map((q) => `<div class="qrow"><span>${q.i < 0 ? '▸ ' : `${q.i + 1}. `}${esc(q.label)}${q.forced ? '' : ' <em>(own choice)</em>'}</span><span class="qb">${q.i >= 0 ? `<button class="mini" data-now="${q.i}" title="Do this now">Now</button>${q.i > 0 ? `<button class="mini" data-up="${q.i}" title="Move up">▲</button>` : ''}${q.i < qn - 1 ? `<button class="mini" data-down="${q.i}" title="Move down">▼</button>` : ''}` : ''}${q.forced ? `<button class="mini" data-unq="${q.i}" title="Cancel">×</button>` : ''}</span></div>`).join('') : '<p class="note">No orders. Working through his priorities.</p>';
  const prio = m.work.map((w) => `<button class="prio p${w.v || 0}" data-prio="${w.id}" title="${esc(w.label)}: ${w.v ? `priority ${w.v}` : 'never'}. Click to change."><b>${w.v || '–'}</b>${esc(w.label)}</button>`).join('');
  return `${queue}<div class="sec"><h3>Work priorities</h3><div class="prios">${prio}</div></div><p class="note">${esc(m.hint)}</p>`;
}
function statusHtml(m, w) {
  if (m.field) return fieldHtml(m.field);
  const out = [];
  if (m.desc) out.push(`<p class="desc">${esc(m.desc)}</p>`);
  const rows = [];
  if (m.material) rows.push(['Material', esc(m.material.name)]);
  for (const [l, v] of m.rows) rows.push([l, esc(v)]);
  if (m.radio) {
    const sig = signalAt(w), on = radioOn(w) && !away(w);
    rows.unshift(['Tuned to', on ? `${sig.station ? esc(sig.station.name) : 'Nothing but static'} · ${GRADE[sig.grade]}` : 'Silent']);
    rows.splice(1, 0, ['Reach', `about ${Math.round(reachKm(w) / 5) * 5} km`]);
  }
  out.push(rowsHtml(rows));
  if (m.modes) out.push(`<div class="sec"><h3>Lights</h3><div class="seg">${[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']].map(([v, l]) => `<button class="${m.modes.cur === v ? 'on' : ''}" data-mode="${v}">${l}</button>`).join('')}</div><p class="note">Auto: on from dusk to dawn. ${esc(m.modes.note)}</p></div>`);
  if (m.hint) out.push(`<p class="note">${esc(m.hint)}</p>`);
  return out.join('');
}
// ---------- the field ----------
const FIT_TONE = { good: 'ok', fair: 'watch', poor: 'bad' };
const pct = (v) => Math.round(v * 100);
// a gauge with a label, a bar, and (for moisture) the band the crop is happy in shaded behind the marker
function meter(label, v, tone, text, band = null) {
  const b = band ? `<em class="band" style="left:${pct(band[0])}%;width:${pct(Math.min(1, band[1]) - band[0])}%"></em><em class="mark" style="left:${pct(v)}%"></em>` : `<i class="${tone}" style="width:${pct(v)}%"></i>`;
  return `<div class="fm"><span>${label}</span><span class="track">${b}</span><b class="${tone}">${esc(text)}</b></div>`;
}
function fieldHtml(f) {
  const c = f.c, crop = f.growing || f.crop, out = [];
  // what it grows: a tile per crop, with how well this ground suits it and the seed in store
  out.push(`<div class="crops">${CROP_IDS.map((id) => { const fit = f.fits[id], word = fitWord(fit);
    return `<button class="crop${id === f.crop ? ' on' : ''}" data-crop="${id}" title="${esc(CROPS[id].name)}: ${word} ground here${fitWhy(id, f.soil) ? ` (${fitWhy(id, f.soil)})` : ''}. ${f.seeds[id]} seed in store. ${esc(CROPS[id].desc)}"><img src="${itemIcon(CROPS[id].yield[0][0])}" alt=""><span>${esc(CROPS[id].name)}</span><i class="fit ${FIT_TONE[word]}">${word}</i><small>${f.seeds[id] ? `${f.seeds[id]} seed` : 'no seed'}</small></button>`; }).join('')}</div>`);
  if (!f.crop) out.push(`<p class="ask">${icon('leaf')} Choose what this field grows. ${f.marked ? 'Elias turns the soil with a shovel first.' : ''}</p>`);
  else if (f.growing && f.crop !== f.growing) out.push(`<p class="note">Still growing ${esc(CROPS[f.growing].name.toLowerCase())}; ${esc(CROPS[f.crop].name.toLowerCase())} goes in after the harvest.</p>`);
  // how far along: the stages, the current one marked
  if (f.sown) out.push(`<div class="stages">${STAGES.map((s, i) => `<span class="${i < f.stage ? 'past' : i === f.stage ? 'now' : ''}"><i></i>${s}</span>`).join('')}</div><p class="eta">${f.ready ? `${f.ready} of ${f.sown} beds ready to harvest` : `Ready in about ${f.daysLeft} warm day${f.daysLeft > 1 ? 's' : ''}`}</p>`);
  const meters = [];
  if (f.sown) {
    const tone = f.health >= 65 ? 'ok' : f.health >= 40 ? 'watch' : 'bad';
    meters.push(meter('Health', f.health / 100, tone, `${f.health}% · ${f.cause && f.health < 90 ? CAUSES[f.cause].word : healthWord(f.health)}`));
  }
  if (crop) {
    const [lo, hi] = CROPS[crop].water, w = f.water, tone = w < lo ? 'bad' : hi < 1 && w > hi ? 'watch' : 'ok';
    meters.push(meter('Moisture', w, tone, `${pct(w)}% · ${w < lo ? 'too dry' : hi < 1 && w > hi ? 'very wet' : 'right'}`, [lo, hi]));
    const fw = fitWord(f.fits[crop]);
    meters.push(meter('Soil fit', f.fits[crop], FIT_TONE[fw], `${fw}${fitWhy(crop, f.soil, f.fert) ? ` · ${fitWhy(crop, f.soil, f.fert)}` : ''}`));
  } else meters.push(meter('Moisture', f.water, 'ok', `${pct(f.water)}%`));
  meters.push(meter('Fertility', f.fert, f.fert >= 0.5 ? 'ok' : f.fert >= 0.3 ? 'watch' : 'bad', fertWord(f.fert)));
  if (f.weeds > 0.05) meters.push(meter('Weeds', f.weeds, f.weeds > 0.5 ? 'bad' : f.weeds > 0.3 ? 'watch' : 'ok', f.weeds > 0.5 ? 'choking it' : f.weeds > 0.3 ? 'coming up' : 'a few'));
  out.push(`<div class="meters">${meters.join('')}</div>`);
  const rows = [];
  if (f.sown && f.expectId) rows.push(`<div class="fr"><img src="${itemIcon(f.expectId)}" alt=""><span>About <b>${f.expect} ${esc(ITEMS[f.expectId].unit || '×')}</b> ${esc(ITEMS[f.expectId].name.toLowerCase())} at harvest</span></div>`);
  rows.push(`<div class="fr">${icon('sun')}<span>${esc(f.weather)}</span></div>`);
  const parts = [f.sown && `${f.sown} growing`, f.bare && `${f.bare} ${f.crop ? 'to sow' : 'turned, waiting'}`, f.marked && `${f.marked} to turn (shovel)`].filter(Boolean);
  rows.push(`<div class="fr">${icon('shovel')}<span>${f.tiles.length} beds · ${esc(parts.join(' · '))} · ${esc(SOIL_WORDS[f.soilKind])}</span></div>`);
  if (f.bed) rows.push(`<div class="fr">${icon('pin')}<span>This bed: ${f.bed.health}% health, ${pct(f.bed.water)}% moisture${f.bed.cause ? `, ${esc(CAUSES[f.bed.cause].word)}` : ''}</span></div>`);
  out.push(`<div class="frows">${rows.join('')}</div>`);
  return `<div class="fld">${out.join('')}</div>`;
}
function skillsHtml(p) {
  return `<div class="skills">${SKILLS.map((s) => { const l = levelOf(p, s.id), f = progressOf(p, s.id);
    return `<div class="sk"><span>${esc(s.name)}</span><b>${l}</b><span class="bar"><i style="width:${Math.round((l >= MAX_LEVEL ? 1 : f) * 100)}%;background:var(--moss)"></i></span></div>`; }).join('')}</div><p class="note">Skills grow with practice and when a part of the plan is done.</p>`;
}
function contentsHtml(m, pawn) {
  const mine = `<div><h3 class="gt">${esc(m.inv.title)}</h3><div class="invgrid" data-inv="${esc(m.inv.key)}"></div></div>`;
  const pack = pawn ? `<div><h3 class="gt">${esc(pawn.name)}'s backpack</h3><div class="invgrid" data-inv="obj:${pawn.id}"></div></div>` : '';
  return `<div class="gear">${mine}${pack}</div>${pawn ? `<p class="note">Drag between the grids, or Shift+click to move a stack. ${esc(pawn.name)} walks over first if he is not next to it.</p>` : ''}`;
}
function makeHtml(b) {
  return `<div class="sec"><h3>Production queue</h3>${b.working ? `<p class="note">Elias is at the bench: ${esc(b.working.toLowerCase())}.</p>` : ''}${b.bills.length ? b.bills.map((q) => `<div class="qrow"><span>${q.qty}× ${esc(q.name)}${q.afford ? '' : ' <em>(short of materials)</em>'}</span><span class="qb"><button class="mini" data-bq="${q.i}" data-by="-1" title="One fewer">−</button><button class="mini" data-bq="${q.i}" data-by="1" title="One more">+</button>${q.i > 0 ? `<button class="mini" data-bm="${q.i}" data-by="-1" title="Move up">▲</button>` : ''}${q.i < b.bills.length - 1 ? `<button class="mini" data-bm="${q.i}" data-by="1" title="Move down">▼</button>` : ''}<button class="mini" data-bq="${q.i}" data-by="-999" title="Remove">×</button></span></div>`).join('') : '<p class="note">Empty. Add a blueprint below.</p>'}</div>
<div class="sec"><h3>Blueprints</h3>${b.recipes.map((r) => `<div class="bprow${r.known ? '' : ' locked'}"><div><b>${esc(r.name)}</b><em>${r.known ? `${esc(r.cost)} · ${r.min} min` : `Needs ${esc(r.manual)}. Found out there.`}</em></div>${r.known ? `<button class="mini" data-bill="${r.id}" title="${esc(r.desc)}">Make</button>` : ''}</div>`).join('')}<p class="note">Elias works the queue from the top when Craft is in his priorities. Finished things are left by the bench.</p></div>`;
}
function partsHtml(w) {
  const k = kitOf(w);
  return `${['receiver', 'antenna', 'battery'].map((slot) => { const p = part(slot, k[slot]);
    return `<div class="kit">${partArt(p.id ?? 'none')}<div><span class="axis">${SLOT_NAMES[slot]}</span><b>${esc(p.name)}</b><em>${partStat(slot, p)}</em></div></div>`; }).join('')}<p class="note">Fit new parts on the radio page (Tune the radio).</p>`;
}
function logHtml(w) {
  const heard = (w.radio && w.radio.heard) || [];
  if (!heard.length) return '<p class="note">Nothing written down yet. The next broadcast goes in here.</p>';
  return `${heard.slice(-4).reverse().map((e) => `<div class="bc"><span class="axis">Day ${e.day} · ${esc(e.time)}</span>${e.lines.map((l) => `<p><i>${esc(l.from)}:</i> ${esc(l.text)}</p>`).join('')}</div>`).join('')}<p class="note">The whole logbook is on the radio page.</p>`;
}
function linksHtml(m) {
  const out = [];
  if (m.connected.length) out.push(`<div class="sec"><h3>Connected to</h3><div class="chips">${m.connected.map((c) => `<button class="chip" data-go="${esc(c.key)}"><i>${esc(c.via)}</i>${esc(c.name)}</button>`).join('')}</div></div>`);
  if (m.upgrades.length) out.push(`<div class="sec"><h3>Upgrades</h3>${m.upgrades.map((u) => `<div class="upg"><div><span class="axis">${esc(u.axis)}</span><b>${esc(u.name)}</b><em>${esc(u.effect)}</em></div><div class="cost">${esc(u.cost)}<button class="mini" data-upg="${esc(u.name)}">Upgrade</button></div></div>`).join('')}</div>`);
  return out.join('');
}

export function createInspector(app) {
  const el = $('inspector');
  let key = '', current = null, grids = null, tab = 'status', tabs = [], selFor = null, orders = [], pic = '', bodyTab = '', wantTab = null;
  const lastTab = {}; // per kind of thing: a survivor reopens on the tab you last used for him
  const kindOf = (e) => (e.kind === 'obj' ? e.ref.type : e.kind);
  const pawnOf = () => app.world.objects.find((o) => o.type === 'pawn');

  // the picture: the painted portrait for people, the thing's own model for objects, a glyph for the rest
  function avatar(e) {
    const box = document.createElement('div');
    box.className = 'avatar';
    if (e.kind === 'obj' && PEOPLE.has(e.ref.type) && app.hud) { box.appendChild(app.hud.face(e.ref)); box.classList.add('person'); return box; }
    const id = e.kind === 'obj' ? `obj:${e.ref.type}` : e.kind === 'cell' ? `cell:${e.ref.kind}` : e.kind === 'floor' ? 'cell:floor' : e.kind === 'plot' ? `plot:${e.ref.crop || 'field'}` : e.kind === 'cable' ? 'cable:cable' : null;
    const painted = e.kind === 'obj' && objectPicture(e.ref.type);
    if (painted) { const img = document.createElement('img'); img.src = painted.src; img.alt = ''; box.appendChild(img); box.classList.add('painted'); return box; }
    if (id) {
      try {
        const src = thumbnail(id), c = document.createElement('canvas'); // the shelf owns the cached canvas; draw a copy
        c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
        box.appendChild(c);
        return box;
      } catch (err) { /* fall through to a glyph */ }
    }
    box.innerHTML = icon(GLYPH[e.kind] || 'eye');
    box.classList.add('glyph');
    return box;
  }

  // who is working on this thing right now (salvaging the car, building the wall): their progress shows on its card too
  const workerOn = (e) => e && !(e.kind === 'obj' && e.ref.type === 'pawn') ? app.world.objects.find((q) => q.type === 'pawn' && q.job && q.job.target === e.key) || null : null;
  function headHtml(m, e, p) {
    const wk = workerOn(e);
    const doing = wk ? `<p class="doing">${icon(doingIcon(wk))}<span>${esc(wk.name)}: ${esc(wk.activity || wk.job.label)}</span></p><p class="doing"><span class="bar wide"><i id="iprog" style="width:0%;background:#b3801f"></i></span><em id="iprogt">–</em></p>`
      : p ? `<p class="doing">${icon(doingIcon(p))}<span>${esc(p.job ? p.job.label : 'Nothing in particular')}</span></p><p class="doing"><span class="bar wide"><i id="iprog" style="width:0%;background:#b3801f"></i></span><em id="iprogt">–</em></p>`
      : m.cond != null ? `<p class="doing">${bar(m.cond, condColor(m.cond))}<small>${Math.round(m.cond)}% wear</small></p>`
        : m.bars ? `<p class="doing">${bar(m.bars[0].v * 100, condColor(m.bars[0].v * 100))}</p>` : '';
    return `<div class="iname"><h2>${esc(m.name)}</h2><p class="tag">${esc(m.tag)}</p>${doing}</div><button class="x" data-close aria-label="Close">×</button>`;
  }
  function bodyHtml(m, p) {
    const w = app.world, p0 = pawnOf();
    switch (tab) {
      case 'gear': return gearHtml(p);
      case 'orders': return ordersHtml(m);
      case 'skills': return skillsHtml(p);
      case 'contents': return contentsHtml(m, p0 && !away(w) ? p0 : null);
      case 'make': return makeHtml(m.bench);
      case 'parts': return partsHtml(w);
      case 'log': return logHtml(w);
      case 'links': return linksHtml(m);
      default: return p ? pawnStatus(m, p) : statusHtml(m, w);
    }
  }
  // the foot: what Elias can be sent to do with it (as an order), then what can be done to the thing itself
  function footHtml(m, e, p) {
    const p0 = pawnOf();
    const at = e.kind === 'stream' && app.state.selAt ? app.state.selAt : centerOf(app.world, e); // the stream: where you clicked it
    orders = !p && p0 && !away(app.world) ? availableOrders(app.world, p0, e, at).filter((o) => o.label !== 'Go here') : [];
    const os = orders.map((o, i) => `<button class="order" data-ord="${i}" ${o.disabled ? `disabled title="${esc(o.disabled)}"` : `title="Send ${esc(p0.name)}. Shift queues it."`}>${icon(iconFor(o.label))}${esc(o.label)}</button>`);
    const as = m.actions.map((a, i) => `<button data-act="${i}" ${a.disabled ? `disabled title="${esc(a.disabled)}"` : ''}>${esc(a.label)}</button>`);
    if (p) as.push(`<button data-work>${icon('work')}All work</button>`);
    return os.concat(as).join('');
  }

  function onClick(ev) {
    const t = ev.target.closest('button');
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.slot) { const pw = app.H.selectedPawn(); if (pw && pw.worn && pw.worn[d.slot]) app.itemInfo.showWorn(pw, d.slot, t.getBoundingClientRect()); return; }
    if (d.close !== undefined) app.select(null);
    else if (d.tab) { tab = d.tab; lastTab[selFor.kind] = tab; key = ''; }
    else if (d.ord !== undefined) { const o = orders[+d.ord], p0 = pawnOf(); if (o && p0) order(app.world, p0, o.make(), { queue: ev.shiftKey }); key = ''; }
    else if (d.work !== undefined) app.work.open();
    else if (d.go) app.select(d.go);
    else if (d.upg) t.closest('.upg').querySelector('em').textContent = 'Upgrades arrive in Phase 4.';
    else if (d.act !== undefined && current) { current.actions[+d.act].run(); key = ''; }
    else if (d.prio) { const p = app.H.selectedPawn(); if (p) { const v = p.work[d.prio] || 0; app.H.setPriority(d.prio, v >= 4 ? 0 : v + 1); } }
    else if (d.unq !== undefined) { app.H.cancelOrder(+d.unq); key = ''; }
    else if (d.now !== undefined) { app.H.doNow(+d.now); key = ''; }
    else if (d.up !== undefined) { app.H.moveOrder(+d.up, -1); key = ''; }
    else if (d.down !== undefined) { app.H.moveOrder(+d.down, 1); key = ''; }
    else if (d.mode && current && current.modes) { current.modes.set(d.mode); key = ''; }
    else if (d.crop && current && current.field) { current.field.set(d.crop); key = ''; }
    else if (d.bill && current && current.bench) { current.bench.add(d.bill); key = ''; }
    else if (d.bq !== undefined && current && current.bench) { current.bench.change(+d.bq, +d.by); key = ''; }
    else if (d.bm !== undefined && current && current.bench) { current.bench.move(+d.bm, +d.by); key = ''; }
  }
  el.addEventListener('click', onClick);
  // the belt sits beside the panel on narrow screens; it needs its own width for that
  const fitBelt = () => document.documentElement.style.setProperty('--beltw', `${$('belt').offsetWidth}px`);
  addEventListener('resize', fitBelt);
  requestAnimationFrame(fitBelt);

  return {
    invalidate() { key = ''; },
    // pick a thing and open its card on a tab (the car after a salvaged load: its Contents)
    show(sel, t) { if (app.state.sel === sel) tab = t; else wantTab = t; app.select(sel); },
    update() {
      const { world, state } = app;
      if (grids && !el.hidden) grids.refresh();
      const pb = document.getElementById('iprog');
      if (pb && !el.hidden) { // live work progress for the selected survivor
        const pe = state.sel && app.entity(state.sel), wk = workerOn(pe), pr = wk ? wk.progress : pe && pe.ref && pe.ref.progress;
        pb.style.width = `${Math.round((pr || 0) * 100)}%`;
        document.getElementById('iprogt').textContent = pr != null ? `${Math.round(pr * 100)}%` : '–';
      }
      const e = state.sel ? app.entity(state.sel) : null;
      const live = e && isActive(world, state, e);
      if (state.sel && !live) state.sel = null;
      document.body.classList.toggle('inspecting', !!live && !state.tool && !state.moving);
      if (!live || state.tool || state.moving) { el.hidden = true; key = ''; selFor = null; pic = ''; return; }
      const p = e.kind === 'obj' && e.ref.type === 'pawn' ? e.ref : null;
      const pawnKey = p ? `|${p.activity}|${p.queue && p.queue.length}|${p.job && p.job.label}|${Math.round((p.needs?.rest || 0) * 50)}|${Math.round((p.needs?.food || 0) * 50)}|${Math.round((p.health || 0) * 50)}|${Math.round((p.needs?.thirst || 0) * 50)}|${JSON.stringify(p.work)}|${p.equipped}|${p.inv.rev}|${SLOTS.map((k) => (p.worn && p.worn[k] ? p.worn[k].id + Math.round((p.worn[k].cond ?? 100) / 5) : '')).join(',')}|${(p.queue || []).map((j) => j.label).join(',')}|${JSON.stringify(p.skills || {})}` : '';
      const p0 = pawnOf();
      const objKey = e.kind === 'obj' && (e.ref.type === 'switch' || e.ref.type === 'lamp') ? `|${e.ref.mode}|${world.power.lamps}`
        : e.kind === 'obj' && e.ref.type === 'workbench' ? `|${JSON.stringify(e.ref.bills || [])}|${p0 && p0.job && p0.job.label}`
          : e.kind === 'obj' && e.ref.type === 'radio' ? `|${(world.radio?.heard || []).length}|${JSON.stringify(kitOf(world))}|${signalAt(world).grade}|${Math.round(reachKm(world) / 5)}|${radioOn(world)}`
            : e.kind === 'obj' && !p ? `|${e.ref.state || ''}|${p0 ? p0.inv.rev : ''}|${Math.round(world.clock.min / 10)}` : '';
      const wk = workerOn(e), workKey = wk ? `|${wk.id}|${wk.activity}` : '';
      const k = `${state.sel}|${tab}|${state.cut}|${state.roof}|${world.rev}${pawnKey}${objKey}${workKey}`;
      if (k === key || dragging()) return;
      key = k;
      current = describe(world, state, e, app.H);
      tabs = tabsFor(current);
      if (!selFor || selFor.sel !== state.sel) { // a new selection opens on the tab last used for its kind (or the one asked for)
        selFor = { sel: state.sel, kind: kindOf(e) };
        tab = tabs.includes(wantTab) ? wantTab : tabs.includes(lastTab[selFor.kind]) ? lastTab[selFor.kind] : tabs[0];
        wantTab = null;
      }
      if (!tabs.includes(tab)) tab = tabs[0];
      app.itemInfo.hide();
      const scroll = bodyTab === `${state.sel}|${tab}` ? el.querySelector('.ibody')?.scrollTop || 0 : 0;
      bodyTab = `${state.sel}|${tab}`;
      if (pic !== state.sel) { // the picture only changes with the selection
        pic = state.sel;
        el.innerHTML = '<div class="ihead"><div class="ipic"></div><div class="itext"></div></div><nav class="itabs"></nav><div class="ibody"></div><div class="ifoot"></div>';
        el.querySelector('.ipic').appendChild(avatar(e));
      }
      el.querySelector('.itext').innerHTML = headHtml(current, e, p);
      el.querySelector('.itabs').innerHTML = tabs.length > 1 ? tabs.map((t) => `<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${TAB_NAME[t]}</button>`).join('') : '';
      el.querySelector('.itabs').hidden = tabs.length < 2;
      const body = el.querySelector('.ibody');
      body.innerHTML = bodyHtml(current, p);
      body.scrollTop = scroll;
      const foot = footHtml(current, e, p);
      el.querySelector('.ifoot').innerHTML = foot;
      el.querySelector('.ifoot').hidden = !foot;
      el.classList.toggle('person', !!(e.kind === 'obj' && PEOPLE.has(e.ref.type)));
      grids = body.querySelector('[data-inv]') ? mountGrids(body, app) : null;
      if (grids) grids.refresh();
      el.hidden = false;
    },
  };
}
