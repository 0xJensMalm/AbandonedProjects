// The dev panel (F2). A header that stays put (the clock, speed, time jumps) over four tabs:
//   World    time and weather, power, building and items, the notebook, starts and saves, the view
//   Scenes   play a moment to see it: the intro, radio broadcasts, Sigrid, the waking card, Ragnhild, Elias
//   People   who is on the map, tonight's visit and why, everyone on the road, the traders
//   Data     live numbers, in folding sections, with a filter and a copy button
// Every change to the world goes through src/dev.js (headless, tested); this file only draws and wires.
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { TYPES } from '../types.js';
import { ITEMS } from '../items.js';
import { MODEL, power, inventory } from '../world.js';
import { fmtClock, dayOf, hourOf } from '../clock.js';
import { slotIndex, SLOTS } from '../radio.js';
import { SCENARIOS } from '../scenarios.js';
import { devComplete, devUpTo, openGoals } from '../notebook.js';
import { exposure, WEIGHTS } from '../exposure.js';
import { ROSTER, DRIFTER, TEMPER, byId, memOf, candidates, nightChance } from '../strangers.js';
import { TRADERS, traderState, traderHere } from '../traders.js';
import { repWord, nightOf, PLAN_AT } from '../night.js';
import { season, outdoorTemp, roomTemp, cellarTemp, frostIn, winterIn } from '../climate.js';
import { SPEAKERS, PORTRAITS } from '../portraits.js';
import { say } from '../dialogue.js';
import { STILLS } from '../intro.js';
import * as D from '../dev.js';

const pct = (v) => `${Math.round(v * 100)}%`;
const n2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const bar = (v) => `<span class="bar"><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></span>`;
const kv = (rows) => `<div class="kv">${rows.map(([k, v]) => `<span>${esc(k)}</span><b>${v}</b>`).join('')}</div>`;
const SEC_KEY = 'clearing.devSections', TAB_KEY = 'clearing.devTab';
const TABS = [['world', 'World', 'gear'], ['scenes', 'Scenes', 'play'], ['people', 'People', 'stranger'], ['data', 'Data', 'list']];

export function createDevbar(app) {
  const { state } = app, el = $('devbar'), D2R = Math.PI / 180, cam = app.cam;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: fine */ } };
  let tab = load(TAB_KEY, 'world'), open = load(SEC_KEY, { time: true, notebook: true, starts: true, tonight: true, map: true, road: true, traders: true, intro: true, radio: true, people: true });
  let last = 0, peopleKey = '', dataKey = '', filter = '', drawn = false;
  const sec = (id, title, body) => `<details class="dsec" data-sec="${id}" ${open[id] ? 'open' : ''}><summary>${esc(title)}</summary><div class="dsb">${body}</div></details>`;
  const sw = (id, label) => `<button class="dsw" data-sw="${id}"><i></i><span>${esc(label)}</span></button>`;

  // ---------- the frame ----------
  el.innerHTML = `<div class="dhead"><button class="x dx" data-dclose aria-label="Close the dev tools" title="Close (F2)">×</button>
  <div class="dclock"><b id="dvclock">Day 1 · 07:00</b><span id="dvsub"></span></div>
  <div class="dspeed">${[0, 1, 2, 3].map((v) => `<button data-dspeed="${v}" title="${['Pause', 'Normal', 'Fast', 'Superfast'][v]}">${icon(['pause', 'play', 'ff', 'fff'][v])}</button>`).join('')}</div>
  <div class="djump"><button data-jump="60">+1 h</button><button data-jump="360">+6 h</button><button data-next="6.5">Morning</button><button data-next="19">19:00 radio</button><label>Day <input id="dvday" type="number" min="1" max="99" value="1"></label><button data-today>Go</button></div>
</div>
<div class="dtabs">${TABS.map(([id, label, ic]) => `<button class="tab" data-dtab="${id}">${icon(ic)}<span>${label}</span></button>`).join('')}</div>
<div class="dpane" data-pane="world"></div><div class="dpane" data-pane="scenes"></div><div class="dpane" data-pane="people"></div>
<div class="dpane" data-pane="data"><div class="drow"><input id="dvfilter" type="search" placeholder="Filter, e.g. power, Elias, radio"><button id="dvcopy" class="mini">Copy as JSON</button></div><div id="dvdata"></div></div>`;
  const pane = (id) => el.querySelector(`[data-pane="${id}"]`);

  // ---------- World: built once, live values updated in sync() ----------
  const goalsHtml = () => D.goalRows(app.world).map((g) => `<div class="goal ${g.done ? 'done' : g.waits.length ? 'waits' : 'open'}"><span class="st">${g.done ? '✓' : g.waits.length ? '…' : '•'}</span><span class="gt">${esc(g.title)}${g.waits.length ? `<small> after ${esc(g.waits.join(', '))}</small>` : ''}</span><button class="mini" data-goalto="${g.id}" title="Make the world reach this goal's start">Jump to</button><button class="mini" data-goaldone="${g.id}">Complete</button></div>`).join('');
  pane('world').innerHTML = [
    sec('time', 'Time and weather', `<div class="df"><label for="dvtime">Time of day <b id="dvtimev"></b></label><input id="dvtime" class="daytime" type="range" min="0" max="24" step="0.05"></div>
<div class="seg">${D.WEATHER_KINDS.map((k) => `<button data-weather="${k}">${icon({ clear: 'sun', cloudy: 'cloud', rain: 'rain', downpour: 'rain' }[k])}${{ rain: 'light rain', downpour: 'heavy rain' }[k] || k}</button>`).join('')}</div>
<div class="drow"><button class="mini" data-frost>The first frost night</button><button class="mini" data-winter>Winter starts</button></div><p class="hn" id="dvseason"></p>`),
    sec('power', 'Power', `<div class="df"><label for="dvflow">Stream strength <b id="dvflowv"></b></label><input id="dvflow" type="range" min="0" max="3" step="0.05"></div>${sw('cut', 'Line to the cabin is live')}`),
    sec('build', 'Building and items', `${sw('instant', 'Instant build')}${sw('green', 'Green fingers: click a planted plot to grow it a stage')}${sw('roof', 'Show roofs')}
<button class="db" data-gimme>${icon('crate')} +50 wood, scrap, cloth, wire and battery cells</button>
<div class="drow"><select id="dvitem">${Object.entries(ITEMS).map(([id, d]) => `<option value="${id}">${esc(d.name)}</option>`).join('')}</select><input id="dvqty" type="number" min="1" value="1"><button class="mini" data-giveitem>Give</button></div>`),
    sec('notebook', 'Notebook', `<div id="dvgoals"></div>`),
    sec('starts', 'Starts and saves', `<div class="starts">${Object.entries(SCENARIOS).map(([k, s]) => `<button class="startc" data-start="${k}"><b>${esc(s.label)}</b><small>${esc(s.desc)}</small></button>`).join('')}</div>
<div class="drow"><button class="mini" data-save>Save</button><button class="mini" data-load>Load</button><button class="mini" data-new>New game</button></div><p class="hn">The game also saves itself every morning and continues where you left off.</p>`),
    sec('view', 'View', `<div class="df"><label for="tilt">Tilt <b id="tiltv"></b></label><input id="tilt" type="range" min="28" max="90" step="1"></div>
<div class="df"><label for="turn">Turn <b id="turnv"></b></label><input id="turn" type="range" min="-180" max="180" step="1"></div>
<div class="drow"><button class="mini" data-turn="-45">⟲ 45°</button><button class="mini" data-turn="45">⟳ 45°</button><button class="mini" data-viewreset>Reset</button></div>
<div class="df"><label for="sun">Light from <b id="sunv"></b></label><input id="sun" type="range" min="0" max="359" step="1"></div>${sw('sunfollow', 'Light follows the sun')}
<div class="df"><label for="paintk">Painterly <b id="paintv"></b></label><input id="paintk" type="range" min="0" max="100" step="1"></div>`),
  ].join('');

  // ---------- Scenes: built once ----------
  const speakerIds = Object.keys(SPEAKERS);
  pane('scenes').innerHTML = [
    sec('intro', 'The intro', `<div class="drow"><button class="mini" data-fresh>New game from the intro</button></div><div class="drow"><small class="hn">Preview a still over this world:</small>${STILLS.map((s, i) => `<button class="mini" data-intro="${i}" title="${esc(s.id)}">${i + 1}</button>`).join('')}</div>${sw('drawn', 'Show the drawn placeholders instead of the paintings')}`),
    sec('radio', 'The radio', `<div class="drow"><button class="mini" data-crackle>The first crackle</button><button class="mini" data-frostwarn>Frost warning</button><button class="mini" data-announce>Ragnhild's announcement</button></div>
<select id="dvbeat">${D.BEATS.map((b) => `<option value="${b.id}">${esc(b.label)}</option>`).join('')}</select><button class="db" data-beat>${icon('radio')} Play this broadcast line</button>`),
    sec('people', 'People', `<button class="db" data-scene="encounter">${icon('stranger')} Sigrid caught with food: the encounter</button>
<div class="drow"><span class="lab">Woken by</span><button class="mini" data-wake="bell">the bell</button><button class="mini" data-wake="dog">a dog</button><button class="mini" data-wake="inside">a sound inside</button></div>
<div class="drow"><button class="mini" data-scene="trader">Ragnhild: meet her</button><button class="mini" data-scene="trade">Ragnhild: the trade page</button></div>`),
    sec('elias', 'Elias', `<select id="dvgoal">${D.goalRows(app.world).map((g) => `<option value="${g.id}">${esc(g.title)}</option>`).join('')}</select><button class="db" data-goalthought>Play this goal's thought</button>
<div class="drow"><button class="mini" data-scene="bedtime">The bedtime card</button><button class="mini" data-scene="report">Last morning report</button><button class="mini" data-scene="collapse">Collapse</button></div>`),
    sec('portraits', 'Portraits', `<div class="pgal">${speakerIds.map((id) => { const s = SPEAKERS[id], p = PORTRAITS[s.portrait] || {}; return `<button class="pcard" data-speak="${id}" title="Say a line as ${esc(s.name)}"><span class="pf ${p.flip ? 'flip' : ''}" style="${p.file ? `background-image:url(${p.file})` : ''}"></span><small>${esc(s.name)}</small></button>`; }).join('')}</div><p class="hn">Click one to hear them in the box. The switch under the intro also shows the drawn fallbacks here.</p>`),
  ].join('');

  // ---------- People: rebuilt while open, only when something changed ----------
  function peopleHtml(w) {
    const n = w.night, day = dayOf(w.clock.min), e = exposure(w), chance = nightChance(w, day, e);
    const pool = candidates(w, day, e), tot = pool.reduce((a, c) => a + c.weight, 0) || 1;
    const here = D.onMap(w), t = n.tonight;
    const face = (id) => { const p = PORTRAITS[id]; return `<span class="pf small ${p && p.flip ? 'flip' : ''}" style="${p && p.file ? `background-image:url(${p.file})` : ''}"></span>`; };
    const mapCards = here.map((o) => o.type === 'trader'
      ? `<div class="pc">${face(o.tid)}<div><b>${esc(o.name)}</b> <span class="chip">trader</span><p>${esc(o.state)}${o.state === 'wait' ? ` since ${fmtClock(o.since)}` : ''}</p><div class="drow"><button class="mini" data-show="${o.id}">Show</button></div></div></div>`
      : `<div class="pc">${face(o.sid)}<div><b>${esc(byId(o.sid).name)}</b> <span class="chip">${esc(o.temper)}</span><p>${esc(o.state)}${o.target ? ` → ${esc(TYPES[o.target.type]?.name || o.target.type)}` : ''}${o.inv && o.inv.items.length ? ` · holding ${esc(o.inv.items.map((s) => s.id).join(', '))}` : ''}</p>
<div class="drow"><button class="mini" data-show="${o.id}">Show</button><button class="mini" data-catch="${o.id}">Catch</button><button class="mini" data-away="${o.id}">Send away</button></div></div></div>`).join('') || '<p class="hn">Nobody on the map.</p>';
    const parts = Object.keys(WEIGHTS).map((k) => `<span>${esc(k)}</span><b>${bar(e[k])}${n2(e[k])}</b>`).join('');
    const plan = t ? `<b>${esc(byId(t.id).name)}</b> (${esc(t.temper)}) at ${fmtClock(t.at)}` : n.planned === day ? 'Nobody tonight' : `Rolled at ${fmtClock(PLAN_AT * 60)}`;
    const road = [...ROSTER, DRIFTER].map((r) => {
      const m = memOf(w, r.id), c = pool.find((p) => p.id === r.id), pull = c ? c.weight / tot : 0;
      const chips = [m.took.length ? `took ${[...new Set(m.took)].join(', ')}` : '', m.helped ? `helped ×${m.helped}` : '', m.turnedAway ? `sent away ×${m.turnedAway}` : '', m.thinksEmpty ? 'thinks it is empty' : '', m.knowsOccupied ? 'knows someone lives here' : ''].filter(Boolean);
      return `<div class="pc">${face(r.id)}<div><b>${esc(r.name)}</b> <span class="chip">${esc(r.temper || 'timid or opportunist')}</span>${m.seen ? '' : ' <span class="chip dim">unseen</span>'}
<p>From night ${r.from} · ${m.visits} visit${m.visits === 1 ? '' : 's'}${m.outcome ? ` · last: ${esc(m.outcome)}` : ''}</p><p class="pull">${bar(pull)}${day < r.from ? 'not yet' : `${pct(pull)} of tonight's pull`}</p>
${chips.length ? `<p>${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join(' ')}</p>` : ''}
<div class="drow"><button class="mini" data-tonight="${r.id}">Tonight</button><button class="mini" data-now="${r.id}">Now</button>${m.seen ? '' : `<button class="mini" data-seen="${r.id}">Mark seen</button>`}<button class="mini" data-forget="${r.id}">Forget</button></div></div></div>`;
    }).join('');
    const traders = Object.values(TRADERS).map((T) => {
      const st = traderState(w, T.id), tt = traderHere(w, T.id);
      return `<div class="pc">${face(T.id)}<div><b>${esc(T.title)}</b><p>${tt ? `here: ${esc(tt.state)}` : `next visit: day ${st.next}`} · visits ${st.visits} · in her book ${st.slate}</p>
<p class="dim">Sold for good: ${esc(Object.keys(st.sold).map((id) => ITEMS[id].name.toLowerCase()).join(', ') || 'nothing yet')}</p>
<div class="drow"><button class="mini" data-arrive="${T.id}">Arrive now</button><button class="mini" data-announce-t="${T.id}">Announce tonight</button><button class="mini" data-slate="${T.id}|-10">Book −10</button><button class="mini" data-slate="${T.id}|10">Book +10</button><button class="mini" data-restock="${T.id}">Restock big items</button></div></div></div>`;
    }).join('');
    return sec('map', 'On the map now', mapCards)
      + sec('tonight', `Tonight · night ${nightOf(w.clock.min)}`, `${kv([['Plan', plan], ['Chance', `${bar(chance)}${pct(chance)} = 0.25 + 0.6 × exposure ${e.total}/100${day < 3 ? ' (nobody before night 3)' : ''}${w.settings.peaceful ? ' (peaceful game)' : ''}`]])}
<div class="kv parts">${parts}</div>
<div class="df"><label for="dvword">Word on the road <b>${esc(repWord(n.rep))} (${n2(n.rep)})</b></label><input id="dvword" type="range" min="0" max="3" step="0.1" value="${n.rep}"></div>
<div class="drow"><span class="lab">Send tonight</span><button class="mini" data-tonight="any">Anyone</button>${Object.keys(TEMPER).map((k) => `<button class="mini" data-tonight="${k}">${TEMPER[k].label}</button>`).join('')}</div>
<div class="drow"><span class="lab">Send now</span>${Object.keys(TEMPER).map((k) => `<button class="mini" data-now="${k}">${TEMPER[k].label}</button>`).join('')}<button class="mini" data-cancel>Nobody tonight</button></div>`)
      + sec('road', 'The road', road + '<div class="drow"><button class="mini" data-forgetall>Forget everyone and the word</button></div>')
      + sec('traders', 'Traders', traders);
  }

  // ---------- Data ----------
  function dataSections(w) {
    const e = exposure(w), pw = power(w), wp = w.power, inv = inventory(w), n = w.night, day = dayOf(w.clock.min), se = season(w.clock.min);
    const p = w.objects.find((o) => o.type === 'pawn'), wx = w.weather, r = w.radio;
    const counts = {};
    for (const o of w.objects) counts[o.type] = (counts[o.type] || 0) + 1;
    const fires = w.objects.filter((o) => TYPES[o.type]?.fire && !o.bp);
    return [
      ['Clock', [['Day / night', `${day} / ${nightOf(w.clock.min)}`], ['Time', `${fmtClock(w.clock.min)} (min ${Math.round(w.clock.min)})`], ['Season', `${se.name} ${se.day}`], ['Speed', `${state.speed}${state.sleepFF ? ' (asleep: fast)' : ''}`], ['First frost in', `${frostIn(w) ?? '–'} nights`], ['Winter in', `${winterIn(w)} days`]]],
      ['Weather', [['Sky', `${wx.kind} until ${fmtClock(wx.until)}`], ['Rain / cloud / wet ground', `${n2(wx.rain)} / ${n2(wx.cloud)} / ${n2(wx.wet || 0)}`], ['Outdoors', `${n2(outdoorTemp(w))} °C`]]],
      ['Exposure', [...Object.keys(WEIGHTS).map((k) => [`${k} (×${WEIGHTS[k]})`, `${bar(e[k])}${n2(e[k])}`]), ['Total', `${bar(e.total / 100)}${e.total} / 100`], ['Word', `${repWord(n.rep)} (${n2(n.rep)})`]]],
      ['Night', [['Planned for', n.planned || '–'], ['Coming', n.tonight ? `${n.tonight.id} (${n.tonight.temper}) ${fmtClock(n.tonight.at)}` : '–'], ['Record', n.record ? `night of day ${n.record.day}` : '–'], ['Waking', n.wake ? `${n.wake.cause}, ${n.wake.choice || 'waiting'}` : '–'], ['Encounter', n.encounter ? `${n.encounter.sid}, ${n.encounter.choice || 'waiting'}` : '–']]],
      ['Power', [['Wheel / turbine', `${pw.wheelW} W / ${pw.genW} W`], ['Supply / load', `${Math.round(wp.supply)} W / ${Math.round(wp.load)} W`], ['Ratio', n2(wp.ratio)], ['Battery', wp.cap ? `${Math.round(wp.stored)} / ${wp.cap} Wh` : 'none'], ['Radio powered', wp.radio ? 'yes' : 'no']]],
      ...(p ? [[p.name, [['Doing', esc(p.activity)], ['Job', p.job ? `${esc(p.job.label)} · step ${p.job.i + 1}/${p.job.toils.length}${p.job.forced ? ' · ordered' : ''}` : '–'], ['Rest / food / thirst', `${pct(p.needs.rest)} / ${pct(p.needs.food)} / ${pct(p.needs.thirst)}`], ['Health', `${pct(p.health)}${p.down ? ' (collapsed)' : ''}`], ['Asleep', p.asleep ? 'yes' : 'no'], ['Pack', esc(p.inv.items.map((s) => `${s.id}×${Math.round(s.qty * 10) / 10}`).join(', ') || '–')]]]] : []),
      ['Temperatures', [...w.derived.rooms.map((rm) => [rm.name, `${n2(roomTemp(w, rm))} °C`]), ['Cellar', `${n2(cellarTemp(w))} °C`], ...fires.map((f, i) => [`Fire ${i + 1}`, f.lit ? 'burning' : 'out'])]],
      ['Stores', [['Food', `${n2(inv.food.days)} days`], ...inv.materials.map((m) => [m.name, m.qty]), ...inv.other.map((o) => [o.name, o.qty])]],
      ['Radio', r ? [['Alive', r.alive ? 'yes' : 'no'], ['Heard / missed', `${r.heard.length} / ${r.missed}`], ['Next broadcast', (() => { const k = slotIndex(w.clock.min) + 1; return fmtClock((Math.floor(k / 2) * 1440) + SLOTS[k % 2] * 60); })()], ['Kit', esc(JSON.stringify(r.kit || {}))], ['Pack charge', `${n2(r.pack || 0)} h`]] : [['Radio', 'none yet']]],
      ['Talk', [['Queued', (w.talk || []).length], ['Next', esc((w.talk || [])[0]?.lines[0]?.text?.slice(0, 60) || '–')], ['Trade open', w.tradeOpen || '–']]],
      ['Notebook', [['Open', esc(openGoals(w).map((g) => g.id).join(', ') || '–')], ['Done', esc(Object.keys((w.notes && w.notes.done) || {}).join(', ') || '–')]]],
      ['World', [['Start / seed', `${w.start || '–'} / ${w.seed}`], ['Objects', w.objects.length], ['By type', esc(Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', '))]]],
      ['Last log', w.log.slice(-10).reverse().map((l) => [`${fmtClock(l.min)} ${l.kind}`, esc(l.text)])],
    ];
  }
  function dataHtml(w) {
    const f = filter.trim().toLowerCase();
    return dataSections(w).map(([title, rows]) => {
      const hit = !f || title.toLowerCase().includes(f) ? rows : rows.filter(([k, v]) => `${k} ${v}`.toLowerCase().includes(f));
      if (!hit.length) return '';
      return `<details class="dsec" data-sec="d-${title}" ${open[`d-${title}`] !== false || f ? 'open' : ''}><summary>${esc(title)}</summary><div class="dsb dv">${kv(hit)}</div></details>`;
    }).join('') || '<p class="hn">Nothing matches.</p>';
  }

  // ---------- switches and live values ----------
  const SW = {
    cut: () => !state.cut, instant: () => app.world.settings.instantBuild, green: () => !!state.greenFingers, roof: () => state.roof,
    sunfollow: () => cam.sun == null, drawn: () => drawn,
  };
  function sync() {
    for (const b of el.querySelectorAll('[data-sw]')) { const on = SW[b.dataset.sw] && SW[b.dataset.sw](); b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on)); }
    for (const b of el.querySelectorAll('[data-dspeed]')) b.classList.toggle('on', +b.dataset.dspeed === state.speed);
    for (const b of el.querySelectorAll('[data-weather]')) b.classList.toggle('on', b.dataset.weather === app.world.weather.kind);
    for (const b of el.querySelectorAll('[data-dtab]')) b.classList.toggle('on', b.dataset.dtab === tab);
    for (const p of el.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== tab;
  }
  function live() {
    const w = app.world, deg = (r) => Math.round(r / D2R), active = document.activeElement;
    $('dvclock').textContent = `Day ${dayOf(w.clock.min)} · ${fmtClock(w.clock.min)}`;
    $('dvsub').textContent = `${season(w.clock.min).name} ${season(w.clock.min).day} · ${Math.round(outdoorTemp(w))} °C · ${w.weather.kind}`;
    if (active !== $('dvday')) $('dvday').value = dayOf(w.clock.min);
    if (tab !== 'world') return;
    if (active !== $('dvtime')) $('dvtime').value = hourOf(w.clock.min);
    $('dvtimev').textContent = fmtClock(w.clock.min);
    if (active !== $('dvflow')) $('dvflow').value = MODEL.flow;
    $('dvflowv').textContent = `${MODEL.flow.toFixed(2)} m³/s`;
    const fn = frostIn(w);
    $('dvseason').textContent = `First frost in ${fn == null ? 'more than 4 weeks' : `${fn} night${fn === 1 ? '' : 's'}`}; winter in ${winterIn(w)} days.`;
    const gk = JSON.stringify(D.goalRows(w));
    if ($('dvgoals').dataset.k !== gk) { $('dvgoals').dataset.k = gk; $('dvgoals').innerHTML = goalsHtml(); }
    if (active !== $('tilt')) $('tilt').value = deg(cam.pitch);
    if (active !== $('turn')) $('turn').value = deg(cam.yaw);
    if (active !== $('paintk')) $('paintk').value = Math.round(cam.paint * 100);
    if (cam.sun != null && active !== $('sun')) $('sun').value = (deg(cam.sun) + 360) % 360;
    $('tiltv').textContent = `${deg(cam.pitch)}°${deg(cam.pitch) >= 90 ? ' (straight down)' : ''}`;
    $('turnv').textContent = `${deg(cam.yaw)}°`;
    $('sunv').textContent = cam.sun == null ? 'the sun' : `${(deg(cam.sun) + 360) % 360}°`;
    $('paintv').textContent = `${Math.round(cam.paint * 100)}%`;
  }

  // ---------- input ----------
  const w = () => app.world;
  const after = (msg) => { if (msg) app.toast(msg); peopleKey = ''; dataKey = ''; sync(); };
  el.addEventListener('toggle', (e) => { const d = e.target.closest && e.target.closest('[data-sec]'); if (d) { open[d.dataset.sec] = d.open; keep(SEC_KEY, open); } }, true);
  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'dvtime') D.setClock(w(), Math.floor(w().clock.min / 1440) * 1440 + parseFloat(t.value) * 60);
    if (t.id === 'dvflow') MODEL.flow = parseFloat(t.value);
    if (t.id === 'dvword') { D.setWord(w(), parseFloat(t.value)); peopleKey = ''; }
    if (t.id === 'dvfilter') { filter = t.value; dataKey = ''; }
    if (t.id === 'tilt') app.setLook({ pitch: +t.value * D2R });
    if (t.id === 'turn') app.setLook({ yaw: +t.value * D2R });
    if (t.id === 'sun') app.setLook({ sun: +t.value * D2R });
    if (t.id === 'paintk') app.setLook({ paint: +t.value / 100 });
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, W = w();
    if (d.dclose != null) return api.toggle();
    // header
    if (d.dspeed != null) return app.setSpeed(+d.dspeed);
    if (d.jump) { D.jump(W, +d.jump); return after(); }
    if (d.next) { D.nextHour(W, +d.next); return after(); }
    if (d.today != null) { D.toDay(W, +$('dvday').value || 1, 7); return after(`Day ${dayOf(W.clock.min)}, 07:00`); }
    if (d.dtab) { tab = d.dtab; keep(TAB_KEY, tab); document.body.classList.toggle('dev-wide', true); peopleKey = ''; dataKey = ''; return sync(); }
    // world
    if (d.weather) { D.setWeather(W, d.weather); return after(); }
    if (d.frost != null) { const r = D.frostEve(W); return after(r == null ? 'No frost in the next weeks' : 'The evening before the first frost'); }
    if (d.winter != null) { D.winterDawn(W); return after('The first morning of winter'); }
    if (d.sw === 'cut') { app.H.toggleCut(); return after(); }
    if (d.sw === 'instant') { W.settings.instantBuild = !W.settings.instantBuild; return after(); }
    if (d.sw === 'green') { state.greenFingers = !state.greenFingers; if (state.greenFingers) app.cancelBuild(); return after(); }
    if (d.sw === 'roof') { app.H.toggleRoof(); return after(); }
    if (d.sw === 'sunfollow') { app.setLook({ sun: cam.sun == null ? +$('sun').value * D2R : null }); return after(); }
    if (d.sw === 'drawn') { drawn = !drawn; app.dialogue.setDrawn(drawn); return after(drawn ? 'Drawn placeholders' : 'Paintings'); }
    if (d.gimme != null) { D.giveMaterials(W, 50); return after('+50 wood, scrap, cloth, wire and battery cells'); }
    if (d.giveitem != null) { const id = $('dvitem').value, q = Math.max(1, +$('dvqty').value || 1); D.give(W, id, q); return after(`+${q} ${ITEMS[id].name.toLowerCase()}`); }
    if (d.goalto) { devUpTo(W, d.goalto); return after('Jumped to the goal'); }
    if (d.goaldone) { devComplete(W, d.goaldone); return after('Goal complete'); }
    if (d.start) { location.href = `${location.pathname}?start=${d.start}&intro=0`; return; }
    if (d.save != null) return app.toast(app.save('manual') && app.save('autosave') ? 'Saved' : 'Could not save (storage blocked?)');
    if (d.load != null) { location.href = `${location.pathname}?load=manual`; return; }
    if (d.new != null) { if (!confirm('Start a new game? The autosave will be replaced.')) return; try { localStorage.removeItem('lastlight.autosave'); } catch (err) { /* blocked */ } location.href = `${location.pathname}?new=1`; return; }
    if (d.turn) { app.setLook({ yaw: cam.yaw + +d.turn * D2R }); return; }
    if (d.viewreset != null) { app.setLook({ pitch: 55 * D2R, yaw: 0 }); return; }
    // scenes
    if (d.fresh != null) { location.href = `${location.pathname}?start=rags&intro=1`; return; } // a real new game: the broken cabin, then the intro over it
    if (d.intro != null) { app.intro.play({ from: +d.intro, drawn }); return; }
    if (d.crackle != null) { D.playFirstCrackle(W); return after(); }
    if (d.beat != null) { D.playBeat(W, $('dvbeat').value); return after(); }
    if (d.frostwarn != null) { say(W, { kind: 'radio', title: 'Morning broadcast (dev)', lines: [{ who: 'es', text: 'Today up to 6 °C. Tonight down to −2 °C, with frost. Frost in three nights. Cover or harvest what you have planted.' }] }); return after(); }
    if (d.announce != null) { say(W, { kind: 'radio', title: 'Evening broadcast (dev)', lines: [{ who: 'tor', text: TRADERS.ragnhild.announce }] }); return after(); }
    if (d.goalthought != null) { D.playGoal(W, $('dvgoal').value); return after(); }
    if (d.wake) { D.stageWake(W, d.wake); return after(); }
    if (d.scene === 'encounter') return after(D.stageEncounter(W) ? '' : 'She did not reach the food in time: try again');
    if (d.scene === 'trader') { D.stageTrader(W, 'ragnhild', false); return after(); }
    if (d.scene === 'trade') { D.stageTrader(W, 'ragnhild', true); return after(); }
    if (d.scene === 'bedtime') { D.stageBedtime(W); return after(); }
    if (d.scene === 'report') return after(D.replayReport(W) ? '' : 'No morning report yet: sleep one night first');
    if (d.scene === 'collapse') { D.stageCollapse(W); app.setSpeed(1); return after(); }
    if (d.speak) { const s = SPEAKERS[d.speak]; say(W, { kind: s.voice === 'radio' ? 'radio' : 'person', title: 'Portrait (dev)', lines: [{ who: d.speak, text: `This is ${s.name}, as the dialogue box shows them.` }] }); return after(); }
    // people
    if (d.show) { const o = W.objects.find((q) => q.id === d.show); if (o) { app.select(`obj:${o.id}`); app.focus(o.x, o.y); } return; }
    if (d.catch) { D.catchStranger(W, d.catch); app.setSpeed(1); return after(); }
    if (d.away) { D.sendAway(W, d.away); return after(); }
    if (d.tonight) { D.sendStranger(W, d.tonight); return after(`Tonight: ${byId(d.tonight) ? byId(d.tonight).name : d.tonight}`); }
    if (d.now) { const id = D.sendStranger(W, d.now, true); if (!state.speed) app.setSpeed(1); return after(`${byId(id).name} is coming up the path now`); }
    if (d.cancel != null) { D.cancelTonight(W); return after('Nobody tonight'); }
    if (d.seen) { D.markSeen(W, d.seen); return after(); }
    if (d.forget) { D.forget(W, d.forget); return after(); }
    if (d.forgetall != null) { D.forgetAll(W); return after('Everyone forgotten, word reset'); }
    if (d.arrive) { D.traderArrive(W, d.arrive); return after(`${TRADERS[d.arrive].name} is waiting by the cabin`); }
    if (d.announceT) { const day = D.traderAnnounce(W, d.announceT); return after(`Announced at 19:00; she comes on day ${day}`); }
    if (d.slate) { const [tid, by] = d.slate.split('|'); D.slate(W, tid, +by); return after(); }
    if (d.restock) { D.restock(W, d.restock); return after('Big items back on the cart'); }
  });
  $('dvcopy').addEventListener('click', () => {
    const json = JSON.stringify(Object.fromEntries(dataSections(w()).map(([t, rows]) => [t, Object.fromEntries(rows.map(([k, v]) => [k, String(v).replace(/<[^>]+>/g, '')]))])), null, 2);
    navigator.clipboard?.writeText(json).then(() => app.toast('Copied'), () => app.toast('Could not copy'));
  });

  const api = {
    sync,
    toggle() {
      el.hidden = !el.hidden;
      document.body.classList.toggle('dev-open', !el.hidden);
      document.body.classList.toggle('dev-wide', !el.hidden);
      app.inspector.invalidate();
      sync();
      app.syncButtons();
    },
    update() {
      if (el.hidden) return;
      const now = performance.now();
      if (now - last < 250) return;
      last = now;
      live();
      const W = w();
      if (tab === 'people' && !pane('people').contains(document.activeElement)) { const h = peopleHtml(W); if (h !== peopleKey) { peopleKey = h; pane('people').innerHTML = h; } }
      if (tab === 'data') { const h = dataHtml(W); if (h !== dataKey) { dataKey = h; $('dvdata').innerHTML = h; } }
    },
  };
  return api;
}
