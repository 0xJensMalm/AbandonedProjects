import { createFrameBudget } from './ui/frame-budget.js';
import { createTrips } from './ui/trips.js';
import { away, tripPaused } from './trips.js';
import { LOCK_COST } from './security.js';
// Composition root: world + renderer + UI modules, the action handlers, and the frame loop.
import { WORLD } from './terrain.js';
import { removeField } from './food.js';
import { drawFlow } from './ground.js';
import {
  MODEL, createWorld, saveWorld, loadWorld, roomAt, tileOf, dismantle, removeObject, canAfford, spend, refund, costText, power, setCell, delCell, key,
} from './world.js';
import { TYPES, CELL_COST } from './types.js';
import { setModelThumbs, createRenderer, drawPowerOverlay, drawTracks, drawPlots, drawFlames, drawObject, drawWire3d, drawLayer, drawBlueprint, drawFootprint, drawPersonLabel, drawPawnPlan, drawGroundItem } from './render.js';
import { createStand } from './stand.js';
import { createPainterly } from './painterly.js';
import { hasModel, MODELS, cellModel } from './models.js';
import { sunAt } from './shadows.js';
import { resolve, outlineOf, drawHighlight } from './inspect.js';
import { createLighting, ambientAt, sunElev, sunGrade, phaseName } from './lighting.js';
import { createShadows } from './shadows.js';
import { MIN_PER_SEC, FF_MIN_PER_SEC, SPEEDS, SLEEP_SPEED, hourOf, dayOf, fmtClock } from './clock.js';
import { tick, pawns, ensurePawn, cancelQueued, cancelCurrent, resolveTarget, order, JOBS, within, moveQueued, doNow } from './sim.js';
import { moveWithin, transfer, accepts } from './inventory.js';
import { ITEMS } from './items.js';
import { attachDrop } from './ui/invgrid.js';
import { createItemInfo } from './ui/iteminfo.js';
import { createNight } from './ui/night.js';
import { season, outdoorTemp } from './climate.js';
import { createAmbient } from './ambient.js';
import { createFx } from './ui/fx.js';
import { createSound } from './ui/sound.js';
import { createOrders } from './ui/orders.js';
import { $, toast } from './ui/dom.js';
import { createCamera } from './ui/camera.js';
import { createInspector } from './ui/inspector.js';
import { createHud } from './ui/hud.js';
import { putOn, takeOff } from './wear.js';
import { createWork } from './ui/work.js';
import { drawLens, drawGardenGround } from './lens.js';
import { createToolbar } from './ui/toolbar.js';
import { createDevbar } from './ui/devbar.js';
import { attachInput, drawGhost } from './ui/input.js';
import { createNotebook } from './ui/notebook.js';
import { createRadioPage } from './ui/radio.js';
import { createEncounter } from './ui/encounter.js';
import { createDialogue } from './ui/dialogue.js';
import { createTrade } from './ui/trade.js';
import { createIntro } from './ui/intro.js';
import { introWanted } from './intro.js';
import { resyncRadio } from './radio.js';
import { addBill, changeBill, moveBill } from './crafting.js';
import { preloadIcons } from './itemart.js';
import { ART as PART_ART } from './ui/radio.js';

await preloadIcons(Object.keys(ITEMS), Object.keys(TYPES), Object.keys(PART_ART)); // the painted icons, before any panel is drawn (missing ones fall back to drawn)

const canvas = $('view');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
// Continue the autosave unless the URL asks for something specific (?new=1, ?start=, ?seed=, ?t=… start fresh).
// ?start= picks the scenario: rags (default), homestead or night.
const SAVE = (slot) => `lastlight.${slot}`;
function startWorld() {
  const slot = params.get('load') || (params.toString() === '' ? 'autosave' : null);
  if (slot) {
    try { const s = localStorage.getItem(SAVE(slot)); if (s) { const w = loadWorld(s); w.loadedFrom = slot; return w; } } catch (e) { console.warn('Could not load the save', e); }
  }
  return createWorld(parseInt(params.get('seed') ?? '1', 10), params.get('start') || 'rags');
}
const world = startWorld();
function saveTo(slot) {
  try { localStorage.setItem(SAVE(slot), saveWorld(world)); return true; } catch (e) { console.warn('Could not save', e); return false; }
}
const R = createRenderer();
if (params.get('t')) { world.clock.min = parseFloat(params.get('t')) * 60; resyncRadio(world); }
if (params.get('instant') === '1') world.settings.instantBuild = true;
if (params.get('stranger')) world.settings.sendTonight = params.get('stranger'); // a temperament or a stranger's id
const light = createLighting();
const ambient = createAmbient();
const sound = createSound();
const shadows = createShadows();
const stand = createStand();
const painter = createPainterly(canvas, $('paint')); // null without WebGL: the plain frame shows
const sky = $('sky'), skyCtx = sky.getContext('2d'); // falling rain and lightning, drawn over the painterly pass
// build menu pictures: objects as their models; walls, doors and windows as a short run of wall
setModelThumbs((kind, type) => {
  if (kind === 'obj' && hasModel(type)) return stand.picture(`obj|${type}`, () => MODELS[type]({ type, x: 0, y: 0, rot: 0, seed: 7, v: 1, r: type === 'tree' ? 60 : 22, salvage: [1, 2, 3], inv: { items: [{ id: 'wood', qty: 24 }] } })).c;
  if (kind === 'cell' && ['wall', 'door', 'window'].includes(type)) return stand.picture(`cell|${type}`, () => [[-20, { e: true }], [0, { e: true, w: true }], [20, { w: true }]].flatMap(([x, nb], i) => cellModel(i === 1 ? type : 'wall', true, 64, { nb, nd: type === 'door' ? (i === 0 ? { e: true } : i === 2 ? { w: true } : {}) : {} }).map((f) => ({ ...f, pts: f.pts.map(([px, py, pz]) => [px + x, py, pz]), center: [f.center[0] + x, f.center[1], f.center[2]] })))).c;
  return null;
});
// the direction the light comes from: following the sun through the day (in 15° steps), or fixed from the dev tools
function lightBearing() {
  if (camera.cam.sun != null) return camera.cam.sun;
  const s = sunAt(state.t, 0), b = Math.atan2(-s.x, s.y);
  return Math.round(b / (Math.PI / 12)) * (Math.PI / 12);
}
const camera = createCamera(canvas, (w, h) => { light.resize(w, h); shadows.resize(w, h); });

const state = {
  t: 7,
  speed: params.get('auto') === '0' ? 0 : 1, lastSpeed: 1, sleepFF: false,
  roof: params.get('roof') !== '0',
  cut: params.get('cut') === '1',
  roofAlpha: params.get('roof') === '0' ? 0 : 1,
  overlay: params.get('flow') === '1', // the power lens: cables, hook-ups, live current
  lens: params.get('flow') === '1' ? 'power' : null, // power, work, security or none
  lamp: 1, wheelAngle: 0, flowTime: 0, time: 0, anim: 0,
  sel: null, selAt: null, hover: null, // entity keys
  tool: null, moving: null, rot: 0, ghost: null, // building
  roofBeforeBuild: null,
};

const app = {
  world, state, pickAt: (e) => stand.pick(e.clientX, e.clientY, camera.cam.dpr), cam: camera.cam, toWorld: camera.toWorld, toScreen: camera.toScreen, panBy: camera.panBy, focus: camera.focus, setLook: camera.setLook, fit: camera.fit, toast,
  entity: (k) => resolve(world, k),
  select(k) { state.sel = k || null; app.inspector.invalidate(); },
  syncButtons,
  setTool(tool) {
    const was = !!(state.tool || state.moving);
    state.tool = tool;
    if (tool) { state.moving = null; app.select(null); }
    state.rot = 0;
    state.ghost = null;
    const building = !!(state.tool || state.moving);
    if (building && !was) { state.roofBeforeBuild = state.roof; state.roof = false; }
    if (!building && was && state.roofBeforeBuild != null) { state.roof = state.roofBeforeBuild; state.roofBeforeBuild = null; }
    syncButtons();
  },
  cancelBuild() {
    const wasMoving = !!state.moving;
    state.moving = null;
    app.setTool(null);
    if (wasMoving) toast('Move cancelled');
  },
};

// Actions the info panel can trigger. Each one changes world data; everything else follows from that.
app.H = {
  openTrip() { trips.show(); },
  openRadio() { app.radio.open(); },
  lockDoor(x,y) {
    const p=world.objects.find(o=>o.type==='pawn'),c=world.cells.get(key(x,y));
    if(!p || !c || c.kind!=='door' || c.bp || c.locked || !canAfford(world,LOCK_COST)) return;
    order(world,p,JOBS.lockDoor(`cell:${key(x,y)}`)); app.inspector.invalidate();
  },
  startMove(o) {
    if (state.roofBeforeBuild == null) state.roofBeforeBuild = state.roof;
    state.roof = false;
    state.tool = null;
    state.moving = o;
    state.rot = o.rot;
    app.select(null);
    syncButtons();
    toast('Click to place, R to rotate, Esc to cancel');
  },
  dismantleObj(o) {
    const pile = dismantle(world, o);
    app.select(pile ? `obj:${pile.id}` : null);
    if (pile) toast('Contents dropped as a loose pile');
  },
  dismantleCell(x, y) { const c = world.cells.get(key(x, y)); if (c) refund(world, CELL_COST[c.kind]); delCell(world, x, y); app.select(null); },
  convertCell(x, y, kind) {
    const cost = CELL_COST[kind];
    if (!canAfford(world, cost)) return toast(`Need ${costText(cost)}`);
    spend(world, cost);
    setCell(world, x, y, kind);
    app.select(`cell:${key(x, y)}`);
  },
  toggleRoof() { state.roof = !state.roof; syncButtons(); },
  toggleCut() { state.cut = !state.cut; syncButtons(); },
  selectedPawn() { const e = state.sel && app.entity(state.sel); return e && e.kind === 'obj' && e.ref.type === 'pawn' ? e.ref : null; },
  cancelOrder(i, p = app.H.selectedPawn()) { if (!p) return; if (i < 0) cancelCurrent(world, p); else cancelQueued(p, i); app.inspector.invalidate(); }, // i < 0: what he is doing now
  cyclePriority(id) { const p = app.H.selectedPawn(); if (!p) return; const v = p.work[id] || 0; p.work[id] = v >= 4 ? 0 : v + 1; },
  cancelBlueprint(k) { const e = app.entity(k); if (!e) return; if (e.kind === 'obj') removeObject(world, e.ref); else if (e.kind === 'cell') delCell(world, ...e.id.split(',').map(Number)); else { world.floors.delete(e.id); world.touch(); } app.select(null); },
  // Inventory drag and drop. Same grid: rearrange. Pack ↔ container: instant if he is next to it, otherwise he walks over.
  moveItem(srcKey, i, dstKey, x, y) {
    const src = app.entity(srcKey)?.ref, dst = app.entity(dstKey)?.ref;
    if (!src || !dst || !src.inv.items[i]) return;
    if (src === dst) { if (x != null) moveWithin(src.inv, i, x, y); return; }
    const st = src.inv.items[i];
    const pawn = src.type === 'pawn' ? src : dst.type === 'pawn' ? dst : null;
    if (!pawn) return toast('Drag it into the survivor\'s backpack first. He carries things between containers.');
    const box = pawn === src ? dst : src;
    if (!accepts(dst.inv, st.id)) return toast(`The ${TYPES[dst.type]?.name.toLowerCase() || 'pack'} does not take ${ITEMS[st.id].name.toLowerCase()}`);
    if (within(pawn, box)) { if (!transfer(src.inv, i, dst.inv, x, y)) toast('No room there'); return; }
    order(world, pawn, JOBS.transfer(box, st.id, st.qty, pawn === dst ? 'take' : 'put', x, y), { queue: true });
    toast(`${pawn.name} will walk over and ${pawn === dst ? 'take' : 'put away'} the ${ITEMS[st.id].name.toLowerCase()}`);
  },
  wearItem(srcKey, i) {
    const p = app.entity(srcKey)?.ref;
    if (!p || p.type !== 'pawn') return toast('Take it into the backpack first');
    const r = putOn(p, i);
    if (!r.ok) toast(r.reason);
    app.inspector.invalidate();
  },
  takeOff(p, slot) { const r = takeOff(p, slot); if (!r.ok) toast(r.reason); app.inspector.invalidate(); },
  setLightMode(o, mode) {
    o.mode = mode;
    if (o.type === 'switch') { // the switch sets every lamp in its room
      const rm = roomAt(world, ...tileOf(o.x, o.y));
      for (const l of world.objects) if (l.type === 'lamp' && rm && roomAt(world, ...tileOf(l.x, l.y)) === rm) l.mode = mode;
    }
    app.inspector.invalidate();
  },
  setPriority(id, v) { const p = app.H.selectedPawn(); if (p) { p.work[id] = v; app.inspector.invalidate(); } },
  moveOrder(i, by) { const p = app.H.selectedPawn(); if (p) { moveQueued(p, i, by); app.inspector.invalidate(); } },
  doNow(i, p = app.H.selectedPawn()) { if (p) { doNow(world, p, i); app.inspector.invalidate(); } },
  removeCable(x, y) { const c = world.cables.get(`${x},${y}`); if (c && !c.bp) refund(world, CELL_COST.cable, { x: x * 20 + 10, y: y * 20 + 10 }); world.cables.delete(`${x},${y}`); world.touch(); app.select(null); },
  removePlot(x, y) { world.soil.delete(`${x},${y}`); world.touch(); app.select(null); },
  removeField(id) { removeField(world, id); app.select(null); },
  addBill(o, id) { if (!addBill(world, o, id)) toast('Elias does not know how to make that yet'); app.inspector.invalidate(); },
  changeBill(o, i, by) { changeBill(o, i, by); app.inspector.invalidate(); },
  moveBill(o, i, by) { moveBill(o, i, by); app.inspector.invalidate(); },
  cancelPending(x, y) { const c = world.cells.get(key(x, y)); if (c) { delete c.pending; world.touch(); } },
};

app.closePages = (except) => { // one page at a time
  if (except !== 'book') app.book?.close();
  if (except !== 'work') app.work?.close();
  if (except !== 'radio') app.radio?.close();
  if (except !== 'trade' && app.trade?.isOpen()) app.trade.close();
};
app.inspector = createInspector(app);
app.orders = createOrders(app);
app.toggleBuild = () => toggleBuild();
app.itemInfo = createItemInfo(app);
const nightUI = createNight(app);
const notebook = createNotebook(app);
app.book = notebook;
const radioPage = createRadioPage(app);
app.radio = radioPage;
const encounter = createEncounter(app);
const dialogue = createDialogue(app);
app.dialogue = dialogue;
app.sound = sound;
const tradePage = createTrade(app);
app.trade = tradePage;
const intro = createIntro(app);
app.intro = intro;
const trips = createTrips(app);
app.setSpeed = (v) => setSpeed(v);
app.save = (slot) => saveTo(slot);
if (world.loadedFrom) setTimeout(() => toast(`Continued: day ${dayOf(world.clock.min)}`), 400);
attachDrop(app);
const toolbar = createToolbar(app);
const devbar = createDevbar(app);
app.devbar = devbar;
const hud = createHud(app, { stand });
app.hud = hud;
app.work = createWork(app);
const input = attachInput(app, canvas);

function toggleBuild() {
  $('tools').hidden = !$('tools').hidden;
  document.body.classList.toggle('build-open', !$('tools').hidden);
  if ($('tools').hidden) app.cancelBuild();
  syncButtons();
}
// The panel you click comes to the front of the others (the book, the dev tools, the info panel, the radio...),
// below the dialogue box, the morning report and the waking card, which stay on top.
const FLOATING = '#devbar, #book, #workpage, #radiopage, #tradepage, #inspector, #iteminfo, #tools';
let raised = null;
addEventListener('pointerdown', (e) => {
  const p = e.target.closest && e.target.closest(FLOATING);
  if (!p || p === raised) return;
  if (raised) raised.style.zIndex = '';
  p.style.zIndex = '7';
  if (p.nextElementSibling && document.body.contains(p)) { const after = [...document.querySelectorAll(FLOATING)].pop(); if (after !== p) after.after(p); } // last of its kind in the page, so it wins a tie
  raised = p;
}, { capture: true });

function syncButtons() {
  for (const b of document.querySelectorAll('[data-speed]')) b.classList.toggle('on', +b.dataset.speed === state.speed);
  app.devbar?.sync(); // the dev panel's switches
  $('build').classList.toggle('on', !$('tools').hidden);
  $('lens').classList.toggle('on', !!state.lens);
  $('notes').classList.toggle('on', notebook.isOpen());
  $('radiobtn').classList.toggle('on', radioPage.isOpen());
  $('workbtn').classList.toggle('on', app.work.isOpen());
  $('devbtn').classList.toggle('on', !$('devbar').hidden);
  document.body.classList.toggle('pageopen', notebook.isOpen() || app.work.isOpen() || radioPage.isOpen());
}
$('build').addEventListener('click', toggleBuild);
$('workbtn').addEventListener('click', () => app.work.toggle());
$('notes').addEventListener('click', () => notebook.toggle());
$('radiobtn').addEventListener('click', () => radioPage.toggle());
$('devbtn').addEventListener('click', () => devbar.toggle());
function setSpeed(v) { if (v) state.lastSpeed = v; state.speed = v; syncButtons(); }
for (const b of document.querySelectorAll('[data-speed]')) b.addEventListener('click', () => setSpeed(+b.dataset.speed));
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  if(e.metaKey || e.ctrlKey || e.altKey)return;
  if (trips.isOpen()) return;
  if (intro.isOpen()) { // the intro: on, or skip
    if (e.key === ' ' || e.key === 'Enter') { intro.next(); e.preventDefault(); } else if (e.key === 'Escape') intro.skip();
    return;
  }
  if (dialogue.isOpen()) { // the box takes Space, Enter and Escape while someone is talking
    if (e.key === ' ' || e.key === 'Enter') { dialogue.next(); e.preventDefault(); return; }
    if (e.key === 'Escape') { dialogue.skip(); return; }
    if (dialogue.asking() && /^[1-9]$/.test(e.key)) { dialogue.answer(+e.key - 1); return; } // number keys answer a question
  }
  const k = e.key.toLowerCase();
  if(['w','a','s','d','q','e'].includes(k))return; // the camera (ui/camera.js)
  if (e.key === 'Escape' && tradePage.isOpen()) { tradePage.close(); return; }
  if (e.key === 'Escape') { if (state.tool || state.moving) app.cancelBuild(); else if (notebook.isOpen() || app.work.isOpen() || radioPage.isOpen()) app.closePages(); else app.select(null); }
  else if (k === 'b') toggleBuild();
  else if (k === 'k') app.work.toggle();
  else if (e.key === 'F2') { e.preventDefault(); devbar.toggle(); }
  else if (k === 'n') notebook.toggle();
  else if (k === 'o') radioPage.toggle();
  else if (k === 'p') hud.toggleLens();
  else if (k === 't') state.roof = !state.roof;
  else if (k === 'r') { state.rot = (state.rot + 1) % 4; state.ghost = null; }
  else if (e.key === ' ') { setSpeed(state.speed ? 0 : state.lastSpeed); e.preventDefault(); }
  else if (k === '1' || k === '2' || k === '3') setSpeed(+k);
  else if (k === 'c') state.cut = !state.cut;
  else if (k === '0') camera.fit();
  syncButtons();
});

// ---------- frame ----------
let last = performance.now(), frameNo = 0;
const fxr = createFx();
let indoorPlants = world.derived.indoorPlants.length;
const frameBudget = createFrameBudget();
let renderDirty = true, catchUp = false, lastRender = performance.now();
// Paused interactions still paint on the next frame.
for (const event of ['pointermove', 'pointerdown', 'pointerup', 'wheel']) {
  canvas.addEventListener(event, () => { renderDirty = true; }, {passive:true});
}
for (const event of ['keydown', 'click', 'resize', 'focus']) {
  addEventListener(event, () => { renderDirty = true; });
}
function frame(now) {
  if (!canvas.width || !canvas.height) { camera.resize(); if (!canvas.width) { requestAnimationFrame(frame); return; } }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if(camera.panKeyboard(dt)){state.hover=null;state.ghost=null;renderDirty=true;}
  state.time += dt;
  if (state.speed > 0) state.anim += dt; // water, fire and flicker stand still while paused (the paused view only repaints ~10x a second)
  // simulation: game minutes this frame, in small steps. Nights fly by while everyone sleeps.
  const ps = pawns(world);
  const travelFF = state.speed > 0 && away(world);
  state.sleepFF = state.speed > 0 && ps.length > 0 && ps.every((p) => p.asleep);
  world.fx ||= []; // the sim's presentation events (ui/fx.js)
  let gameMin = (trips.blocksTime() ? 0 : dt) * (travelFF ? FF_MIN_PER_SEC * trips.travelSpeed() : state.sleepFF ? FF_MIN_PER_SEC * SLEEP_SPEED : MIN_PER_SEC * SPEEDS[state.speed]);
  while (gameMin > 0) { const step = Math.min(0.5, gameMin); tick(world, step); gameMin -= step; if(tripPaused(world) || (world.trip?.phase==='complete' && !world.trip.seen)) break; }
  if(world.trip && state.savedTripPhase!==world.trip.phase) {state.savedTripPhase=world.trip.phase;saveTo('autosave');}
  if(away(world) && world.clock.min-(state.tripSavedAt ?? world.trip.departed)>=60) { saveTo('autosave'); state.tripSavedAt=world.clock.min; }
  state.t = hourOf(world.clock.min);
  fxr.take(world.fx.splice(0), state.time);
  for (const n of world.notices?.splice(0) || []) toast(n);
  if (world.moments && world.moments.length) {
    const ms = world.moments.splice(0);
    for (const m of ms) if (m.kind === 'salvaged' && !state.tool && !state.moving) app.inspector.show(`obj:${m.id}`, 'contents'); // what came out of the car, in its card
    notebook.take(ms);
  }
  if (world.night.report && world.night.report !== state.savedReport) { state.savedReport = world.night.report; saveTo('autosave'); } // autosave each morning
  if (world.alert && world.alert !== state.lastAlert) { // woken in the night: come up to normal speed
    state.lastAlert = world.alert;
    if (state.speed === 0 || state.speed > 1) setSpeed(1);
  }
  world.lineCut = state.cut;
  const budget = frameBudget.next(now, {
    paused: state.speed === 0,
    covered: $('journey')?.hidden === false,
    hidden: document.hidden,
    interactive: renderDirty || input.dragging() || catchUp,
  });
  if (budget.render) {
    const renderDt = (now-lastRender)/1000;
    if (renderDt > 0) state.fps = (state.fps || 1/renderDt) * 0.95 + (1/renderDt) * 0.05;
    P('frame', () => renderScene(Math.min(0.1, renderDt), ps));
    catchUp = stand.pending() > 0; // sprites still catching up after a turn: paint again next frame
    lastRender=now;
  } else if (document.hidden || $('journey')?.hidden === false) state.fps=0;
  if (budget.ui) updateUi();
  renderDirty=false;
  requestAnimationFrame(frame);
}

// ?prof=1: smoothed milliseconds per render phase in window.__prof (a dev aid for performance work)
const prof = params.get('prof') === '1' ? (window.__prof = {}) : null;
const P = (name, fn) => { if (!prof) return fn(); const t = performance.now(); const r = fn(); prof[name] = (prof[name] || 0) * 0.9 + (performance.now() - t) * 0.1; return r; };
// The axe on the tree: a chop every second or so of real time while someone is felling (a swing the sim does not
// count; it only says who is at it), with chips flying on each one. Quieter off screen.
const swings = new Map();
function workSounds(dt, view) {
  if (state.speed === 0) return;
  for (const p of pawns(world)) {
    const toil = p.job && p.job.toils[p.job.i];
    if (!p.job || p.job.kind !== 'chop' || !toil || toil.t !== 'work') { swings.delete(p.id); continue; }
    const left = (swings.get(p.id) ?? 0.3) - dt;
    if (left > 0) { swings.set(p.id, left); continue; }
    swings.set(p.id, (1 + Math.random() * 0.35) / Math.sqrt(SPEEDS[state.speed]));
    const seen = p.x > view.x && p.x < view.x + view.w && p.y > view.y && p.y < view.y + view.h;
    sound.clip('chop', seen ? 0.9 : 0.25);
    if (seen) fxr.take([{ kind: 'beat', job: 'chop', id: p.id, x: p.x, y: p.y, facing: p.facing }], state.time);
  }
}

function renderScene(dt, ps) {
  R.sync(world);
  const d = world.derived;
  if (d.indoorPlants.length > indoorPlants) toast(`A ${d.indoorPlants[d.indoorPlants.length - 1].type} is now indoors. Fell it to clear the room.`);
  indoorPlants = d.indoorPlants.length;

  const wire = d.wire;
  const wp = world.power;
  const powered = wp.lamps > 0 && wp.ratio > 0.05; // some lamps are on (auto at dusk, or switched on), and there is power
  const lampTarget = powered ? wp.ratio : 0; // a brownout dims them
  state.lamp += (lampTarget - state.lamp) * Math.min(1, dt * (lampTarget > state.lamp ? 5 : 14));
  state.roofAlpha += ((state.roof ? 1 : 0) - state.roofAlpha) * Math.min(1, dt * 7);
  const flowK = MODEL.flow / 1.2;
  const wheelObj = world.objects.find((o) => o.type === 'wheel');
  if (wheelObj && !wheelObj.fix && state.speed > 0) state.wheelAngle += dt * 1.6 * flowK; // a broken wheel just sits in the current
  if (state.speed > 0) state.flowTime += dt * flowK;

  const wx = world.weather;
  const TINT = [[1, 1, 1], [1.02, 1, 0.95], [1, 0.94, 0.86], [0.93, 0.97, 1.05]][season(world.clock.min).i]; // a warmer summer, a browner autumn, a bluer winter
  const amb = ambientAt(state.t).map((v, i) => Math.min(255, v * TINT[i] * (1 - 0.3 * wx.rain) + (i === 2 ? 12 * wx.rain : 0))); // rain greys and cools the light, a downpour most
  const { cam } = app;
  camera.clampCam();
  const view = camera.view();
  ambient.update(dt * Math.min(2, SPEEDS[state.speed]), view, sunElev(state.t), wx.rain);
  if (ambient.updateFlash(state.speed > 0 ? dt : 0, wx.rain)) sound.thunder();
  sound.update(wx, { quiet: state.speed === 0 });
  workSounds(dt, view);
  const vis = (o, m = 120) => o.x > view.x - m && o.x < view.x + view.w + m && o.y > view.y - m && o.y < view.y + view.h + m;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1b1a18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const gm = cam.m.map((v) => v * cam.dpr); // the ground plane, tilted and turned
  ctx.setTransform(...gm);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WORLD.w, WORLD.h);
  ctx.clip();

  P('ground', () => R.drawGround(ctx, view, cam, frameNo++));
  drawFlow(ctx, state.flowTime, view);
  ambient.drawWet(ctx, view, wx.wet || 0, wx.rain);
  ambient.drawRipples(ctx, view, wx.rain);
  drawLayer(ctx, R.structure);
  drawPlots(ctx, world, view, state.time);
  if (state.lens === 'garden') drawGardenGround(ctx, world);
  drawTracks(ctx, world, view);
  ambient.drawSplashes(ctx, view, wx.rain);
  P('shadows', () => shadows.draw(ctx, { world, cam, view, t: state.t, cloud: wx.cloud, roofAlpha: state.roofAlpha, roofPath: R.roofShadow }));
  // what lies flat keeps its top-down drawing: rugs, rope, piles, bells, traps, and blueprint footprints
  const objs = world.objects.filter((o) => !TYPES[o.type].dynamic && vis(o));
  const byY = (a, b) => a.y - b.y;
  for (const o of objs.filter((q) => !hasModel(q.type)).sort(byY)) {
    if (o.bp) { drawBlueprint(ctx, o); continue; }
    if (o.type === 'pile' && o.inv.items.length === 1 && ['tool', 'wear'].includes(ITEMS[o.inv.items[0].id].cat)) { drawGroundItem(ctx, o, o.inv.items[0].id); continue; }
    drawObject(ctx, o, o === state.moving ? 0.3 : 1);
  }
  for (const o of objs) if (o.bp && hasModel(o.type)) drawFootprint(ctx, o);
  ctx.restore();

  // everything that stands up: objects, walls, roofs, people, the wheel, sorted back to front
  P('stand', () => stand.draw(ctx, { world, cam, view, toScreen: camera.toScreen, depth: camera.depth, roofAlpha: state.roofAlpha, time: state.anim, state, bearing: lightBearing() }));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWire3d(ctx, wire, world, camera.toScreen, cam.dpr, { cut: state.cut, time: state.time, showFlow: state.overlay });
  ctx.restore();
  ctx.save();
  ctx.setTransform(...gm);
  for (const f of world.objects) if (TYPES[f.type].fire?.open && f.lit) drawFlames(ctx, f, state.anim, 1 - state.roofAlpha * 0.9);
  const selPawn = app.H.selectedPawn();
  if (selPawn) {
    ensurePawn(selPawn);
    const targets = [selPawn.job, ...selPawn.queue].filter((j) => j && j.target && j.kind !== 'wander').map((j) => resolveTarget(world, j.target)).filter(Boolean).map((t) => t.rect);
    drawPawnPlan(ctx, selPawn, targets);
  }
  ambient.drawClouds(ctx, view, wx.cloud, sunElev(state.t));
  ambient.drawBirds(ctx);
  P('light', () => light.apply(ctx, { cam, world, state, R, amb }));
  if (state.lens === 'power') drawPowerOverlay(ctx, world, state.anim);
  const hov = state.hover && state.hover !== state.sel ? app.entity(state.hover) : null;
  if (hov && !input.dragging()) drawHighlight(ctx, outlineOf(world, hov), 'hover', state.anim);
  const sel = state.sel ? app.entity(state.sel) : null;
  if (sel) drawHighlight(ctx, outlineOf(world, sel), 'sel', state.anim);
  drawGhost(ctx, state, world);
  fxr.drawGround(ctx, state.time);
  ctx.restore();
  if (state.ghost && !state.ghost.cell && hasModel(state.ghost.type)) stand.drawOne(ctx, { type: state.ghost.type, x: state.ghost.x, y: state.ghost.y, rot: state.ghost.rot, seed: state.moving ? state.moving.seed : 11, v: state.moving ? state.moving.v : 0, r: 22 }, { cam, toScreen: camera.toScreen, bearing: lightBearing(), alpha: state.ghost.ok ? 0.8 : 0.45 });
  // names under the feet, work bars over the heads, in screen space
  drawLens(ctx, world, state, camera.toScreen, cam.dpr, view);
  ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  for (const p of ps) drawPersonLabel(ctx, p, camera.toScreen(p.x, p.y, p.asleep ? 26 : 74), camera.toScreen(p.x, p.y, 0));
  fxr.drawScreen(ctx, world, camera.toScreen, state.time);

  sunGrade(ctx, state.t, canvas.width, canvas.height, wx.cloud);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.45, canvas.width / 2, canvas.height / 2, canvas.height * 0.95);
  g.addColorStop(0, 'rgba(12,10,8,0)');
  g.addColorStop(1, 'rgba(12,10,8,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // the painterly pass repaints the finished frame on its own canvas over this one
  const paintOn = !!painter && cam.paint > 0.01;
  $('paint').hidden = !paintOn;
  if (paintOn) P('painter', () => painter.draw(cam.m, cam.paint, cam.dpr));
  if (sky.width !== canvas.width || sky.height !== canvas.height) { sky.width = canvas.width; sky.height = canvas.height; }
  skyCtx.setTransform(1, 0, 0, 1, 0, 0);
  skyCtx.clearRect(0, 0, sky.width, sky.height);
  skyCtx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  ambient.drawRain(skyCtx, innerWidth, innerHeight, wx.rain, Math.max(0, Math.min(1, 0.2 + sunElev(state.t) * 2)));
  ambient.drawFlash(skyCtx, innerWidth, innerHeight);
}

function updateUi() {
  if (!$('tools').hidden) toolbar.sync();
  nightUI.update();
  notebook.update();
  radioPage.update();
  encounter.update();
  dialogue.update();
  tradePage.update();
  trips.update();
  hud.update();
  app.work.update();
  devbar.update();
  app.inspector.update();
}

window.__ll = { app, world, state, MODEL, toggleBuild, setSpeed, ambient, view: () => camera.view() }; // debug handle for tests and screenshots
camera.resize();
syncButtons();
requestAnimationFrame(frame);
if (introWanted(params, world)) intro.play(); // a new game from rags: the front pages first
