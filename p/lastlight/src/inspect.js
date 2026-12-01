import { LOCK_COST } from './security.js';
// Picking, describing and highlighting. Entities are derived from the live world, so anything you
// build or move is clickable straight away. Keys: obj:<id> cell:x,y room:<k> roof:<k> floor:x,y wire wire-in stream
import { TYPES, CELL_COST, BUILD_MIN } from './types.js';
import { foodDays, usedCells, isEmpty } from './inventory.js';
import { ITEMS } from './items.js';
import { roomTemp, outdoorTemp, cellarTemp, tempAt } from './climate.js';
import { CROPS, CROP_IDS, fieldAt, setFieldCrop, weatherWords } from './food.js';
import { soilAt, SOIL_WORDS } from './soil.js';
import { ensurePawn, WORKTYPES } from './sim.js';
import { INFO, axes } from './info.js';
import { RECIPES, knows, billsOf, madeName } from './crafting.js';
import { byId, memOf } from './strangers.js';
import { TRADERS, traderState, WAIT_MIN } from './traders.js';
import { fmtClock } from './clock.js';
import {
  key, unkey, tileOf, rectOf, radOf, roomAt, roofRegionAt, power, MODEL, costText, costOf, canAfford, stored,
} from './world.js';
import { TILE, stream, nearestByY, streamPolygon } from './terrain.js';

const DIRS = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const NOCOND = new Set(['tree', 'bush', 'stump', 'pawn', 'wreck', 'rubble', 'trader', 'stranger']);
const PRI = { floor: 48, low: 55, dynamic: 56, tall: 100, pawn: 130 };

// ---------- context for info() callbacks ----------
export function buildContext(world, state) {
  const first = (t) => { const o = world.objects.find((q) => q.type === t); return o ? `obj:${o.id}` : null; };
  const wire = world.derived.wire;
  const fuse = wire && wire.fuseId ? `obj:${wire.fuseId}` : null;
  return {
    pw: power(world, state.cut), cut: state.cut, powered: !state.cut && !!(wire && wire.hasFuse), flow: MODEL.flow.toFixed(1),
    stream: true, wire: !!wire, wireIn: !!(wire && wire.hasFuse && wire.lamps.length),
    fusebox: fuse, wheel: first('wheel'), generator: first('generator'),
    lamps: wire ? wire.lamps.map((id) => `obj:${id}`) : [],
    lampWired: (o) => !!(wire && wire.lamps.includes(o.id)),
    isMainFuse: (o) => !!(wire && wire.fuseId === o.id),
    roomTempText: (o) => { const rm = roomAt(world, ...tileOf(o.x, o.y)); return rm ? `${Math.round(roomTemp(world, rm))} °C (outside ${Math.round(outdoorTemp(world))} °C)` : `Outdoors, ${Math.round(outdoorTemp(world))} °C`; },
    cellarTemp: cellarTemp(world),
    isLiveSource: (o) => !!(wire && wire.sources && wire.sources.includes(o.id)),
    who: (sid) => ({ ...byId(sid), ...memOf(world, sid) }),
    trader: (tid) => ({ ...TRADERS[tid], ...traderState(world, tid), now: world.clock.min, waitMin: WAIT_MIN }),
    clock: (min) => fmtClock(min),
    radioWired: (o) => !!(wire && wire.hasFuse && wire.radios && wire.radios.includes(o.id)),
    radioOn: !!world.power.radio,
    radio: { heard: world.radio ? world.radio.heard.length : 0, missed: world.radio ? world.radio.missed : 0 },
    isWiredBattery: (o) => !!(wire && wire.batteries && wire.batteries.includes(o.id)),
    battState: world.power.supply > world.power.load ? (world.power.stored >= world.power.cap - 1 ? 'Full' : 'Charging') : world.power.load > 0 ? 'Running the lamps' : 'Holding charge',
    lampHours: world.power.lamps ? Math.round(1200 / (world.power.lamps * 25)) : '–',
  };
}

// ---------- activity ----------
const underRoof = (world, x, y) => world.derived.roofTiles.has(key(...tileOf(x, y)));
export function isActive(world, state, e) {
  const roofOn = state.roofAlpha >= 0.5;
  switch (e.kind) {
    case 'obj': {
      const T = TYPES[e.ref.type];
      if (T.layer === 'tall' || T.layer === 'pawn') return true;
      return !(roofOn && underRoof(world, e.ref.x, e.ref.y));
    }
    case 'cell': { const [x, y] = unkey(e.id); return !(roofOn && world.derived.roofTiles.has(key(x, y))); }
    case 'room': case 'floor': case 'wire-in': return !roofOn;
    case 'plot': return true;
    case 'cable': return !!state.overlay;
    case 'roof': return roofOn;
    default: return true;
  }
}

// ---------- hit testing ----------
function hitObj(o, x, y) {
  const T = TYPES[o.type];
  if (T.free && o.type !== 'wheel') {
    const r = T.solidR ? o.r * 0.92 : radOf(o) + 2;
    return Math.hypot(x - o.x, y - o.y) <= r;
  }
  const R = rectOf(o);
  return x >= R.x - 1 && x <= R.x + R.w + 1 && y >= R.y - 1 && y <= R.y + R.h + 1;
}
function distSeg(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}

export function resolve(world, k) {
  if (!k) return null;
  if (k === 'wire' || k === 'wire-in' || k === 'stream') return { key: k, kind: k, id: k };
  const i = k.indexOf(':');
  const kind = k.slice(0, i), id = k.slice(i + 1);
  if (kind === 'obj') { const o = world.objects.find((q) => q.id === id); return o ? { key: k, kind, id, ref: o } : null; }
  if (kind === 'cell') { const c = world.cells.get(id); return c ? { key: k, kind, id, ref: c } : null; }
  if (kind === 'room') { const r = world.derived.rooms.find((q) => q.id === k); return r ? { key: k, kind, id, ref: r } : null; }
  if (kind === 'roof') { const r = world.derived.regions.find((q) => q[0] === id); return r ? { key: k, kind, id, ref: r } : null; }
  if (kind === 'floor') return world.floors.has(id) ? { key: k, kind, id, ref: world.floors.get(id) } : null;
  if (kind === 'cable') return world.cables && world.cables.has(id) ? { key: k, kind, id, ref: world.cables.get(id) } : null;
  if (kind === 'plot') return world.soil && world.soil.has(id) ? { key: k, kind, id, ref: world.soil.get(id) } : null;
  return null;
}

export function pick(world, state, x, y) {
  const cands = [];
  for (const o of world.objects) {
    if (!hitObj(o, x, y)) continue;
    const T = TYPES[o.type];
    cands.push({ e: { key: `obj:${o.id}`, kind: 'obj', id: o.id, ref: o }, p: (PRI[T.layer] ?? 50) + (o.bp && o.replaces ? 1 : 0) });
  }
  const [tx, ty] = tileOf(x, y);
  const ck = key(tx, ty);
  if (world.cells.has(ck)) cands.push({ e: { key: `cell:${ck}`, kind: 'cell', id: ck, ref: world.cells.get(ck) }, p: 40 });
  const reg = roofRegionAt(world, tx, ty);
  if (reg) cands.push({ e: { key: `roof:${reg[0]}`, kind: 'roof', id: reg[0], ref: reg }, p: 90 });
  const wire = world.derived.wire;
  if (wire) {
    for (let i = 0; i < wire.pts.length - 1; i++) {
      if (distSeg(x, y, wire.pts[i], wire.pts[i + 1]) <= 8) {
        const inside = wire.pts[i].inside;
        cands.push({ e: { key: inside ? 'wire-in' : 'wire', kind: inside ? 'wire-in' : 'wire', id: inside ? 'wire-in' : 'wire' }, p: 45 });
        break;
      }
    }
  }
  if (state.overlay && world.cables && world.cables.has(ck)) cands.push({ e: { key: `cable:${ck}`, kind: 'cable', id: ck, ref: world.cables.get(ck) }, p: 60 });
  if (world.soil && world.soil.has(ck)) cands.push({ e: { key: `plot:${ck}`, kind: 'plot', id: ck, ref: world.soil.get(ck) }, p: 25 });
  if (world.floors.has(ck) && !world.cells.has(ck)) {
    const room = roomAt(world, tx, ty);
    cands.push({ e: room ? { key: room.id, kind: 'room', id: room.id, ref: room } : { key: `floor:${ck}`, kind: 'floor', id: ck, ref: world.floors.get(ck) }, p: 20 });
  }
  const sN = nearestByY(y);
  if (Math.abs(x - sN.x) < sN.hw) cands.push({ e: { key: 'stream', kind: 'stream', id: 'stream' }, p: 10 });
  const live = cands.filter((c) => isActive(world, state, c.e)).sort((a, b) => b.p - a.p);
  return live.length ? live[0].e : null;
}

// ---------- names ----------
function roomsAround(world, tx, ty) {
  const out = [];
  for (const [dx, dy] of DIRS) {
    const r = roomAt(world, tx + dx, ty + dy);
    if (r && !out.includes(r)) out.push(r);
  }
  return out;
}
function sideWord(room, tx, ty) {
  let sx = 0, sy = 0, n = 0;
  for (const k of room.tiles) { const [x, y] = unkey(k); sx += x; sy += y; n++; }
  const dx = tx - sx / n, dy = ty - sy / n;
  const ts = [...room.tiles].map(unkey);
  const w = Math.max(...ts.map((t) => t[0])) - Math.min(...ts.map((t) => t[0])) + 1;
  const h = Math.max(...ts.map((t) => t[1])) - Math.min(...ts.map((t) => t[1])) + 1;
  return Math.abs(dy) / h > Math.abs(dx) / w ? (dy < 0 ? 'North' : 'South') : (dx < 0 ? 'West' : 'East');
}
function cellLabel(world, k, c) {
  const [tx, ty] = unkey(k);
  const rooms = roomsAround(world, tx, ty);
  const kind = c.kind === 'wall' ? 'wall' : c.kind;
  if (rooms.length === 0) return c.kind === 'wall' ? 'Wall section' : c.kind === 'door' ? 'Door' : 'Window';
  if (rooms.length >= 2) return c.kind === 'wall' ? `Partition, ${rooms[0].name} / ${rooms[1].name}` : c.kind === 'door' ? `Door, ${rooms[0].name} / ${rooms[1].name}` : `Window, ${rooms[0].name}`;
  const r = rooms[0];
  if (c.kind === 'door') return `Door, ${r.name}`;
  if (c.kind === 'window') return `${sideWord(r, tx, ty)} window, ${r.name}`;
  return `${sideWord(r, tx, ty)} ${kind}, ${r.name}`;
}

export function nameOf(world, e) {
  if (!e) return '?';
  switch (e.kind) {
    case 'obj': return TYPES[e.ref.type].name;
    case 'cell': return cellLabel(world, e.id, e.ref);
    case 'room': return e.ref.name;
    case 'floor': return 'Floor';
    case 'plot': { const f = world.fields && world.fields[e.ref.field], cr = e.ref.crop || (f && f.crop); return cr ? CROPS[cr].label : 'New field'; }
    case 'cable': return e.ref.bp ? 'Cable (blueprint)' : 'Cable';
    case 'roof': return 'Roof';
    case 'wire': return 'Power line';
    case 'wire-in': return 'Interior wiring';
    default: return 'Stream';
  }
}
export function labelFor(world, e) {
  if (e.kind === 'obj') {
    const same = world.objects.filter((o) => o.type === e.ref.type);
    // number things you have a few of (Crate 2), not the forest
    return same.length > 1 && same.length <= 12 ? `${TYPES[e.ref.type].name} ${same.indexOf(e.ref) + 1}` : TYPES[e.ref.type].name;
  }
  return nameOf(world, e);
}

// ---------- the info panel's model ----------

export function describe(world, state, e, H) {
  const A = buildContext(world, state);
  const m = { name: labelFor(world, e), tag: '', desc: '', material: null, cond: null, rows: [], connected: [], upgrades: [], actions: [] };
  const act = (label, run, disabled) => m.actions.push({ label, run, disabled });

  if (e.kind === 'obj' && e.ref.type === 'pawn') return describePawn(world, state, e.ref, H, m);
  if ((e.kind === 'obj' || e.kind === 'cell' || e.kind === 'floor') && e.ref.bp) return describeBlueprint(world, e, H, m);
  if (e.kind === 'obj') {
    const o = e.ref, T = TYPES[o.type];
    const info = INFO[o.type](o, A);
    Object.assign(m, { tag: info.tag, desc: info.desc, material: info.material || null, rows: info.rows || [], connected: info.connected || [], upgrades: info.upgrades || [] });
    m.cond = info.cond !== undefined ? info.cond : NOCOND.has(o.type) ? null : o.cond;
    if (o.type === 'trader') m.name = o.name; // people go by their names once you know them
    if (o.type === 'stranger') { const who = A.who(o.sid); m.name = who.seen ? who.name : 'Stranger'; }
    if (o.inv) {
      const fd = foodDays(o.inv);
      m.rows.unshift(['Space', `${usedCells(o.inv)} of ${o.inv.w * o.inv.h} slots${o.inv.acceptIds ? ` · ${o.inv.acceptIds.join(', ')} only` : o.inv.accept ? ` · ${o.inv.accept.join(', ')} only` : ''}`]);
      if (fd > 0) m.rows.splice(1, 0, ['Food value', `${(Math.round(fd * 10) / 10).toFixed(1)} days`]);
      m.inv = { key: `obj:${o.id}`, title: 'Contents' };
      if (o.searched) m.rows.unshift(['Searched', `In the night, about ${fmtClock(o.searched.min)}`]);
      if (fd > 0 || o.type === 'cellar') m.rows.push(['Temperature here', `${Math.round(tempAt(world, o))} °C${tempAt(world, o) <= 0 ? ' · food is frozen' : ''}`]);
    }
    if (o.type === 'switch' || o.type === 'lamp') {
      const hasSwitch = o.type === 'lamp' && world.objects.some((s) => s.type === 'switch' && !s.bp && roomAt(world, ...tileOf(s.x, s.y)) === roomAt(world, ...tileOf(o.x, o.y)));
      m.modes = { cur: o.mode || 'auto', note: o.type === 'switch' ? 'Sets every lamp in this room.' : hasSwitch ? 'The switch by the door sets every lamp in this room; this changes just this one.' : '', set: (v) => H.setLightMode(o, v) };
    }
    if (o.type === 'radio') { m.radio = true; act('Tune the radio', () => H.openRadio()); }
    if (o.type === 'cairn') { act('Open the route to the bus', () => H.openTrip()); m.hint='Trips leave in the morning and return the following day. Prepare the cabin first.'; }
    if (o.type === 'workbench') {
      const p = world.objects.find((q) => q.type === 'pawn');
      const here = p && p.job && p.job.kind === 'craft' && p.job.target === `obj:${o.id}` ? p.job.label : null;
      m.bench = {
        recipes: Object.entries(RECIPES).map(([id, r]) => ({ id, name: madeName(id), cost: costText(r.cost), min: r.min, desc: r.desc, known: knows(world, id), manual: r.manual, afford: canAfford(world, r.cost) })),
        bills: billsOf(o).map((b, i) => ({ i, name: madeName(b.recipe), qty: b.qty, afford: canAfford(world, RECIPES[b.recipe].cost) })),
        working: here,
        add: (id) => H.addBill(o, id), change: (i, by) => H.changeBill(o, i, by), move: (i, by) => H.moveBill(o, i, by),
      };
    }
    if (T.movable) act('Move', () => H.startMove(o));
    if (T.removable && !T.fixed) {
      const back = costText(Object.fromEntries(Object.entries(T.cost || {}).map(([k, v]) => [k, Math.floor(v / 2)])));
      const spills = !isEmpty(o.inv);
      act(`Dismantle${back !== 'free' ? ` (+${back})` : ''}${spills ? ' (drops what it holds)' : ''}`, () => H.dismantleObj(o));
    }
    const [tx, ty] = tileOf(o.x, o.y);
    const room = roomAt(world, tx, ty);
    if (room && !m.connected.some((c) => c.key === room.id) && !T.free) m.connected.push({ key: room.id, via: 'in' });
  } else if (e.kind === 'cell') {
    const c = e.ref, [tx, ty] = unkey(e.id);
    const names = { wall: 'wall section', door: 'door', window: 'window' };
    m.tag = `House · ${names[c.kind]}`;
    m.desc = { wall: 'Weathered planks nailed to a post frame, with gaps you could post a letter through.', door: 'Planked, with a latch you can open from either side. More of a suggestion than a lock.', window: 'Single pane in a rattling frame. At night it glows like a beacon when the lamps are on.' }[c.kind];
    m.material = { name: c.kind === 'window' ? 'Single glazed pane, plank frame' : 'Weathered planks', upgrade: c.kind === 'wall' ? 'Sheet-metal lining' : c.kind === 'door' ? 'Proper lock' : 'Shuttered frame' };
    m.cond = c.cond;
    m.rows = c.kind === 'window'
      ? [['Light leak at night', A.powered ? 'Yes: visible from outside' : 'None'], ['Break-in risk', 'High']]
      : c.kind === 'door' ? [['Lock', c.locked ? 'Proper lock · Elias keeps the key' : 'Latch only'], ['Strangers', c.locked ? 'Cannot pass this door' : 'Can open the latch']] : [['Structure', 'Light timber'], ['Insulation', 'Poor'], ['Breach difficulty', 'Easy']];
    m.upgrades = c.kind === 'wall'
      ? axes(['Patch with scrap', 'Structure +25', 'Scrap ×4'], ['Reinforce frame', 'Holds against vandalism', 'Timber ×3'], ['Pack the gaps', 'Heat loss −25%', 'Rags ×6'])
      : c.kind === 'door' ? []
        : axes(['Bars', 'Break-in risk −50%', 'Scrap ×4'], ['Shutters', 'Blocks light leak', 'Planks ×4'], ['Second pane', 'Heat loss −30%', 'Glass ×1']);
    if(c.kind==='door') {
      m.material=null;
      m.hint='Elias fetches the parts and fits the lock himself. He locks the door behind him automatically; other entrances still need securing.';
      m.desc=c.locked ? 'A proper keyed lock. Elias locks it behind him. Early strangers cannot force it; other entrances still need securing.' : 'Anyone can lift this latch. Fit a proper lock before leaving supplies behind.';
      if(!c.locked) act(`Fit a proper lock (${costText(LOCK_COST)}, 45 min)`,()=>H.lockDoor(tx,ty),!canAfford(world,LOCK_COST) ? `Need ${costText(LOCK_COST)}` : !world.objects.some(o=>o.type==='pawn') && 'Elias is away');
    }
    for (const r of roomsAround(world, tx, ty)) m.connected.push({ key: r.id, via: 'borders' });
    if (c.kind === 'wall') {
      act(`Convert to door (${costText(costOf('door'))})`, () => H.convertCell(tx, ty, 'door'));
      act(`Convert to window (${costText(costOf('window'))})`, () => H.convertCell(tx, ty, 'window'));
    }
    if (c.pending) {
      m.rows.unshift(['Planned', `Becomes a ${c.pending} (${costText(CELL_COST[c.pending])}, waiting for a builder)`]);
      act(`Cancel the ${c.pending}`, () => H.cancelPending(tx, ty));
    }
    act('Dismantle', () => H.dismantleCell(tx, ty));
  } else if (e.kind === 'room') {
    const r = e.ref, tiles = [...r.tiles].map(unkey);
    const inside = world.objects.filter((o) => !TYPES[o.type].free && r.tiles.has(key(...tileOf(o.x, o.y))));
    m.tag = 'House · room';
    m.desc = r.name === 'Bedroom' ? 'One bed, one hide, and a window you can see the stream from.' : r.name === 'Storage room' ? 'Everything you own that is not on you. Items out in the open are stolen first.' : 'Four walls and a roof. What it becomes is up to you.';
    m.material = { name: 'Plank flooring', upgrade: 'Sealed boards' };
    m.cond = 72;
    m.rows = [['Temperature', `${Math.round(roomTemp(world, r))} °C (outside ${Math.round(outdoorTemp(world))} °C)`], ['Floor area', `${tiles.length} tiles`], ['Furnishings', `${inside.length}`], ['Lit lamps', `${inside.filter((o) => o.type === 'lamp' && A.powered).length}`], ['Roof', 'Yes']];
    for (const o of inside.slice(0, 8)) m.connected.push({ key: `obj:${o.id}`, via: 'contains' });
    m.upgrades = axes(['Floor repairs', 'Comfort +1', 'Planks ×6'], ['Sealed boards', 'Rot-proof', 'Tar ×2'], ['Draught-proofing', 'Heat loss −20%', 'Rags ×8']);
  } else if (e.kind === 'cable') {
    const [tx, ty] = unkey(e.id), live = world.derived.wire && world.derived.wire.net.includes(e.id);
    m.tag = 'Power · laid cable';
    m.desc = world.cells.has(e.id) ? 'Run through the wall, out of sight and out of reach.' : 'Laid along the ground. Easy to trip over, easy to cut.';
    m.rows = [['Status', e.ref.bp ? 'Planned: needs 1 copper wire and a few minutes' : live ? 'Live: connected to the fuse box' : 'Dead: not connected to the fuse box']];
    act('Remove cable', () => H.removeCable(tx, ty));
  } else if (e.kind === 'plot') {
    const pl = e.ref, [tx, ty] = unkey(e.id), f = fieldAt(world, e.id), soil = soilAt(tx, ty), crop = f.growing || f.crop, c = crop && CROPS[crop];
    m.tag = `Garden · ${SOIL_WORDS[f.soilKind].split(':')[0].toLowerCase()}`;
    m.desc = c ? c.desc : 'A field waiting to be told what to grow. The badges say how each crop would suit this ground.';
    if (f.sown) m.bars = [{ label: 'Health', v: f.health / 100 }];
    // the field panel (ui/inspector.js fieldHtml) reads this
    m.field = {
      ...f, c, seeds: Object.fromEntries(CROP_IDS.map((id) => [id, stored(world, CROPS[id].seed)])),
      bed: pl.state === 'sown' ? { health: Math.round(pl.health), water: pl.water, cause: pl.cause } : null,
      weather: weatherWords(world),
      set: (id) => setFieldCrop(world, f.id, id),
    };
    m.rows = [];
    act('Remove the field', () => H.removeField(f.id));
  } else if (e.kind === 'floor') {
    m.tag = 'House · floor'; m.desc = 'Planks laid straight on the dirt. No walls around it yet.'; m.cond = 80;
    m.material = { name: 'Plank flooring', upgrade: 'Sealed boards' };
  } else if (e.kind === 'roof') {
    m.tag = 'House · structure';
    m.desc = 'Shingles over scrap. Patches of tarp and corrugated sheet hold the worst gaps.';
    m.material = { name: 'Shingles, tarp, corrugated sheet', upgrade: 'Full metal roof' };
    m.cond = 58;
    m.rows = [['Covered area', `${e.ref.length} tiles`], ['Leaks', 'Two, both north (placeholder)'], ['Shelter', 'Keeps rain and daylight out']];
    m.upgrades = axes(['Re-shingle', 'Fixes the leaks', 'Planks ×12'], ['Metal sheets', 'Fire-resistant', 'Scrap ×14'], ['Insulation', 'Warmer nights', 'Straw ×10']);
    for (const r of world.derived.rooms) if (e.ref.includes([...r.tiles][0])) m.connected.push({ key: r.id, via: 'covers' });
    act(state.roof ? 'Take the roof off (R)' : 'Put the roof on (R)', () => H.toggleRoof());
  } else if (e.kind === 'wire') {
    m.tag = 'Power · cable';
    m.desc = 'Single conductor strung over the poles. Cut it and the whole house goes dark.';
    m.material = { name: 'Bare copper, glass insulators', upgrade: 'Armoured cable' };
    m.cond = 91;
    m.rows = [['Status', state.cut ? 'CUT: no power reaches the house' : A.wire ? 'Live' : 'No line'], ['Carrying', state.cut ? '0 W' : `${A.pw.genW} W`], ['Poles', `${world.objects.filter((o) => o.type === 'pole').length}`], ['Line loss', '~2%']];
    m.connected = [...(A.generator ? [{ key: A.generator, via: 'from' }] : []), ...(A.fusebox ? [{ key: A.fusebox, via: 'to' }] : [])];
    m.upgrades = axes(['Thicker conductor', 'No loss at higher power', 'Copper wire ×10'], ['Armoured cable', 'Harder to sabotage', 'Scrap ×8'], ['Buried section', 'Hides the line', 'Shovel work']);
    act(state.cut ? 'Restore the wire' : 'Cut the wire', () => H.toggleCut());
  } else if (e.kind === 'wire-in') {
    m.tag = 'Power · cable'; m.desc = 'Stapled along the ceiling joists. Every lamp you hang is spliced in automatically.'; m.cond = 85;
    m.rows = [['Status', state.cut ? 'Dead' : 'Live'], ['Carrying', state.cut ? '0 W' : `${A.pw.loadW} W`], ['Branches', `${A.lamps.length}`]];
    m.connected = [...(A.fusebox ? [{ key: A.fusebox, via: 'from' }] : []), ...A.lamps.map((k) => ({ key: k, via: 'to' }))];
  } else {
    m.tag = 'Water · natural';
    m.desc = 'Snowmelt from the hills. It never stops, which is the whole reason you are here.';
    m.rows = [['Flow', `${A.flow} m³/s (placeholder)`], ['Seasonal swing', 'Low in late summer'], ['Depth at the wheel', '0.6 m']];
    if (A.wheel) m.connected = [{ key: A.wheel, via: 'turns' }];
  }
  m.connected = m.connected.map((c) => ({ ...c, name: (() => { const t = resolve(world, c.key); return t ? labelFor(world, t) : c.key; })() }));
  return m;
}

function describePawn(world, state, p, H, m) {
  ensurePawn(p);
  const forced = p.job && p.job.forced;
  m.name = p.name;
  m.tag = `Survivor · ${p.asleep ? 'asleep' : forced ? 'following your orders' : 'working on their own'}`;
  m.desc = p.asleep ? 'Asleep. Every noise outside is a question.' : `${p.activity}.`;
  m.bars = [{ label: 'Rest', v: p.needs.rest }, { label: 'Food', v: p.needs.food }, { label: 'Thirst', v: p.needs.thirst }, { label: 'Health', v: p.health }];
  m.progress = true;
  const tools = p.inv.items.filter((st) => ITEMS[st.id].tool);
  const eq = p.equipped ? ITEMS[p.equipped].name : 'Nothing in hand';
  m.rows = [['Doing', p.job ? p.job.label : 'Nothing'], ['Equipped', eq], ['Tools', tools.length ? tools.map((st) => `${ITEMS[st.id].name} ${Math.round(st.cond ?? 100)}%`).join(', ') : 'None']];
  if (p.tripWater) m.rows.push(['Travel flask', `${p.tripWater} L reserved for the trip`]);
  m.inv = { key: `obj:${p.id}`, title: 'Backpack' };
  m.queue = [...(p.job && p.job.kind !== 'wander' ? [{ label: p.job.label, forced, i: -1 }] : []), ...p.queue.map((j, i) => ({ label: j.label, forced: true, i }))];
  m.work = WORKTYPES.map((wt) => ({ id: wt.id, label: wt.label, v: p.work[wt.id] }));
  m.hint = 'Right-click something to give an order. Shift + right-click to queue it. Click a number to change a work priority (1 first, – never). Tools in the backpack are equipped automatically for the job.';
  m.pawn = p.id;
  return m;
}

function describeBlueprint(world, e, H, m) {
  const isObj = e.kind === 'obj';
  const kind = isObj ? TYPES[e.ref.type].name : e.kind === 'floor' ? 'Floor' : e.ref.kind[0].toUpperCase() + e.ref.kind.slice(1);
  const cost = isObj ? TYPES[e.ref.type].cost || {} : CELL_COST[e.kind === 'floor' ? 'floor' : e.ref.kind];
  const mins = isObj ? BUILD_MIN.object : BUILD_MIN[e.kind === 'floor' ? 'floor' : e.ref.kind];
  m.name = `${kind} (blueprint)`;
  m.tag = 'Blueprint';
  m.desc = 'Planned, not built. Someone with Construct work will fetch the materials from a crate and build it. Select the survivor and right-click it to build it now.';
  m.rows = [['Needs', costText(cost)], ['In stock', canAfford(world, cost) ? 'Yes' : 'Not enough'], ['Work', `${mins} min`]];
  m.actions.push({ label: 'Cancel blueprint', run: () => H.cancelBlueprint(e.key) });
  return m;
}

// The info panel's tabs for a described thing, in order. The first is where a new selection opens.
export const TAB_NAME = { status: 'Status', gear: 'Gear', orders: 'Orders', skills: 'Skills', contents: 'Contents', make: 'Make', parts: 'Parts', log: 'Log', links: 'Links' };
export function tabsFor(m) {
  if (m.pawn != null) return ['status', 'gear', 'orders', 'skills'];
  const t = ['status'];
  if (m.inv) t.push('contents');
  if (m.bench) t.push('make');
  if (m.radio) t.push('parts', 'log');
  if (m.connected.length || m.upgrades.length) t.push('links');
  return t;
}

// ---------- highlight outline ----------
export function outlineOf(world, e) {
  switch (e.kind) {
    case 'obj': {
      const o = e.ref, T = TYPES[o.type];
      if (T.free && o.type !== 'wheel') return { t: 'circle', x: o.x, y: o.y, r: T.solidR ? o.r * 0.95 : radOf(o) + 2 };
      const R = rectOf(o);
      return { t: 'rect', x: R.x, y: R.y, w: R.w, h: R.h };
    }
    case 'cell': { const [x, y] = unkey(e.id); return { t: 'rect', x: x * TILE, y: y * TILE, w: TILE, h: TILE }; }
    case 'floor': case 'plot': case 'cable': { const [x, y] = unkey(e.id); return { t: 'rect', x: x * TILE, y: y * TILE, w: TILE, h: TILE }; }
    case 'room': return { t: 'tiles', keys: [...e.ref.tiles] };
    case 'roof': return { t: 'tiles', keys: e.ref };
    case 'wire': return { t: 'line', pts: world.derived.wire.pts.filter((p) => !p.inside) };
    case 'wire-in': return { t: 'line', pts: world.derived.wire.pts.filter((p) => p.inside) };
    default: return { t: 'poly', pts: streamPolygon() };
  }
}

export function centerOf(world, e, at) {
  const s = outlineOf(world, e);
  if (s.t === 'rect') return { x: s.x + s.w / 2, y: s.y + s.h / 2 };
  if (s.t === 'circle') return { x: s.x, y: s.y };
  if (s.t === 'line') return s.pts[Math.floor(s.pts.length / 2)];
  if (s.t === 'tiles') { const ts = s.keys.map(unkey); return { x: (ts.reduce((a, t) => a + t[0], 0) / ts.length + 0.5) * TILE, y: (ts.reduce((a, t) => a + t[1], 0) / ts.length + 0.5) * TILE }; }
  return at || { x: 300, y: 300 };
}

export function drawHighlight(ctx, s, mode, time) {
  const sel = mode === 'sel';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = sel ? '#ffd479' : '#f4e2b0';
  ctx.fillStyle = sel ? 'rgba(255,212,121,0.18)' : 'rgba(255,230,160,0.1)';
  ctx.lineWidth = sel ? 3 : 2;
  ctx.globalAlpha = sel ? 0.75 + 0.25 * Math.sin(time * 5) : 0.8;
  ctx.shadowColor = '#ffcf6a';
  ctx.shadowBlur = sel ? 16 : 8;
  if (sel) { ctx.setLineDash([9, 5]); ctx.lineDashOffset = -time * 24; }
  ctx.beginPath();
  if (s.t === 'rect') { ctx.rect(s.x - 2, s.y - 2, s.w + 4, s.h + 4); ctx.fill(); } else if (s.t === 'circle') { ctx.arc(s.x, s.y, s.r + 2, 0, Math.PI * 2); ctx.fill(); } else if (s.t === 'line') {
    s.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.lineWidth = sel ? 5 : 3.5;
    ctx.setLineDash([]);
  } else if (s.t === 'poly') {
    s.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    ctx.setLineDash([]);
    ctx.globalAlpha *= 0.5;
  } else if (s.t === 'tiles') {
    const set = new Set(s.keys);
    for (const k of s.keys) {
      const [x, y] = unkey(k);
      ctx.rect(x * TILE, y * TILE, TILE, TILE);
    }
    ctx.fill();
    ctx.beginPath();
    for (const k of s.keys) {
      const [x, y] = unkey(k);
      const px = x * TILE, py = y * TILE;
      if (!set.has(key(x, y - 1))) { ctx.moveTo(px, py); ctx.lineTo(px + TILE, py); }
      if (!set.has(key(x, y + 1))) { ctx.moveTo(px, py + TILE); ctx.lineTo(px + TILE, py + TILE); }
      if (!set.has(key(x - 1, y))) { ctx.moveTo(px, py); ctx.lineTo(px, py + TILE); }
      if (!set.has(key(x + 1, y))) { ctx.moveTo(px + TILE, py); ctx.lineTo(px + TILE, py + TILE); }
    }
  }
  ctx.stroke();
  ctx.restore();
}
