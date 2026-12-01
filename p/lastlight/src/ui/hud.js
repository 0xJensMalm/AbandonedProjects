// The HUD shell (see GUI.md): the strip (time dial, speed, what we have), the task tag, the people bar,
// alert flags, slips, the radio line, the belt and its Lens / More menus. It only reads the world and calls app handlers.
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { inventory, power } from '../world.js';
import { fmtClock, dayOf } from '../clock.js';
import { season, outdoorTemp, winterIn, nextSeason } from '../climate.js';
import { away } from '../trips.js';
import { frostKnown } from '../radio.js';
import { openGoals } from '../notebook.js';
import { personModel } from '../models.js';
import { ensurePawn } from '../sim.js';
import { PORTRAITS } from '../portraits.js';
import { memOf } from '../strangers.js';
import { itemIcon } from '../itemart.js';

const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const OTHER_ICON = { Water: 'water', Firewood: 'fire' };
const HINT = { power: 'Power lens: the line, hook-ups and live current', work: 'Work lens: what is waiting to be done', security: 'Security lens: doors, lights and alarms as a stranger sees them' };
export const LENSES = [['power', 'bolt', 'Power'], ['work', 'list', 'Work'], ['security', 'shield', 'Security'], ['garden', 'leaf', 'Garden']];
const KEYS = [['W A S D', 'Move the view'], ['Q  E', 'Turn the view'], ['Scroll', 'Zoom'], ['R', 'Rotate what you place'], ['T', 'Roof on or off'], ['B', 'Build'], ['K', 'Work'], ['P', 'Lens (power, work, security)'], ['N', 'The book'], ['O', 'The radio'], ['Space', 'Pause'], ['1 2 3', 'Speed'], ['Esc', 'Cancel or close'], ['F2', 'Dev tools']];

// what a person is doing, as a glyph
export function doingIcon(p) {
  if (p.asleep) return 'zzz';
  const k = p.job && p.job.kind;
  if (!k) return p.path && p.path.length ? 'walk' : 'hand';
  if (['chop', 'salvage'].includes(k)) return 'axe';
  if (['construct', 'repair', 'fix', 'craft', 'lock'].includes(k)) return 'hammer';
  if (['dig', 'till', 'sow', 'harvest', 'waterplots', 'berries'].includes(k)) return 'shovel';
  if (['haul', 'stash', 'transfer', 'pickup', 'refuel'].includes(k)) return 'crate';
  if (['water', 'drink'].includes(k)) return 'water';
  if (k === 'eat') return 'bread';
  if (k === 'sleep') return 'zzz';
  return 'walk';
}
const level = (v, watch = 0.4, bad = 0.2) => (v < bad ? 'bad' : v < watch ? 'watch' : '');
export const gauge = (ic, v, label) => `<span class="gz ${level(v)}" title="${esc(label)} ${Math.round(v * 100)}%">${icon(ic)}<i style="--v:${Math.max(0, Math.min(1, v)).toFixed(2)}"></i></span>`;

export function createHud(app, { stand }) {
  const { state } = app;
  const dial = $('dial'), bar = $('inv'), drop = $('drop'), people = $('people'), flagsEl = $('flags'), task = $('tasktag'), slips = $('slips');
  const lensMenu = $('lensmenu'), more = $('more');
  let open = null, dialKey = '', barKey = '', dropKey = '', pplKey = '', flagKey = '', taskKey = '', lastLens = 'power';


  // ---------- icons on the static buttons ----------
  for (const b of document.querySelectorAll('[data-ic]')) {
    b.innerHTML = `${icon(b.dataset.ic)}${b.dataset.label ? `<span>${b.dataset.label}</span>` : ''}${b.dataset.key ? `<kbd>${b.dataset.key}</kbd>` : ''}`;
  }

  // ---------- the strip ----------
  function dialHtml() {
    const w = app.world, t = state.t, se = season(w.clock.min), wx = w.weather;
    const day = t >= 6 && t < 20, f = day ? (t - 6) / 14 : (((t - 20 + 24) % 24)) / 10;
    const x = 32 - 28 * Math.cos(Math.PI * f), y = 31 - 26 * Math.sin(Math.PI * f);
    const mark = day ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#d9a63a" stroke="#2b2118" stroke-width="1.5"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#efe7cf" stroke="#2b2118" stroke-width="1.5"/>`;
    const sky = (wx.kind === 'rain' || wx.kind === 'downpour') ? 'rain' : wx.kind === 'cloudy' ? 'cloud' : day ? 'sun' : 'moon';
    const status = away(w) ? `${icon('map')}On the road` : state.sleepFF ? `${icon('zzz')}Asleep` : `${icon(sky)}${Math.round(outdoorTemp(w))}°`;
    return `<svg class="arc" viewBox="0 0 64 36"><path d="M4 31A28 26 0 0 1 60 31" fill="none" stroke="#2b2118" stroke-width="1.4" stroke-dasharray="2 3"/><path d="M2 32h60" stroke="#2b2118" stroke-width="1.5"/>${mark}</svg>
<div><div class="time">${fmtClock(w.clock.min)}</div><div class="sub"><span>${away(w) ? `Day ${dayOf(w.clock.min)}` : `${se.name} ${se.day}`}</span><span>${status}</span></div>${ahead(w)}</div>`;
  }
  // what is coming: a frost he heard of on the radio, or else the calendar's count to winter
  function ahead(w) {
    const n = frostKnown(w);
    if (n != null) return `<div class="sub ahead bad" title="The radio warned of night frost. Young plants die in it.">${icon('snow')}${n === 0 ? 'Frost tonight' : n === 1 ? 'Frost tomorrow night' : `Frost in ${n} nights`}</div>`;
    const wi = winterIn(w), nx = nextSeason(w);
    if (wi === 0) return `<div class="sub ahead" title="It is winter.">${icon('snow')}${nx.name} in ${nx.days} ${nx.days === 1 ? 'day' : 'days'}</div>`;
    return `<div class="sub ahead ${wi <= 7 ? 'watch' : ''}" title="Winter: frost every night, nothing grows, and the stores must last.">${icon('snow')}Winter in ${wi} ${wi === 1 ? 'day' : 'days'}</div>`;
  }
  const res = (ic, text, cls = '', attrs = '', title = '') => `<button class="res ${cls}" ${attrs} title="${esc(title)}">${icon(ic)}${text}</button>`;
  function barHtml(inv, pw) {
    const live = app.world.power;
    const ratio = pw.genW ? Math.min(1, live.load / pw.genW) : 1;
    const bat = live.cap ? ` <small>${Math.round((live.stored / live.cap) * 100)}%</small>` : '';
    const days = inv.food.days;
    const water = inv.other.find((o) => o.name === 'Water');
    const mats = inv.materials.map((m) => `<button class="res mat ${m.qty === 0 ? 'watch' : ''}" title="${esc(m.name)}"><img src="${itemIcon(m.id)}" alt=""><b>${m.qty}</b></button>`).join(''); // the painted item, as in the backpack
    const pwCls = state.cut || live.ratio < 1 ? 'bad' : '';
    return `${mats}<span style="width:1.5px;background:var(--rule);margin:5px 2px"></span>
${res('jar', `<b>${f1(days)}</b><small>days</small>`, days < 2 ? 'bad' : days < 5 ? 'watch' : '', `data-cat="food" ${open === 'food' ? '' : ''}`, 'Food')}
${res('bolt', `<span class="meter ${pwCls}"><i style="width:${Math.round(ratio * 100)}%"></i></span><b>${live.load}</b><small>W</small>${bat}`, `${pwCls} ${open === 'power' ? 'open' : ''}`, 'data-cat="power"', 'Power')}
${water ? res('water', `<b>${water.qty}</b><small>L</small>`, water.qty < 15 ? 'watch' : '', 'data-cat="other"', 'Water and firewood') : ''}`;
  }
  function dropHtml(inv, pw) {
    if (open === 'food') {
      const kinds = inv.food.items.filter((i) => i.qty > 0);
      return `<h4>Food</h4>${kinds.map((i) => `<div class="dr"><span>${i.name}</span><span>${i.qty} ${i.unit} · ${f1(i.days)} d</span></div>`).join('') || '<div class="dr"><span>Nothing stored</span><span>0 d</span></div>'}
<div class="dr tot"><span>Total</span><span>${f1(inv.food.days)} days</span></div>
<h4 class="sub">Stored in</h4>${inv.food.sources.map((s) => `<div class="dr link" data-go="obj:${s.id}"><span>${s.name}${s.loose ? ' (loose)' : ''} · ${s.where}</span><span>${f1(s.days)} d</span></div>`).join('') || '<p class="dn">No containers hold food.</p>'}
<p class="dn">One survivor eats about one day of food per day.</p>`;
    }
    if (open === 'power') {
      const live = app.world.power;
      return `<h4>Power</h4><div class="dr"><span>Turbine wheel (shaft)</span><span>${pw.wheelW} W</span></div><div class="dr"><span>Turbine output</span><span>${pw.genW} W</span></div><div class="dr"><span>Reaching the house</span><span>${live.supply} W</span></div><div class="dr"><span>Lamps ×${live.lamps}${live.dark ? ' (on)' : ' (off till dusk)'}</span><span>${live.load} W</span></div>${live.cap ? `<div class="dr"><span>Battery</span><span>${Math.round(live.stored)} / ${live.cap} Wh</span></div>` : ''}<div class="dr tot"><span>${state.cut ? 'Line cut' : live.supply >= live.load ? (live.cap ? 'Surplus, charging the battery' : 'Surplus (wasted)') : 'Shortfall'}</span><span>${Math.abs(live.supply - live.load)} W</span></div><p class="dn">${!pw.connected ? 'No fuse box: nothing is wired in.' : live.cap ? 'The battery covers the lamps if the line fails.' : 'Build a battery bank to store the surplus for the night.'}</p>`;
    }
    return `<h4>Other</h4>${inv.other.map((o) => `<div class="dr"><span>${o.name}</span><span>${o.qty} ${o.unit}</span></div>`).join('')}<p class="dn">Water is read from barrels, firewood from woodpiles.</p>`;
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    open = open === b.dataset.cat ? null : b.dataset.cat;
    barKey = '';
  });
  drop.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { app.select(b.dataset.go); open = null; barKey = ''; } });
  document.addEventListener('pointerdown', (e) => {
    if (open && !e.target.closest('#inv') && !e.target.closest('#drop')) { open = null; barKey = ''; }
    if (!more.hidden && !e.target.closest('#more') && !e.target.closest('#morebtn')) more.hidden = true;
    if (!lensMenu.hidden && !e.target.closest('#lensmenu') && !e.target.closest('#lens')) lensMenu.hidden = true;
  });

  // ---------- the people bar ----------
  const faces = new Map();
  function faceOf(id, coat) {
    const k = `${id}|${coat || ''}`;
    if (faces.has(k)) return faces.get(k);
    const c = document.createElement('canvas'); c.width = c.height = 76; c.className = 'face';
    try {
      const sp = stand.picture(`face|${k}`, () => personModel({ pack: false, coat: coat || undefined }), { yaw: 0.2, pitch: 0.55, s: 4 });
      const g = c.getContext('2d'), src = sp.c.getContext('2d').getImageData(0, 0, sp.c.width, sp.c.height).data;
      let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
      for (let y = 0; y < sp.c.height; y++) for (let x = 0; x < sp.c.width; x++) if (src[(y * sp.c.width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const h = (y1 - y0) * 0.45, w = Math.max(x1 - x0, h), cx = (x0 + x1) / 2; // head and shoulders
      g.drawImage(sp.c, cx - w / 2, y0 - 2, w, h + 2, 0, 0, 76, 76);
    } catch (e) { /* the bar still works without a portrait */ }
    faces.set(k, c);
    return c;
  }
  // the painted portrait's head when there is one (Elias, traders, a stranger once seen), else the drawn figure
  const painted = new Map(); // portrait id → true (loaded) | false (missing)
  function portraitOf(p) {
    if (p.type === 'pawn') return (p.name || '').toLowerCase();
    if (p.type === 'trader') return p.tid;
    return p.sid && memOf(app.world, p.sid).seen ? p.sid : null;
  }
  function faceFor(p) {
    const fallback = faceOf(p.type, p.type !== 'pawn' ? p.coat : null);
    const id = portraitOf(p), P = id && PORTRAITS[id];
    if (!P || !P.file || painted.get(id) === false) return fallback;
    const el = document.createElement('span');
    el.className = `face painted${P.flip ? ' flip' : ''}`;
    el.style.backgroundImage = `url(${P.file})`;
    if (!painted.has(id)) { const img = new Image(); img.onload = () => painted.set(id, true); img.onerror = () => { painted.set(id, false); pplKey = ''; }; img.src = `${P.file}`; }
    return el;
  }
  people.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]'); // the queue under a survivor: stop, do now, cancel
    if (q) {
      const [act, pid, i] = q.dataset.q.split('|'), p = app.world.objects.find((o) => o.id === pid);
      if (p) { if (act === 'now') app.H.doNow(+i, p); else app.H.cancelOrder(+i, p); }
      pplKey = '';
      return;
    }
    const b = e.target.closest('[data-go]');
    if (!b) return;
    const ent = app.entity(b.dataset.go);
    if (!ent) return;
    app.select(b.dataset.go);
    if (ent.ref) app.focus(ent.ref.x, ent.ref.y);
  });
  function peopleUpdate() {
    const w = app.world, list = w.objects.filter((o) => o.type === 'pawn' || o.type === 'stranger' || o.type === 'trader');
    for (const p of list) if (p.type === 'pawn') ensurePawn(p);
    const key = list.map((p) => `${p.id}|${p.job ? `${p.job.label}|${p.job.forced}|${Math.round((p.progress || 0) * 20)}` : ''}|${(p.queue || []).map((j) => j.label).join(',')}|${state.sel === `obj:${p.id}`}|${p.asleep}|${p.type === 'pawn' ? [p.needs.rest, p.needs.food, p.needs.thirst, p.health].map((v) => Math.round(v * 20)).join(',') : ''}|${p.job && p.job.kind}|${p.path && p.path.length ? 1 : 0}|${p.state || ''}|${p.sid && memOf(w, p.sid).seen ? 1 : 0}`).join(';');
    if (key === pplKey) return;
    pplKey = key;
    people.innerHTML = '';
    for (const p of list) {
      const el = document.createElement('button');
      el.className = `pp ${p.type === 'stranger' ? 'stranger' : p.type === 'trader' ? 'trader' : ''} ${state.sel === `obj:${p.id}` ? 'sel' : ''}`;
      el.dataset.go = `obj:${p.id}`;
      el.title = p.type === 'pawn' ? `${p.name}: ${p.activity || ''}` : p.type === 'trader' ? `${p.name}, a trader` : 'A stranger';
      el.appendChild(faceFor(p));
      const who = document.createElement('span'); who.className = 'who';
      who.innerHTML = p.type === 'pawn'
        ? `<b>${esc(p.name)}</b><span class="pips">${gauge('bed', p.needs.rest, 'Rest')}${gauge('bread', p.needs.food, 'Food')}${gauge('water', p.needs.thirst, 'Thirst')}${gauge('heart', p.health, 'Health')}</span>`
        : p.type === 'trader' ? `<b>${esc(p.name)}</b><span class="pips"><small style="color:var(--ink-2)">${p.state === 'wait' ? 'waiting by the cabin' : p.state === 'leave' ? 'going on' : 'on the path'}</small></span>`
        : '<b>Stranger</b><span class="pips"><small style="color:var(--ink-2)">on the property</small></span>';
      el.appendChild(who);
      const d = document.createElement('span'); d.className = 'doing'; d.innerHTML = p.type === 'pawn' ? icon(doingIcon(p)) : icon(p.type === 'trader' ? 'crate' : 'stranger');
      el.appendChild(d);
      people.appendChild(el);
      if (p.type === 'pawn' && !p.asleep) { const q = queueEl(p); if (q) people.appendChild(q); }
    }
  }

  // what a survivor is doing and has been told to do, under his token: stop the job in hand, start a queued one now, drop one
  function queueEl(p) {
    const cur = p.job && !['wander'].includes(p.job.kind) ? p.job : null;
    if (!cur && !(p.queue || []).length) return null;
    const box = document.createElement('div');
    box.className = 'pq';
    const pr = p.progress != null ? `<i class="pb"><b style="width:${Math.round(p.progress * 100)}%"></b></i>` : '';
    box.innerHTML = (cur ? `<div class="qi cur" title="${esc(cur.label)}">${icon(doingIcon(p))}<span>${esc(cur.label)}${cur.forced ? '' : ' <small>(own choice)</small>'}${pr}</span><button data-q="stop|${p.id}|-1" title="Stop this. He moves on to the next order, or to his own work.">${icon('x')}</button></div>` : '')
      + (p.queue || []).slice(0, 5).map((j, i) => `<div class="qi"><em>${i + 1}</em><span>${esc(j.label)}</span><button data-q="now|${p.id}|${i}" title="Do this now">${icon('play')}</button><button data-q="drop|${p.id}|${i}" title="Cancel this order">${icon('x')}</button></div>`).join('')
      + ((p.queue || []).length > 5 ? `<div class="qi more">and ${p.queue.length - 5} more</div>` : '');
    return box;
  }

  // ---------- task tag and alert flags ----------
  task.addEventListener('click', () => app.book.open('plans'));
  function taskUpdate() {
    const g = openGoals(app.world)[0], k = g ? g.id : '';
    if (k === taskKey) return;
    taskKey = k;
    task.hidden = !g;
    if (g) task.innerHTML = `${icon('flag')}<span><small>Next</small>${esc(g.title)}</span>`;
  }
  function flagList() {
    const w = app.world, out = [], pw = w.power, p = w.objects.find((o) => o.type === 'pawn'), inv = inventory(w);
    const str = w.objects.find((o) => o.type === 'stranger');
    if (str) out.push({ id: 'stranger', cls: 'bad pulse', ic: 'stranger', text: 'Someone is on the property', go: `obj:${str.id}`, at: str });
    if (p && !away(w)) {
      if (p.needs.thirst < 0.25) out.push({ id: 'thirst', cls: p.needs.thirst < 0.12 ? 'bad' : 'watch', ic: 'water', text: `${p.name} is thirsty`, go: `obj:${p.id}`, at: p });
      if (p.needs.food < 0.2) out.push({ id: 'hungry', cls: 'bad', ic: 'bread', text: `${p.name} is hungry`, go: `obj:${p.id}`, at: p });
      if (p.needs.rest < 0.2) out.push({ id: 'tired', cls: 'watch', ic: 'bed', text: `${p.name} is worn out`, go: `obj:${p.id}`, at: p });
      if (p.health < 0.5) out.push({ id: 'hurt', cls: 'bad', ic: 'heart', text: `${p.name} is hurt`, go: `obj:${p.id}`, at: p });
    }
    if (state.cut) out.push({ id: 'cut', cls: 'bad', ic: 'bolt', text: 'The line is cut' });
    else if (pw.lamps > 0 && pw.supply < pw.load) out.push({ id: 'brown', cls: 'watch', ic: 'bolt', text: 'Not enough power for the lamps' });
    if (inv.food.days < 3) out.push({ id: 'food', cls: inv.food.days < 1.5 ? 'bad' : 'watch', ic: 'jar', text: `Food: ${f1(inv.food.days)} days left` });
    return out.slice(0, 4);
  }
  flagsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    app.select(b.dataset.go);
    const ent = app.entity(b.dataset.go);
    if (ent && ent.ref) app.focus(ent.ref.x, ent.ref.y);
  });
  function flagsUpdate() {
    const fl = flagList(), key = fl.map((f) => `${f.id}${f.cls}${f.text}`).join('|');
    if (key === flagKey) return;
    flagKey = key;
    flagsEl.innerHTML = fl.map((f) => `<button class="flag ${f.cls}" ${f.go ? `data-go="${f.go}"` : ''}>${icon(f.ic)}<span>${esc(f.text)}</span></button>`).join('');
  }

  // ---------- belt menus ----------
  function lensHtml() {
    return `${LENSES.map(([id, ic, name]) => `<button data-lens="${id}" class="${state.lens === id ? 'on' : ''}">${icon(ic)}<span>${name}</span></button>`).join('')}<button data-lens="" class="${state.lens ? '' : 'on'}">${icon('x')}<span>Off</span></button>`;
  }
  lensMenu.addEventListener('click', (e) => { const b = e.target.closest('[data-lens]'); if (b) { setLens(b.dataset.lens || null); lensMenu.hidden = true; } });
  function setLens(id) {
    state.lens = id || null;
    if (id) lastLens = id;
    state.overlay = id === 'power';
    lensMenu.innerHTML = lensHtml();
    if (id) app.toast(HINT[id]);
    app.syncButtons();
  }
  more.innerHTML = `<button data-m="dev">${icon('gear')}<span>Dev tools</span><kbd style="margin-left:auto">F2</kbd></button><button data-m="save">${icon('check')}<span>Save now</span></button><button data-m="radiopause">${icon('radio')}<span class="rp"></span></button><button data-m="mute">${icon('rain')}<span class="snd"></span></button>
<h4>Keys</h4><dl class="keys">${KEYS.map(([k, d]) => `<dt><kbd>${k}</kbd></dt><dd>${d}</dd>`).join('')}</dl>`;
  const syncRadioPause = () => {
    const on = !app.dialogue || app.dialogue.radioPauses(); more.querySelector('.rp').textContent = on ? 'The radio pauses the game' : 'The radio plays over the world';
    more.querySelector('.snd').textContent = app.sound && app.sound.muted ? 'Sound is off' : 'Sound is on';
  };
  more.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    if (b.dataset.m === 'radiopause') { app.dialogue.setRadioPauses(!app.dialogue.radioPauses()); syncRadioPause(); return; }
    if (b.dataset.m === 'mute') { app.sound.setMuted(!app.sound.muted); syncRadioPause(); return; }
    if (b.dataset.m === 'dev') app.devbar.toggle(); else { app.save('autosave'); app.toast('Saved'); }
    more.hidden = true;
  });
  $('lens').addEventListener('click', () => { lensMenu.innerHTML = lensHtml(); lensMenu.hidden = !lensMenu.hidden; more.hidden = true; });
  $('morebtn').addEventListener('click', () => { syncRadioPause(); more.hidden = !more.hidden; lensMenu.hidden = true; });
  if (state.overlay) state.lens = 'power';

  return {
    face: faceFor, // a portrait element for a person: painted when there is one, else the drawn figure
    setLens,
    toggleLens() { setLens(state.lens ? null : lastLens); },
    update() {
      const w = app.world, inv = inventory(w), pw = power(w, state.cut);
      document.body.classList.toggle('night', state.t < 5.5 || state.t >= 20.5);
      document.body.classList.toggle('paused', state.speed === 0);
      const dk = `${fmtClock(w.clock.min)}|${state.sleepFF}|${w.weather.kind}|${Math.round(outdoorTemp(w))}|${away(w)}`;
      if (dk !== dialKey) { dialKey = dk; dial.innerHTML = dialHtml(); }
      const h = barHtml(inv, pw);
      if (h !== barKey) { barKey = h; bar.innerHTML = h; }
      if (!open) { drop.hidden = true; dropKey = ''; } else {
        const d = dropHtml(inv, pw);
        if (d !== dropKey || drop.hidden) {
          dropKey = d; drop.innerHTML = d; drop.hidden = false;
          const b = bar.querySelector(`[data-cat="${open}"]`).getBoundingClientRect();
          drop.style.left = `${Math.max(8, Math.min(innerWidth - 270, b.left))}px`;
          drop.style.top = `${b.bottom + 8}px`;
        }
      }
      peopleUpdate(); taskUpdate(); flagsUpdate();
    },
  };
}
